import { CANDLE_MS, CANDLE_SPAN_MS, HOUR_MS } from '../../engine/movers.ts';
import type { Bar } from '../chart/contract.ts';
import { parseCandles } from '../chart/hyperliquid.ts';
import { candleWeight } from './pace.ts';

/**
 * A market's day of 5-minute candles for the tiles on screen of the screener, read on RXN's server
 * (`/api/movers/day?c=BTC`) instead of from the visitor's browser. Hyperliquid counts its weight by the address that
 * reads: a read made here spends none of the visitor's own 1 200 a minute — what the terminal or the desk beside the
 * screener trades with — and the tiles on screen no longer wait in line behind that budget.
 *
 * - **Never across a candle.** An answer is kept — by the server instance and by the CDN — at most `DAY_KEEP_MS`, and never
 *   past the end of the 5-minute candle it was read in (`dayCacheOf`): the page's socket carries only the candle being
 *   built, so a read from before it began would leave the one before it unfinished for good.
 * - **Within the server's one budget.** The weight comes out of the budget every instance of RXN's server shares with
 *   the public REST, replays and push (`lib/v1/budget.ts`, injected as `take`), and only while all of them together have
 *   spent under `DAY_SHARE` in the minute: they always keep the rest. Past it, or after the venue's 429 (`DAY_HOLD_MS`
 *   of quiet), the answer is `busy` with when to ask again, and the page reads the market itself within its own pace.
 * - **Only markets the venue lists.** A name is checked against the venue's own lists (`meta`, `perpDexs`, a HIP-3 dex's
 *   `meta`), kept `LIST_KEEP_MS`, before any weight goes to its candles: an unknown name costs nothing past those lists.
 * - **A market's hours too, for Near a level** (`/api/movers/hours?c=BTC`, `read(coin, 'hours')`): the read the
 *   terminal's chart makes for its hourly levels (`lib/levels/read.ts` `candleBody`, written out here so the screener's
 *   page loads none of the levels' code; a test holds the two the same). Levels stand on closed candles only, so an
 *   answer is kept — by the instance and by the CDN — till the hour it was read in closes (`hoursCacheOf`): one read a
 *   market an hour serves every visitor.
 * - **The days first.** The hours take their weight from the same budget, but only while all reads together have spent
 *   under `HOURS_SHARE` (`HOURS_LOCAL` without the shared budget, `takeHours`): whatever the hours read, the days of the
 *   tiles on screen always find `DAY_ROOM` a minute past them. A refusal of the hours holds the hours alone; a refusal of
 *   the days — the budget fuller still — holds both. The venue's lists, which both need, are read within the days' share.
 *
 * Pure but for the `fetch`, `take` and `takeHours` it is given. Relative imports only: `node --test` imports this module directly.
 */

export const DAY_PATH = '/api/movers/day';

/** How long an answer may be kept at most, by the instance and by the CDN, ms. */
export const DAY_KEEP_MS = 10_000;

/** The server's weight a minute — of all its reads together — under which a screener read may still go. */
export const DAY_SHARE = 300;

/** Without the shared budget, what one instance may spend on screener candles a minute. */
export const DAY_LOCAL = 150;

/** What the hours of Near a level always leave the days of the tiles on screen, a minute: six reads of a day. */
export const DAY_ROOM = 150;

/** The server's weight a minute — of all its reads together — under which a read of hours may still go: `DAY_ROOM` under the days'. */
export const HOURS_SHARE = DAY_SHARE - DAY_ROOM;

/** Without the shared budget, the same for one instance: the hours under half of `DAY_LOCAL`, the days keeping the rest. */
export const HOURS_LOCAL = DAY_LOCAL / 2;

/** After the venue's own 429, how long an instance asks it nothing more for the screener, ms. */
export const DAY_HOLD_MS = 60_000;

/** How long the venue's lists of markets are kept to check a name, ms. */
export const LIST_KEEP_MS = 10 * 60_000;

/** One read's weight: a day of 5-minute candles. */
export const DAY_WEIGHT = candleWeight(CANDLE_SPAN_MS, CANDLE_MS);

