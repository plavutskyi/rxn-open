/**
 * Leagues and the free RXN Challenge: weekly groups of up to 30, five tiers, one score — the week's return over
 * its deepest drawdown — and nothing that grows with how much or how often one trades.
 *
 * **The score of a week** (`weekScoreOf`): the week's return over the deepest drawdown within it, both as shares of the
 * money at stake. The drawdown is the one `discipline.ts` measures (`drawdownIn`: the deepest fall of the account's PnL
 * line from a high, over the account's value at that high with what was added to it before the low) — no second measure
 * here. The return is the change of the same PnL line over the week, over the account's value at the week's start with
 * the most that was added to it during the week (`returnIn`). The drawdown is never taken under `LEAGUE.drawdownFloor`: a
 * week with no fall is not infinite. Below zero the drawdown multiplies instead of dividing — as `agent-score.ts` does for
 * the same reason: −2 % with a 10 % fall must not stand above −0.7 % with a 1 % fall.
 *
 * **The gates** (`statusOf`): a week counts only with at least `LEAGUE.minActiveDays` UTC days with a fill in it
 * (`quiet` otherwise: neither up nor down — the league never asks anyone to trade to keep a place); a drawdown past
 * `LEAGUE.maxDrawdown` is out of the game (`deep`: ranked under everyone who played, in the zone that goes down). The
 * number of trades and the volume are never read into anything.
 *
 * **The live league** reads Hyperliquid's own public answers about an account: `portfolio` (its value and PnL line) and
 * the week's fills (`userFillsByTime`, only for the days a fill fell on). **The Practice league** reads a Practice
 * account's journal lines as the browser sent them to RXN's server (`practiceReplayOf`): RXN counts its own result from
 * each fill's price and size — the line's own P/L is never taken — with the fees at least Practice's maker rate. A fill
 * never counts at a better price than the market had when the server saw it come (`ref`); a position the server never
 * saw open is not counted until it is flat again; a line that came late counts only for a loss; an order that left the
 * book is filled or not as the market's own prices say (`book`), never as the browser says. What is open counts every
 * hour at the hour's prices, and funding is RXN's own count: Hyperliquid's rate of each hour on the position RXN sees —
 * the browser's funding lines are never read.
 *
 * **Farms** (`farmsOf`): several Practice accounts of one person trading against each other — one long, one short, the
 * same market, the same minutes, the same size — carry no risk together, and whichever wins would climb. Two accounts
 * with at least `FARM.minTrips` such mirrored trades in a week, making at least `FARM.share` of each one's trades (or any
 * `FARM.minTrips` of them, from the same network), are both out of that week (`farm`): unranked, never up.
 *
 * **Groups and tiers** (`standingsOf`, `nextTierOf`): Bronze · Silver · Gold · Diamond · Hyper. Those who played are
 * ranked by score; those out of the game by depth stand under them; the quiet, the unread and the farms are listed apart. The top
 * `LEAGUE.up` who played go a tier up, the bottom `LEAGUE.down` of the ranked go a tier down — fewer in a small group
 * (`zoneOf`: a sixth of it, at least one). Hyper goes no higher, Bronze no lower. Leaving is possible at any moment.
 *
 * **The RXN Challenge** (`challengeOf`): free, in Practice, never a paid entry. From its start: a profit of
 * `CHALLENGE.target` of `CHALLENGE.base`, no UTC day worse than `CHALLENGE.dayLimit` of it (the challenge ends there),
 * fills on at least `CHALLENGE.minDays` UTC days, and no single trade more than `CHALLENGE.topShare` of the profit. Passed
 * — a mark and a place in the live league.
 *
 * The past, from public or sent figures; it promises nothing. Pure. Relative imports only: `node --test` imports this
 * module directly.
 */

import type { History, Series } from './account-history.ts';
import { parseHistory } from './account-history.ts';
import { drawdownIn, fillsOf } from './discipline.ts';
import { dayOf, weekNameOf, weekStartOf } from './missions.ts';

export const LEAGUE = {
  /** People in one group at most. */
  groupSize: 30,
  /** The best who played go up, the worst ranked go down, at most this many each. */
  up: 5,
  down: 5,
  /** UTC days with a fill a week needs to count. */
  minActiveDays: 3,
  /** A deeper fall than this within the week is out of the game. */
  maxDrawdown: 0.25,
  /** The least drawdown the score divides by: 1 %. */
  drawdownFloor: 0.01,
} as const;

export const TIERS = ['bronze', 'silver', 'gold', 'diamond', 'hyper'] as const;
export type Tier = (typeof TIERS)[number];
export const isTier = (v: unknown): v is Tier => TIERS.some((t) => t === v);

export const LEAGUES = ['practice', 'live'] as const;
export type LeagueKind = (typeof LEAGUES)[number];
export const isLeague = (v: unknown): v is LeagueKind => LEAGUES.some((l) => l === v);

export const CHALLENGE = {
  /** The Practice account's start: the target and the day's limit are shares of it. */
  base: 10_000,
  /** Profit to reach: +8 %. */
  target: 0.08,
  /** A UTC day's result never below −5 %: past it, the challenge ends. */
  dayLimit: 0.05,
  /** UTC days with a fill, at least. */
  minDays: 5,
  /** No single trade more than this share of the profit. */
  topShare: 0.4,
} as const;

export const FARM = {
  /** Two trades mirror each other when both opened, and both closed, within this of each other… */
  windowMs: 2 * 60_000,
  /** …on one market, on opposite sides, the smaller at least this share of the larger. */
  sizeShare: 0.8,
  /** Mirrored trades a week that make two accounts a farm… */
  minTrips: 3,
  /** …when they are at least this share of each one's trades — or any of them, from the same network. */
  share: 0.5,
} as const;

