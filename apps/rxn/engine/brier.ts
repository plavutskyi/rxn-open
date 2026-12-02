/**
 * The forecasters' league: two leagues on markets the venue settled, each with a measure that rewards being
 * right more than the market, never merely backing the favourite.
 *
 * **The free league** — a chance a person names on RXN for a market's first side (Yes, or its first name), stamped with
 * the market's own chance at that moment. Its Brier score is the square of the distance from the result (0 is perfect,
 * 0.25 is a coin flip, 1 is sure and wrong). The table ranks by **the beat of the market**: `marketBrier − brier` on the
 * same markets at the same moments, the mean a market — 0 is copying the market, above 0 closer than it, below 0
 * further. A difference, never a ratio: a market all but decided leaves almost nothing to win, so picking easy markets
 * does not lift a score. (`1 − brier ÷ marketBrier` did: 99 % named on ten favourites at 95 % that all came in — six
 * times in ten by the market's own odds — read as +96 %, above a real +36 % on fifty-fifty markets.) The raw Brier
 * stands beside it.
 *
 * **The money league** — a wallet's real HIP-4 buys. For each settled market, its **edge**: what the side bought paid
 * minus what was paid for it, a share (`(payout − average entry price)`, from −1 to +1). Without skill its expectation is
 * 0: a market priced fairly pays on average what it costs. A buy at 0.30 of a side that won is +0.70, of one that lost
 * −0.30 — the measure no longer prizes buying favourites. Only buys made while the chance was within `EDGE_OPEN` of
 * either end, at least `EDGE_LEAD_MS` before the market was due (or settled, when its due time is not known), and a
 * market's counted buys from `EDGE_MIN_USD` are counted: a buy at 0.97 an hour before the settle names nothing. The
 * table ranks by the mean edge a market. No Brier score is taken of a position.
 *
 * **One result, from the venue.** A market's result is its first side's settle value as the venue paid it — 1 when it
 * won, 0 when it lost (`Settlement` fills: `px` 1 or 0 a share). A market settled at a fraction, or never settled
 * (`void`), counts for nothing; one without a result yet is pending.
 *
 * **Who stands in a table**: from `LEAGUE_MIN_MARKETS` settled markets spanning at least `LEAGUE_MIN_SPAN_MS`, within the
 * last `LEAGUE_WINDOW_MS`.
 *
 * **The crowd against the market.** For one settled market with at least `CROWD_MIN` forecasts: RXN's people's mean
 * chance, the market's mean chance at the same moments, the result, and each one's score.
 *
 * **Daily Call** is an answer without a chance (higher or lower, yes or no): its score is said apart, as accuracy.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { OUTCOME_OPEN } from './daily-call.ts';

export const DAY_MS = 86_400_000;
/** A person stands in the league from this many settled markets… */
export const LEAGUE_MIN_MARKETS = 10;
/** …whose forecasts span at least three weeks. */
export const LEAGUE_MIN_SPAN_MS = 21 * DAY_MS;
/** Forecasts and buys made in the last thirteen weeks count. */
export const LEAGUE_WINDOW_MS = 91 * DAY_MS;
/** Always naming 50 % scores this on any market settled to 0 or 1. */
export const COIN_FLIP = 0.25;
/** The chances a person may name: a whole percent from 1 to 99 — never sure. */
export const NAMED_MIN = 0.01;
export const NAMED_MAX = 0.99;
/** The crowd's card shows a market from this many forecasts… */
export const CROWD_MIN = 10;
/** …and the crowd's tally over markets is said from this many such markets. */
export const CROWD_SUM_MIN = 5;
/** A buy counts while the price of its side was within this far of either end — as Daily Call's outcomes (5–95 %). */
export const EDGE_OPEN = OUTCOME_OPEN;
/** A buy counts when made at least this long before the market was due. */
export const EDGE_LEAD_MS = 60 * 60_000;
/** A market counts from this many dollars of counted buys. */
export const EDGE_MIN_USD = 5;

const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const unit = (v: unknown): v is number => fin(v) && v >= 0 && v <= 1;