/** The path of a market's hourly candles for Near a level. */
export const HOURS_PATH = '/api/movers/hours';

/** The hours the chart's own read of its hourly frame asks for (`lib/levels/read.ts` `candlesAsked('1h')`). */
export const HOURS_ASKED = 750;

/** How late the venue closes an hour's candle, as the chart counts it (`lib/levels/read.ts` `SHARED_READ.lagMs`). */
export const HOURS_LAG_MS = 15_000;

/** One read's weight: a market's hours as the chart reads them. */
export const HOURS_WEIGHT = candleWeight(HOURS_ASKED * HOUR_MS, HOUR_MS);

/** What is read of a market: its day of 5-minute candles, or its hours. */
export type CandleKind = 'day' | 'hours';

/** A list's weight (`meta`, `perpDexs`). */
export const LIST_WEIGHT = 20;

/** After a list could not be read, how long it is not asked again — every name then waits on it, ms. */
export const LIST_FAILED_MS = 10_000;

/** A perp as the venue names it: `BTC`, `kPEPE`, a HIP-3 market `xyz:TSLA`. */
const COIN = /^[A-Za-z0-9._-]{1,24}(?::[A-Za-z0-9._-]{1,24})?$/;

/** The market an address asks for; null for anything that is not a name — or that asks anything else besides, which the CDN would keep apart. */
export function dayCoinOf(params: URLSearchParams): string | null {
  if ([...params.keys()].some((k) => k !== 'c') || params.getAll('c').length !== 1) return null;
  const coin = params.get('c');
  return coin !== null && COIN.test(coin) ? coin : null;
}

/** The venue's read of a day of 5-minute candles up to `now`, as the page itself asks for it. */
export const dayBody = (coin: string, now: number) => ({ type: 'candleSnapshot', req: { coin, interval: '5m', startTime: now - CANDLE_SPAN_MS, endTime: now } });

/**
 * How long the CDN may keep an answer read at `at`, as of `now`: what is left of `DAY_KEEP_MS`, and never past the end of
 * the candle being built — `no-store` when under a second is left of either.
 */
export function dayCacheOf(at: number, now: number): string {
  const end = (Math.floor(at / CANDLE_MS) + 1) * CANDLE_MS;
  const s = Math.floor(Math.min(at + DAY_KEEP_MS - now, end - now) / 1_000);
  return s >= 1 ? `public, max-age=0, s-maxage=${s}` : 'no-store';
}

/** A market's hours read at `now`: the chart's own read of its hourly frame, from the start of the hour `HOURS_ASKED` back. */
export const hoursBody = (coin: string, now: number) => ({ type: 'candleSnapshot' as const, req: { coin, interval: '1h' as const, startTime: (Math.floor(now / HOUR_MS) - HOURS_ASKED) * HOUR_MS, endTime: now } });

/**
 * Until when hours read at `at` hold every closed hour: the end of the hour they were read in — counted, as the chart
 * counts it (`stillFresh`), a few seconds late, since the venue closes an hour's candle a moment after the hour.
 */
export const hoursUntil = (at: number): number => (Math.floor((at - HOURS_LAG_MS) / HOUR_MS) + 1) * HOUR_MS + HOURS_LAG_MS;

/** How long the CDN may keep hours read at `at`, as of `now`: till their hour closes (`hoursUntil`); `no-store` under a second. */
export function hoursCacheOf(at: number, now: number): string {
  const s = Math.floor((hoursUntil(at) - now) / 1_000);
  return s >= 1 ? `public, max-age=0, s-maxage=${s}` : 'no-store';
}

/** A read: when it was made, and the venue's answer as it wrote it. */
export type DayRead = Readonly<{ at: number; text: string }>;

export type DayAnswer =
  | Readonly<{ kind: 'read'; read: DayRead }>
  /** No room in the minute, or a pause after the venue's 429: ask again after this long. */
  | Readonly<{ kind: 'busy'; retryInMs: number }>
  /** The venue failed: the page reads straight from it a while. */
  | Readonly<{ kind: 'failed' }>
  /** The venue lists no such market. */
  | Readonly<{ kind: 'unknown' }>;

