/**
 * A trader's discipline by address: numbers anyone recounts from Hyperliquid's public answers about any account
 * — its fills (`userFills`, `userFillsByTime`), its orders (`historicalOrders`) and its history (`portfolio`). No stars,
 * no rating, no one «score»: four facts side by side, each with the rule that made it.
 *
 * - **Trades** are the fills' own (`replay.ts` `replayTradesOf`): from a fill that opened out of flat to the fill that
 *   brought the position back. A trade whose opening fill is older than the fills read is not counted. A trade belongs
 *   to the window it closed in.
 * - **A stop from the opening**: a trigger order of a stop kind (`Stop Market`, `Stop Limit` — never a take-profit),
 *   against the position, that only reduces (or is the position's own TP/SL), stood for the whole position from at most
 *   `stopWithinMs` after the trade's first fill until the close: placed with the opening order or right after it, kept
 *   while the position was open, replaced (moved) by another within `stopGapMs`. RXN's Guard — a stop the page places near
 *   the liquidation price — is RXN's net, not the trader's stop: it is not counted. Hyperliquid keeps an account's last
 *   `ordersKept` orders: a trade older than them has its stop unknown, and is said apart, never counted as either.
 * - **The share** is trades whose stop stood from the opening over trades whose stop is known. Under `minTrades` known
 *   trades — «not enough fills», never a figure.
 * - **The deepest drawdown** is the deepest fall of Hyperliquid's own PnL line of the account (open positions at the mark
 *   included, deposits and withdrawals aside — `account-history.ts`) from a high before it, within the window, in dollars
 *   and as a share of the money at stake: the account's value at that high, with what was added to it before the low.
 * - **Liquidations**: trades with a fill in which the venue liquidated this account.
 * - **Part of history**: the fills read may stop short of the window (Hyperliquid answers the last `visibleFills` only;
 *   one read answers `fillsPage`); then the window is «seen from» the oldest fill read, and `history.whole` is false.
 *
 * A trade's receipt (`receiptOf`) is the same trade alone: its fills, fees and funding, how it ended, its stop and its
 * deepest point against the entry while it was open (from the market's candles over the trade).
 *
 * The past, from public fills; it promises nothing. Pure. Relative imports only: `node --test` imports this module directly.
 */

import { drawdownOf, parseHistory, type History, type Series } from './account-history.ts';
import { endOfTrade, fundingOfTrade, levelsOfTrade, orderEndsOf, parseReplayCandles, parseReplayFills, parseReplayFunding, REPLAY_COIN, replayTradesOf, type ReplayEnd, type ReplayFill, type ReplaySide, type ReplayTrade } from './replay.ts';

export const DISCIPLINE = {
  /** Closed trades with a known stop the share needs; fewer — «not enough fills». */
  minTrades: 10,
  /** A stop counts from the opening when it stands no later than this after the trade's first fill. */
  stopWithinMs: 60_000,
  /** A stop cancelled and another placed within this is one stop moved, not a gap. */
  stopGapMs: 5_000,
  /** A stop that fired still stands this long, for its fills to come in. */
  firedSlackMs: 5_000,
  /** Hyperliquid keeps an account's last this many orders (`historicalOrders`). */
  ordersKept: 2_000,
  /** Hyperliquid answers only an account's last this many fills, this many in one read. */
  visibleFills: 10_000,
  fillsPage: 2_000,
  /** The closed trades a page lists, newest first. */
  recent: 12,
} as const;

export const NOT_ENOUGH = 'not enough fills';
export type NotEnough = typeof NOT_ENOUGH;

/** «rxnguard» in hex: the first eight bytes of the id of every Guard order RXN's page places. */
export const GUARD_TAG = '0x72786e6775617264';

/** The honest limits, as every page and answer says them. */
export const DISCIPLINE_SAYS = 'Recounted from public fills, orders and account history on Hyperliquid. The past; it promises nothing.';

