import { ToolError } from '@/shared/errors.ts';

/** _server_messages is a JSON array of JSON strings. */
interface FrappeErrorBody {
  exc_type?: string;
  exception?: string;
  _server_messages?: string;
  message?: unknown;
}

const stripHtml = (s: string) =>
  s
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();

export function parseFrappeError(status: number, text: string): ToolError {
  let body: FrappeErrorBody = {};
  try {
    body = JSON.parse(text);
  } catch {
    // non-JSON (proxy page, HTML)
  }

  const messages: string[] = [];
  if (body._server_messages) {
    try {
      for (const m of JSON.parse(body._server_messages) as string[]) {
        try {
          const msg = (JSON.parse(m) as { message?: string }).message;
          if (msg) messages.push(stripHtml(msg));
        } catch {
          messages.push(stripHtml(m));
        }
      }
    } catch {
      // ignore malformed
    }
  }
  if (!messages.length && body.exception) messages.push(stripHtml(body.exception));
  if (!messages.length && typeof body.message === 'string') messages.push(stripHtml(body.message));
  if (!messages.length) messages.push(stripHtml(text).slice(0, 300) || 'no response body');

  const type = body.exc_type ? `${body.exc_type}: ` : '';
  return new ToolError(
    `ERPNext ${status} — ${type}${messages.join(' | ')}`,
    hintFor(status, body.exc_type),
  );
}

function hintFor(status: number, excType?: string): string | undefined {
  if (status === 401 || status === 403 || excType === 'PermissionError')
    return 'Sign in again; your ERPNext user may lack the roles this needs.';
  if (status === 404 || excType === 'DoesNotExistError')
    return 'Check the doctype/name spelling; use erp_get_doctype_meta or erp_list_docs.';
  if (excType === 'ValidationError' || excType === 'MandatoryError')
    return 'Fix the field values named above and retry.';
  return undefined;
}