/** Takes a read's weight from the budget, or throws with `retryInMs` — as `lib/reads/hl.ts` `SharedWeight` does. */
export type Take = (weight: number) => Promise<void>;

/** One instance's own count of weight in a rolling minute, each take against the ceiling it is given: the days and the hours count in one. */
export function minuteLog(now: () => number = Date.now): (weight: number, limit: number) => Promise<void> {
  let log: [number, number][] = [];
  return async (weight, limit) => {
    const t = now();
    log = log.filter(([at]) => t - at < 60_000);
    let used = log.reduce((sum, [, w]) => sum + w, 0);
    if (used + weight > limit) {
      let retryInMs = 1_000;
      for (const [at, w] of log) {
        used -= w;
        if (used + weight <= limit) {
          retryInMs = Math.max(1_000, at + 60_000 - t);
          break;
        }
      }
      throw Object.assign(new Error('the screener budget is spent'), { retryInMs });
    }
    log.push([t, weight]);
  };
}

/** A budget of one instance's own: `limit` a rolling minute. */
export function minuteTake(limit: number, now: () => number = Date.now): Take {
  const take = minuteLog(now);
  return (weight) => take(weight, limit);
}

const retryOf = (error: unknown): number | null => {
  const ms = (error as { retryInMs?: unknown } | null)?.retryInMs;
  return typeof ms === 'number' && Number.isFinite(ms) ? Math.max(1_000, ms) : null;
};

export type DayDeps = Readonly<{
  /** Hyperliquid's `/info` on the build's network. */
  infoUrl: string;
  fetch?: typeof fetch;
  now?: () => number;
  /** The budget of the days and of the lists; absent — this instance's own, `DAY_LOCAL` a minute. */
  take?: Take;
  /** The budget of the hours, its ceiling under the days' (`HOURS_SHARE`); absent — this instance's own, `HOURS_LOCAL` a minute, counted with the days'. */
  takeHours?: Take;
  timeoutMs?: number;
}>;

export type DayReader = Readonly<{ read(coin: string, kind?: CandleKind): Promise<DayAnswer> }>;

class Busy extends Error {
  readonly retryInMs: number;
  constructor(retryInMs: number) {
    super('busy');
    this.retryInMs = retryInMs;
  }
}

