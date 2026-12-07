/** Error whose message is safe and useful to show to the LLM (what failed, what to try). */
export class ToolError extends Error {
  constructor(
    message: string,
    readonly hint?: string,
  ) {
    super(message);
    this.name = 'ToolError';
  }
}

export function errorMessage(e: unknown): string {
  if (e instanceof ToolError) return e.hint ? `${e.message}\nHint: ${e.hint}` : e.message;
  return e instanceof Error ? e.message : String(e);
}