/** The week of a moment: its Monday 00:00 UTC, the next Monday, and its name (`w2026-11-16`). */
export function weekOf(t: number): Readonly<{ from: number; to: number; name: string }> {
  const from = weekStartOf(t);
  return { from, to: from + 7 * 86_400_000, name: weekNameOf(from) };
}

/** A week by its name, or null. */
export function weekByName(raw: unknown): Readonly<{ from: number; to: number; name: string }> | null {
  if (typeof raw !== 'string') return null;
  const m = /^w(\d{4}-\d{2}-\d{2})$/.exec(raw);
  if (!m) return null;
  const at = Date.parse(`${m[1]}T00:00:00.000Z`);
  if (!Number.isFinite(at) || weekStartOf(at) !== at) return null;
  return weekOf(at);
}

/* --------------------------------------------------------------- score -- */

/** The week's return for the risk taken: return over drawdown (floored); below zero, the drawdown multiplies. */
export function weekScoreOf(ret: number, drawdown: number): number {
  const d = Math.max(Number.isFinite(drawdown) ? drawdown : 0, LEAGUE.drawdownFloor);
  return ret >= 0 ? ret / d : (ret * d) / LEAGUE.drawdownFloor;
}

/** The finest of Hyperliquid's windows that reaches back to `from` — the one `drawdownIn` reads. */
function windowOf(history: History, from: number) {
  return [history.day, history.week, history.month, history.allTime].find((x) => (x.pnl[0]?.[0] ?? Number.POSITIVE_INFINITY) <= from) ?? history.allTime;
}

const lastAt = (line: Series, t: number): number | null => {
  let v: number | null = null;
  for (const [at, x] of line) {
    if (at > t) break;
    v = x;
  }
  return v;
};

/**
 * The return within `[from, to]`: the change of the PnL line over the account's value at `from` with the most that was
 * added during the window (value moved by more than the PnL did). Null — no point there, or no money at stake.
 */
export function returnIn(history: History | null, from: number, to: number): Readonly<{ usd: number; pct: number | null }> | null {
  if (!history) return null;
  const w = windowOf(history, from);
  const at = (line: Series) => [...line.filter(([t]) => t <= from).slice(-1), ...line.filter(([t]) => t > from && t <= to)];
  const pnl = at(w.pnl);
  if (!pnl.length) return null;
  const usd = pnl.at(-1)![1] - pnl[0]![1];
  const start = lastAt(w.value, from) ?? w.value.find(([t]) => t > from && t <= to)?.[1] ?? null;
  if (start === null) return { usd, pct: null };
  let added = 0;
  let most = 0;
  for (let i = 1; i < pnl.length; i += 1) {
    const [t, p] = pnl[i]!;
    const [t0, p0] = pnl[i - 1]!;
    const v = lastAt(w.value, t);
    const v0 = lastAt(w.value, t0);
    if (v === null || v0 === null) continue;
    added += v - v0 - (p - p0);
    most = Math.max(most, added);
  }
  const base = start + most;
  return { usd, pct: base > 0 ? usd / base : null };
}

/** UTC days within `[from, to)` with at least one fill. */
export function activeDaysOf(times: readonly number[], from: number, to: number): readonly string[] {
  return [...new Set(times.filter((t) => t >= from && t < to).map(dayOf))].sort();
}

/** `farm` — mirrored trades with another Practice account that week (`farmsOf`): out of it, unranked. */
export type WeekStatus = 'in' | 'quiet' | 'deep' | 'unread' | 'farm';

/** What a week of one account says: its numbers, its gate, its score while it plays. */
export type WeekLine = Readonly<{
  week: string;
  status: WeekStatus;
  /** Shares: 0.031 is 3.1 %. Null — not read, or no money at stake. */
  returnPct: number | null;
  drawdownPct: number | null;
  /** UTC days with a fill; `daysAll` false — counting stopped once the gate was met. */
  activeDays: number;
  daysAll: boolean;
  /** Only while `status` is `in`. */
  score: number | null;
  /** Up to when the numbers stand. */
  to: number;
  readAt: number;
}>;

/** The gate of a week: out by depth first, then quiet. */
export function statusOf(ret: number | null, drawdown: number | null, activeDays: number): WeekStatus {
  if (drawdown !== null && drawdown > LEAGUE.maxDrawdown) return 'deep';
  if (activeDays < LEAGUE.minActiveDays || ret === null || drawdown === null) return 'quiet';
  return 'in';
}

function lineOf(week: string, ret: number | null, dd: number | null, days: number, daysAll: boolean, to: number, readAt: number): WeekLine {
  const status = statusOf(ret, dd, days);
  return { week, status, returnPct: ret, drawdownPct: dd, activeDays: days, daysAll, score: status === 'in' ? weekScoreOf(ret!, dd!) : null, to, readAt };
}

export type LiveWeekInput = Readonly<{
  address: string;
  week: Readonly<{ from: number; to: number; name: string }>;
  /** `portfolio`; null — not read. */
  portfolio: unknown;
  /** The week's `userFillsByTime` pages. */
  fills: readonly unknown[];
  /** False — the reading of fills stopped once the gate was met: the days are «at least». */
  fillsAll: boolean;
  readAt: number;
  /** When the wallet took its place, if that was later than the week's start: the week counts from there. */
  from?: number;
}>;

/** A line's value at `t`, between its two points around it; null — none on one side of it. */
function valueBetween(line: Series, t: number): number | null {
  let before: readonly [number, number] | null = null;
  for (const point of line) {
    if (point[0] === t) return point[1];
    if (point[0] < t) before = point;
    else return before ? before[1] + ((point[1] - before[1]) * (t - before[0])) / (point[0] - before[0]) : null;
  }
  return null;
}

/**
 * The history a week reads from `from`: as it is while a fine window — the day's, the week's — reaches back to it. Read
 * after the week ended, only a coarse window reaches its start: then the week window's own points from where they begin,
 * and the coarse ones only before them — the PnL line of the week window moved to the coarse one's level at its first
 * point, since each window counts from its own start.
 */
