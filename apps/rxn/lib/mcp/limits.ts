/**
 * What a caller of RXN's hosted MCP server at rxn.gg/mcp may spend — said once, here, so the server
 * (`serve.ts`), its instructions (`hosted.ts`), rxn.gg/docs (`lib/docs/facts.ts`) and rxn.gg/agents.md name the same
 * numbers. Pure, no imports.
 *
 * - `requestsPerMinute` — HTTP requests a minute from one address, every message counted (a handshake, a list, a call):
 *   past it, `429` with `Retry-After`, before anything is read.
 * - `callsPerMinute`, `callsPerHour` — tool calls from one address in any rolling minute and hour: past either, the call
 *   answers `isError` with `retryInSeconds`, for the model to wait.
 * - `weightPerMinute` — of Hyperliquid's weight, what the hosted server's calls may cost a minute, all its callers on
 *   every instance together (`serve.ts`, a part of the budget, `lib/v1/budget.ts`): half of the 600 rxn.gg's server
 *   shares (`lib/v1/limits.ts`), so callers from any page — the server answers every origin — never spend what the
 *   REST, its webhooks and their retries read with. A deployment with no Redis counts it on each instance, at half of
 *   that instance's own budget (`server.ts`).
 * - `callerWeightPerMinute` — of Hyperliquid's weight, what one address's misses may cost a minute, its REST requests
 *   and its calls here together (one count, the REST's own, `lib/v1/limits.ts`): the REST's own sixth of the budget
 *   everyone shares, never more for coming through here — an agent still reads a market and an account in one minute.
 * - `maxBodyBytes` — the largest message taken; `maxResultChars` — the longest answer a tool gives, in characters of its
 *   JSON (a chat's size: under what claude.ai takes from a tool and Claude Code's 25 000 tokens).
 */
export const MCP_LIMITS = { requestsPerMinute: 120, callsPerMinute: 30, callsPerHour: 600, weightPerMinute: 300, callerWeightPerMinute: 100, maxBodyBytes: 64_000, maxResultChars: 60_000 } as const;

export type McpLimits = Readonly<{ requestsPerMinute: number; callsPerMinute: number; callsPerHour: number; weightPerMinute: number; callerWeightPerMinute: number; maxBodyBytes: number; maxResultChars: number }>;

/** Where the hosted server answers, on the site that serves it. */
export const MCP_PATH = '/mcp';
