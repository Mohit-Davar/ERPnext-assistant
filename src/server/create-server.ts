import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

import type { Context } from '@/server/context.ts';
import { registerTool } from '@/server/define-tool.ts';
import type { Module } from '@/server/module.ts';
import { MODULES } from '@/server/modules.ts';

export const VERSION = '2.0.0';

export function enabledModules(ctx: Context) {
  return MODULES.filter((m) => m.enabled(ctx.config));
}

/** TOOLS selects what to register; safety (apply/undo/export) is always on so previews stay usable. */
export function selected(m: Module, toolName: string, wanted: string[]): boolean {
  if (!wanted.length || m.name === 'safety') return true;
  return wanted.some((w) => {
    if (w === m.name || w === toolName) return true;
    const [mod, group] = w.split(':');
    return mod === m.name && Boolean(group && m.groups?.[group]?.includes(toolName));
  });
}

export function createMcpServer(ctx: Context): McpServer {
  const modules = enabledModules(ctx);
  const server = new McpServer(
    { name: 'erpnext-ai-consultant', version: VERSION },
    {
      instructions: modules
        .map((m) => m.instructions)
        .filter(Boolean)
        .join('\n\n'),
    },
  );

  for (const m of modules) {
    for (const t of m.tools) {
      if (t.write && ctx.config.readOnly) continue;
      if (!selected(m, t.name, ctx.config.tools)) continue;
      registerTool(server, t, ctx);
    }
    for (const r of m.resources ?? []) r(server, ctx);
    for (const p of m.prompts ?? []) p(server, ctx);
  }
  return server;
}