export function historyFrom(history: History, from: number): History {
  const w = windowOf(history, from);
  const fine = history.week;
  if (w === history.day || w === history.week || !fine.pnl.length) return history;
  const start = fine.pnl[0]![0];
  const level = valueBetween(w.pnl, start);
  if (level === null) return history;
  const shift = level - fine.pnl[0]![1];
  const merged = {
    value: [...w.value.filter(([t]) => t < (fine.value[0]?.[0] ?? start)), ...fine.value],
    pnl: [...w.pnl.filter(([t]) => t < start), ...fine.pnl.map(([t, v]): [number, number] => [t, v + shift])],
    volume: fine.volume,
  };
  return { day: merged, week: merged, month: merged, allTime: merged };
}

/**
 * A live account's week from Hyperliquid's public answers — from its start, or from when it joined within it. Read after
 * it ended, the week's own window carries it from where it begins (`historyFrom`), never a coarser one for all of it.
 */
export function liveWeekOf(input: LiveWeekInput): WeekLine {
  const to = Math.min(input.week.to, input.readAt);
  const from = Math.min(Math.max(input.week.from, input.from ?? input.week.from), to);
  const parsed = parseHistory(input.portfolio);
  const history = parsed ? historyFrom(parsed, from) : null;
  const days = activeDaysOf(fillsOf(input.fills, input.address).map((f) => f.time), from, input.week.to).length;
  if (!history) return { week: input.week.name, status: 'unread', returnPct: null, drawdownPct: null, activeDays: days, daysAll: input.fillsAll, score: null, to, readAt: input.readAt };
  const ret = returnIn(history, from, to);
  const dd = drawdownIn(history, from, to);
  return lineOf(input.week.name, ret?.pct ?? null, dd?.pct ?? null, days, input.fillsAll, to, input.readAt);
}

/* ------------------------------------------------------------ practice -- */

/**
 * A Practice journal line as the server keeps it (`lib/practice/ledger.ts` `LedgerEntry`, the fields read here). `reset`
 * — the browser's Demo account started again at that moment (no price, no size): every position still open closes there.
 */
export type PracticeLine = Readonly<{
  id: string;
  coin: string;
  t: number;
  what: string;
  side: 'buy' | 'sell' | null;
  price: string | null;
  size: string | null;
  fee: string;
  realised: string;
  after: string;
  /**
   * Came to the server late, of no order it saw resting: it moves the position and counts only for a loss — and what it
   * opens or adds is entered at the worst price for the holder from its moment to when the server saw it (`at`).
   */
  late?: boolean;
  /** When it came to the server. */
  at?: number;
  /** Of a fill the server made: its fee's rate — the taker's or the maker's — on what it filled. */
  rate?: number;
  /**
   * The market's price when the server saw the line come: a buy never counts under it, a sell never over it — a price
   * picked from the minutes before is the price of the moment it was said.
   */
  ref?: number;
  /**
   * A fill RXN's server decided from the market's own prices: an order it saw resting that the market reached (`entry`
   * — its side and size; `exit` — reduce only: its size, or with no size the whole position). Its `after` is RXN's own.
   */
  book?: 'entry' | 'exit';
}>;

/** A Reset line's market: it names none. */
export const RESET_COIN = '*';

/**
 * A closed trade of the replay: from flat to flat on one market, its result after fees, its side (`1` long, `-1` short)
 * and the most it held at its entry price (`notional`).
 */
export type PracticeTrade = Readonly<{ coin: string; openedAt: number; closedAt: number; net: number; side: 1 | -1; notional: number }>;

/**
 * An hour of a market as `candleSnapshot` writes it at `1h`: when it starts, its open, high, low and close — and `f`, the
 * funding rate Hyperliquid paid at its start (`fundingHistory`; none — none paid, or not read yet).
 */
export type Mark = Readonly<{ t: number; o: number; h: number; l: number; c: number; f?: number }>;
export const MARK_MS = 3_600_000;

/** What the replay knows of the markets: each one's hours (oldest first), and its own maximum leverage (null — unknown). */
export type Markets = Readonly<{ marks: (coin: string) => readonly Mark[]; maxLeverage: (coin: string) => number | null }>;
export const NO_MARKETS: Markets = { marks: () => [], maxLeverage: () => null };

export const PRACTICE_REPLAY = {
  /** The account it starts from — Practice's own — and comes back to at a Reset. */
  base: 10_000,
  /** The margin a fill takes may pass the account's value by this share: the browser's own count runs a little apart. */
  sizeSlack: 0.1,
  /** A market whose own leverage is not known yet is counted at this, and the replay says so (`unlevered`). */
  leverageUnknown: 50,
} as const;

export type PracticeReplay = Readonly<{
  /**
   * `[t, result so far, positions open]` after each counted line and each hour a position was open: the result is what
   * closed and what is open, marked at the hour's prices — its worst for the holder, then its close — from 0.
   */
  points: readonly (readonly [number, number, number])[];
  /** `[t, added so far]`: a Reset brings the account back to its start, as money added to it (or taken out). */
  deposits: readonly (readonly [number, number])[];
  trades: readonly PracticeTrade[];
  /** Moments of the counted fills. */
  fillTimes: readonly number[];
  /** Lines of a position the server never saw open, or whose size did not follow from the fills before. */
  uncounted: number;
  /** Fills past what the account could hold at the market's own leverage: not counted. */
  capped: number;
  /** Hours a counted position needed a price for and had none: `[market, the hour's start]`. */
  holes: readonly (readonly [string, number])[];
  /** Of them, the hours a close was priced in without its hour — at the last price known: `[market, the hour's start]`. */
  guessed: readonly (readonly [string, number])[];
  /** Markets with a counted position open at the end. */
  open: readonly string[];
  /** Those positions at the end: signed size, entry, the last price marked, and when the position last changed. */
  positions: readonly Readonly<{ coin: string; size: number; entry: number; price: number; since: number }>[];
  /** What the account is worth at the end, open positions at their last prices. */
  value: number;
  /** A market's own leverage was not known: counted at `PRACTICE_REPLAY.leverageUnknown`. */
  unlevered: boolean;
  /** Funding counted, in dollars: received above zero, paid below. */
  funded: number;
}>;

