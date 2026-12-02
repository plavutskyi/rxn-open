/**
 * A read that could not do what was asked, said in words a person or a model can act on: a market not found, a size not
 * given, history past what this server serves. RXN's MCP server answers it as `isError` with these words
 * (`apps/rxn-mcp/src/protocol.ts`, `ToolError` is this class); the public REST answers it with a 4xx and the same words
 * (`lib/v1/serve.ts`). Anything else a read throws is a fault, never shown with its stack.
 *
 * Pure, relative imports only: `node --test` imports this module directly.
 */

export class ReadError extends Error {
  /** Fields that go with the words (`{ error, ...data }`), or nothing. */
  readonly data: unknown;
  /** What it is, as HTTP says it: 400 — the arguments; 404 — no such market; 502 — Hyperliquid did not answer as it should. */
  readonly status: 400 | 404 | 502;
  constructor(message: string, data?: unknown, status: 400 | 404 | 502 = 400) {
    super(message);
    this.data = data;
    this.status = status;
  }
}
