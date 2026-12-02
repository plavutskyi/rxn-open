/**
 * A trader's cashback counted now: from where the last count stopped up to the settled line
 * (`engine/cashback.ts` `settledBefore`), from Hyperliquid's public reads only —
 *
 * 1. `approvedBuilders` — whether RXN is the only builder the trader approved: then every builder fee is RXN's;
 * 2. `userFillsByTime` — the trader's own fills, oldest first, a page of at most 2,000 at a time;
 * 3. RXN's builder file of each day with a fill to prove (only when RXN is not the only builder): kept once read, a final
 *    day's file never changes.
 *
 * The count is kept (`store.keepTally`) and read again at most once a `RECOUNT_MS` per trader; one count of a trader at a
 * time (`store.lock`). A read that fails leaves the kept count as it was: nothing is counted on a hole.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { cashFillOf, emptyTally, fillKey, pausedAt, settledBefore, tallyOn, type CashFill, type Tally } from '../../engine/cashback.ts';
import { isPerpCoin } from '../../engine/cup-pool.ts';
import { lz4Decode } from '../vendor/rxn-report/src/lz4.ts';
import type { CashbackStore } from './store.ts';

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

/** A trader's count is read again at most this often. */
export const RECOUNT_MS = 10 * 60_000;
/** Hyperliquid's page of fills. */
export const FILLS_PAGE = 2_000;
/** Pages one count reads at most; the rest is read on the next. */
const PAGES_MAX = 5;
const LOCK_MS = 25_000;

export type CountDeps = Readonly<{
  store: CashbackStore;
  infoUrl: string;
  /** `https://stats-data.hyperliquid.xyz/Mainnet/builder_fills` */
  filesUrl: string;
  builder: string;
  /** The first moment counted. */
  from: number;
  now: number;
  fetch?: Fetch;
  /** Count even inside `RECOUNT_MS` — a claim counts first. */
  fresh?: boolean;
  /** Hyperliquid's page of fills — a test's smaller one. */
  page?: number;
  /**
   * The trader's time in the RXN Cup, read from its join (`lib/cup-pool/pause.ts` `cupTimeOf`): `[from, to)` — its perp
   * fills then are the cup's, and earn no cashback; its spot fills earn cashback as ever. None — never in the cup.
   */
  paused?: (user: string) => Promise<ReadonlyArray<readonly [number, number]>>;
}>;

const post = async (deps: CountDeps, body: unknown): Promise<unknown> => {
  const response = await (deps.fetch ?? fetch)(deps.infoUrl, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(8_000), cache: 'no-store' });
  if (!response.ok) throw new Error(`hyperliquid info ${response.status}`);
  return response.json();
};

/** `YYYYMMDD` of a moment, UTC. */
export const fileDayOf = (ms: number): string => new Date(ms).toISOString().slice(0, 10).replace(/-/g, '');

/** The keys of a builder file's fills (`fillKey`): its columns by name; a row that cannot be read is left out. */
export function fileKeysOf(text: string): string[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const header = (lines[0] ?? '').split(',').map((h) => h.trim().toLowerCase());
  const col = (name: string) => header.indexOf(name);
  const [time, user, coin, side, px, sz] = ['time', 'user', 'coin', 'side', 'px', 'sz'].map(col);
  if ([time, user, coin, side, px, sz].some((i) => i < 0)) throw new Error(`builder file: columns missing (${header.join(',')})`);
  const out: string[] = [];
  for (const line of lines.slice(1)) {
    const c = line.split(',');
    const at = Date.parse(c[time] ?? '');
    if (!Number.isFinite(at) || !/^0x[0-9a-fA-F]{40}$/.test(c[user] ?? '')) continue;
    out.push(fillKey(c[user], c[coin], c[side], at, c[px], c[sz]));
  }
  return out;
}

