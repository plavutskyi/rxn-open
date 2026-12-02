/**
 * The night watch's rule: which of the person's orders could open a position the other way — the list the watch's
 * gate (`reduce-only.ts`, `MAY_OPEN`, `CANCEL_ALL`) holds every move to. A list of orders, not a model of the market.
 *
 * **The rule.** On a market where, in the account as a move of the watch's leaves it, the person has an order that is not
 * reduce-only and could open the other way (`mayOpen`) — on the other side of the position held before the move: a stop, a
 * limit, a take-profit, a bracket's leg, listed or under its entry, or what is left of a TWAP of theirs that runs, at
 * whatever size; with nothing held, on either side — the watch cancels no entry there (`MAY_OPEN`, `CANCEL_ALL`), and may
 * cancel its own stops against the position (`CANCEL_OWN_STOP`, only while one rests). A way out — a close, a stop, a stop
 * moved closer — goes whatever the list holds: the person's orders on it are theirs, the watch's are reduce-only.
 * The proof below is of the cancels; after a way out, nothing is held the other way beyond what the listed orders open.
 *
 * **Why that holds, whatever the market does.** Say the position is long (a short is the mirror) and the account a move
 * leaves has no such order. Then every order on the sell side is reduce-only — a fill takes off at most what is held and
 * stops at zero — or on the whole position, which closes it to zero; every order on the buy side adds, or, reduce-only,
 * does nothing while the long lasts; a TWAP's slices are orders at the market on its side, reduce-only when it is; the
 * watch's own orders are reduce-only, and its close is never more than is held. What is held starts at zero or above, and
 * no fill takes it under zero: by induction over the fills, on every walk of the mark, every jump, every order the fills
 * come in, every part of every fill, the legs of an entry living or not — nothing is ever held the other way. With nothing
 * held, the account a cancel leaves has no order that is not reduce-only at all, and nothing is ever held either way. So
 * after the move, never more is held the other way than before it, at any moment: none. This needs no mark and no count,
 * and gives up on no account.
 *
 * **Its own stop, cancelled.** While such an order rests, a stop of the watch's could fire first and leave it to open. The
 * watch may then cancel a stop it placed that stands against the position held — never with nothing held, nor on the
 * position's own side. That opens nothing the person's orders could not open before the move: every way the account can go
 * without the stop, it could go with it, the stop not filling — as when Hyperliquid takes a reduce-only trigger off a
 * position that closes (`reduceOnlyCanceled`). Not «never more on the same walk»: with the stop, its fill can close the
 * position and take the person's reduce-only take-profit off with it, so that the same walk without the stop may leave more
 * held the other way — but never more than the account could reach before the move. A stop of the person's the watch moved
 * closer is not its own (`watchCloid`, moved): never cancelled.
 *
 * **What this does not cover.** An order or a TWAP the person places after a move: a stop the watch placed or moved while
 * the person had no such order stays where it is — the watch may then cancel the stops it placed, never move one back.
 *
 * Pure: no fetch, no key, no clock. Relative imports only: `node --test` imports this module directly.
 */

import type { WatchOrder, WatchView } from "./reduce-only.ts";

/** What is held on a market: its coins, signed (above zero long); zero — nothing. */
export const heldOn = (view: WatchView, coin: string) => view.positions.find((p) => p.coin === coin)?.coins ?? 0;
/** Hyperliquid's mark on a market as the read gave it with the account; null — not read. */
export const markOn = (view: WatchView, coin: string) => view.positions.find((p) => p.coin === coin)?.mark ?? null;
/** On the whole position: it covers whatever is held, however much that is. */
export const wholeOf = (o: WatchOrder) => o.positionTpsl && !(o.size > 0);
/** Whether part of an order has filled: Hyperliquid shows its size when placed above the size left. */
export const partlyFilled = (o: WatchOrder) => typeof o.originalSize === "number" && o.originalSize > o.size * (1 + 1e-9) + 1e-12;

/**
 * The person's orders on a market that could open a position the other way of the side `long` — an order on the other side,
 * listed or riding on an entry as a leg, or a TWAP that runs (`twap`), that is not reduce-only and not on the whole position. `long` null — nothing is
 * held: every such order on either side opens.
 */
export function mayOpenOrders(view: WatchView, coin: string, long: boolean | null): readonly WatchOrder[] {
  const out: WatchOrder[] = [];
  for (const o of view.orders.filter((x) => x.coin === coin))
    for (const x of [o, ...(o.legs ?? [])]) if ((long === null || x.isBuy !== long) && !x.reduceOnly && !wholeOf(x) && !out.some((y) => y.oid === x.oid)) out.push(x);
  return out;
}

/** Whether the person has an order on a market that could open the other way of the side `long` (null — either way). */
export function mayOpen(view: WatchView, coin: string, long: boolean | null): boolean {
  return mayOpenOrders(view, coin, long).length > 0;
}

/** The side the rule reads a market against: the position's (long — true), or, with nothing held, either (null). */
export function sideOf(view: WatchView, coin: string): boolean | null {
  const held = heldOn(view, coin);
  return held === 0 ? null : held > 0;
}
