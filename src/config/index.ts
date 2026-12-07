import { existsSync } from 'node:fs';

import { z } from 'zod';

import { docsSchema, mapDocs, type DocsConfig } from '@/config/docs.ts';
import { erpSchema, mapErp, type ErpConfig } from '@/config/erp.ts';

const serverSchema = z.object({
  MCP_API_KEYS: z.string().default(''),
  HOST: z.string().default('127.0.0.1'),
  PORT: z.coerce.number().int().positive().default(8080),
  TOOLS: z.string().default(''),
});

const schema = docsSchema.extend(erpSchema.shape).extend(serverSchema.shape);

export interface ServerConfig {
  mcpApiKeys: string[];
  host: string;
  port: number;
  /** Tool selection: module, module:group or tool names. Empty = all. */
  tools: string[];
}

export type Config = DocsConfig & ErpConfig & ServerConfig;
export type { DocsConfig, ErpConfig };

let cached: Config | null = null;

export function loadConfig(): Config {
  if (cached) return cached;
  if (existsSync('.env') && typeof process.loadEnvFile === 'function') {
    process.loadEnvFile('.env');
  }

  const parsed = schema.safeParse(
    Object.fromEntries(Object.entries(process.env).map(([k, v]) => [k, v?.trim()])),
  );
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`);
    throw new Error(`Invalid configuration:\n${issues.join('\n')}`);
  }
  const e = parsed.data;

  cached = {
    ...mapDocs(e),
    ...mapErp(e),
    mcpApiKeys: e.MCP_API_KEYS.split(',')
      .map((k) => k.trim())
      .filter(Boolean),
    host: e.HOST,
    port: e.PORT,
    tools: e.TOOLS.split(',')
      .map((t) => t.trim())
      .filter(Boolean),
  };
  return cached;
}

export function requireDatabase(config: Config): void {
  if (!config.databaseUrl) {
    throw new Error('DATABASE_URL is required (postgres://user:pass@host:5432/db)');
  }
}

export function requireOpenAI(config: Config): void {
  if (!config.openaiApiKey) {
    throw new Error('OPENAI_API_KEY is required for embeddings.');
  }
}