const DAY = 86_400_000;
const num = (v: unknown): number => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : Number.NaN);
const intOf = (v: unknown): number | null => {
  const n = num(v);
  return Number.isSafeInteger(n) ? n : null;
};
const ADDRESS = /^0x[0-9a-f]{40}$/;

/** An address as a page takes it: `0x` and 40 hex letters, lower case; anything else is null. */
export function addressOf(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const a = raw.trim().toLowerCase();
  return ADDRESS.test(a) ? a : null;
}

/* -------------------------------------------------------------- stops -- */

/** A stop order over its life: from when it was placed to when it was cancelled, filled or fired. */
export type StopSpan = Readonly<{
  oid: number;
  coin: string;
  /** The side of the order: a sell (`A`) protects a long, a buy (`B`) a short. */
  side: 'B' | 'A';
  px: number;
  from: number;
  to: number;
  /** Coins it closes; null — the whole position (a position TP/SL). */
  size: number | null;
  /** RXN's Guard: counted as no stop of the trader's. */
  guard: boolean;
}>;

/**
 * The stops of `historicalOrders`: each trigger order of a stop kind that only reduces (or is the position's TP/SL), one
 * span per order over all its rows — its earliest placing, its last word, its smallest size. Hyperliquid tells an order
 * as an `open` row when it was placed and again with how it ended (`replay.ts` `orderEndsOf`): only one with no such row
 * still stands, to `readAt`; one that fired or filled `firedSlackMs` more. A rejected order never stood.
 */
export function stopSpansOf(body: unknown, readAt: number): StopSpan[] {
  if (!Array.isArray(body)) return [];
  const ends = orderEndsOf(body);
  const byOid = new Map<number, { coin: string; side: 'B' | 'A'; px: number; from: number; to: number; size: number | null; guard: boolean; rejected: boolean }>();
  for (const raw of body) {
    const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
    const o = r?.order && typeof r.order === 'object' ? (r.order as Record<string, unknown>) : null;
    if (!r || !o || o.isTrigger !== true || typeof o.coin !== 'string' || (o.side !== 'A' && o.side !== 'B')) continue;
    if (!/^stop/i.test(typeof o.orderType === 'string' ? o.orderType : '')) continue;
    if (o.reduceOnly !== true && o.isPositionTpsl !== true) continue;
    const oid = intOf(o.oid);
    const px = num(o.triggerPx);
    const placed = num(o.timestamp);
    if (oid === null || !(px > 0) || !Number.isFinite(placed)) continue;
    const said = num(r.statusTimestamp);
    const ended = ends.get(oid);
    // An `open` row tells the placing only: the order's own end is its last word, when there is one.
    const status = typeof r.status === 'string' ? (r.status === 'open' && ended ? ended.status : r.status) : '';
    const at = r.status === 'open' && ended ? ended.at : said;
    const end = status === 'open' ? readAt : (Number.isFinite(at) ? at : placed) + (status === 'filled' || status === 'triggered' ? DISCIPLINE.firedSlackMs : 0);
    const orig = num(o.origSz);
    const size = o.isPositionTpsl === true && !(orig > 0) ? null : orig > 0 ? orig : num(o.sz) > 0 ? num(o.sz) : null;
    const cloid = typeof o.cloid === 'string' ? o.cloid.toLowerCase() : '';
    const was = byOid.get(oid);
    const rejected = /rejected/i.test(status);
    if (!was) byOid.set(oid, { coin: o.coin, side: o.side, px, from: placed, to: end, size, guard: cloid.startsWith(GUARD_TAG), rejected });
    else {
      was.from = Math.min(was.from, placed);
      was.to = Math.max(was.to, end);
      was.size = was.size === null ? size : size === null ? was.size : Math.min(was.size, size);
      was.rejected = was.rejected || rejected;
    }
  }
  const out: StopSpan[] = [];
  for (const [oid, s] of byOid) if (!s.rejected && s.to >= s.from) out.push({ oid, coin: s.coin, side: s.side, px: s.px, from: s.from, to: s.to, size: s.size, guard: s.guard });
  return out.sort((a, b) => a.from - b.from || a.oid - b.oid);
}

