import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

import type { Config } from '@/config/index.ts';
import type { Context } from '@/server/context.ts';
import type { ToolDef } from '@/server/define-tool.ts';

export type Register = (server: McpServer, ctx: Context) => void;

/** A feature bundle. create-server registers every enabled module. */
export interface Module {
  name: string;
  enabled: (config: Config) => boolean;
  /** Appended to the server instructions when enabled. */
  instructions?: string;
  tools: ToolDef<any>[];
  /** Named subsets for TOOLS=module:group (tool names). */
  groups?: Record<string, string[]>;
  resources?: Register[];
  prompts?: Register[];
}
