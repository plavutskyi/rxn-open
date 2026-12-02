import { DEFAULT_FLOORS, HOUR_MS } from '../../engine/movers.ts';
import { parseDexAnswer, parseDexes } from '../market/hyperliquid.ts';
import { DAY_HOLD_MS, HOURS_WEIGHT, hoursBody, hoursUntil, LIST_WEIGHT, type Take } from './day.ts';
import { levelsOfHours } from './hours-pick.ts';
import { LEVELS_GRACE_MS, packLevels } from './levels-json.ts';

/**
 * The job that keeps the levels of the screener's «Near a level» on RXN's server (`RXN_LEVELS_SERVER`): every
 * minute (Vercel Cron, `/api/cron/levels`) it reads a few markets' hours — the chart's own read of its hourly frame,
 * `hoursBody` — counts their levels with the engine as of that read (`levelsOfHours`), and keeps them in the store, so
 * the screener takes every market's levels in one answer (`levels-json.ts`) instead of reading each one itself.
 *
 * - **Which markets.** Every market the venue lists — its own perps and each HIP-3 dex's — with a day over the
 *   screener's first floor (`LEVELS_FLOOR`, $1M): the markets the pick holds as a visitor first opens it, on any venue a
 *   tile may stand for. A pick with a lower floor reads the rest itself.
 * - **Once an hour each, the busiest first.** A market is read again once the hour it was read in has closed
 *   (`hoursUntil`) — its levels stand on closed candles only, so a read anywhere in the hour counts the same candles.
 *   The busiest go first, so the first page of the pick is the first to have this hour's levels; the rest follow
 *   minute by minute. Of the markets due, those read longest ago go first: a job short of room in an hour goes round
 *   every market rather than reading the busiest again and leaving the rest.
 * - **Within the hours' share.** Its weight comes out of the server's one budget under the ceiling the hours of Near a
 *   level always had (`HOURS_SHARE`, taken as `take`): whatever it reads, the days of the screener's tiles on screen
 *   keep `DAY_ROOM` a minute past it. And it spreads: a run reads the markets due over the minutes left in the hour
 *   (`readsThisRun` — about three a minute for some 140 markets), never more than four (`RUN_WEIGHT`), so it holds as
 *   little of each minute as it can. Its weight goes at once; refused, one read fewer, down to one, then it waits for
 *   the next minute. After the venue's 429 it reads nothing for a minute.
 * - **The venue's lists**, which say what is listed and how busy it is (`perpDexs`, each dex's `metaAndAssetCtxs`), are
 *   read again once an hour when no market is due, and before anything else once they are three hours old.
 * - **What it keeps** — its own state (what it read when, the lists) and each market's levels as of its read. A market
 *   that left the lists is let go once its levels no longer stand (`LEVELS_GRACE_MS`). Everything lives
 *   `STATE_KEEP_MS` past the last run: a job turned off leaves nothing behind.
 *
 * Pure but for what it is given (`fetch`, `take`, `store`, the clock). Relative imports only: `node --test` imports this
 * module directly.
 */

/** The day's volume a market needs to be kept: the screener's first floor. */
export const LEVELS_FLOOR = DEFAULT_FLOORS.volume;

/** The most weight one run takes: four markets' hours, within the hours' share of the server's minute. */
export const RUN_WEIGHT = 4 * HOURS_WEIGHT;

/** The minutes of each hour the job spreads its markets over: it means to be done this long before the hour closes. */
export const SPREAD_MARGIN_MIN = 10;

/**
 * How many markets a run reads: the ones due spread evenly over the minutes left in the hour (less `SPREAD_MARGIN_MIN`),
 * at least one, at most four — so the job takes as little of each minute as reading the whole pick in the hour needs.
 */
export function readsThisRun(due: number, now: number): number {
  if (due <= 0) return 0;
  const minutes = Math.max(1, Math.floor((hoursUntil(now) - now) / 60_000) - SPREAD_MARGIN_MIN);
  return Math.min(due, RUN_WEIGHT / HOURS_WEIGHT, Math.max(1, Math.ceil(due / minutes)));
}

/** A list read longer ago than this is read again once no market is due. */
export const LIST_EVERY_MS = HOUR_MS;

