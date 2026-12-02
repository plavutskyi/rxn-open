/**
 * A position's TP and SL as Hyperliquid lists them — which of the triggers on a market are the position's own, and so go
 * when the person sets new ones. Read from the venue's own answers (testnet, 01.11):
 *
 * - **A stop placed on the position with a size** (`positionTpsl`, what RXN sends) is listed with that size and
 *   `isPositionTpsl: false`; Hyperliquid's own form, size 0, with no size and `isPositionTpsl: true`. Neither takes the old
 *   one off: without a cancel the old stands beside the new, and the nearer of the two fires first.
 * - **Its own**: no size of its own, or sized to the whole position (or above: part of it was closed), or under an id that
 *   says so (`exitId`: a TP or SL set on the position, a bracket's leg once its order fills) — the position may have grown
 *   since, and the old one covers less of it now.
 * - **A stop by hand of the whole position is listed exactly as its own** (its fields and an id with no mark): it is taken
 *   for it. The new one stands before it goes, so the position is never without; left, it would close the whole position
 *   at a price the person has just replaced.
 * - **Part of a position that shrank is whole now**: a rung of a ladder at or above what is left closes all of it at its
 *   price, and is taken for the position's own like any other that does.
 * - **A ladder of RXN's** (`../algo/position.ts`) goes under the exits' id: its rungs are the position's own, and a
 *   new TP or SL of that kind replaces them.
 * - **Not its own, and left alone**: the Guard, a TP or SL for part of it (a stop by hand, a ladder set elsewhere), a reduce-only limit,
 *   a trailing stop, and a bracket's legs while their order waits — listed as plain triggers, whatever their size, and
 *   named in their order's `children`.
 *
 * What it cannot tell: a stop with no mark of a position that grew — placed before these ids, or by hand — reads as part
 * of it and stays, and the position's line says «+1»; an order partly filled is still waiting, its legs stay and are not
 * on that line (no thin enough book on testnet to see what the venue does then).
 *
 * Hyperliquid takes every reduce-only trigger off when the position closes or flips, and a bracket's legs when its
 * order is cancelled; nothing is left hanging for the tools to clean up.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { isCloid, type Cloid } from '../../../engine/actions.ts';
import type { PerpOrder } from '../../../engine/info.ts';
import { operationOf } from '../../../engine/intent.ts';
import { isGuardCloid } from './guard.ts';

export type ExitKind = 'tp' | 'sl';

/** «rxnexits» in hex: the first eight bytes of the id of every TP and SL set on a whole position, and of a bracket. */
export const EXIT_TAG = '72786e6578697473';

/** A new id for the TP and SL set on a whole position, or a bracket: the tag, seven random bytes and a closing `00` — the engine's operation id. */
export function exitId(random: (bytes: Uint8Array) => Uint8Array = (bytes) => globalThis.crypto.getRandomValues(bytes)): Cloid {
  const bytes = random(new Uint8Array(7));
  return `0x${EXIT_TAG}${Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')}00` as Cloid;
}

/** A TP or SL that speaks for the whole position once it stands, by its id. */
export function isExitCloid(cloid: string | null | undefined): boolean {
  return typeof cloid === 'string' && isCloid(cloid.toLowerCase()) && cloid.toLowerCase().startsWith(`0x${EXIT_TAG}`);
}

const ofKind = (order: PerpOrder, kind: ExitKind) => (kind === 'tp' ? order.type === 'takeProfitMarket' || order.type === 'takeProfitLimit' : order.type === 'stopMarket' || order.type === 'stopLimit');

/**
 * The legs of the orders still waiting, by Hyperliquid's own word: `children` in the raw `frontendOpenOrders`, kept through
 * a move of the order or of a leg (testnet, 01.11). The parsed list drops it. Null when the answer is not a list.
 */
export function waitingLegsOf(body: unknown): ReadonlySet<number> | null {
  if (!Array.isArray(body)) return null;
  const legs = new Set<number>();
  for (const order of body as readonly Readonly<{ children?: readonly Readonly<{ oid?: unknown }>[] }>[]) for (const child of order?.children ?? []) if (typeof child?.oid === 'number') legs.add(child.oid);
  return legs;
}

/**
 * A bracket's leg while its order waits: named by the venue (`legs`), or the order still open under the same operation id.
 * With the venue's word not to hand and no id on either, one on the other side for the same size is taken for its order:
 * not by the time — a move gives an order a new id and a new time (testnet, 01.11).
 */
function waitsForItsOrder(order: PerpOrder, orders: readonly PerpOrder[], legs: ReadonlySet<number> | null): boolean {
  if (legs?.has(order.oid)) return true;
  const operation = order.cloid ? operationOf(order.cloid) : null;
  return orders.some((o) => !o.reduceOnly && o.coin === order.coin && (operation !== null ? o.cloid !== null && operationOf(o.cloid) === operation : legs === null && o.cloid === null && o.side !== order.side && o.originalSize === order.originalSize));
}

const NO_LEGS: ReadonlySet<number> = new Set();

/** The legs waiting for an order open under the same operation id: an RXN bracket's, known from the list alone. */
export function waitingLegs(orders: readonly PerpOrder[]): readonly PerpOrder[] {
  return orders.filter((o) => o.reduceOnly && waitsForItsOrder(o, orders, NO_LEGS));
}

/** Every TP (or SL) standing on a position of this size: a trigger that only reduces it — but the Guard and a bracket's legs still waiting. */
export function standingExits(orders: readonly PerpOrder[], coin: string, positionSize: number, kind: ExitKind, legs: ReadonlySet<number> | null = null): readonly PerpOrder[] {
  const closing = positionSize > 0 ? 'sell' : 'buy';
  return orders.filter((o) => o.coin === coin && o.side === closing && o.reduceOnly && o.triggerPrice !== null && ofKind(o, kind) && !isGuardCloid(o.cloid) && !waitsForItsOrder(o, orders, legs));
}

/** The position's own TP (or SL): what new ones on the whole position replace. */
export function positionExits(orders: readonly PerpOrder[], coin: string, positionSize: number, kind: ExitKind, legs: ReadonlySet<number> | null = null): readonly PerpOrder[] {
  const whole = Math.abs(positionSize);
  return standingExits(orders, coin, positionSize, kind, legs).filter((o) => !(o.size > 0) || o.size >= whole - 1e-12 || isExitCloid(o.cloid));
}

/** Which of them fires first: the price reaches it before the others. Null with none. */
export function firstToFire(exits: readonly PerpOrder[], positionSize: number, kind: ExitKind): PerpOrder | null {
  const highest = (positionSize > 0) === (kind === 'sl');
  return exits.reduce<PerpOrder | null>((first, o) => (first === null || (highest ? o.triggerPrice! > first.triggerPrice! : o.triggerPrice! < first.triggerPrice!) ? o : first), null);
}