/** A forecast's score on one market: the square of its distance from the result; null when either is no chance. */
export function brierOf(p: number, o: number): number | null {
  if (!unit(p) || !unit(o)) return null;
  return (p - o) * (p - o);
}

/**
 * The beat of the market: `marketBrier − brier`, both the means over the same forecasts — so the mean of each
 * forecast's own difference. 0 is copying the market, above 0 closer than it; null without the market's score.
 */
export function beatOf(brier: number | null, marketBrier: number | null): number | null {
  if (!fin(brier) || !fin(marketBrier)) return null;
  return marketBrier - brier;
}

/** The mean of some scores; null for none. */
export function meanOf(values: readonly number[]): number | null {
  const ok = values.filter(fin);
  return ok.length ? ok.reduce((a, b) => a + b, 0) / ok.length : null;
}

/** Whether a chance is one a person may name: a whole percent from 1 to 99. */
export function namedFits(p: unknown): p is number {
  return fin(p) && p >= NAMED_MIN - 1e-9 && p <= NAMED_MAX + 1e-9 && Math.abs(p * 100 - Math.round(p * 100)) < 1e-9;
}

export type Forecast = Readonly<{
  /** The venue's number of the market (a HIP-4 outcome). */
  market: number;
  /** The chance named for its first side, 0–1. */
  p: number;
  /** When it was named. */
  at: number;
  /** The market's own chance of its first side at that moment; null where none was stamped. */
  marketP: number | null;
}>;

export type Result = Readonly<{
  market: number;
  /** The first side's settle value as the venue paid it: 1 or 0; null — void (a fraction, or never settled). */
  o: 0 | 1 | null;
  /** When the venue settled it (or when it was found void). */
  at: number;
}>;

/** A settle value as a result: 1 and 0 as they are; anything else is void. */
export const outcomeOf = (o: unknown): 0 | 1 | null => (o === 1 ? 1 : o === 0 ? 0 : null);

/** Whether a forecast made at `at` is still in the window at `now`. */
export const inWindow = (at: number, now: number): boolean => fin(at) && at <= now && now - at <= LEAGUE_WINDOW_MS;

export type Judged = Readonly<{ o: 0 | 1 | null; brier: number | null; marketBrier: number | null; void: boolean }>;

/**
 * One forecast against its market's result: its score and the market's when the venue settled it to one side and the
 * forecast is in the window; void when the venue did not; nothing while there is no result.
 */
export function judgeOf(f: Forecast, r: Result | null | undefined, now: number): Judged {
  if (!r) return { o: null, brier: null, marketBrier: null, void: false };
  if (r.o === null) return { o: null, brier: null, marketBrier: null, void: true };
  if (!inWindow(f.at, now)) return { o: r.o, brier: null, marketBrier: null, void: false };
  return { o: r.o, brier: brierOf(f.p, r.o), marketBrier: f.marketP === null ? null : brierOf(f.marketP, r.o), void: false };
}

export type Scored = Readonly<{ market: number; p: number; o: 0 | 1; at: number; brier: number; marketBrier: number | null }>;

export type Score = Readonly<{
  /** Settled forecasts in the window, the newest first. */
  scored: readonly Scored[];
  /** Settled markets. */
  n: number;
  /** Forecasts in the window still waiting for the venue's result. */
  pending: number;
  /** Forecasts in the window on markets that are void. */
  voided: number;
  /** The mean score; null before the first settled market. */
  brier: number | null;
  /** The market's own mean on the same markets at the same moments; null where one was not stamped. */
  marketBrier: number | null;
  /** The beat of the market: `marketBrier − brier`. */
  beat: number | null;
  /** From the first forecast counted to the last. */
  spanMs: number;
  qualifies: boolean;
}>;

/** Whether a record stands in the league: enough settled markets, spread over enough time. */
export const qualifies = (n: number, spanMs: number): boolean => n >= LEAGUE_MIN_MARKETS && spanMs >= LEAGUE_MIN_SPAN_MS;