/** A list read longer ago than this (or never) is read before any market. */
export const LIST_STALE_MS = 3 * HOUR_MS;

/** After a read that failed, how long before it is tried again, ms. */
export const FAILED_AGAIN_MS = 10 * 60_000;

/** How long the store keeps what the job wrote past its last run, ms. */
export const STATE_KEEP_MS = 3 * HOUR_MS;

/** No read of the venue waits longer than this, ms. */
export const READ_TIMEOUT_MS = 4_000;

type List = Readonly<{ at: number; markets: readonly (readonly [string, number])[]; failedAt?: number }>;

export type CollectState = Readonly<{
  /** The venue's dexes — `''` its own perps — and when they were read; null — not yet: its own perps alone. */
  dexes: Readonly<{ at: number; names: readonly string[]; failedAt?: number }> | null;
  /** Each dex's markets over the floor, the busiest first, and when read; `failedAt` — its last read failed. */
  lists: Readonly<Record<string, List>>;
  /** When each market's hours were read into the store. */
  read: Readonly<Record<string, number>>;
  /** When each market's last read failed. */
  failed: Readonly<Record<string, number>>;
  /** Nothing is asked of the venue before then: its 429. */
  heldUntil: number;
  /** When the store's levels were last given their life again. */
  keptAt: number;
}>;

export const EMPTY_STATE: CollectState = { dexes: null, lists: {}, read: {}, failed: {}, heldUntil: 0, keptAt: 0 };

/** The store the job keeps — the project's Redis (`levels-serve.ts`), or memory in a test. */
export type LevelsStore = Readonly<{
  /** The job's state; null — none yet, or past its life. */
  state(): Promise<CollectState | null>;
  /** After a run: the state, the markets read (each as the store holds it), the ones let go, and whether to give the levels their life again. */
  save(state: CollectState, levels: ReadonlyMap<string, string>, drop: readonly string[], keep: boolean): Promise<void>;
  /** Every market the store holds, as it holds it. */
  entries(): Promise<[string, string][]>;
}>;

export type Job = Readonly<{ kind: 'dexes' }> | Readonly<{ kind: 'list'; dex: string }> | Readonly<{ kind: 'hours'; coin: string }>;

export const jobWeight = (job: Job): number => (job.kind === 'hours' ? HOURS_WEIGHT : LIST_WEIGHT);

const jobKey = (job: Job): string => (job.kind === 'hours' ? `hours:${job.coin}` : job.kind === 'list' ? `list:${job.dex}` : 'dexes');

/** Every market kept, once — at its busiest listing — the busiest first. */
export function marketsOf(state: CollectState): string[] {
  const volume = new Map<string, number>();
  for (const list of Object.values(state.lists)) for (const [coin, usd] of list.markets) if (usd >= LEVELS_FLOOR && usd > (volume.get(coin) ?? -1)) volume.set(coin, usd);
  return [...volume].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([coin]) => coin);
}

/** Whether a market's hours are due: never read, or read before the last hour closed — and not failed a moment ago. */
export const isDue = (state: CollectState, coin: string, now: number): boolean => {
  const at = state.read[coin];
  return (at === undefined || now >= hoursUntil(at)) && now - (state.failed[coin] ?? Number.NEGATIVE_INFINITY) >= FAILED_AGAIN_MS;
};

/**
 * What one run reads, in order, within `RUN_WEIGHT`: the lists three hours old or never read; then the markets due —
 * never read first, then the longest read, the busiest first within an hour — as many as spread the rest over the hour
 * (`readsThisRun`); with none due, the lists an hour old. Nothing during the venue's 429.
 */
