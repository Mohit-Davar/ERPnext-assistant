/** pgvector HNSW supports `vector` up to 2000 dims; use `halfvec` beyond that (up to 4000). */
export function vectorType(dims: number): { type: string; ops: string } {
  return dims > 2000
    ? { type: `halfvec(${dims})`, ops: 'halfvec_cosine_ops' }
    : { type: `vector(${dims})`, ops: 'vector_cosine_ops' };
}