const EPS = 1e-9;
const close = (a: number, b: number) => Math.abs(a - b) <= 1e-7 * Math.max(1, Math.abs(a), Math.abs(b));

type Pos = {
  size: number;
  entry: number;
  known: boolean;
  /** The last price known: a fill's, or an hour's. */
  price: number;
  /** The last line of this market. */
  lastAt: number;
  /** The start of the last hour marked, and the next hour to look at. */
  ticked: number;
  next: number;
  /** The last hour's start funding was counted at. */
  funded: number;
  trip: number;
  openedAt: number;
  side: 1 | -1;
  peak: number;
};

/**
 * The account's result from its lines, as RXN counts it: each fill's price and size move a position per market at its
 * average entry; what a fill closes is `(price − entry) × size`, less the fee — at least `minFeeRate` of what it traded.
 * What is open counts too: each full hour a position is held, it is marked at the hour's worst price for the holder and
 * then at its close (`markets.marks`).
 *
 * - **Funding** is RXN's own: at each hour's start a counted position is held through, `−size × the hour's open × the
 *   rate Hyperliquid paid then` (`Mark.f`). Lines of funding — the browser's — are never read.
 * - **A fill's price** is its own, but never better for the holder than `ref`, the market's when the server saw it.
 * - **A fill the server decided** (`book`): its size follows from the position RXN counts, never from the browser.
 *
 * - **A position the server did not see close**: a line whose `after` does not follow from the counted position closes
 *   it at the worst price of that hour for the holder; the line then opens from flat if it can, or the market waits.
 * - **A Reset** (`what: 'reset'`) closes every open position the same way, and brings the account back to its start as
 *   money added: the week's return and drawdown count over that, never a result wiped.
 * - **The size**: a fill that would take more margin than the account's value — each position's notional over its
 *   market's own maximum leverage — is not counted; what the position held before closes at that fill's price, and the
 *   market waits until flat again.
 * - A line of a position never seen opening is not counted — the market counts again from the moment it is flat.
 *
 * Lines after `until` are not read; open positions are marked up to it.
 */