export function planRun(state: CollectState, now: number): Job[] {
  if (now < state.heldUntil) return [];
  const jobs: Job[] = [];
  const keys = new Set<string>();
  let weight = 0;
  const add = (job: Job): boolean => {
    if (keys.has(jobKey(job))) return true;
    if (weight + jobWeight(job) > RUN_WEIGHT) return false;
    jobs.push(job);
    keys.add(jobKey(job));
    weight += jobWeight(job);
    return true;
  };
  const failedLately = (failedAt: number | undefined) => now - (failedAt ?? Number.NEGATIVE_INFINITY) < FAILED_AGAIN_MS;
  const dexesAge = state.dexes ? now - state.dexes.at : Number.POSITIVE_INFINITY;
  const dexesOk = !failedLately(state.dexes?.failedAt);
  const dexes = state.dexes?.names ?? [''];
  const listAge = (dex: string) => (state.lists[dex] ? now - state.lists[dex]!.at : Number.POSITIVE_INFINITY);
  const listOk = (dex: string) => !failedLately(state.lists[dex]?.failedAt);
  const lists = (age: number) => {
    if (dexesAge >= age && dexesOk) add({ kind: 'dexes' });
    for (const dex of dexes) if (listAge(dex) >= age && listOk(dex)) add({ kind: 'list', dex });
  };
  // Without the lists no market is known: three hours old, they go first.
  lists(LIST_STALE_MS);
  // Never read first, then the longest read — by the hour: within an hour, the busiest first. A job that cannot read every
  // market in an hour goes round them all, never leaving the least busy behind for good.
  const hourOf = (coin: string) => (state.read[coin] === undefined ? 0 : hoursUntil(state.read[coin]!));
  const due = marketsOf(state)
    .filter((coin) => isDue(state, coin, now))
    .sort((a, b) => hourOf(a) - hourOf(b));
  for (const coin of due.slice(0, readsThisRun(due.length, now))) if (!add({ kind: 'hours', coin })) break;
  if (due.length === 0) lists(LIST_EVERY_MS);
  return jobs;
}

export type CollectDeps = Readonly<{
  /** Hyperliquid's `/info` on the build's network. */
  infoUrl: string;
  fetch?: typeof fetch;
  now: () => number;
  /** The budget of the run: the hours' share of the server's one budget (`day-serve.ts` `screenerTakes().takeHours`). */
  take: Take;
  store: LevelsStore;
  timeoutMs?: number;
}>;

export type CollectRun = Readonly<{
  /** Whether it read anything: false — nothing due, or no room in the minute (`busyMs`). */
  ran: boolean;
  /** The markets whose levels it kept, and the lists it read. */
  read: readonly string[];
  lists: number;
  /** Reads that failed this run. */
  failed: number;
  /** The markets kept, and of them the ones still due after this run. */
  markets: number;
  due: number;
  /** No room in the minute: when there may be. */
  busyMs?: number;
}>;

const retryOf = (error: unknown): number => {
  const ms = (error as { retryInMs?: unknown } | null)?.retryInMs;
  return typeof ms === 'number' && Number.isFinite(ms) ? Math.max(1_000, ms) : 5_000;
};

const bodyOf = (job: Job, at: number): unknown => (job.kind === 'hours' ? hoursBody(job.coin, at) : job.kind === 'list' ? (job.dex ? { type: 'metaAndAssetCtxs', dex: job.dex } : { type: 'metaAndAssetCtxs' }) : { type: 'perpDexs' });

/** A dex's markets over the floor, the busiest first; null — no such answer. */
function listOf(raw: unknown): (readonly [string, number])[] | null {
  const snap = parseDexAnswer(raw);
  if (!snap) return null;
  return snap.assets
    .map((a) => [a.coin, snap.ctx[a.coin]?.dayNtlVlm ?? 0] as const)
    .filter(([, usd]) => usd >= LEVELS_FLOOR)
    .sort((a, b) => b[1] - a[1]);
}