const byMarketOf = (results: ReadonlyMap<number, Result> | readonly Result[]): ReadonlyMap<number, Result> =>
  results instanceof Map ? (results as ReadonlyMap<number, Result>) : new Map((results as readonly Result[]).map((r) => [r.market, r]));

/**
 * A free forecaster's score at `now`: their forecasts of the window against the venue's results — one forecast a market
 * (the first named counts; later ones are ignored), a market without a result pending, a void one not counted.
 */
export function scoreOf(forecasts: readonly Forecast[], results: ReadonlyMap<number, Result> | readonly Result[], now: number): Score {
  const byMarket = byMarketOf(results);
  const first = new Map<number, Forecast>();
  for (const f of [...forecasts].sort((a, b) => a.at - b.at)) {
    if (!unit(f.p) || !inWindow(f.at, now)) continue;
    if (!first.has(f.market)) first.set(f.market, f);
  }
  const scored: Scored[] = [];
  let pending = 0;
  let voided = 0;
  for (const f of first.values()) {
    const r = byMarket.get(f.market);
    const j = judgeOf(f, r, now);
    if (j.void) voided += 1;
    else if (j.o === null || j.brier === null) pending += 1;
    else scored.push({ market: f.market, p: f.p, o: j.o, at: f.at, brier: j.brier, marketBrier: j.marketBrier });
  }
  scored.sort((a, b) => b.at - a.at || a.market - b.market);
  const n = scored.length;
  const spanMs = n ? scored[0].at - scored[n - 1].at : 0;
  const stamped = scored.filter((s) => s.marketBrier !== null);
  const brier = meanOf(scored.map((s) => s.brier));
  // Only where every settled forecast had the market's chance beside it: else the two would score different markets.
  const marketBrier = n > 0 && stamped.length === n ? meanOf(stamped.map((s) => s.marketBrier!)) : null;
  return { scored, n, pending, voided, brier, marketBrier, beat: beatOf(brier, marketBrier), spanMs, qualifies: qualifies(n, spanMs) };
}

export type Row<T extends string = string> = Readonly<{ id: T; score: Score }>;

const byId = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * The free league's table: only those who qualify, by the beat of the market, the highest first; the lower raw Brier,
 * then more markets, then the id break a tie.
 */
export function rankOf<T extends string>(rows: readonly Row<T>[]): readonly Row<T>[] {
  return rows
    .filter((r) => r.score.qualifies && r.score.beat !== null && r.score.brier !== null)
    .sort((a, b) => b.score.beat! - a.score.beat! || a.score.brier! - b.score.brier! || b.score.n - a.score.n || byId(a.id, b.id));
}

/** What still stands between a record and the league: markets to settle, days to span. */
export function progressOf(s: Pick<Score, 'n' | 'spanMs'>): Readonly<{ markets: number; days: number }> {
  return { markets: Math.max(0, LEAGUE_MIN_MARKETS - s.n), days: Math.max(0, Math.ceil((LEAGUE_MIN_SPAN_MS - s.spanMs) / DAY_MS)) };
}

/* ------------------------------------------------------------------ the crowd against the market */

export type Crowd = Readonly<{
  market: number;
  /** How many forecasts. */
  n: number;
  /** RXN's people's mean chance of the first side. */
  crowdP: number;
  /** The market's mean chance at the same moments; null where one was not stamped. */
  marketP: number | null;
  o: 0 | 1;
  /** The mean chance's score, and the market's. */
  crowdBrier: number;
  marketBrier: number | null;
  /** Who came closer: the crowd, the market, or neither. */
  closer: 'crowd' | 'market' | 'even' | null;
  settledAt: number;
}>;