export function practiceReplayOf(lines: readonly PracticeLine[], minFeeRate: number, markets: Markets = NO_MARKETS, opts: Readonly<{ base?: number; until?: number; liquidate?: boolean }> = {}): PracticeReplay {
  const base = opts.base ?? PRACTICE_REPLAY.base;
  const sorted = lines.filter((l) => l.what !== 'rejected' && l.what !== 'funding' && (opts.until === undefined || l.t <= opts.until)).sort((a, b) => a.t - b.t);
  const until = opts.until ?? sorted.at(-1)?.t ?? 0;
  const pos = new Map<string, Pos>();
  const hours = new Map<string, ReadonlyMap<number, Mark>>();
  const points: [number, number, number][] = [];
  const deposits: [number, number][] = [];
  const trades: PracticeTrade[] = [];
  const fillTimes: number[] = [];
  const holes = new Map<string, [string, number]>();
  const guessed = new Map<string, [string, number]>();
  let net = 0;
  let added = 0;
  let uncounted = 0;
  let capped = 0;
  let unlevered = false;
  let funded = 0;

  const open = (p: Pos) => p.known && Math.abs(p.size) > EPS;
  const hourOf = (coin: string, h: number): Mark | null => {
    let byT = hours.get(coin);
    if (!byT) {
      byT = new Map(markets.marks(coin).map((m) => [m.t, m]));
      hours.set(coin, byT);
    }
    return byT.get(h) ?? null;
  };
  const hole = (coin: string, h: number) => holes.set(`${coin}|${h}`, [coin, h]);
  const levOf = (coin: string) => {
    const x = markets.maxLeverage(coin);
    if (x !== null && x > 0) return x;
    unlevered = true;
    return PRACTICE_REPLAY.leverageUnknown;
  };
  const unrealised = () => {
    let u = 0;
    for (const p of pos.values()) if (open(p)) u += p.size * (p.price - p.entry);
    return u;
  };
  const openCount = () => [...pos.values()].filter(open).length;
  const note = (t: number) => points.push([t, net + unrealised(), openCount()]);
  const realise = (coin: string, p: Pos, price: number, t: number) => {
    const counted = p.size * (price - p.entry) - Math.abs(p.size) * price * minFeeRate;
    net += counted;
    trades.push({ coin, openedAt: p.openedAt, closedAt: t, net: p.trip + counted, side: p.side, notional: p.peak });
    Object.assign(p, { size: 0, entry: 0, trip: 0, peak: 0, price });
  };
  /** Closes what the server saw open at the worst price of the hour for the holder; without that hour, at the last price. */
  const shut = (coin: string, p: Pos, t: number) => {
    if (!open(p)) return;
    const h = Math.floor(t / MARK_MS) * MARK_MS;
    const m = hourOf(coin, h);
    if (!m) {
      hole(coin, h);
      guessed.set(`${coin}|${h}`, [coin, h]);
    }
    realise(coin, p, m ? (p.size > 0 ? m.l : m.h) : p.price, t);
  };
  /** Each open position's full hours before `t` (and at the end, the hour `t` falls in), marked in time order. */
  const markTo = (t: number, last: boolean) => {
    const ticks: { at: number; coin: string; px: number; k: number; pay?: number }[] = [];
    for (const [coin, p] of pos) {
      if (!open(p)) continue;
      // Funding at each hour's start the position was held through: the hour's open, Hyperliquid's own rate.
      for (let b = Math.floor(Math.max(p.lastAt, p.funded) / MARK_MS) * MARK_MS + MARK_MS; b <= t; b += MARK_MS) {
        const m = hourOf(coin, b);
        if (!m) hole(coin, b);
        else if (m.f) ticks.push({ at: b, coin, px: m.o, k: -1, pay: -p.size * m.o * m.f });
      }
      p.funded = Math.max(p.funded, Math.floor(t / MARK_MS) * MARK_MS);
      let h = Math.max(Math.ceil(p.lastAt / MARK_MS) * MARK_MS, p.next);
      for (; last ? h <= t : h + MARK_MS <= t; h += MARK_MS) {
        const m = hourOf(coin, h);
        if (!m) {
          hole(coin, h);
          continue;
        }
        const end = Math.min(h + MARK_MS - 1, t);
        if (p.ticked !== h - MARK_MS) ticks.push({ at: h, coin, px: m.o, k: 0 });
        ticks.push({ at: end, coin, px: p.size > 0 ? m.l : m.h, k: 1 }, { at: end, coin, px: m.c, k: 2 });
        p.ticked = h;
      }
      p.next = h;
      // The end falls in the hour of this market's last line: that hour's close, never its extremes from before the line.
      const within = Math.floor(t / MARK_MS) * MARK_MS;
      if (last && p.lastAt >= within && p.lastAt < t && p.ticked < within) {
        const m = hourOf(coin, within);
        if (m) ticks.push({ at: t, coin, px: m.c, k: 2 });
        else hole(coin, within);
      }
    }
    ticks.sort((a, b) => a.at - b.at || (a.coin < b.coin ? -1 : a.coin > b.coin ? 1 : 0) || a.k - b.k);
    for (const x of ticks) {
      const p = pos.get(x.coin)!;
      if (x.pay !== undefined) {
        net += x.pay;
        p.trip += x.pay;
        funded += x.pay;
      } else p.price = x.px;
      // At an hour's worst, an account whose value is down to what its positions need to stay open is liquidated: every
      // position closes there, at the prices it was marked at.
      if (x.k === 1 && opts.liquidate === true && liquidated()) for (const [coin, q] of pos) if (open(q)) realise(coin, q, q.price, x.at);
      note(x.at);
    }
  };
  /** Whether the account's value is at or under the margin its open positions need to stay open: half their least, at the market's own maximum leverage. */
  const liquidated = (): boolean => {
    let need = 0;
    for (const [coin, q] of pos) if (open(q)) need += (Math.abs(q.size) * q.price) / (2 * levOf(coin));
    return need > 0 && base + added + net + unrealised() <= need;
  };
  const posOf = (coin: string, t: number): Pos => {
    let p = pos.get(coin);
    if (!p) {
      p = { size: 0, entry: 0, known: false, price: 0, lastAt: t, ticked: Number.NEGATIVE_INFINITY, next: Number.NEGATIVE_INFINITY, funded: Number.NEGATIVE_INFINITY, trip: 0, openedAt: t, side: 1, peak: 0 };
      pos.set(coin, p);
    }
    return p;
  };

  for (const l of sorted) {
    markTo(l.t, false);
    if (l.what === 'reset') {
      for (const [coin, p] of pos) {
        shut(coin, p, l.t);
        Object.assign(p, { size: 0, entry: 0, known: true, trip: 0, lastAt: l.t });
      }
      // The browser's account is at its start again: the difference comes in as money added.
      added += base - (base + added + net);
      deposits.push([l.t, added]);
      note(l.t);
      continue;
    }
    const fresh = !pos.has(l.coin);
    const p = posOf(l.coin, l.t);
    // A market no line touched yet is flat: a fill the server decided opens it from there.
    if (fresh && l.book) p.known = true;
    const own = Number(l.price);
    // Never better for the holder than the market when the server saw the line come.
    const price = l.ref && l.ref > 0 && l.side ? (l.side === 'buy' ? Math.max(own, l.ref) : Math.min(own, l.ref)) : own;
    let after: number;
    let qty: number;
    if (l.book) {
      // The server's own fill: its size from the position RXN counts.
      if (!p.known || !(price > 0) || (l.side !== 'buy' && l.side !== 'sell')) {
        uncounted += 1;
        continue;
      }
      const dir = l.side === 'buy' ? 1 : -1;
      if (l.book === 'entry') qty = dir * Number(l.size);
      else {
        // Reduce only: nothing to close on the other side is nothing at all.
        if (!open(p) || Math.sign(p.size) === dir) continue;
        qty = dir * (l.size === null ? Math.abs(p.size) : Math.min(Number(l.size), Math.abs(p.size)));
      }
      after = p.size + qty;
    } else {
      after = Number(l.after);
      const sz = Number(l.size);
      // A liquidation may name no side: its size is what the position lost.
      qty = l.side === 'buy' ? sz : l.side === 'sell' ? -sz : after - p.size;
    }
    if (!(price > 0) || !Number.isFinite(after)) {
      uncounted += 1;
      continue;
    }
    if (!Number.isFinite(qty) || Math.abs(qty) < EPS) {
      uncounted += 1;
      continue;
    }
    const gap = p.known && !close(p.size + qty, after);
    const shutHere = gap && open(p);
    if (gap) {
      // The market changed where the server could not see it: what it saw open closes at the hour's worst.
      shut(l.coin, p, l.t);
      p.known = false;
    }
    p.lastAt = l.t;
    if (!p.known) {
      // Seen from flat: this line opened it. Otherwise the market waits until it is flat again.
      if (close(after, qty)) Object.assign(p, { size: 0, entry: 0, known: true, trip: 0, openedAt: l.t });
      else {
        uncounted += 1;
        if (Math.abs(after) < EPS) Object.assign(p, { size: 0, entry: 0, known: true, trip: 0 });
        if (shutHere) note(l.t);
        continue;
      }
    }
    const was = p.size;
    const grows = Math.abs(after) > Math.abs(was) + EPS || (Math.abs(was) > EPS && Math.abs(after) > EPS && Math.sign(after) !== Math.sign(was));
    if (grows) {
      let margin = (Math.abs(after) * price) / levOf(l.coin);
      for (const [coin, q] of pos) if (coin !== l.coin && open(q)) margin += (Math.abs(q.size) * q.price) / levOf(coin);
      const value = base + added + net + unrealised();
      // Past what the account could hold: this fill alone is not counted — the position, and every fill after it, are.
      if (margin > Math.max(0, value) * (1 + PRACTICE_REPLAY.sizeSlack)) {
        capped += 1;
        if (shutHere) note(l.t);
        continue;
      }
    }
    p.price = price;
    const fee = Math.max(Number(l.fee) || 0, Math.abs(qty) * price * (l.rate !== undefined && l.rate > minFeeRate ? l.rate : minFeeRate));
    // A late fill never picks its entry in hindsight: what it adds stands at the worst price until the server saw it.
    let entryPx = price;
    if (l.late && grows) {
      const side = Math.sign(after);
      for (let h = Math.floor(l.t / MARK_MS) * MARK_MS; h <= Math.max(l.t, l.at ?? l.t); h += MARK_MS) {
        const m = hourOf(l.coin, h);
        if (!m) hole(l.coin, h);
        else entryPx = side > 0 ? Math.max(entryPx, m.h) : Math.min(entryPx, m.l);
      }
    }
    let pnl = 0;
    if (Math.abs(was) < EPS) Object.assign(p, { openedAt: l.t, side: qty > 0 ? 1 : -1, peak: 0 });
    if (Math.abs(was) > EPS && Math.sign(was) !== Math.sign(qty)) {
      const out = Math.min(Math.abs(was), Math.abs(qty));
      pnl = out * (price - p.entry) * Math.sign(was);
      const left = was + qty;
      if (Math.abs(left) < EPS) Object.assign(p, { size: 0, entry: 0 });
      else if (Math.sign(left) !== Math.sign(was)) Object.assign(p, { size: left, entry: entryPx });
      else p.size = left;
    } else {
      p.entry = (Math.abs(was) * p.entry + Math.abs(qty) * entryPx) / (Math.abs(was) + Math.abs(qty));
      p.size = was + qty;
    }
    p.size = after;
    if (Math.abs(after) > EPS && Math.sign(after) === p.side) p.peak = Math.max(p.peak, Math.abs(after) * p.entry);
    // A gain found in hindsight never counts: a late line's result is a loss or nothing.
    const counted = l.late ? Math.min(0, pnl - fee) : pnl - fee;
    net += counted;
    p.trip += counted;
    fillTimes.push(l.t);
    const flipped = Math.abs(was) > EPS && Math.abs(after) > EPS && Math.sign(after) !== Math.sign(was);
    if (Math.abs(after) < EPS || flipped) {
      trades.push({ coin: l.coin, openedAt: p.openedAt, closedAt: l.t, net: p.trip, side: p.side, notional: p.peak });
      Object.assign(p, { trip: 0, openedAt: l.t, side: after > 0 ? 1 : -1, peak: flipped ? Math.abs(after) * price : 0 });
    }
    note(l.t);
  }
  markTo(until, true);
  return {
    points,
    deposits,
    trades,
    fillTimes,
    uncounted,
    capped,
    holes: [...holes.values()].sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1)),
    guessed: [...guessed.values()].sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1)),
    open: [...pos].filter(([, p]) => open(p)).map(([coin]) => coin).sort(),
    positions: [...pos].filter(([, p]) => open(p)).map(([coin, p]) => ({ coin, size: p.size, entry: p.entry, price: p.price, since: p.lastAt })),
    value: base + added + net + unrealised(),
    unlevered,
    funded,
  };
}

