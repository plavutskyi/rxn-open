/**
 * The Practice league's orders, done by the server from the market. The page says only what the player wants —
 * place an order, cancel one, start the account again — and never a fill, a price it filled at, a position or a moment:
 * the server stamps each with when it came, and fills it from Hyperliquid's own prices strictly after that.
 *
 * - **Market** — at the market's mid read after it came, worse by the Demo's slippage, at the taker's fee.
 * - **Resting orders** (limit, stop, stop-limit, take profit, stop loss) — on the first whole minute after they came whose
 *   candle reached them (`league-fills.ts` `firstReach`: a limit only once the price traded through it, a trigger at a
 *   touch of the last trade price), at their price or, past a gap, at the minute's open; a limit already through the
 *   market when it came fills then, as a market order no worse than its price.
 * - **Riding on an entry** (`on`) — a take profit or stop loss placed with an entry counts only from the first whole minute
 *   after that entry filled; on no fill, never.
 * - **Cancelled** — from when it came; the minute it came in is still the market's (its candle cannot tell a touch from the
 *   cancel).
 * - **The minute it was reached in** (`fillAt`) cannot be ordered against what the page said in it, so the worse for the
 *   player is taken, judged by the position as that minute began: a level against the player at its start (a close said
 *   after a stop's touch closes nothing more), one in the player's favour at its end and of no more than that position —
 *   and not at all in the minute it was cancelled in. An order that only closes, with nothing to close as the minute began,
 *   does not fill in it (`deadAt`).
 * - **A change** of an order (`replaces`) counts only once the order it moves did not fill: never both.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */
import { bookPriceOf, CANDLE_MS, firstReach, wholeFrom, type Candle, type Reach, type RestingOrder } from './league-fills.ts';
import type { PracticeLine } from './league.ts';

export type IntentKind = 'market' | 'limit' | 'stop' | 'stop_limit' | 'take_profit' | 'stop_loss';
export const INTENT_KINDS: readonly IntentKind[] = ['market', 'limit', 'stop', 'stop_limit', 'take_profit', 'stop_loss'];

/** An order as the server keeps it: what the page asked, and when it came by the server's clock. */
export type ServerOrder = Readonly<{
  /** The page's own name for it: one order a name, never taken twice. */
  cid: string;
  coin: string;
  kind: IntentKind;
  side: 'buy' | 'sell';
  /** Its size; null — a take profit or stop loss of the whole position. */
  size: number | null;
  /** A limit's price (a stop-limit's limit). */
  px: number | null;
  /** A stop's, take profit's or stop loss's trigger. */
  trigger: number | null;
  /** Closes only: never opens or grows a position. */
  reduceOnly: boolean;
  /** The entry it rides on: counts only once that entry filled. */
  on: string | null;
  /** The order it moves (a change of price or size): counts only once that one did not fill — never both. */
  replaces: string | null;
  /** When it came, by the server's clock. */
  placedAt: number;
}>;

/** What the server decided of an order. */
export type OrderWord = Readonly<{ state: 'rest' } | { state: 'filled'; t: number } | { state: 'none' }>;

/** A take profit or stop loss: an exit. */
export const isExit = (o: Pick<ServerOrder, 'kind'>): boolean => o.kind === 'take_profit' || o.kind === 'stop_loss';

/** The order as the market's minutes read it (`firstReach`). */
export function restingOf(o: ServerOrder): RestingOrder | null {
  if (o.kind === 'limit' && o.px !== null) return { coin: o.coin, kind: 'limit', side: o.side, px: o.px, size: o.size };
  if (o.kind === 'stop' && o.trigger !== null) return { coin: o.coin, kind: 'stop', side: o.side, px: o.trigger, size: o.size };
  if (o.kind === 'stop_limit' && o.trigger !== null && o.px !== null) return { coin: o.coin, kind: 'stop', side: o.side, px: o.trigger, size: o.size, limit: o.px };
  if (isExit(o) && o.trigger !== null) return { coin: o.coin, kind: 'exit', side: o.side, px: o.trigger, size: o.size };
  return null;
}

/** The price a market order fills at: the mid read after it came, worse for the taker by `slippageBps`; a limit's never worse than it. */
export function marketPrice(side: 'buy' | 'sell', mid: number, slippageBps: number, limit: number | null = null): number {
  const px = side === 'buy' ? mid * (1 + slippageBps / 10_000) : mid * (1 - slippageBps / 10_000);
  return limit === null ? px : side === 'buy' ? Math.min(px, limit) : Math.max(px, limit);
}

/** Whether a limit is already through the market when it came: a buy over the mid, a sell under it — one at the mid rests. */
export const throughNow = (o: ServerOrder, mid: number): boolean => o.kind === 'limit' && o.px !== null && (o.side === 'buy' ? o.px > mid : o.px < mid);

/** The side a fill moves a position to: a buy up, a sell down. */
const dirOf = (side: 'buy' | 'sell'): number => (side === 'buy' ? 1 : -1);

/**
 * A market's position just before `t`, as the server's own fills say it: an entry by its size, an exit reduce only (one of
 * no size, all of it), a Reset flat.
 */