/** The oldest moment `historicalOrders` reaches: null — every order the account has (fewer than Hyperliquid keeps), or not an answer. */
export function ordersFromOf(body: unknown): number | null {
  if (!Array.isArray(body) || body.length < DISCIPLINE.ordersKept) return null;
  let oldest = Number.POSITIVE_INFINITY;
  for (const raw of body) {
    const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
    const said = num(r?.statusTimestamp);
    if (Number.isFinite(said)) oldest = Math.min(oldest, said);
  }
  return Number.isFinite(oldest) ? oldest : null;
}

export type StopKind = 'from-open' | 'late' | 'none' | 'short' | 'gap' | 'unknown';

/**
 * A closed trade's stop: `from-open` with its first and last trigger; `late` — none stood within `stopWithinMs` of the
 * first fill though one came later; `none` — no stop of the trader's ever stood over it; `short` — the stops stood for
 * less than the whole position at some moment; `gap` — at some moment none stood; `unknown` — its orders are older than
 * the orders read (`ordersFrom`), or the orders were not read.
 */
export type StopVerdict = Readonly<{ kind: StopKind; first: number | null; last: number | null; oids: readonly number[] }>;

/** The position's size after the trade's fills up to `t`. */
function heldAt(trade: ReplayTrade, t: number): number {
  let held = 0;
  for (const p of trade.pieces) {
    if (p.fill.time > t) break;
    held = p.kind === 'open' || p.kind === 'add' ? held + p.qty : held - p.qty;
  }
  return Math.max(0, held);
}

export function stopOfTrade(trade: ReplayTrade, spans: readonly StopSpan[] | null, ordersFrom: number | null): StopVerdict {
  const unknown: StopVerdict = { kind: 'unknown', first: null, last: null, oids: [] };
  if (trade.closedAt === null || spans === null || (ordersFrom !== null && ordersFrom > trade.openedAt)) return unknown;
  const closedAt = trade.closedAt;
  const against = trade.side === 'long' ? 'A' : 'B';
  const mine = spans.filter((s) => s.coin === trade.coin && s.side === against && !s.guard && s.from < closedAt && s.to > trade.openedAt);
  const none = (kind: StopKind): StopVerdict => ({ kind, first: null, last: null, oids: [] });
  if (!mine.length) return none('none');
  const first = Math.min(trade.openedAt + DISCIPLINE.stopWithinMs, closedAt - 1);
  const moments = [...new Set([first, ...trade.pieces.map((p) => p.fill.time), ...mine.flatMap((s) => [s.from, s.to, s.to + DISCIPLINE.stopGapMs])])].filter((t) => t >= first && t < closedAt).sort((a, b) => a - b);
  const used = new Set<number>();
  let firstPx: number | null = null;
  let lastPx: number | null = null;
  for (const t of moments) {
    const need = heldAt(trade, t);
    if (need <= 0) continue;
    // A stop gone at `to` and another placed within `stopGapMs` after it: one stop moved, the position never bare.
    const standing = mine.filter((s) => s.from <= t && (t < s.to || (t < s.to + DISCIPLINE.stopGapMs && mine.some((n) => n !== s && n.from >= s.to && n.from <= s.to + DISCIPLINE.stopGapMs))));
    const have = standing.reduce((sum, s) => sum + (s.size === null ? Number.POSITIVE_INFINITY : s.size), 0);
    if (have >= need * (1 - 1e-9)) {
      for (const s of standing) used.add(s.oid);
      const px = trade.side === 'long' ? Math.max(...standing.map((s) => s.px)) : Math.min(...standing.map((s) => s.px));
      if (firstPx === null) firstPx = px;
      lastPx = px;
      continue;
    }
    if (t === first && !standing.length) return none('late');
    return none(standing.length ? 'short' : 'gap');
  }
  if (firstPx === null) return none('late');
  return { kind: 'from-open', first: firstPx, last: lastPx, oids: [...used].sort((a, b) => a - b) };
}

/* ------------------------------------------------------------- trades -- */