/** A replay's result as Hyperliquid's own shape: one window for all, value `base` with what was added and up, PnL from 0. */
export function practiceHistoryOf(replay: PracticeReplay, base: number, since: number): History {
  const line: [number, number][] = [[since, 0], ...replay.points.filter(([t]) => t > since).map(([t, v]): [number, number] => [t, v])];
  let k = 0;
  let added = 0;
  const value: Series = line.map(([t, v]) => {
    while (k < replay.deposits.length && replay.deposits[k]![0] <= t) added = replay.deposits[k++]![1];
    return [t, base + added + v];
  });
  const w = { value, pnl: line, volume: 0 };
  return { day: w, week: w, month: w, allTime: w };
}

/** The moment a week's numbers stand at: its last millisecond, or now while it runs. */
export const weekUntilOf = (week: Readonly<{ to: number }>, readAt: number): number => Math.min(week.to - 1, readAt);

/**
 * A Practice account's week from the lines RXN's server holds — counted from `from` (when the player took its place)
 * when that is later than the week's start. `replay` — already counted to `weekUntilOf(week, readAt)`.
 */
export function practiceWeekOf(input: Readonly<{ lines: readonly PracticeLine[]; week: Readonly<{ from: number; to: number; name: string }>; minFeeRate: number; base: number; readAt: number; markets?: Markets; from?: number; replay?: PracticeReplay }>): WeekLine {
  const until = weekUntilOf(input.week, input.readAt);
  const replay = input.replay ?? practiceReplayOf(input.lines, input.minFeeRate, input.markets ?? NO_MARKETS, { base: input.base, until });
  const to = Math.min(input.week.to, input.readAt);
  const from = Math.min(Math.max(input.week.from, input.from ?? input.week.from), to);
  // Every counted line is on the line, from the first: what came before the week is the value it starts from.
  const history = practiceHistoryOf(replay, input.base, Math.min(from, replay.points[0]?.[0] ?? from) - 1);
  const ret = returnIn(history, from, to);
  const dd = drawdownIn(history, from, to);
  const days = activeDaysOf(replay.fillTimes, from, input.week.to).length;
  return lineOf(input.week.name, ret?.pct ?? null, dd?.pct ?? null, days, true, to, input.readAt);
}

