/**
 * Hyperliquid's public info API (`/info`) on one network, read within a budget of its weight — the one reader under every
 * read RXN serves to agents and developers: the MCP server (`apps/rxn-mcp`) and the public REST at rxn.gg/v1 (`lib/v1`).
 * Reading only: nothing here signs or sends, and no key is read. The MCP server adds its own `/exchange` on top for its
 * trading stage (`apps/rxn-mcp/src/hl.ts`).
 *
 * - **Weight.** Hyperliquid counts reads by weight: 1 200 a minute for one address of the internet (docs, «Rate limits»;
 *   `clearinghouseState`, `l2Book`, `allMids`, `orderStatus`, `spotClearinghouseState` weigh 2, `userRole` 60, most others
 *   20). The reader spends at most `budget` of it a rolling minute, so an agent in a loop never gets the person's own
 *   address throttled on rxn.gg; past it a read is refused with when to ask again — never queued blindly. A reserve above
 *   the budget is kept for protection (a close, a cancel, the Guard): the agent's own reads never starve a way out.
 * - **Shared reads.** The lists every read needs (markets, dexes, notes, spot, predicted funding) are kept a few seconds
 *   and a read in flight is shared; an account's reads are never kept — an agent always sees it as it is.
 * - **Three levels of weight.** The agent's own reads stop at the budget; the reads behind a way out's preview may spend
 *   half the reserve; the reads an action needs when it is executed, and the Guard's, all of it. So an agent asking for
 *   previews in a loop can never spend what closes a position it already previewed.
 * - **One budget for many machines** (`shared`): a server that runs as many instances at once — rxn.gg's functions —
 *   also takes each read's weight from a budget they all share (`lib/v1/budget.ts`), past which it is refused the same way.
 *
 * - **Written down**: each read — made, or kept — goes into the trail of the answer it serves, when one runs
 *   (`trail.ts`), for that answer's receipt.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { noteRead } from './trail.ts';

export type Network = 'mainnet' | 'testnet';

export const API: Readonly<Record<Network, string>> = { mainnet: 'https://api.hyperliquid.xyz', testnet: 'https://api.hyperliquid-testnet.xyz' };
/** Hyperliquid's own app on each network: an account's page, the API wallets page. */
export const APP: Readonly<Record<Network, string>> = { mainnet: 'https://app.hyperliquid.xyz', testnet: 'https://app.hyperliquid-testnet.xyz' };

const CANDLE_MS: Readonly<Record<string, number>> = { '1m': 60_000, '3m': 180_000, '5m': 300_000, '15m': 900_000, '30m': 1_800_000, '1h': 3_600_000, '2h': 7_200_000, '4h': 14_400_000, '8h': 28_800_000, '12h': 43_200_000, '1d': 86_400_000, '3d': 259_200_000, '1w': 604_800_000, '1M': 2_592_000_000 };

/** Hyperliquid's weight of a read (docs, «Rate limits and user limits», 01.11): candles by what is asked, so the budget stops them before they go. */
export function weightOf(body: unknown): number {
  const type = (body as { type?: unknown } | null)?.type;
  if (type === 'candleSnapshot') {
    const req = (body as { req?: { interval?: unknown; startTime?: unknown; endTime?: unknown } }).req;
    const span = Number(req?.endTime) - Number(req?.startTime);
    const each = CANDLE_MS[String(req?.interval)];
    return 20 + (each && span > 0 ? Math.floor(Math.min(span / each, 5_000) / 60) : 0);
  }
  if (type === 'l2Book' || type === 'allMids' || type === 'clearinghouseState' || type === 'orderStatus' || type === 'spotClearinghouseState' || type === 'exchangeStatus') return 2;
  if (type === 'userRole') return 60;
  return 20;
}

/** The reads whose weight grows with their answer, known only after it: rows for one more of weight. */
const LIST_ROWS: Readonly<Record<string, number>> = { recentTrades: 20, historicalOrders: 20, userFills: 20, userFillsByTime: 20, fundingHistory: 20, userFunding: 20, twapHistory: 20 };

/** What a long list's answer weighs on top of its read (docs, «Rate limits»): one more for each 20 rows; 0 for any other read. */
export function rowsWeightOf(body: unknown, answer: unknown): number {
  const per = LIST_ROWS[String((body as { type?: unknown } | null)?.type)];
  const rows = Array.isArray(answer) ? answer.length : 0;
  return per && rows >= per ? Math.floor(rows / per) : 0;
}

/**
 * How long a shared list is kept, by its read; 0 — never (an account, an order, a book). The list of dexes and the
 * markets' notes go into every answer about a market (its dex, its fee share, its name), so they are kept a minute, as the
 * market lists are: an answer never stands on a list older than its receipt allows (`receipt.ts`, two minutes).
 */
const KEEP_MS: Readonly<Record<string, number>> = {
  perpDexs: 60_000,
  perpConciseAnnotations: 60_000,
  spotMeta: 600_000,
  metaAndAssetCtxs: 3_000,
  spotMetaAndAssetCtxs: 10_000,
  predictedFundings: 30_000,
  meta: 60_000,
};

/** The reader's share of Hyperliquid's weight for this minute is spent. */
export class WeightSpentError extends Error {
  readonly code = 'WEIGHT_SPENT';
  readonly retryInMs: number;
  constructor(retryInMs: number) {
    super(`Hyperliquid's request budget for this minute is spent — ask again in ${Math.ceil(retryInMs / 1000)} s.`);
    this.retryInMs = retryInMs;
  }
}