/** Every trade of the fills, every market, oldest opening first: the closed ones and those still open. */
export function tradesOf(fills: readonly ReplayFill[]): ReplayTrade[] {
  const coins = [...new Set(fills.map((f) => f.coin))];
  return coins.flatMap((coin) => replayTradesOf(fills, coin)).sort((a, b) => a.openedAt - b.openedAt || a.coin.localeCompare(b.coin));
}

/** A trade's name in a link: its opening and closing moments and its market (a HIP-3 market's colon as a dot). */
export const tradeKeyOf = (t: Pick<ReplayTrade, 'coin' | 'openedAt' | 'closedAt'>): string => `${t.openedAt}-${t.closedAt ?? 'open'}-${t.coin.replace(':', '.')}`;

export function parseTradeKey(raw: unknown): Readonly<{ coin: string; openedAt: number; closedAt: number }> | null {
  if (typeof raw !== 'string') return null;
  const m = /^(\d{12,14})-(\d{12,14})-([A-Za-z0-9.]{1,27})$/.exec(raw);
  if (!m) return null;
  const coin = m[3]!.replace('.', ':');
  const openedAt = Number(m[1]);
  const closedAt = Number(m[2]);
  if (!REPLAY_COIN.test(coin) || !Number.isSafeInteger(openedAt) || !Number.isSafeInteger(closedAt) || closedAt < openedAt) return null;
  return { coin, openedAt, closedAt };
}

/** A closed trade as a list shows it. */
export type TradeLine = Readonly<{
  key: string;
  coin: string;
  side: ReplaySide;
  openedAt: number;
  closedAt: number;
  entry: number;
  exit: number;
  /** The most it held, in dollars at its entry. */
  peakValue: number;
  /** Price PnL less both fees — before funding, which only the receipt reads. */
  net: number;
  /** `net` over `peakValue`. */
  netPct: number;
  end: ReplayEnd;
  stop: StopKind;
  /** The stop's first trigger, when it stood from the opening. */
  stopPx: number | null;
  liquidated: boolean;
}>;

const liquidatedIn = (t: ReplayTrade): boolean => t.pieces.some((p) => p.fill.liquidation);

function lineOf(t: ReplayTrade, orders: unknown, stop: StopVerdict): TradeLine {
  const net = t.pnl - t.fees;
  return {
    key: tradeKeyOf(t),
    coin: t.coin,
    side: t.side,
    openedAt: t.openedAt,
    closedAt: t.closedAt!,
    entry: t.entry,
    exit: t.exit ?? t.entry,
    peakValue: t.peakValue,
    net,
    netPct: t.peakValue > 0 ? net / t.peakValue : 0,
    end: endOfTrade(t, levelsOfTrade(orders, t)),
    stop: stop.kind,
    stopPx: stop.kind === 'from-open' ? stop.first : null,
    liquidated: liquidatedIn(t),
  };
}

/* ----------------------------------------------------------- drawdown -- */

export type Drawdown = Readonly<{
  usd: number;
  /** As a share of the account's value at the high it fell from, with what was added before the low; null — no value there to measure against. */
  pct: number | null;
  /** The high and the low: moments. */
  peakAt: number | null;
  lowAt: number | null;
}>;

const valueAt = (line: Series, t: number): number | null => {
  let v: number | null = null;
  for (const [at, x] of line) {
    if (at > t) break;
    v = x;
  }
  return v;
};

/**
 * The deepest fall of the account's PnL line within `[from, to]`: the finest of Hyperliquid's windows that reaches back
 * to `from` (day, week, month, all time), its points in the window and the last one before it. Null — no history read,
 * or no point in the window.
 */