/** One settled market: the crowd's mean chance and the market's beside the result; null under `CROWD_MIN` forecasts or void. */
export function crowdOf(forecasts: readonly Forecast[], result: Result): Crowd | null {
  if (result.o === null) return null;
  const own = forecasts.filter((f) => f.market === result.market && unit(f.p));
  if (own.length < CROWD_MIN) return null;
  const crowdP = meanOf(own.map((f) => f.p))!;
  const stamped = own.filter((f) => unit(f.marketP));
  const marketP = stamped.length === own.length ? meanOf(stamped.map((f) => f.marketP!)) : null;
  const crowdBrier = brierOf(crowdP, result.o)!;
  const marketBrier = marketP === null ? null : brierOf(marketP, result.o);
  const closer = marketBrier === null ? null : Math.abs(crowdBrier - marketBrier) < 1e-12 ? 'even' : crowdBrier < marketBrier ? 'crowd' : 'market';
  return { market: result.market, n: own.length, crowdP, marketP, o: result.o, crowdBrier, marketBrier, closer, settledAt: result.at };
}

/** The crowd's tally over settled markets: said only from `CROWD_SUM_MIN` markets with both scores. */
export function crowdSumOf(crowds: readonly Crowd[]): Readonly<{ markets: number; crowd: number; market: number }> | null {
  const judged = crowds.filter((c) => c.closer !== null);
  if (judged.length < CROWD_SUM_MIN) return null;
  return { markets: judged.length, crowd: judged.filter((c) => c.closer === 'crowd').length, market: judged.filter((c) => c.closer === 'market').length };
}

/* ------------------------------------------------------------------ the money league: real buys, by their edge */

export type Fill = Readonly<{
  /** The market, and which of its two sides the fill is on. */
  market: number;
  side: 0 | 1;
  dir: 'Buy' | 'Sell' | 'Settlement';
  px: number;
  sz: number;
  time: number;
  /** The venue's own mark of the fill, to tell a fill read twice; optional. */
  id?: string;
}>;

const fillFits = (f: Fill): boolean => Number.isSafeInteger(f.market) && f.market >= 0 && (f.side === 0 || f.side === 1) && unit(f.px) && fin(f.sz) && f.sz > 0 && fin(f.time);

/**
 * The results a wallet's `Settlement` fills show: per market, the first settle's value for the first side — 1 when it
 * paid 1 a share, 0 when 0 (a second side's settle read the other way round); a fraction is void.
 */
export function settlementsOf(fills: readonly Fill[]): readonly Result[] {
  const first = new Map<number, Fill>();
  for (const f of fills) {
    if (f.dir !== 'Settlement' || !fillFits(f)) continue;
    const had = first.get(f.market);
    if (!had || f.time < had.time) first.set(f.market, f);
  }
  return [...first.values()].map((f) => ({ market: f.market, o: outcomeOf(f.side === 0 ? f.px : 1 - f.px), at: f.time }));
}

export type Edge = Readonly<{
  market: number;
  /** The mean of `payout − price` over the market's counted buys, a share: −1 to +1. */
  edge: number;
  /** Counted shares, and what they cost. */
  shares: number;
  usd: number;
  /** The first counted buy. */
  at: number;
  o: 0 | 1;
}>;

/** Whether a buy counts: within `EDGE_OPEN` of either end, at least `EDGE_LEAD_MS` before `cutoff`, in the window. */
export const buyCounts = (f: Fill, cutoff: number, now: number): boolean =>
  f.dir === 'Buy' && fillFits(f) && f.px >= EDGE_OPEN - 1e-9 && f.px <= 1 - EDGE_OPEN + 1e-9 && f.time <= cutoff - EDGE_LEAD_MS && inWindow(f.time, now);

/**
 * A wallet's markets by their edge. Per market with a result (its own `Settlement` fills, or `results` the league read
 * elsewhere — a market sold out of before the settle counts as much as one held): the counted buys of both sides, each
 * against what its side paid. Buys on a market without a result yet are pending; a void market counts for nothing.
 * `dues` — when each market was due, where known; else its settle stands for it.
 */
