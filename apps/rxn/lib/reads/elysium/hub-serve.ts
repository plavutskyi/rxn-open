/**
 * rxn.gg/elysium's half on the server: `GET /api/elysium?read=radar|board|balance|sell` — the section's page
 * asks here, never a source itself. A balance names `address=0x…`; a sale's check names `token=0x…` and the `amount`
 * of it a buy would get, in its units (`sell-check.ts`). Off unless the deployment says `RXN_ELYSIUM_HUB` (then 404, before
 * anything is read); with RXN's reads of Elysium off (`RXN_ELYSIUM_READS`) every read answers `off` — never a figure in
 * place of one.
 *
 * - **Each address its limit** (`HUB_PER_MINUTE` a minute, in the REST's window) and, for a balance and a sale's check —
 *   the reads whose misses a caller steers — its own share of the sources' budgets (`share.ts`).
 * - **The section's part**: every read of the section, for everyone or by one caller, is also taken from the section's
 *   own part of each source's budget (`sitePart`, half of it): however many people open the page, the agents' reads
 *   (`/v1/elysium`, MCP) keep the other half.
 * - **An expected «no» is an answer, not an error status**: off, a source silent, a budget spent — `{ ok: false, code,
 *   retryInSec }` with 200, so the page says it in words and asks again when told. Only a request that is not one is 400.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { hubBalance, hubBoard, hubRadar, type HubAnswer } from './hub.ts';
import type { ElysiumDeps } from './read.ts';
import { hubSellCheck } from './sell-check.ts';
import { ElysiumShareSpentError, partOf, reserveOf, type ElysiumShare } from './share.ts';
import { ElysiumSpentError } from './sources.ts';

/** Requests a minute from one address: the page asks the radar every half-minute and a balance on each change. */
export const HUB_PER_MINUTE = 40;

export type HubServeDeps = Readonly<{
  /** `RXN_ELYSIUM_HUB`: the section is served. */
  on: boolean;
  /** RXN's reads of Elysium while `RXN_ELYSIUM_READS` is on; null — off. */
  elysium: ElysiumDeps | null;
  callerOf: (request: Request) => string;
  /** One request of this caller's limit a minute. */
  limit: (caller: string) => Promise<Readonly<{ ok: boolean; waitMs: number }>>;
  /** This caller's share of the sources' budgets. */
  shareOf: (caller: string) => ElysiumShare;
  /** The section's part of the sources' budgets, all its callers together; null — none (one person's server). */
  sitePart?: ElysiumShare | null;
}>;

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const READS = ['radar', 'board', 'balance', 'sell'] as const;
/** An amount of a token's units: up to 78 digits, no sign. */
const UNITS = /^\d{1,78}$/;
type HubRead = (typeof READS)[number];

const json = (body: unknown, status = 200, headers: Readonly<Record<string, string>> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', ...headers } });

const no = (code: 'off' | 'spent' | 'source', retryInSec: number) => json({ ok: false, code, retryInSec });

export async function serveHub(request: Request, deps: HubServeDeps): Promise<Response> {
  if (!deps.on) return new Response('Not Found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
  if (request.method !== 'GET' && request.method !== 'HEAD') return json({ error: 'Read only: GET.' }, 405, { Allow: 'GET, HEAD' });
  const url = new URL(request.url);
  const read = url.searchParams.get('read') as HubRead | null;
  if (!read || !READS.includes(read)) return json({ error: 'Ask for read=radar, board, balance or sell.' }, 400);
  const address = url.searchParams.get('address') ?? '';
  if (read === 'balance' && !ADDRESS.test(address)) return json({ error: 'A balance needs an address: 0x and 40 hex characters.' }, 400);
  const token = url.searchParams.get('token') ?? '';
  const amount = url.searchParams.get('amount') ?? '0';
  if (read === 'sell' && (!ADDRESS.test(token) || !UNITS.test(amount))) return json({ error: 'A sale check needs a token (0x and 40 hex characters) and an amount in its units.' }, 400);
  if (!deps.elysium) return no('off', 300);
  const caller = deps.callerOf(request);
  const taken = await deps.limit(caller).catch(() => ({ ok: true, waitMs: 0 }));
  if (!taken.ok) return no('spent', Math.max(1, Math.ceil(taken.waitMs / 1000)));
  const part = deps.sitePart ? partOf(deps.sitePart) : null;
  const forEveryone = { ...deps.elysium, sources: deps.elysium.sources.as(null, part) };
  const asCaller = () => ({ ...deps.elysium!, sources: deps.elysium!.sources.as(reserveOf(deps.shareOf(caller)), part) });
  try {
    let answer: HubAnswer<unknown> | Awaited<ReturnType<typeof hubSellCheck>>;
    if (read === 'radar') answer = await hubRadar(forEveryone);
    else if (read === 'board') answer = await hubBoard(forEveryone);
    else if (read === 'sell') answer = await hubSellCheck(asCaller(), token, BigInt(amount));
    else answer = await hubBalance(asCaller(), address);
    /* The radar and the board are the same for everyone a few seconds: a browser may keep them that long. */
    return json(answer, 200, answer.ok && (read === 'radar' || read === 'board') ? { 'Cache-Control': 'private, max-age=15' } : {});
  } catch (error) {
    if (error instanceof ElysiumShareSpentError || error instanceof ElysiumSpentError) return no('spent', Math.max(1, Math.ceil(error.retryInMs / 1000)));
    console.error(JSON.stringify({ route: 'api/elysium', read, failed: error instanceof Error ? error.message.slice(0, 200) : 'failed' }));
    return no('source', 60);
  }
}