export function drawdownIn(history: History | null, from: number, to: number): Drawdown | null {
  if (!history) return null;
  const windows = [history.day, history.week, history.month, history.allTime];
  const w = windows.find((x) => (x.pnl[0]?.[0] ?? Number.POSITIVE_INFINITY) <= from) ?? history.allTime;
  const before = w.pnl.filter(([at]) => at <= from).at(-1);
  const line: [number, number][] = [...(before ? [before] : []), ...w.pnl.filter(([at]) => at > from && at <= to)].map(([a, v]) => [a, v]);
  if (!line.length) return null;
  const usd = drawdownOf(line);
  let peak = Number.NEGATIVE_INFINITY;
  let peakAt: number | null = null;
  let best = { usd: 0, peakAt: null as number | null, lowAt: null as number | null };
  for (const [at, v] of line) {
    if (v > peak) {
      peak = v;
      peakAt = at;
    }
    if (peak - v > best.usd) best = { usd: peak - v, peakAt, lowAt: at };
  }
  const value = best.peakAt === null ? null : valueAt(w.value, best.peakAt);
  const low = best.lowAt === null ? null : valueAt(w.value, best.lowAt);
  // Money added between the high and the low was at stake too: the account's value went up by more than its PnL line did.
  // Counted, a fall is never more than all the money the account had in it — a top-up lost after the high is no 1 000 %.
  const added = value !== null && low !== null ? Math.max(0, low - value + best.usd) : 0;
  const base = value === null ? null : value + added;
  return { usd, pct: usd > 0 && base !== null && base > 0 ? usd / base : usd === 0 ? 0 : null, peakAt: best.peakAt, lowAt: best.lowAt };
}

/* ------------------------------------------------------------- months -- */

const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;

/** A calendar month in UTC, as `2026-11`: its first and its last millisecond; null — not one. */
export function monthWindow(raw: unknown): Readonly<{ month: string; from: number; to: number }> | null {
  if (typeof raw !== 'string') return null;
  const m = MONTH.exec(raw);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1;
  if (y < 2023 || y > 2100) return null;
  return { month: raw, from: Date.UTC(y, mo, 1), to: Date.UTC(y, mo + 1, 1) - 1 };
}

/** The month of a moment, UTC: `2026-11`. */
export const monthOf = (t: number): string => new Date(t).toISOString().slice(0, 7);

/** The month before and after one: `2026-10`, `2026-12`. */
export function monthStep(month: string, by: number): string {
  const w = monthWindow(month);
  if (!w) return month;
  const d = new Date(w.from);
  return monthOf(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + by, 1));
}

/* ----------------------------------------------------------- the score -- */

export type Discipline = Readonly<{
  v: 1;
  address: string;
  /** The window asked: all fills read, or a month. */
  window: Readonly<{ from: number; to: number; month: string | null }>;
  /** The first and the last fill of the trades counted; null — no closed trade in the window. */
  period: Readonly<{ first: number; last: number; days: number }> | null;
  /** Closed in the window; still open when read. */
  trades: number;
  open: number;
  fills: number;
  stops: Readonly<{
    /** Trades whose stop stood from the opening over those whose stop is known; too few known — «not enough fills». */
    share: number | NotEnough;
    fromOpen: number;
    known: number;
    unknown: number;
    without: Readonly<Record<'late' | 'none' | 'short' | 'gap', number>>;
  }>;
  drawdown: Drawdown | null;
  liquidations: number;
  history: Readonly<{
    /** Every fill of the window was read. */
    whole: boolean;
    /** The oldest fill read, when the window reaches further back than it. */
    seenFrom: number | null;
    /** The oldest order read, when Hyperliquid kept no older one. */
    ordersFrom: number | null;
  }>;
  /** Closed trades of the window, newest first: at most `DISCIPLINE.recent`. */
  recent: readonly TradeLine[];
}>;

export type DisciplineInput = Readonly<{
  address: string;
  /** `userFills` / `userFillsByTime` answers, any order, pages merged. */
  fills: readonly unknown[];
  /** False — the fills read stop short (a full page, or the last `visibleFills`): the oldest one bounds the window. */
  fillsWhole: boolean;
  /** `historicalOrders`; null — not read. */
  orders: unknown;
  /** `portfolio`; null — not read. */
  portfolio: unknown;
  window: Readonly<{ from: number; to: number; month: string | null }>;
  readAt: number;
}>;