/* --------------------------------------------------------------- farms -- */

/** Whether two closed trades mirror each other: one market, opposite sides, opened and closed together, of a size. */
export function mirrorOf(a: PracticeTrade, b: PracticeTrade): boolean {
  if (a.coin !== b.coin || a.side === b.side) return false;
  if (Math.abs(a.openedAt - b.openedAt) > FARM.windowMs || Math.abs(a.closedAt - b.closedAt) > FARM.windowMs) return false;
  const big = Math.max(a.notional, b.notional);
  return big > 0 && Math.min(a.notional, b.notional) >= big * FARM.sizeShare;
}

/** A Practice account's week as the farm check reads it: its closed trades, and the networks it was seen from. */
export type FarmPlayer = Readonly<{ id: string; trades: readonly PracticeTrade[]; nets?: readonly string[] }>;

/**
 * The accounts that farm: each with the accounts it mirrored. For every two accounts, their mirrored trades are matched
 * one to one, in time; two accounts are a farm with at least `FARM.minTrips` matched, making at least `FARM.share` of
 * each one's trades — or any `FARM.minTrips`, when they were seen from the same network. Trades of different markets
 * never meet: the check stays a sort and a short scan, for thousands of accounts.
 */
export function farmsOf(players: readonly FarmPlayer[]): ReadonlyMap<string, readonly string[]> {
  type Trip = Readonly<{ who: number; k: number; t: PracticeTrade }>;
  const byCoin = new Map<string, Trip[]>();
  players.forEach((p, who) => p.trades.forEach((t, k) => {
    const list = byCoin.get(t.coin) ?? [];
    list.push({ who, k, t });
    byCoin.set(t.coin, list);
  }));
  // Every mirrored couple of trades, by the two accounts they belong to.
  const couples = new Map<string, [Trip, Trip][]>();
  for (const list of byCoin.values()) {
    list.sort((x, y) => x.t.openedAt - y.t.openedAt);
    for (let i = 0; i < list.length; i += 1)
      for (let j = i + 1; j < list.length && list[j]!.t.openedAt - list[i]!.t.openedAt <= FARM.windowMs; j += 1) {
        const [a, b] = list[i]!.who < list[j]!.who ? [list[i]!, list[j]!] : [list[j]!, list[i]!];
        if (a.who === b.who || !mirrorOf(a.t, b.t)) continue;
        const key = `${a.who}|${b.who}`;
        const c = couples.get(key) ?? [];
        c.push([a, b]);
        couples.set(key, c);
      }
  }
  const out = new Map<string, string[]>();
  const mark = (x: string, y: string) => out.set(x, [...(out.get(x) ?? []), y]);
  for (const [key, c] of couples) {
    // One to one: a trade mirrors at most one trade of the other account.
    const usedA = new Set<number>();
    const usedB = new Set<number>();
    let n = 0;
    for (const [a, b] of c.sort((x, y) => x[0].t.openedAt - y[0].t.openedAt || x[1].t.openedAt - y[1].t.openedAt)) {
      if (usedA.has(a.k) || usedB.has(b.k)) continue;
      usedA.add(a.k);
      usedB.add(b.k);
      n += 1;
    }
    if (n < FARM.minTrips) continue;
    const [ia, ib] = key.split('|').map(Number) as [number, number];
    const pa = players[ia]!;
    const pb = players[ib]!;
    const sameNet = (pa.nets ?? []).some((x) => (pb.nets ?? []).includes(x));
    if (sameNet || (n >= pa.trades.length * FARM.share && n >= pb.trades.length * FARM.share)) {
      mark(pa.id, pb.id);
      mark(pb.id, pa.id);
    }
  }
  return out;
}

/** A week's closed trades of a replay: those closed within `[from, to)`. */
export const tradesIn = (replay: PracticeReplay, from: number, to: number): readonly PracticeTrade[] => replay.trades.filter((t) => t.closedAt >= from && t.closedAt < to);

/* ----------------------------------------------------------- standings -- */

/** How many go up and how many go down in a group of `n` ranked: a sixth, at least one, at most five. */
export function zoneOf(n: number, most: number): number {
  if (n < 2) return 0;
  return Math.min(most, Math.max(1, Math.floor(n / 6)));
}

export type Zone = 'up' | 'down' | 'stay';

export type StandingRow = Readonly<{ id: string; rank: number | null; zone: Zone; line: WeekLine | null }>;

export type Standings = Readonly<{
  rows: readonly StandingRow[];
  /** The last rank that goes up, and the first that goes down; null — none. */
  upTo: number | null;
  downFrom: number | null;
}>;

/**
 * A group's table: those who played by score (then by return, then by id, so a tie is always ordered the same), then
 * those out by depth (shallowest first); then the quiet, the unread and the farms (`farm`: their week reads `farm`),
 * unranked. Up — the top who played with a gain; down — the bottom of the ranked with a loss or out by depth: a week
 * played is never worse than a week sat out, which keeps its tier. Never the same row twice; none up from Hyper, none
 * down from Bronze.
 */
