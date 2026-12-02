/**
 * The Practice league's fills as RXN's server decides them, from Hyperliquid's own one-minute candles: whether a
 * fill's price stood in its minute, the price a fill without the market's price of its moment counts at, the first minute
 * the market reached a resting order, the fill RXN books there, whether a fill the browser said for an order stands, and
 * the funding rates the count takes.
 *
 * - **A fill's minute** (`priceOk`): a price the market traded in the candle of its moment — the one before only in a
 *   minute's first two seconds — on the trader's worse side only, with no slack: a buy never under the low, a sell never
 *   over the high. Paying more than the market is the trader's loss and stands.
 * - **No price of its moment** (`worstOfMinute`): a fill that came on time without the market's price when it came counts
 *   at the worst of its minute for the trader — a buy at the high, a sell at the low — never at a price picked from it.
 * - **A resting order** (`firstReach`, `reaches`, `bookPriceOf`, `bookLineOf`): it fills at the first minute the market
 *   reached it as Demo fills it — a limit only once the price traded through its price (`LIMIT_FILL`: a candle that went
 *   past it, never one that only touched it); a stop, a take profit or a stop loss at a touch — a candle whose range holds
 *   its price, or one that opened past it from the close before (a gap). It fills at its own price, or past a gap at the
 *   open, whichever is the worse for the holder; RXN books that fill at the end of the minute.
 * - **Whole minutes only** (`wholeFrom`, `marketDecides`): a minute's candle says nothing of where in the minute the price
 *   was, so the market decides an order only from the first whole minute it rested — never in the minute it was first
 *   seen in (an exit: nor in the minute its position last changed in), part of which passed before it was there. RXN books
 *   no fill of its own there, and a fill said there is taken as a fill by hand: at no better than the market's price
 *   when it came.
 * - **A fill said for an order** (`fillsOrder`, `claimStands`): of its market, kind and side, at most its size (an exit of
 *   the whole position: one that leaves it flat), and at a price never better for the trader than the order's — worse by
 *   `ORDER_SLACK` at most. It stands only at the minute the market first reached the order (or the next one, where a fill
 *   played back is written at its minute's end) and at a price no better than RXN's own fill there.
 * - **Funding rates** (`ratesOf`): Hyperliquid's own rate of each hour; one past `RATE_MOST` an hour is no rate the venue
 *   pays and is left out.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import type { PracticeLine } from './league.ts';

/** The candles a fill's price is checked against: one minute. */
export const CANDLE_MS = 60_000;
/** A fill this close after a minute's start may carry the price of the minute that just ended. */
export const EDGE_MS = 2_000;
/** A fill said for an order may be worse than the order's price by this share — a stop's slippage — never better. */
export const ORDER_SLACK = 0.001;
/** No hour's funding Hyperliquid pays is past this rate. */
export const RATE_MOST = 0.04;
/**
 * The hour Hyperliquid pays funding on — the count's own hour (`league.ts` `MARK_MS`, a test holds the two together).
 * Kept here so Demo, which takes `LIMIT_FILL` from this module, draws in none of the league's count.
 */
export const FUNDING_HOUR_MS = 3_600_000;

/** A candle as `candleSnapshot` writes it: its start, high and low, and its open and close. */
export type Candle = Readonly<{ t: number; h: number; l: number; o?: number; c?: number }>;

/** Candles from `candleSnapshot`'s answer, oldest first; anything else left out. */
export function candlesOf(body: unknown): Candle[] {
  if (!Array.isArray(body)) return [];
  const out: Candle[] = [];
  for (const raw of body) {
    const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
    const t = Number(r?.t);
    const h = Number(r?.h);
    const l = Number(r?.l);
    const o = Number(r?.o);
    const c = Number(r?.c);
    if (Number.isFinite(t) && h > 0 && l > 0 && h >= l) out.push({ t, h, l, ...(o > 0 ? { o } : {}), ...(c > 0 ? { c } : {}) });
  }
  return out.sort((a, b) => a.t - b.t);
}

/**
 * How a resting limit fills — in Demo (`lib/practice/rules.ts`, the paper account's `limit_fill`) and on RXN's server
 * (`reaches`) alike: only once the price trades through it. A touch says nothing of the queue in the book.
 */