export function edgesOf(
  fills: readonly Fill[],
  results: ReadonlyMap<number, Result> | readonly Result[],
  now: number,
  dues: ReadonlyMap<number, number> = new Map(),
): Readonly<{ edges: readonly Edge[]; pending: number }> {
  const known = new Map(byMarketOf(results));
  for (const r of settlementsOf(fills)) if (!known.has(r.market) || known.get(r.market)!.o === null) known.set(r.market, r);
  const buys = new Map<number, Fill[]>();
  for (const f of fills) {
    if (f.dir !== 'Buy' || !fillFits(f)) continue;
    const list = buys.get(f.market) ?? [];
    list.push(f);
    buys.set(f.market, list);
  }
  const edges: Edge[] = [];
  let pending = 0;
  for (const [market, list] of buys) {
    const r = known.get(market);
    const due = dues.get(market);
    const cutoff = r ? Math.min(r.at, fin(due) ? due : Number.POSITIVE_INFINITY) : fin(due) ? due : now + EDGE_LEAD_MS;
    const counted = list.filter((f) => buyCounts(f, cutoff, now));
    const usd = counted.reduce((a, f) => a + f.px * f.sz, 0);
    if (usd < EDGE_MIN_USD) continue;
    if (!r) {
      pending += 1;
      continue;
    }
    if (r.o === null) continue;
    const shares = counted.reduce((a, f) => a + f.sz, 0);
    const won = r.o;
    const gain = counted.reduce((a, f) => a + ((f.side === 0 ? won : 1 - won) - f.px) * f.sz, 0);
    edges.push({ market, edge: gain / shares, shares, usd, at: Math.min(...counted.map((f) => f.time)), o: r.o });
  }
  edges.sort((a, b) => b.at - a.at || a.market - b.market);
  return { edges, pending };
}

export type EdgeScore = Readonly<{
  /** Markets of the window, the newest first. */
  edges: readonly Edge[];
  n: number;
  pending: number;
  /** The mean edge a market; null before the first. */
  edge: number | null;
  spanMs: number;
  qualifies: boolean;
}>;

/** A wallet's money-league score at `now`, from its markets' edges: the window's, by the first counted buy. */
export function edgeScoreOf(edges: readonly Edge[], pending: number, now: number): EdgeScore {
  const own = edges.filter((e) => inWindow(e.at, now) && fin(e.edge)).sort((a, b) => b.at - a.at || a.market - b.market);
  const n = own.length;
  const spanMs = n ? own[0].at - own[n - 1].at : 0;
  return { edges: own, n, pending: Math.max(0, pending), edge: meanOf(own.map((e) => e.edge)), spanMs, qualifies: qualifies(n, spanMs) };
}

export type EdgeRow<T extends string = string> = Readonly<{ id: T; score: EdgeScore }>;

/** The money league's table: only those who qualify, by the mean edge, the highest first; more markets, then the id. */
export function rankEdgeOf<T extends string>(rows: readonly EdgeRow<T>[]): readonly EdgeRow<T>[] {
  return rows.filter((r) => r.score.qualifies && r.score.edge !== null).sort((a, b) => b.score.edge! - a.score.edge! || b.score.n - a.score.n || byId(a.id, b.id));
}

/** The money league's status by the mean edge — no money, only a name; null at no edge or worse, or before the league. */
export type Status = 'sharp' | 'sound' | 'fair';
export const STATUS_AT: Readonly<Record<Status, number>> = { sharp: 0.1, sound: 0.05, fair: 0 };
export function statusOf(s: Pick<EdgeScore, 'qualifies' | 'edge'>): Status | null {
  if (!s.qualifies || s.edge === null) return null;
  if (s.edge >= STATUS_AT.sharp) return 'sharp';
  if (s.edge >= STATUS_AT.sound) return 'sound';
  if (s.edge > STATUS_AT.fair) return 'fair';
  return null;
}

/* ------------------------------------------------------------------ Daily Call, apart */

export type Accuracy = Readonly<{ hits: number; misses: number; flats: number; share: number | null }>;

/** Daily Call's answers as accuracy: right among those judged; a flat day is neither. */
export function accuracyOf(verdicts: Iterable<'hit' | 'miss' | 'flat'>): Accuracy {
  let hits = 0;
  let misses = 0;
  let flats = 0;
  for (const v of verdicts) {
    if (v === 'hit') hits += 1;
    else if (v === 'miss') misses += 1;
    else flats += 1;
  }
  return { hits, misses, flats, share: hits + misses > 0 ? hits / (hits + misses) : null };
}