export function standingsOf(input: readonly Readonly<{ id: string; line: WeekLine | null }>[], tier: Tier, farm: ReadonlySet<string> = new Set()): Standings {
  const entries = input.map((e) => (farm.has(e.id) && e.line ? { id: e.id, line: { ...e.line, status: 'farm' as const, score: null } } : e));
  const played = entries.filter((e) => e.line?.status === 'in').sort((a, b) => b.line!.score! - a.line!.score! || (b.line!.returnPct ?? 0) - (a.line!.returnPct ?? 0) || a.id.localeCompare(b.id));
  const deep = entries.filter((e) => e.line?.status === 'deep').sort((a, b) => (a.line!.drawdownPct ?? 1) - (b.line!.drawdownPct ?? 1) || a.id.localeCompare(b.id));
  const rest = entries.filter((e) => !e.line || e.line.status === 'quiet' || e.line.status === 'unread' || e.line.status === 'farm').sort((a, b) => a.id.localeCompare(b.id));
  const ranked = [...played, ...deep];
  const zone = zoneOf(ranked.length, Math.max(LEAGUE.up, LEAGUE.down));
  // `played` runs from the best score down: the gains first, the losses last, and those out by depth after them.
  const gains = played.filter((e) => e.line!.score! > 0).length;
  const losses = ranked.filter((e) => e.line!.status === 'deep' || e.line!.score! < 0).length;
  const ups = tier === 'hyper' ? 0 : Math.min(zone, LEAGUE.up, gains);
  const downs = tier === 'bronze' ? 0 : Math.min(zone, LEAGUE.down, losses, ranked.length - ups);
  const rows: StandingRow[] = ranked.map((e, i) => ({ id: e.id, rank: i + 1, zone: i < ups ? 'up' : i >= ranked.length - downs ? 'down' : 'stay', line: e.line }));
  for (const e of rest) rows.push({ id: e.id, rank: null, zone: 'stay', line: e.line });
  return { rows, upTo: ups > 0 ? ups : null, downFrom: downs > 0 ? ranked.length - downs + 1 : null };
}

export function nextTierOf(tier: Tier, zone: Zone): Tier {
  const i = TIERS.indexOf(tier);
  if (zone === 'up') return TIERS[Math.min(TIERS.length - 1, i + 1)]!;
  if (zone === 'down') return TIERS[Math.max(0, i - 1)]!;
  return tier;
}

/* ------------------------------------------------------------ challenge -- */

export type ChallengeState = 'running' | 'passed' | 'failed';

export type Challenge = Readonly<{
  state: ChallengeState;
  startedAt: number;
  /** When it passed or failed. */
  endedAt: number | null;
  profit: number;
  /** UTC days with a fill since the start. */
  days: number;
  /** The worst UTC day's result. */
  worstDay: number;
  /** The best single trade's share of the profit; null — no profit. */
  topShare: number | null;
  /** What still stands in the way while running; `open` — the profit is there with a trade still open. */
  missing: readonly ChallengeMissing[];
  /** Hours an open position had no price for, and whether a market's leverage was not known (`practiceReplayOf`). */
  holes: readonly (readonly [string, number])[];
  unlevered: boolean;
}>;

export type ChallengeMissing = 'target' | 'days' | 'top' | 'open';

/**
 * The challenge from its start: each line from `startedAt` counted as the Practice league counts (`practiceReplayOf`,
 * from the account's start, up to `until`), positions opened before it not counted. What is open counts at the hour's
 * prices: it fails at the first moment a UTC day's result — closed and open — falls past the day's limit; it passes at
 * the first moment the target, the days and the share of the best trade all hold with every trade closed.
 */
export function challengeOf(lines: readonly PracticeLine[], startedAt: number, minFeeRate: number, markets: Markets = NO_MARKETS, until?: number): Challenge {
  const replay = practiceReplayOf(
    lines.filter((l) => l.t >= startedAt),
    minFeeRate,
    markets,
    { base: CHALLENGE.base, ...(until === undefined ? {} : { until }) },
  );
  const target = CHALLENGE.base * CHALLENGE.target;
  const limit = -CHALLENGE.base * CHALLENGE.dayLimit;
  const dayStart = new Map<string, number>();
  const daysSeen = new Set<string>();
  const trades: PracticeTrade[] = [];
  const of = { holes: replay.holes, unlevered: replay.unlevered };
  let worst = 0;
  let prev = 0;
  let ti = 0;
  let fi = 0;
  for (const [t, v, openNow] of replay.points) {
    const day = dayOf(t);
    if (!dayStart.has(day)) dayStart.set(day, prev);
    const dayResult = v - dayStart.get(day)!;
    worst = Math.min(worst, dayResult);
    while (fi < replay.fillTimes.length && replay.fillTimes[fi]! <= t) daysSeen.add(dayOf(replay.fillTimes[fi++]!));
    while (ti < replay.trades.length && replay.trades[ti]!.closedAt <= t) trades.push(replay.trades[ti++]!);
    prev = v;
    const top = Math.max(0, ...trades.map((x) => x.net));
    const base = { startedAt, profit: v, days: daysSeen.size, worstDay: worst, topShare: v > 0 ? top / v : null, ...of };
    if (dayResult < limit - EPS) return { ...base, state: 'failed', endedAt: t, missing: [] };
    if (openNow === 0 && v >= target - EPS && daysSeen.size >= CHALLENGE.minDays && top <= v * CHALLENGE.topShare + EPS) return { ...base, state: 'passed', endedAt: t, missing: [] };
  }
  const last = replay.points.at(-1);
  const profit = last?.[1] ?? 0;
  const top = Math.max(0, ...replay.trades.map((x) => x.net));
  const days = activeDaysOf(replay.fillTimes, startedAt, Number.POSITIVE_INFINITY).length;
  const missing: ChallengeMissing[] = [];
  if (profit < target - EPS) missing.push('target');
  if (days < CHALLENGE.minDays) missing.push('days');
  if (profit > 0 && top > profit * CHALLENGE.topShare + EPS) missing.push('top');
  if (!missing.length && (last?.[2] ?? 0) > 0) missing.push('open');
  return { state: 'running', startedAt, endedAt: null, profit, days, worstDay: worst, topShare: profit > 0 ? top / profit : null, missing, ...of };
}

/* --------------------------------------------------------------- names -- */

/** A Practice player's public name from its id: no wallet, nothing of the person. */
export function practiceNameOf(id: string): string {
  return `Trader ${id.replace(/[^A-Za-z0-9]/g, '').slice(0, 4).toUpperCase()}`;
}

/** A wallet as a table shows it. */
export const shortAddressOf = (address: string): string => `${address.slice(0, 6)}…${address.slice(-4)}`;