export const LIMIT_FILL = 'through' as const;

/**
 * The price a stop, take profit or stop loss triggers on in the league — in Demo on a device in the Practice league
 * (`lib/practice/engine.ts`) and on RXN's server (`reaches`, Hyperliquid's one-minute candles of trades) alike: the last
 * trade price. Never the mark: a wick of trades the mark never reached would fill one order on the server and not in Demo.
 */
export const LEAGUE_TRIGGER = 'last' as const;

/**
 * An order's kind as the browser sends it: an entry `limit` (fills once the price trades through it), an entry `stop`
 * (fills at a touch of its trigger — a stop-limit whose limit takes at its trigger too), or an `exit` (a take profit or
 * stop loss, at a touch).
 */
export type OrderKind = 'limit' | 'stop' | 'exit';
export const ORDER_KINDS: readonly OrderKind[] = ['limit', 'stop', 'exit'];

/**
 * A resting order as the browser sends it: its market, the price it would fill at, the side it fills on, and its kind —
 * an entry (a limit or a stop, of its size) or an exit (a take profit or stop loss: of its size, or of the whole position).
 * `limit` — a stop-limit's limit, at or past its trigger on the side it fills (a buy's at or over it): it fills at the
 * trigger as a stop does, but never past its limit — a gap past the limit wakes it as a limit there (`firstReach`).
 */
export type RestingOrder = Readonly<{ coin: string; px: number; side: 'buy' | 'sell'; size: number | null; kind: OrderKind; limit?: number }>;

const keyNum = (x: number) => Number(x.toPrecision(10));

export const orderKeyOf = (o: RestingOrder): string =>
  `${o.coin}|${o.kind}|${o.side}|${keyNum(o.px)}|${o.size === null ? '*' : keyNum(o.size)}${o.kind === 'stop' && o.limit !== undefined ? `|${keyNum(o.limit)}` : ''}`;

export const orderOfKey = (key: string): RestingOrder | null => {
  const m = /^(.+)\|(limit|stop|exit)\|(buy|sell)\|([\d.e+-]+)\|([\d.e+-]+|\*)(?:\|([\d.e+-]+))?$/.exec(key);
  if (!m || (m[6] !== undefined && m[2] !== 'stop')) return null;
  return { coin: m[1]!, kind: m[2] as RestingOrder['kind'], side: m[3] as RestingOrder['side'], px: Number(m[4]), size: m[5] === '*' ? null : Number(m[5]), ...(m[6] !== undefined ? { limit: Number(m[6]) } : {}) };
};

/** Whether `px` is past a stop-limit's limit on its side — a buy's over it, a sell's under it: no fill of it there. */
const pastLimit = (side: 'buy' | 'sell', px: number, limit: number): boolean => (side === 'buy' ? px > limit * (1 + TINY) : px < limit * (1 - TINY));

/** The kind of order a journal line is the fill of. */
const KIND_OF: Readonly<Record<string, OrderKind>> = { limit: 'limit', stop: 'stop', stop_limit: 'stop', take_profit: 'exit', stop_loss: 'exit' };
/** The kind of order a journal line can be the fill of; null — a line of no order (a market fill, a close, a liquidation). */
export const kindOfLine = (what: string): OrderKind | null => KIND_OF[what] ?? null;
/** Two prices one: a float's last digits apart. */
const TINY = 1e-9;

/** Whether `px` is no better for the trader than `than`: a buy at or above it, a sell at or under it. */
export const noBetter = (side: 'buy' | 'sell', px: number, than: number): boolean => (side === 'buy' ? px >= than * (1 - TINY) : px <= than * (1 + TINY));

/**
 * Whether a line is the fill of an order: of its market, kind and side; an entry or a sized exit at most its size, an
 * exit of the whole position a line that leaves it flat; at a price never better for the trader than the order's, and
 * worse by `ORDER_SLACK` at most — a stop-limit's, by as far as its limit.
 */
