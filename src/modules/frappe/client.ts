import type { ErpConfig } from '@/config/index.ts';
import { parseFrappeError } from '@/modules/frappe/errors.ts';
import { ToolError } from '@/shared/errors.ts';
import { log } from '@/shared/logger.ts';

type Method = 'GET' | 'POST' | 'PUT' | 'DELETE';
type Query = Record<string, unknown>;

export interface ListOptions {
  fields?: string[];
  filters?: unknown[] | Record<string, unknown>;
  orderBy?: string;
  /** Total rows wanted; 0 = all. Default 20. */
  limit?: number;
  /** Rows to skip. */
  offset?: number;
}

const RETRIES = 3;
const PAGE = 500;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The only code that talks HTTP to ERPNext. */
export class FrappeClient {
  /** Site URL; keys per-site caches. */
  readonly site: string;

  /** `token` is the signed-in user's OAuth access token; ERPNext enforces that user's permissions. */
  constructor(
    private readonly cfg: ErpConfig,
    private readonly token: string,
  ) {
    this.site = cfg.erpUrl;
    if (!cfg.erpUrl) throw new Error('ERP_URL is not set.');
    if (!token) throw new Error('An OAuth access token is required.');
  }

  async request<T = unknown>(
    method: Method,
    path: string,
    opts: { query?: Query; body?: unknown } = {},
  ): Promise<T> {
    const url = new URL(this.cfg.erpUrl + path);
    for (const [k, v] of Object.entries(opts.query ?? {})) {
      if (v !== undefined)
        url.searchParams.set(k, typeof v === 'object' ? JSON.stringify(v) : String(v));
    }
    // Only reads are retried; a retried write could apply twice.
    const attempts = method === 'GET' ? RETRIES : 1;

    for (let i = 1; ; i++) {
      let res: Response;
      try {
        res = await fetch(url, {
          method,
          headers: {
            Authorization: `Bearer ${this.token}`,
            Accept: 'application/json',
            ...(opts.body !== undefined && { 'Content-Type': 'application/json' }),
          },
          body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
          signal: AbortSignal.timeout(this.cfg.erpTimeoutMs),
        });
      } catch (e) {
        if (i < attempts) {
          log.warn(`ERP ${method} ${path} failed (${(e as Error).message}), retry ${i}`);
          await sleep(500 * 2 ** (i - 1));
          continue;
        }
        throw new ToolError(`Cannot reach ERPNext at ${this.cfg.erpUrl}: ${(e as Error).message}`);
      }

      if ((res.status === 429 || res.status >= 500) && i < attempts) {
        log.warn(`ERP ${method} ${path} -> ${res.status}, retry ${i}`);
        await sleep(500 * 2 ** (i - 1));
        continue;
      }

      const text = await res.text();
      if (!res.ok) throw parseFrappeError(res.status, text);
      const json = JSON.parse(text) as { data?: T; message?: T };
      // Some methods (e.g. getdoctype) put their payload at top level.
      return (json.data ?? json.message ?? json) as T;
    }
  }

  getDoc<T = Record<string, unknown>>(doctype: string, name: string): Promise<T> {
    return this.request<T>('GET', `/api/resource/${enc(doctype)}/${enc(name)}`);
  }

  /** Single doctypes (e.g. Stock Settings) are docs whose name equals the doctype. */
  getSingle<T = Record<string, unknown>>(doctype: string): Promise<T> {
    return this.getDoc<T>(doctype, doctype);
  }

  async getList<T = Record<string, unknown>>(doctype: string, o: ListOptions = {}): Promise<T[]> {
    const want = o.limit ?? 20;
    const out: T[] = [];
    for (let start = o.offset ?? 0; ; start += PAGE) {
      const pageLen = want ? Math.min(PAGE, want - out.length) : PAGE;
      const rows = await this.request<T[]>('GET', `/api/resource/${enc(doctype)}`, {
        query: {
          fields: o.fields ?? ['name'],
          filters: o.filters,
          order_by: o.orderBy,
          limit_start: start,
          limit_page_length: pageLen,
        },
      });
      out.push(...rows);
      if (rows.length < pageLen || (want && out.length >= want)) return out;
    }
  }

  insert<T = Record<string, unknown>>(doctype: string, doc: Record<string, unknown>): Promise<T> {
    return this.request<T>('POST', `/api/resource/${enc(doctype)}`, { body: doc });
  }

  update<T = Record<string, unknown>>(
    doctype: string,
    name: string,
    values: Record<string, unknown>,
  ): Promise<T> {
    return this.request<T>('PUT', `/api/resource/${enc(doctype)}/${enc(name)}`, { body: values });
  }

  async remove(doctype: string, name: string): Promise<void> {
    await this.request('DELETE', `/api/resource/${enc(doctype)}/${enc(name)}`);
  }

  async exists(doctype: string, name: string): Promise<boolean> {
    return (await this.getList(doctype, { filters: { name }, limit: 1 })).length > 0;
  }

  call<T = unknown>(method: string, args: Query = {}, http: 'GET' | 'POST' = 'POST'): Promise<T> {
    return http === 'GET'
      ? this.request<T>('GET', `/api/method/${method}`, { query: args })
      : this.request<T>('POST', `/api/method/${method}`, { body: args });
  }

  versions(): Promise<Record<string, { version: string }>> {
    return this.call('frappe.utils.change_log.get_versions', {}, 'GET');
  }
}

const enc = encodeURIComponent;
