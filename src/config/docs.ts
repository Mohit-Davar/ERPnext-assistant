import { z } from 'zod';

import { bool } from '@/config/env.ts';

export const docsSchema = z.object({
  DATABASE_URL: z.string().default(''),
  DATABASE_SSL: bool,
  DATABASE_SSL_REJECT_UNAUTHORIZED: bool,
  DATABASE_POOL_MAX: z.coerce.number().int().positive().default(10),
  DATABASE_STATEMENT_TIMEOUT_MS: z.coerce.number().int().positive().default(30_000),

  OPENAI_API_KEY: z.string().default(''),
  OPENAI_BASE_URL: z.string().optional(),
  EMBEDDING_MODEL: z.string().default('text-embedding-3-small'),
  EMBEDDING_DIMENSIONS: z.coerce.number().int().positive().default(1536),

  COHERE_API_KEY: z.string().default(''),
  RERANK_MODEL: z.string().default('rerank-v3.5'),

  DOCS_DIR: z.string().default('./docs'),
});

export interface DocsConfig {
  databaseUrl: string;
  databaseSsl: boolean | undefined;
  databaseSslRejectUnauthorized: boolean;
  databasePoolMax: number;
  statementTimeoutMs: number;
  openaiApiKey: string;
  openaiBaseUrl: string | undefined;
  embeddingModel: string;
  embeddingDimensions: number;
  cohereApiKey: string;
  rerankModel: string;
  docsDir: string;
}

export function mapDocs(e: z.infer<typeof docsSchema>): DocsConfig {
  return {
    databaseUrl: e.DATABASE_URL,
    databaseSsl: e.DATABASE_SSL,
    databaseSslRejectUnauthorized: e.DATABASE_SSL_REJECT_UNAUTHORIZED ?? true,
    databasePoolMax: e.DATABASE_POOL_MAX,
    statementTimeoutMs: e.DATABASE_STATEMENT_TIMEOUT_MS,
    openaiApiKey: e.OPENAI_API_KEY,
    openaiBaseUrl: e.OPENAI_BASE_URL || undefined,
    embeddingModel: e.EMBEDDING_MODEL,
    embeddingDimensions: e.EMBEDDING_DIMENSIONS,
    cohereApiKey: e.COHERE_API_KEY,
    rerankModel: e.RERANK_MODEL,
    docsDir: e.DOCS_DIR,
  };
}