export function fillsOrder(line: PracticeLine, o: RestingOrder): boolean {
  const kind = kindOfLine(line.what);
  if (!kind || line.side === null || o.coin !== line.coin || o.kind !== kind || o.side !== line.side) return false;
  const size = Number(line.size);
  if (o.size === null ? !(kind === 'exit' && Number(line.after) === 0) : !(size > 0 && size <= o.size * (1 + 1e-6))) return false;
  const px = Number(line.price);
  if (!(px > 0) || !noBetter(o.side, px, o.px)) return false;
  return o.kind === 'stop' && o.limit !== undefined ? !pastLimit(o.side, px, o.limit) : Math.abs(px - o.px) <= o.px * ORDER_SLACK;
}

/** The candles of a fill's moment: its minute's, and the one before in a minute's first two seconds. Null — not there yet. */
function minuteOf(t: number, candles: readonly Candle[]): Readonly<{ lo: number; hi: number }> | null {
  const at = Math.floor(t / CANDLE_MS) * CANDLE_MS;
  const near = candles.filter((c) => c.t === at || (c.t === at - CANDLE_MS && t - at < EDGE_MS));
  if (!near.some((c) => c.t === at)) return null;
  return { lo: Math.min(...near.map((c) => c.l)), hi: Math.max(...near.map((c) => c.h)) };
}

/**
 * Whether a fill's price stood on Hyperliquid at its moment: within the one-minute candle of that moment — the one before
 * only for a fill in a minute's first two seconds — on the trader's worse side only, with no slack: a buy at or over the
 * low, a sell at or under the high; paying more than the market is the trader's loss and stands. A liquidation, which
 * names no side, within it. Null — no candle of that moment: not known yet.
 */
export function priceOk(line: PracticeLine, candles: readonly Candle[]): boolean | null {
  if (line.what === 'funding' || line.what === 'reset') return true;
  const px = Number(line.price);
  const m = minuteOf(line.t, candles);
  if (!m) return null;
  if (line.side === 'buy') return px >= m.lo;
  if (line.side === 'sell') return px <= m.hi;
  return px >= m.lo && px <= m.hi;
}

/**
 * The price a fill counts at no better than when the market's price of its moment is not known: the worst of its minute
 * for the trader — a buy the high, a sell the low. Null — a line of no side, or no candle of that moment yet.
 */
export function worstOfMinute(line: PracticeLine, candles: readonly Candle[]): number | null {
  if (line.side !== 'buy' && line.side !== 'sell') return null;
  const m = minuteOf(line.t, candles);
  if (!m) return null;
  return line.side === 'buy' ? m.hi : m.lo;
}

/** Where the market reached an order: the minute; past a gap, the open (else null); `limit` — a stop-limit filled as the limit a gap woke. */
export type Reach = Readonly<{ t: number; gap: number | null; limit?: true }>;

/** What decides whether the market reached an order: its price, the side it fills on, its kind, and a stop-limit's limit. */
export type OrderPrice = Readonly<{ px: number; side: 'buy' | 'sell'; kind: OrderKind; limit?: number }>;

/**
 * Whether a candle reached an order as Demo fills it — `prev`, the candle before it. A limit only once the price went
 * through its price (`LIMIT_FILL`): a buy's under it, a sell's over it — a wick exactly to it is no fill; it fills at its
 * own price (`gap` null). A stop, a take profit or a stop loss at a touch: a range that holds its price, or an open past
 * it from the close before (`gap`: that open). Null — not reached in it.
 */
export function reaches(o: OrderPrice, c: Candle, prev: Candle | null): Reach | null {
  if (o.kind === 'limit') return (o.side === 'buy' ? c.l < o.px * (1 - TINY) : c.h > o.px * (1 + TINY)) ? { t: c.t, gap: null } : null;
  // Opened past it from the close before: it fills at the open — never at its own price inside a range it gapped over.
  const before = prev?.c;
  if (before !== undefined && c.o !== undefined && (before - o.px) * (c.o - o.px) < 0) return { t: c.t, gap: c.o };
  return c.l <= o.px && o.px <= c.h ? { t: c.t, gap: null } : null;
}

/**
 * The first whole minute at or after `t`: where the market decides an order from that was there only from `t` — first
 * seen then, or an exit whose position changed then. The minute `t` falls inside began before the order was there, and its
 * candle cannot tell the part after `t` from the part before: a low before the order came is no fill of it.
 */
