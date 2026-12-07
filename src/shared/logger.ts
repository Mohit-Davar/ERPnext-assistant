/**
 * Minimal logger. Always writes to stderr: stdout is reserved for the
 * MCP stdio protocol and for CLI command output.
 */
type Level = 'debug' | 'info' | 'warn' | 'error';
const order: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };
const threshold = order[(process.env.LOG_LEVEL as Level) ?? 'info'] ?? 20;
const json = process.env.LOG_FORMAT === 'json';

function write(level: Level, msg: string, meta?: Record<string, unknown>): void {
  if (order[level] < threshold) return;
  if (json) {
    process.stderr.write(
      JSON.stringify({ t: new Date().toISOString(), level, msg, ...meta }) + '\n',
    );
  } else {
    const extra = meta && Object.keys(meta).length ? ' ' + JSON.stringify(meta) : '';
    process.stderr.write(`[${level}] ${msg}${extra}\n`);
  }
}

export const log = {
  debug: (m: string, meta?: Record<string, unknown>) => write('debug', m, meta),
  info: (m: string, meta?: Record<string, unknown>) => write('info', m, meta),
  warn: (m: string, meta?: Record<string, unknown>) => write('warn', m, meta),
  error: (m: string, meta?: Record<string, unknown>) => write('error', m, meta),
};
