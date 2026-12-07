/**
 * Streamable HTTP transport (stateless) for a shared, hosted MCP server.
 *
 * Auth when ERP_URL is set: OAuth 2.1. ERPNext (Frappe) is the authorization server; this
 * server is the protected resource. Clients discover it via the 401 `WWW-Authenticate`
 * header, register with Frappe, and send `Authorization: Bearer <access token>`. The token
 * is then used for every ERPNext call, so each user acts with their own permissions.
 * Without ERP_URL (docs only) the old `MCP_API_KEYS` bearer check applies.
 */
import { timingSafeEqual } from 'node:crypto';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';

import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';

import { FrappeClient } from '@/modules/frappe/client.ts';
import { PlanStore } from '@/modules/safety/store.ts';
import type { Context } from '@/server/context.ts';
import { createMcpServer } from '@/server/create-server.ts';
import { log } from '@/shared/logger.ts';

const MAX_BODY = 1_000_000;
const TOKEN_TTL_MS = 60_000;
const SCOPES = ['all', 'openid'];

class BadRequest extends Error {}

function staticKeyOk(req: IncomingMessage, keys: string[]): boolean {
  if (keys.length === 0) return true;
  const token = Buffer.from(bearer(req));
  return keys.some((k) => {
    const key = Buffer.from(k);
    return key.length === token.length && timingSafeEqual(key, token);
  });
}

function bearer(req: IncomingMessage): string {
  return (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '').trim();
}

function send(
  res: ServerResponse,
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
): void {
  res
    .writeHead(status, { 'Content-Type': 'application/json', ...headers })
    .end(JSON.stringify(body));
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > MAX_BODY) throw new Error('Request body too large');
    chunks.push(c as Buffer);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8') || 'null');
  } catch {
    throw new BadRequest();
  }
}

export async function startHttpServer(ctx: Context): Promise<() => Promise<void>> {
  const { config } = ctx;
  const oauth = Boolean(config.erpUrl);
  if (!oauth && config.mcpApiKeys.length === 0) {
    if (!['127.0.0.1', 'localhost', '::1'].includes(config.host)) {
      throw new Error(`MCP_API_KEYS is required when HOST is ${config.host} (not loopback).`);
    }
    log.warn('MCP_API_KEYS is empty: the HTTP server is unauthenticated (loopback only).');
  }

  const mcpUrl = config.mcpPublicUrl || `http://localhost:${config.port}`;
  const metadataUrl = `${mcpUrl}/.well-known/oauth-protected-resource`;
  const validTokens = new Map<string, { user: string; exp: number }>();

  /** Ask ERPNext who this token belongs to. Cached briefly so each MCP call isn't two requests. */
  async function validate(token: string): Promise<boolean> {
    const hit = validTokens.get(token);
    if (hit && hit.exp > Date.now()) return true;
    try {
      const r = await fetch(`${config.erpUrl}/api/method/frappe.auth.get_logged_user`, {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
        signal: AbortSignal.timeout(config.erpTimeoutMs),
      });
      if (!r.ok) return false;
      const user = ((await r.json()) as { message?: string }).message;
      if (!user || user === 'Guest') return false;
      if (validTokens.size > 500) validTokens.clear();
      validTokens.set(token, { user, exp: Date.now() + TOKEN_TTL_MS });
      return true;
    } catch (e) {
      log.warn('token validation failed', { error: (e as Error).message });
      return false;
    }
  }

  /** Frappe's metadata with its URLs rewritten to what the browser can actually reach. */
  async function authServerMetadata(): Promise<unknown> {
    const r = await fetch(`${config.erpUrl}/.well-known/oauth-authorization-server`, {
      signal: AbortSignal.timeout(config.erpTimeoutMs),
    });
    const meta = (await r.json()) as Record<string, unknown>;
    for (const [k, v] of Object.entries(meta)) {
      if (typeof v === 'string' && /^https?:\/\//.test(v) && k.endsWith('_endpoint'))
        meta[k] = v.replace(/^https?:\/\/[^/]+/, config.erpPublicUrl);
    }
    meta.issuer = mcpUrl;
    return meta;
  }

  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    try {
      if (url.pathname === '/healthz') {
        if (ctx.db) await ctx.db.query('SELECT 1');
        return send(res, 200, { ok: true });
      }
      if (oauth && url.pathname.startsWith('/.well-known/oauth-protected-resource')) {
        return send(res, 200, {
          resource: mcpUrl,
          authorization_servers: [mcpUrl],
          bearer_methods_supported: ['header'],
          scopes_supported: SCOPES,
        });
      }
      if (oauth && url.pathname.startsWith('/.well-known/oauth-authorization-server')) {
        return send(res, 200, await authServerMetadata());
      }
      if (url.pathname !== '/mcp') return send(res, 404, { error: 'not found' });

      let reqCtx = ctx;
      if (oauth) {
        const token = bearer(req);
        if (!token || !(await validate(token))) {
          return send(
            res,
            401,
            { error: 'unauthorized' },
            { 'WWW-Authenticate': `Bearer resource_metadata="${metadataUrl}"` },
          );
        }
        reqCtx = {
          ...ctx,
          frappe: new FrappeClient(config, token),
          changes: ctx.db ? new PlanStore(ctx.db, config) : null,
        };
      } else if (!staticKeyOk(req, config.mcpApiKeys)) {
        return send(res, 401, { error: 'unauthorized' });
      }

      if (req.method !== 'POST') {
        // Stateless server: no SSE stream / session to resume or delete.
        return send(res, 405, {
          jsonrpc: '2.0',
          error: { code: -32000, message: 'Method not allowed' },
          id: null,
        });
      }

      const body = await readJson(req);
      // Fresh server+transport per request: safe under concurrency in stateless mode.
      const mcp = createMcpServer(reqCtx);
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
        enableJsonResponse: true,
      });
      res.on('close', () => {
        transport.close().catch(() => {});
        mcp.close().catch(() => {});
      });
      await mcp.connect(transport);
      await transport.handleRequest(req, res, body);
    } catch (e) {
      if (e instanceof BadRequest && !res.headersSent)
        return send(res, 400, {
          jsonrpc: '2.0',
          error: { code: -32700, message: 'Parse error' },
          id: null,
        });
      log.error('http request failed', { error: e instanceof Error ? e.message : String(e) });
      if (!res.headersSent)
        send(res, 500, {
          jsonrpc: '2.0',
          error: { code: -32603, message: 'Internal error' },
          id: null,
        });
    }
  });

  return new Promise((resolve) => {
    server.listen(config.port, config.host, () => {
      log.info(`MCP HTTP server listening on http://${config.host}:${config.port}/mcp`);
      if (oauth) log.info(`OAuth enabled: sign in through ${config.erpPublicUrl}`);
      resolve(
        () =>
          new Promise<void>((done) => {
            server.close(() => done());
            server.closeAllConnections();
          }),
      );
    });
  });
}