/** The fills of an answer or of several pages: each fill once (by its trade id, hash and moment). */
export function fillsOf(bodies: readonly unknown[], user: string): ReplayFill[] {
  const seen = new Map<string, ReplayFill>();
  for (const body of bodies) for (const f of parseReplayFills(body, user)) seen.set(`${f.tid ?? ''}:${f.hash ?? ''}:${f.time}:${f.coin}:${f.px}:${f.sz}:${f.side}`, f);
  return [...seen.values()];
}

export function disciplineOf(input: DisciplineInput): Discipline {
  const fills = fillsOf(input.fills, input.address);
  const oldest = fills.length ? Math.min(...fills.map((f) => f.time)) : null;
  const seenFrom = !input.fillsWhole && oldest !== null && oldest > input.window.from ? oldest : null;
  const spans = input.orders === null ? null : stopSpansOf(input.orders, input.readAt);
  const ordersFrom = ordersFromOf(input.orders);
  const all = tradesOf(fills);
  const closed = all.filter((t) => t.closedAt !== null && t.closedAt >= input.window.from && t.closedAt <= input.window.to && (seenFrom === null || t.openedAt >= seenFrom));
  const open = all.filter((t) => t.closedAt === null).length;
  const verdicts = closed.map((t) => stopOfTrade(t, spans, ordersFrom));
  const known = verdicts.filter((v) => v.kind !== 'unknown');
  const fromOpen = known.filter((v) => v.kind === 'from-open').length;
  const count = (k: StopKind) => verdicts.filter((v) => v.kind === k).length;
  const first = closed.length ? Math.min(...closed.map((t) => t.openedAt)) : null;
  const last = closed.length ? Math.max(...closed.map((t) => t.closedAt!)) : null;
  const ddFrom = Math.max(input.window.from, seenFrom ?? Number.NEGATIVE_INFINITY);
  const counted = new Set(closed.flatMap((t) => t.pieces.map((p) => p.fill)));
  return {
    v: 1,
    address: input.address,
    window: input.window,
    period: first !== null && last !== null ? { first, last, days: Math.max(1, Math.ceil((last - first) / DAY)) } : null,
    trades: closed.length,
    open,
    fills: counted.size,
    stops: {
      share: known.length >= DISCIPLINE.minTrades ? fromOpen / known.length : NOT_ENOUGH,
      fromOpen,
      known: known.length,
      unknown: verdicts.length - known.length,
      without: { late: count('late'), none: count('none'), short: count('short'), gap: count('gap') },
    },
    drawdown: drawdownIn(parseHistory(input.portfolio), Number.isFinite(ddFrom) ? ddFrom : 0, Math.min(input.window.to, input.readAt)),
    liquidations: closed.filter(liquidatedIn).length,
    history: { whole: seenFrom === null && (ordersFrom === null || first === null || ordersFrom <= first), seenFrom, ordersFrom },
    recent: closed
      .map((t, i) => [t, verdicts[i]!] as const)
      .sort((a, b) => b[0].closedAt! - a[0].closedAt!)
      .slice(0, DISCIPLINE.recent)
      .map(([t, v]) => lineOf(t, input.orders, v)),
  };
}

/* ------------------------------------------------------------ receipt -- */

export type ReceiptFillLine = Readonly<{ time: number; side: 'B' | 'A'; px: number; sz: number; fee: number; hash: string | null; liquidation: boolean }>;

/** One closed trade alone: what a card and its page say. */
export type TradeReceipt = Readonly<{
  v: 1;
  address: string;
  key: string;
  coin: string;
  side: ReplaySide;
  openedAt: number;
  closedAt: number;
  entry: number;
  exit: number;
  peak: number;
  peakValue: number;
  /** Price PnL, both fees, funding (paid below zero) and the net of them; funding null — not read. */
  pnl: number;
  fees: number;
  funding: number | null;
  net: number;
  netPct: number;
  end: ReplayEnd;
  stop: StopVerdict;
  /**
   * The deepest the price went against the average entry while the trade was open, as a share of it and in dollars at the
   * most held; from the candles over the trade (`interval`) and its own fills. A candle that holds the opening or the
   * close may hold moments outside the trade: the depth can read deeper than it was, never shallower. Null — no candles.
   */
  drawdown: Readonly<{ pct: number; usd: number; px: number; interval: string }> | null;
  liquidated: boolean;
  fills: readonly ReceiptFillLine[];
}>;

