import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult, ToolAnnotations } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';

import type { Context } from '@/server/context.ts';
import { errorMessage } from '@/shared/errors.ts';
import { log } from '@/shared/logger.ts';

export interface ToolDef<S extends z.ZodRawShape = z.ZodRawShape> {
  name: string;
  title?: string;
  description: string;
  schema: S;
  annotations?: ToolAnnotations;
  /** Writes are hidden when READ_ONLY=true. */
  write?: boolean;
  /** Return plain text, or a full result. Throw ToolError for actionable failures. */
  handler: (args: z.infer<z.ZodObject<S>>, ctx: Context) => Promise<string | CallToolResult>;
}

export function defineTool<S extends z.ZodRawShape>(def: ToolDef<S>): ToolDef<S> {
  return def;
}

export const READ_ONLY_HINTS: ToolAnnotations = {
  readOnlyHint: true,
  openWorldHint: false,
  idempotentHint: true,
};

export function text(t: string): CallToolResult {
  return { content: [{ type: 'text', text: t }] };
}

export function registerTool(server: McpServer, def: ToolDef<any>, ctx: Context): void {
  server.registerTool(
    def.name,
    {
      title: def.title,
      description: def.description,
      inputSchema: def.schema,
      annotations: def.annotations,
    },
    (async (args: unknown) => {
      const t0 = Date.now();
      try {
        const out = await def.handler(args as never, ctx);
        log.info(`tool ${def.name}`, { ms: Date.now() - t0 });
        return typeof out === 'string' ? text(out) : out;
      } catch (e) {
        const msg = errorMessage(e);
        log.error(`tool ${def.name} failed`, { error: msg });
        return { ...text(`Error: ${msg}`), isError: true };
      }
    }) as never,
  );
}
