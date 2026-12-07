import OpenAI from 'openai';

import type { Config } from '@/config/index.ts';

let client: OpenAI | null = null;

function openai(config: Config): OpenAI {
  client ??= new OpenAI({
    apiKey: config.openaiApiKey,
    baseURL: config.openaiBaseUrl,
    maxRetries: 6, // exponential backoff on 429/5xx
    timeout: 60_000,
  });
  return client;
}

/** Roughly 8k-token input limit for OpenAI embedding models. */
const MAX_CHARS = 24_000;

export async function embed(texts: string[], config: Config): Promise<number[][]> {
  if (texts.length === 0) return [];
  const res = await openai(config).embeddings.create({
    model: config.embeddingModel,
    input: texts.map((t) => t.slice(0, MAX_CHARS)),
    // Only text-embedding-3* supports shortening; others must match natively.
    ...(config.embeddingModel.startsWith('text-embedding-3')
      ? { dimensions: config.embeddingDimensions }
      : {}),
  });
  const vectors = res.data.sort((a, b) => a.index - b.index).map((d) => d.embedding);
  if (vectors.length !== texts.length) {
    throw new Error(`Embedding API returned ${vectors.length} vectors for ${texts.length} inputs`);
  }
  if (vectors[0]!.length !== config.embeddingDimensions) {
    throw new Error(
      `Model ${config.embeddingModel} returned ${vectors[0]!.length} dims; EMBEDDING_DIMENSIONS=${config.embeddingDimensions}`,
    );
  }
  return vectors;
}

/** Small LRU so repeated queries don't re-hit the embeddings API. */
const queryCache = new Map<string, number[]>();

export async function embedQuery(text: string, config: Config): Promise<number[]> {
  const key = text.trim().toLowerCase();
  const hit = queryCache.get(key);
  if (hit) {
    queryCache.delete(key);
    queryCache.set(key, hit);
    return hit;
  }
  const [v] = await embed([text], config);
  queryCache.set(key, v!);
  if (queryCache.size > 1000) queryCache.delete(queryCache.keys().next().value!);
  return v!;
}