/** At most this many fills on a receipt: a trade of hundreds of fills is told by its first and last ones. */
export const RECEIPT_FILLS = 40;

export type ReceiptInput = Readonly<{
  address: string;
  key: Readonly<{ coin: string; openedAt: number; closedAt: number }>;
  fills: readonly unknown[];
  orders: unknown;
  funding: unknown;
  candles: unknown;
  interval: string;
  readAt: number;
}>;

/** The receipt of the closed trade the key names: null — the fills hold no such trade. */
export function receiptOf(input: ReceiptInput): TradeReceipt | null {
  const fills = fillsOf(input.fills, input.address);
  const trade = replayTradesOf(fills, input.key.coin).find((t) => t.openedAt === input.key.openedAt && t.closedAt === input.key.closedAt);
  if (!trade || trade.closedAt === null) return null;
  const spans = input.orders === null ? null : stopSpansOf(input.orders, input.readAt);
  const stop = stopOfTrade(trade, spans, ordersFromOf(input.orders));
  const fundingRows = input.funding === null ? null : fundingOfTrade(parseReplayFunding(input.funding), trade);
  const funding = fundingRows === null ? null : fundingRows.reduce((s, r) => s + r.usdc, 0);
  const net = trade.pnl - trade.fees + (funding ?? 0);
  const candles = parseReplayCandles(input.candles).filter(([t]) => t <= trade.closedAt! && t >= trade.openedAt - candleSpanOf(input.interval));
  const prices = [...candles.map(([, , h, l]) => (trade.side === 'long' ? l : h)), ...trade.pieces.map((p) => p.fill.px)];
  let drawdown: TradeReceipt['drawdown'] = null;
  if (candles.length) {
    const worst = trade.side === 'long' ? Math.min(...prices) : Math.max(...prices);
    const pct = Math.max(0, trade.side === 'long' ? (trade.entry - worst) / trade.entry : (worst - trade.entry) / trade.entry);
    drawdown = { pct, usd: pct * trade.peakValue, px: worst, interval: input.interval };
  }
  const pieces = trade.pieces.map((p) => p.fill);
  const shown = pieces.length > RECEIPT_FILLS ? [...pieces.slice(0, RECEIPT_FILLS / 2), ...pieces.slice(-RECEIPT_FILLS / 2)] : pieces;
  return {
    v: 1,
    address: input.address,
    key: tradeKeyOf(trade),
    coin: trade.coin,
    side: trade.side,
    openedAt: trade.openedAt,
    closedAt: trade.closedAt,
    entry: trade.entry,
    exit: trade.exit ?? trade.entry,
    peak: trade.peak,
    peakValue: trade.peakValue,
    pnl: trade.pnl,
    fees: trade.fees,
    funding,
    net,
    netPct: trade.peakValue > 0 ? net / trade.peakValue : 0,
    end: endOfTrade(trade, levelsOfTrade(input.orders, trade)),
    stop,
    drawdown,
    liquidated: liquidatedIn(trade),
    fills: shown.map((f) => ({ time: f.time, side: f.side, px: f.px, sz: f.sz, fee: f.fee, hash: f.hash, liquidation: f.liquidation })),
  };
}

const SPANS: Readonly<Record<string, number>> = { '1m': 60_000, '3m': 180_000, '5m': 300_000, '15m': 900_000, '30m': 1_800_000, '1h': 3_600_000, '2h': 7_200_000, '4h': 14_400_000, '8h': 28_800_000, '12h': 43_200_000, '1d': DAY };
const candleSpanOf = (interval: string): number => SPANS[interval] ?? 60_000;