export function sizeAt(lines: readonly PracticeLine[], coin: string, t: number): number {
  let size = 0;
  for (const l of [...lines].sort((a, b) => a.t - b.t)) {
    if (l.t >= t) break;
    if (l.what === 'reset') size = 0;
    else if (l.coin !== coin || !l.book || (l.side !== 'buy' && l.side !== 'sell')) continue;
    else if (l.book === 'entry') size += dirOf(l.side) * Number(l.size);
    else if (size !== 0 && Math.sign(size) !== dirOf(l.side)) size = l.size === null ? 0 : size + dirOf(l.side) * Math.min(Number(l.size), Math.abs(size));
  }
  return Math.abs(size) < 1e-12 ? 0 : size;
}

/**
 * Whether a fill of the order closes the position held as its minute began (`held`) in the player's favour: on the other
 * side of it, at a level the price reaches moving the holder's way — a limit or a take profit (a stop and a stop loss fill
 * as it moves against the holder). By the position, never by the order's kind alone.
 */
export const favourableAt = (o: Pick<ServerOrder, 'kind' | 'side'>, held: number): boolean => held !== 0 && Math.sign(held) === -dirOf(o.side) && (o.kind === 'limit' || o.kind === 'take_profit');

/** Whether an order that only closes has nothing to close in the position held as its minute began: none, or one on its own side. */
export const deadAt = (o: Pick<ServerOrder, 'kind' | 'side' | 'reduceOnly'>, held: number): boolean => (o.reduceOnly || isExit(o)) && (held === 0 || Math.sign(held) === dirOf(o.side));

/**
 * Whether a trigger is on the side of the market it waits on, at `mid`: a stop or stop loss that buys over it or sells under
 * it, a take profit that sells over it or buys under it. One on the wrong side would fill at once at a price the market is
 * already past — it is not taken.
 */
export function triggerSide(o: ServerOrder, mid: number): boolean {
  if (o.trigger === null) return true;
  const over = o.trigger > mid;
  if (o.kind === 'take_profit') return o.side === 'sell' ? over : !over;
  if (o.kind === 'stop' || o.kind === 'stop_limit' || o.kind === 'stop_loss') return o.side === 'buy' ? over : !over;
  return true;
}

/**
 * The minutes the market decides an order on: from the first whole minute after it came (one riding on an entry: after
 * that entry filled) up to `to`, never past the minute it was cancelled in. In that minute a level in the player's favour
 * (`favourableAt`) does not fill — its candle cannot tell the touch from the cancel (`run.ts`). Null — none.
 */
export function windowOf(o: ServerOrder, to: number, cancelAt: number | null, entryFilled: number | null = null): Readonly<{ from: number; to: number }> | null {
  if (o.on !== null && entryFilled === null) return null;
  const from = wholeFrom(Math.max(o.placedAt + 1, entryFilled === null ? 0 : entryFilled + 1));
  const last = cancelAt === null ? to : Math.min(to, Math.floor(cancelAt / CANDLE_MS) * CANDLE_MS);
  return last >= from ? { from, to: last } : null;
}

/** Where in a minute an order goes when several are reached in it: the worse for the player first. */
export const rankOf = (o: ServerOrder): number => (o.kind === 'stop_loss' ? 0 : o.kind === 'take_profit' ? 2 : 1);

/** The first minute the market reached the order in its window, and the price it fills at there. */
export function reachOf(o: ServerOrder, candles: readonly Candle[], from: number, to: number): Readonly<{ reach: Reach; price: number }> | null {
  const r = restingOf(o);
  if (!r) return null;
  const reach = firstReach(r, candles, from, to);
  return reach ? { reach, price: bookPriceOf(r, reach) } : null;
}

/**
 * The server's fill as a line of the count: RXN's own (`book`), in the minute the market reached it in (`fillAt`) — or, at
 * once, at its moment. `size` — of an exit of the whole position, the position it closes as its minute began.
 */
export function fillLineOf(o: ServerOrder, t: number, price: number, fee: number, at: number, size: number | null = o.size): PracticeLine & Readonly<{ at: number }> {
  return {
    id: `book:${o.cid}:${t}`,
    coin: o.coin,
    t,
    what: 'order',
    side: o.side,
    price: String(price),
    size: size === null ? null : String(size),
    fee: String(fee),
    realised: '0',
    after: '0',
    book: o.reduceOnly || isExit(o) ? 'exit' : 'entry',
    at,
  };
}

/**
 * Where RXN books a fill of a resting order in the minute the market reached it in: its candle cannot tell when in the
 * minute the level came, so the worse for the player is taken — a level against the player at the minute's start, before
 * anything the page said in it (a close said after a stop's touch closes nothing more), one in the player's favour
 * (`favourableAt` the position as the minute began) at its end, after it — of no more than that position: a close said
 * before it keeps its own price, and an add said after the touch is not sold with it. Of several at a minute's start, the
 * worse first (`rankOf`).
 */
export const fillAt = (o: ServerOrder, reach: Reach, held: number): number => (favourableAt(o, held) ? reach.t + CANDLE_MS - 1 : reach.t + rankOf(o));

/**
 * The price at which a position's account is down to the margin its positions need to stay open — half the least at the
 * market's own maximum leverage — the others held at their last price (`othersNeed`): where it is liquidated. Null — none
 * (a long whose account outlives a price of zero).
 */
export function liquidationPrice(p: Readonly<{ size: number; price: number }>, value: number, othersNeed: number, lev: number): number | null {
  const s = p.size;
  if (!(Math.abs(s) > 0) || !(lev > 0)) return null;
  const px = (othersNeed - value + s * p.price) / (s - Math.abs(s) / (2 * lev));
  return px > 0 && Number.isFinite(px) ? px : null;
}