export function createDayReader(deps: DayDeps): DayReader {
  const net = deps.fetch ?? ((input: RequestInfo | URL, init?: RequestInit) => fetch(input, init));
  const now = deps.now ?? Date.now;
  const local = minuteLog(now);
  const takes: Readonly<Record<CandleKind, Take>> = {
    day: deps.take ?? ((weight) => local(weight, DAY_LOCAL)),
    hours: deps.takeHours ?? ((weight) => local(weight, HOURS_LOCAL)),
  };
  const timeoutMs = deps.timeoutMs ?? 4_000;
  const kept = new Map<string, { until: number; read: Promise<DayAnswer> }>();
  type ListEntry = { at: number; names: Promise<ReadonlySet<string> | null>; failed: boolean };
  const lists = new Map<string, ListEntry>();
  /** Nothing is asked before then: the venue's 429. */
  let heldUntil = 0;
  /** Nothing of a kind is asked of the budget before then: its refusal, remembered, so a refusal costs nothing more. */
  const spentUntil: Record<CandleKind, number> = { day: 0, hours: 0 };

  /** One ask of the venue for a read of `kind`: its text, or null when it failed. Throws `Busy` with no room or after its 429. */
  async function ask(body: unknown, weight: number, kind: CandleKind): Promise<string | null> {
    const t = now();
    const until = Math.max(heldUntil, spentUntil[kind]);
    if (t < until) throw new Busy(until - t);
    try {
      await takes[kind](weight);
    } catch (error) {
      const retry = retryOf(error) ?? 5_000;
      // The days refused, the budget is past the hours' ceiling too; the hours refused, the days may still have room.
      spentUntil.hours = Math.max(spentUntil.hours, now() + retry);
      if (kind === 'day') spentUntil.day = Math.max(spentUntil.day, now() + retry);
      throw new Busy(retry);
    }
    try {
      const res = await net(deps.infoUrl, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store', signal: AbortSignal.timeout(timeoutMs) });
      if (res.status === 429) {
        heldUntil = now() + DAY_HOLD_MS;
        throw new Busy(DAY_HOLD_MS);
      }
      const text = await res.text();
      // A failing venue, or `null` (the testnet says it under load), is no answer.
      return res.ok && text.trim() !== 'null' ? text : null;
    } catch (error) {
      if (error instanceof Busy) throw error;
      return null;
    }
  }

  /** A list of the venue's markets (or of its dexes), kept; null — it could not be read. Throws `Busy`. */
  function names(key: string, body: unknown, pick: (raw: unknown) => string[]): Promise<ReadonlySet<string> | null> {
    const t = now();
    const had = lists.get(key);
    if (had && !had.failed && t - had.at < LIST_KEEP_MS) return had.names;
    if (had && had.failed && t - had.at < LIST_FAILED_MS) return had.names;
    // A list serves both kinds: read within the days' share, so a refusal of the hours never leaves a day without it.
    const going = ask(body, LIST_WEIGHT, 'day').then((text) => {
      if (text === null) return null;
      try {
        // An empty list is no list: every name would read as unknown.
        const got = new Set(pick(JSON.parse(text)));
        return got.size ? got : null;
      } catch {
        return null;
      }
    });
    const entry: ListEntry = { at: t, names: going, failed: false };
    lists.set(key, entry);
    // A list that could not be read is remembered a few seconds as such: the names behind it do not ask it again each.
    // No room (`Busy`) is not kept here — `heldUntil` remembers it.
    void going.then(
      (got) => {
        if (!got && lists.get(key) === entry) lists.set(key, { at: now(), names: Promise.resolve(null), failed: true });
      },
      () => {
        if (lists.get(key) === entry) lists.delete(key);
      },
    );
    return going;
  }

  const universe = (raw: unknown): string[] =>
    ((raw as { universe?: unknown } | null)?.universe as { name?: unknown }[] | undefined)?.flatMap((a) => (typeof a?.name === 'string' ? [a.name] : [])) ?? [];
  const dexNames = (raw: unknown): string[] => (Array.isArray(raw) ? raw.flatMap((d) => (typeof (d as { name?: unknown } | null)?.name === 'string' ? [(d as { name: string }).name] : [])) : []);

  /** Whether the venue lists the market; null — its lists could not be read. Throws `Busy`. */
  async function listed(coin: string): Promise<boolean | null> {
    const colon = coin.indexOf(':');
    if (colon < 0) return (await names('meta', { type: 'meta' }, universe))?.has(coin) ?? null;
    const dex = coin.slice(0, colon);
    const dexes = await names('perpDexs', { type: 'perpDexs' }, dexNames);
    if (!dexes) return null;
    if (!dexes.has(dex)) return false;
    return (await names(`meta:${dex}`, { type: 'meta', dex }, universe))?.has(coin) ?? null;
  }

  async function readNow(coin: string, kind: CandleKind): Promise<DayAnswer> {
    try {
      const known = await listed(coin);
      if (known === null) return { kind: 'failed' };
      if (!known) return { kind: 'unknown' };
      const at = now();
      const text = await ask(kind === 'hours' ? hoursBody(coin, at) : dayBody(coin, at), kind === 'hours' ? HOURS_WEIGHT : DAY_WEIGHT, kind);
      return text !== null && text.trimStart().startsWith('[') ? { kind: 'read', read: { at, text } } : { kind: 'failed' };
    } catch (error) {
      return { kind: 'busy', retryInMs: error instanceof Busy ? error.retryInMs : 5_000 };
    }
  }

  function read(coin: string, kind: CandleKind = 'day'): Promise<DayAnswer> {
    const t = now();
    // One read for every visitor of the moment — within its candle and `DAY_KEEP_MS`; the hours within their hour.
    const key = kind === 'hours' ? `hours ${coin} ${hoursUntil(t)}` : `${coin} ${Math.floor(t / CANDLE_MS)}`;
    const had = kept.get(key);
    if (had && t < had.until) return had.read;
    for (const [k, v] of kept) if (t >= v.until) kept.delete(k);
    const going = readNow(coin, kind);
    const entry = { until: kind === 'hours' ? hoursUntil(t) : t + DAY_KEEP_MS, read: going };
    kept.set(key, entry);
    // Only a read is kept: after anything else the next visitor asks again.
    void going.then((got) => {
      if (got.kind !== 'read' && kept.get(key) === entry) kept.delete(key);
    });
    return going;
  }

  return { read };
}

/** The answer's body: when it was read, and the venue's candles exactly as it wrote them. */
export const dayTextOf = (read: DayRead): string => `{"at":${read.at},"bars":${read.text}}`;

/**
 * A refusal's body — a `200` that is never kept, not an error status: the page reads the market itself, and a busy
 * server is no fault of the page's to show in its console.
 */
export function dayRefusalText(answer: Exclude<DayAnswer, { kind: 'read' }>): string {
  return JSON.stringify(answer.kind === 'busy' ? { refused: 'busy', retryInMs: Math.ceil(answer.retryInMs) } : { refused: answer.kind });
}

export type DayRefusal = Readonly<{ kind: 'off' }> | Readonly<{ kind: 'held'; ms: number; market: boolean }> | Readonly<{ kind: 'market' }>;

/** A server that is busy is not asked for this long: what it said, within 5 s to 2 min; 20 s when it said nothing. */
const heldFor = (ms: number | null): number => (ms !== null && Number.isFinite(ms) && ms > 0 ? Math.min(Math.max(ms, 5_000), 120_000) : 20_000);

type Refused = Readonly<{ kind: 'refused'; refusal: DayRefusal }>;

/** An answer's refusal, or its time and the venue's candles as it wrote them; null for anything that is neither. */
function answerOf(raw: unknown): Refused | Readonly<{ kind: 'read'; at: number; bars: unknown[] }> | null {
  if (!raw || typeof raw !== 'object') return null;
  const { at, bars, refused, retryInMs } = raw as { at?: unknown; bars?: unknown; refused?: unknown; retryInMs?: unknown };
  if (refused === 'busy') return { kind: 'refused', refusal: { kind: 'held', ms: heldFor(typeof retryInMs === 'number' ? retryInMs : null), market: false } };
  // The venue failing from where the server runs: every market a while, and this one by the page from now on.
  if (refused === 'failed') return { kind: 'refused', refusal: { kind: 'held', ms: 20_000, market: true } };
  if (refused === 'unknown') return { kind: 'refused', refusal: { kind: 'market' } };
  if (typeof at !== 'number' || !Number.isFinite(at) || at <= 0 || !Array.isArray(bars)) return null;
  return { kind: 'read', at, bars };
}

/** An answer as the page reads it: the candles, or what to do instead; null for anything that is neither. */
export function parseDay(raw: unknown): Readonly<{ kind: 'day'; at: number; bars: Bar[] }> | Refused | null {
  const got = answerOf(raw);
  return got?.kind === 'read' ? { kind: 'day', at: got.at, bars: parseCandles(got.bars) } : got;
}

/**
 * A market's hours as the page reads them (`/api/movers/hours`): the venue's candles as it wrote them — the levels read
 * them where their code is (`hours-pick.ts`) — or what to do instead.
 */
export function parseHours(raw: unknown): Readonly<{ kind: 'hours'; at: number; bars: unknown[] }> | Refused | null {
  const got = answerOf(raw);
  return got?.kind === 'read' ? { kind: 'hours', at: got.at, bars: got.bars } : got;
}

/**
 * What the page does after an error status: `off` — this site has no such answer (the page reads every market itself);
 * `held` — the server is not asked for a while (and `market`: this one by the page from now on); `market` — this market
 * only is read by the page itself.
 */
export function dayRefusalOf(status: number, retryAfter: string | null): DayRefusal {
  if (status === 404) return { kind: 'off' };
  if (status === 503 || status === 429) return { kind: 'held', ms: heldFor(retryAfter === null ? null : Number(retryAfter) * 1_000), market: false };
  if (status >= 500) return { kind: 'held', ms: 20_000, market: true };
  return { kind: 'market' };
}