export const wholeFrom = (t: number): number => Math.ceil(t / CANDLE_MS) * CANDLE_MS;

/**
 * Whether the market decides a fill said at `t` for an order there only from `since` (`wholeFrom`): its moment in a whole
 * minute the order rested. False — said in the minute the order came in: a fill by hand, at no better than the market's
 * price when it came (`ref`), as any line without an order.
 */
export const marketDecides = (t: number, since: number): boolean => t >= wholeFrom(since);

/**
 * The first minute from `from` up to `to` in which the market reached an order (`reaches`) — whole minutes only: from the
 * first that starts at or after `from` (`wholeFrom`). A stop-limit a gap opened past its limit is woken there as a limit
 * at its limit, as Demo wakes it: it fills once the price trades through that limit — later in that minute or after.
 * Null — not in the candles there are.
 */
export function firstReach(o: OrderPrice, candles: readonly Candle[], from: number, to: number): Reach | null {
  const start = wholeFrom(from);
  let prev: Candle | null = null;
  let woke: OrderPrice | null = null;
  for (const c of candles) {
    if (c.t < start - CANDLE_MS) continue;
    if (c.t > to) break;
    if (c.t >= start) {
      if (woke) {
        if (reaches(woke, c, prev)) return { t: c.t, gap: null, limit: true };
      } else {
        const reach = reaches(o, c, prev);
        if (reach && o.kind === 'stop' && o.limit !== undefined && reach.gap !== null && pastLimit(o.side, reach.gap, o.limit)) {
          woke = { px: o.limit, side: o.side, kind: 'limit' };
          if (reaches(woke, c, prev)) return { t: c.t, gap: null, limit: true };
        } else if (reach) return reach;
      }
    }
    prev = c;
  }
  return null;
}

/**
 * The price an order fills at where the market reached it: its own — or past a gap, the open, whichever is the worse for
 * the holder; a stop-limit woken past its limit, at its limit.
 */
export const bookPriceOf = (o: RestingOrder, reach: Reach): number =>
  reach.limit && o.limit !== undefined ? o.limit : reach.gap === null ? o.px : o.side === 'buy' ? Math.max(o.px, reach.gap) : Math.min(o.px, reach.gap);

/** The fill RXN books for an order the market reached (`firstReach`): at `bookPriceOf`, at the end of that minute. */
export function bookLineOf(key: string, reach: Reach, at: number): (PracticeLine & Readonly<{ at: number }>) | null {
  const o = orderOfKey(key);
  if (!o) return null;
  return {
    id: `book:${key}:${reach.t}`,
    coin: o.coin,
    t: reach.t + CANDLE_MS - 1,
    what: 'order',
    side: o.side,
    price: String(bookPriceOf(o, reach)),
    size: o.size === null ? null : String(o.size),
    fee: '0',
    realised: '0',
    after: '0',
    book: o.kind === 'exit' ? 'exit' : 'entry',
    at,
  };
}

/**
 * Whether a fill said for an order stands where the market first reached it: in that minute or the next (a fill played
 * back is written at its minute's end), at a price no better for the trader than RXN's own fill there. Otherwise RXN's own
 * fill stands in its place.
 */
export function claimStands(line: PracticeLine, o: RestingOrder, reach: Reach | null): boolean {
  if (!reach || line.side !== o.side) return false;
  const minute = Math.floor(line.t / CANDLE_MS) * CANDLE_MS;
  return minute >= reach.t && minute <= reach.t + CANDLE_MS && noBetter(o.side, Number(line.price), bookPriceOf(o, reach));
}

/** A market's funding as `fundingHistory` writes it: each payment's hour (its moment, to the hour) and its rate, within `RATE_MOST`. */
export function ratesOf(body: unknown): Map<number, number> {
  const out = new Map<number, number>();
  if (!Array.isArray(body)) return out;
  for (const raw of body) {
    const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
    const t = Number(r?.time);
    const rate = Number(r?.fundingRate);
    if (Number.isFinite(t) && t > 0 && Number.isFinite(rate) && Math.abs(rate) <= RATE_MOST) out.set(Math.floor(t / FUNDING_HOUR_MS) * FUNDING_HOUR_MS, rate);
  }
  return out;
}