/** One run of the job: what is due, within the budget, read and kept. */
export async function runCollect(deps: CollectDeps): Promise<CollectRun> {
  const net = deps.fetch ?? ((input: RequestInfo | URL, init?: RequestInit) => fetch(input, init));
  const timeoutMs = deps.timeoutMs ?? READ_TIMEOUT_MS;
  const start = deps.now();
  const state = (await deps.store.state()) ?? EMPTY_STATE;
  const planned = planRun(state, start);
  const left = (s: CollectState, now: number) => {
    const markets = marketsOf(s);
    return { markets: markets.length, due: markets.filter((coin) => isDue(s, coin, now)).length };
  };
  if (!planned.length) return { ran: false, read: [], lists: 0, failed: 0, ...left(state, start) };
  // The run's weight at once; refused, one read fewer, down to the first alone; refused again — the next minute.
  let jobs: readonly Job[] = [];
  let refused: unknown = null;
  for (let n = planned.length; n >= 1 && !jobs.length; n -= 1) {
    try {
      await deps.take(planned.slice(0, n).reduce((sum, job) => sum + jobWeight(job), 0));
      jobs = planned.slice(0, n);
    } catch (error) {
      refused = error;
    }
  }
  if (!jobs.length) return { ran: false, read: [], lists: 0, failed: 0, ...left(state, start), busyMs: retryOf(refused) };

  let held = false;
  /** One ask of the venue: its answer parsed, or null — failed; `LIMITED` — its 429 (then nothing more this minute). */
  const LIMITED = Symbol('429');
  const ask = async (job: Job, at: number): Promise<unknown> => {
    try {
      const res = await net(deps.infoUrl, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(bodyOf(job, at)), cache: 'no-store', signal: AbortSignal.timeout(timeoutMs) });
      if (res.status === 429) {
        held = true;
        return LIMITED;
      }
      const text = await res.text();
      return res.ok ? (JSON.parse(text) as unknown) : null;
    } catch {
      return null;
    }
  };
  const asked = await Promise.all(
    jobs.map(async (job) => {
      const at = deps.now();
      return { job, at, raw: await ask(job, at) };
    }),
  );
  // A read the venue's 429 turned away is no failure: the hold covers it, and it is due as before.
  const answers = asked.filter((a) => a.raw !== LIMITED);

  const now = deps.now();
  let dexes = state.dexes;
  const lists: Record<string, List> = { ...state.lists };
  const read: Record<string, number> = { ...state.read };
  const failed: Record<string, number> = { ...state.failed };
  const levels = new Map<string, string>();
  let failures = 0;
  let listsRead = 0;
  let dexesRead = false;
  for (const { job, at, raw } of answers) {
    if (job.kind === 'dexes') {
      const got = parseDexes(raw);
      if (got) {
        dexes = { at, names: ['', ...got.map((d) => d.name)] };
        dexesRead = true;
      } else {
        failures += 1;
        dexes = dexes ? { ...dexes, failedAt: now } : { at: 0, names: [''], failedAt: now };
      }
      listsRead += got ? 1 : 0;
      continue;
    }
    if (job.kind === 'list') {
      const got = listOf(raw);
      if (got) lists[job.dex] = { at, markets: got };
      else {
        failures += 1;
        lists[job.dex] = { ...(lists[job.dex] ?? { at: 0, markets: [] }), failedAt: now };
      }
      listsRead += got ? 1 : 0;
      continue;
    }
    // A market's hours: the venue's candles, its levels as of the read.
    if (Array.isArray(raw)) {
      levels.set(job.coin, packLevels(levelsOfHours(raw, at), at));
      read[job.coin] = at;
      delete failed[job.coin];
    } else {
      failures += 1;
      failed[job.coin] = now;
    }
  }
  // A dex the venue no longer lists takes its markets with it.
  if (dexes && dexesRead) {
    const named = new Set(dexes.names);
    for (const dex of Object.keys(lists)) if (!named.has(dex)) delete lists[dex];
  }
  const next: CollectState = { dexes, lists, read, failed, heldUntil: held ? now + DAY_HOLD_MS : state.heldUntil, keptAt: state.keptAt };
  // A market that left the lists is let go once its levels no longer stand; a failure is forgotten once it may be tried again.
  const kept = new Set(marketsOf(next));
  const drop = Object.keys(read).filter((coin) => !kept.has(coin) && now >= hoursUntil(read[coin]!) + LEVELS_GRACE_MS);
  for (const coin of drop) delete read[coin];
  for (const coin of Object.keys(failed)) if (now - failed[coin]! >= FAILED_AGAIN_MS) delete failed[coin];
  const keep = now - state.keptAt >= HOUR_MS;
  const saved: CollectState = { ...next, keptAt: keep ? now : state.keptAt };
  await deps.store.save(saved, levels, drop, keep);
  return { ran: true, read: [...levels.keys()], lists: listsRead, failed: failures, ...left(saved, now) };
}