export type Fetch = typeof fetch;

/** How far past the budget a read may go: not at all, half the reserve (a way out's preview), the whole reserve (an action, the Guard). */
export type Protective = boolean | 'preview';

/**
 * A budget of weight several instances of one server share (`lib/v1/budget.ts`): `take` counts a read's weight in it or
 * throws `WeightSpentError`; `after` — weight already spent (a long list's rows): counted, never refused.
 */
export type SharedWeight = Readonly<{ take(weight: number, after?: boolean): Promise<void> }>;

export type HlOptions = Readonly<{
  network: Network;
  fetch?: Fetch;
  /** Weight this reader may spend a rolling minute: 600 — half of Hyperliquid's 1 200, the rest left to the person's own pages. */
  budget?: number;
  /** Weight above the budget kept for protection — a close, a cancel, the Guard — never above Hyperliquid's 1 200. */
  reserve?: number;
  timeoutMs?: number;
  now?: () => number;
  /** A budget shared with the server's other instances, taken after this reader's own. None — this reader alone. */
  shared?: SharedWeight | null;
  /** False — keep nothing, share no read in flight: every question goes to Hyperliquid now (a receipt's check). */
  keep?: boolean;
}>;

export type HlReader = Readonly<{
  network: Network;
  api: string;
  /** A read; `protective` — one a way out or the Guard needs: it may spend the reserve. */
  info(body: unknown, signal?: AbortSignal, protective?: Protective): Promise<unknown>;
  /** What a dex's list last answered, whatever its age: a way out on a dex silent now still knows the market's name and id. */
  last(body: unknown): unknown;
  /** Weight spent in the last minute — for a test and the server's own note. */
  spent(): number;
}>;

const MINUTE = 60_000;

export function createHlReader(options: HlOptions): HlReader {
  const api = API[options.network];
  const fetchImpl = options.fetch ?? fetch;
  const budget = options.budget ?? 600;
  const ceiling = Math.max(budget, Math.min(1_200, budget + (options.reserve ?? 300)));
  const timeoutMs = options.timeoutMs ?? 10_000;
  const now = options.now ?? Date.now;
  const shared = options.shared ?? null;
  const spentAt: { at: number; weight: number }[] = [];
  const kept = new Map<string, { at: number; value: Promise<unknown> }>();
  const lastLists = new Map<string, unknown>();

  const spent = () => {
    const from = now() - MINUTE;
    while (spentAt.length > 0 && spentAt[0]!.at <= from) spentAt.shift();
    return spentAt.reduce((sum, s) => sum + s.weight, 0);
  };
  const spend = (weight: number, protective: Protective): { at: number; weight: number } => {
    const limit = protective === true ? ceiling : protective === 'preview' ? budget + Math.floor((ceiling - budget) / 2) : budget;
    const used = spent();
    if (used + weight > limit) {
      /* When enough of the oldest reads leave the minute to make room. */
      let freed = used;
      let at = now();
      for (const s of spentAt) {
        freed -= s.weight;
        at = s.at + MINUTE;
        if (freed + weight <= limit) break;
      }
      throw new WeightSpentError(Math.max(1_000, at - now()));
    }
    const entry = { at: now(), weight };
    spentAt.push(entry);
    return entry;
  };

  async function read(body: unknown, signal: AbortSignal | undefined, protective: Protective): Promise<unknown> {
    const weight = weightOf(body);
    const entry = spend(weight, protective);
    if (shared) {
      try {
        await shared.take(weight);
      } catch (error) {
        /* Refused by the shared budget: nothing was read, so nothing is counted here either. */
        const at = spentAt.indexOf(entry);
        if (at >= 0) spentAt.splice(at, 1);
        throw error;
      }
    }
    let response: Response;
    try {
      response = await fetchImpl(`${api}/info`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        signal: signal ?? AbortSignal.timeout(timeoutMs),
      });
    } catch {
      throw new Error('Hyperliquid did not answer — check the connection and try again');
    }
    if (!response.ok) throw new Error(`Hyperliquid answered ${response.status} — try again`);
    const answer: unknown = await response.json();
    /* The long lists weigh by what they carry (docs, «Rate limits»): one more for each 20 rows. */
    const rows = rowsWeightOf(body, answer);
    if (rows > 0) {
      spentAt.push({ at: now(), weight: rows });
      if (shared) await shared.take(rows, true);
    }
    if (answer !== null && (body as { type?: unknown } | null)?.type === 'metaAndAssetCtxs') lastLists.set(JSON.stringify(body), answer);
    return answer;
  }

  return {
    network: options.network,
    api,
    spent,
    last: (body) => lastLists.get(JSON.stringify(body)),
    info(body, signal, protective = false) {
      const type = (body as { type?: unknown } | null)?.type;
      const keep = options.keep !== false && typeof type === 'string' ? (KEEP_MS[type] ?? 0) : 0;
      if (keep === 0) {
        const value = read(body, signal, protective);
        noteRead(body, now(), false, value);
        return value;
      }
      const key = JSON.stringify(body);
      const hit = kept.get(key);
      if (hit && now() - hit.at < keep) {
        noteRead(body, hit.at, true, hit.value);
        return hit.value;
      }
      const value = read(body, signal, protective);
      noteRead(body, now(), false, value);
      kept.set(key, { at: now(), value });
      /* A failed read is not kept: the next asks again. */
      value.catch(() => {
        if (kept.get(key)?.value === value) kept.delete(key);
      });
      return value;
    },
  };
}