/** A day of RXN's builder file as keys: kept once read; a day Hyperliquid has no file of (403/404) has no fills to prove. */
async function dayKeys(deps: CountDeps, day: string): Promise<string[]> {
  const kept = await deps.store.file(day);
  if (kept) return kept;
  const response = await (deps.fetch ?? fetch)(`${deps.filesUrl}/${deps.builder}/${day}.csv.lz4`, { signal: AbortSignal.timeout(15_000), cache: 'no-store' });
  if (response.status === 403 || response.status === 404) return [];
  if (!response.ok) throw new Error(`builder file ${day}: ${response.status}`);
  const keys = fileKeysOf(new TextDecoder().decode(lz4Decode(new Uint8Array(await response.arrayBuffer()))));
  await deps.store.keepFile(day, keys);
  return keys;
}

/** Whether RXN is the only builder the trader approved. */
export async function onlyRxnOf(deps: CountDeps, user: string): Promise<boolean> {
  const answer = await post(deps, { type: 'approvedBuilders', user });
  if (!Array.isArray(answer)) throw new Error('approvedBuilders: not a list');
  const builders = answer.filter((b): b is string => typeof b === 'string').map((b) => b.toLowerCase());
  return builders.length === 1 && builders[0] === deps.builder.toLowerCase();
}

/** The trader's count now: the kept one, read on from where it stopped when it is due. */
export async function countNow(user: string, deps: CountDeps): Promise<Tally> {
  const me = user.toLowerCase();
  const kept = await deps.store.tally(me);
  const until = settledBefore(deps.now);
  const start = kept?.tally ?? emptyTally(me, deps.from);
  if (start.through >= until - 1) return start;
  if (kept && !deps.fresh && deps.now - kept.readAt >= 0 && deps.now - kept.readAt < RECOUNT_MS) return start;
  const token = await deps.store.lock(me, LOCK_MS);
  if (!token) return start;
  try {
    const only = await onlyRxnOf(deps, me);
    const pauses = deps.paused ? await deps.paused(me) : [];
    let tally = (await deps.store.tally(me))?.tally ?? start;
    for (let page = 0; page < PAGES_MAX && tally.through < until - 1; page += 1) {
      const raw = await post(deps, { type: 'userFillsByTime', user: me, startTime: Math.max(tally.through, deps.from), endTime: until - 1, aggregateByTime: false });
      if (!Array.isArray(raw)) throw new Error('userFillsByTime: not a list');
      const parsed = raw.map(cashFillOf);
      if (parsed.some((f) => f === null)) throw new Error('userFillsByTime: a fill not read');
      const fills = (parsed as CashFill[]).filter((f) => f.at >= deps.from);
      const full = raw.length >= (deps.page ?? FILLS_PAGE);
      // Days of fills a file must prove: none when RXN is the only builder.
      const days = only ? [] : [...new Set(fills.filter((f) => f.builderFeeMicro > 0).map((f) => fileDayOf(f.at)))];
      const keys = new Set<string>();
      for (const day of days) for (const k of await dayKeys(deps, day)) keys.add(k);
      const before = tally.through;
      const last = fills.reduce((n, f) => Math.max(n, f.at), before);
      // A full page may end inside a millisecond: read on from it, the fills already counted kept apart (`edge`). A full
      // page all inside the millisecond already reached — more fills in one millisecond than a page holds, which
      // Hyperliquid cannot page through — steps past it: never stuck on it for good.
      // A perp fill of the trader's time in the RXN Cup earns no cashback: the cup's pool takes its share instead.
      const earning = pauses.length ? fills.filter((f) => !(isPerpCoin(f.coin) && pausedAt(pauses, f.at))) : fills;
      tally = tallyOn(tally, earning, full ? Math.min(until, last === before ? last + 2 : last + 1) : until, keys, only);
      if (!full) break;
    }
    await deps.store.keepTally(tally, deps.now);
    return tally;
  } finally {
    await deps.store.unlock(me, token);
  }
}

