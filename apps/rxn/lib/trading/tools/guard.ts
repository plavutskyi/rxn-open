/**
 * The Guard: a protective stop of Hyperliquid's own that stands ahead of a position's liquidation price and
 * moves with it — when margin goes in or out, when the leverage or the size changes. It is a trigger on the venue: it
 * works with the page closed and needs no key of RXN's on a server; the person's RXN key in their browser places it,
 * moves it and takes it off.
 *
 * - **Where it stands** (`guardPlace`): `GUARD.way` of the way from the entry to the liquidation price, and never nearer
 *   to the liquidation than `GUARD.minRoom` of its price — room for a market order to fill in a fast market. The
 *   liquidation price is Hyperliquid's own, read with the account; nothing here works it out again.
 * - **What it is**: the engine's TP/SL on a position (`positionTpslOrders`) — a stop-market that only reduces, sized to
 *   the whole position — under an id that says «Guard» (`guardId`), so any page, any device and an agent tell it from
 *   the person's own stop-loss. Hyperliquid keeps the id through a move and on the fill (testnet, 1.11), takes the order
 *   off with the position, and does not resize it with the position: the keeper does (`guardPlan`).
 * - **Moves only when it must**: once its place is off by more than `GUARD.moveOver` of its room, or its size is not the
 *   position's. Never past the price now — a stop there would fire at once — and never left behind a liquidation that
 *   no longer is: then it goes.
 *
 * Pure: the page, a proof on testnet, `node --test` and an agent through MCP compute the same place. Relative
 * imports only: `node --test` imports this module directly.
 */

import { isCloid, type Cloid } from '../../../engine/actions.ts';
import type { PerpAccount, PerpMarket, PerpOrder } from '../../../engine/info.ts';
import { wirePrice } from '../../../engine/market.ts';

/** The Guard's settings — the one place to change them. */
export const GUARD = {
  /**
   * On for every position until the person turns it off. Off is one tap, per market, remembered on the device.
   */
  defaultOn: true,
  /** It fires this share of the way from the entry to the liquidation price. */
  way: 0.8,
  /** And never nearer to the liquidation than this share of its price. */
  minRoom: 0.005,
  /** It moves once its place is off by more than this share of its room. */
  moveOver: 0.1,
  /** It is placed or moved only at least this far ahead of the price, a share of it: nearer, a tick would fire it. */
  clear: 0.002,
} as const;

export type GuardConfig = Readonly<{ way: number; minRoom: number; moveOver: number; clear: number }>;

/** «rxnguard» in hex: the first eight bytes of every Guard's id. */
export const GUARD_TAG = '72786e6775617264';

/** A new Guard id: the tag, seven random bytes and a closing `00` — the engine's operation id, one leg. */
export function guardId(random: (bytes: Uint8Array) => Uint8Array = (bytes) => globalThis.crypto.getRandomValues(bytes)): Cloid {
  const bytes = random(new Uint8Array(7));
  return `0x${GUARD_TAG}${Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')}00` as Cloid;
}

/** An order of the Guard's, by its id. */
export function isGuardCloid(cloid: string | null | undefined): boolean {
  return typeof cloid === 'string' && isCloid(cloid.toLowerCase()) && cloid.toLowerCase().startsWith(`0x${GUARD_TAG}`);
}

/** Why the Guard cannot stand: no position; no liquidation price (nothing to guard); no price; the price already inside its room. */
export type GuardProblem = 'NO_POSITION' | 'NO_MARKET' | 'NO_LIQUIDATION' | 'NO_PRICE' | 'INSIDE';

export type GuardPlace = Readonly<{
  /** The trigger as Hyperliquid takes it, or null when it cannot stand. */
  trigger: number | null;
  liquidation: number | null;
  /** How far before the liquidation it fires, in price. */
  room: number | null;
  problem: GuardProblem | null;
}>;

/**
 * Where the Guard of a position stands: `way` of the way from the entry to Hyperliquid's liquidation price, at least
 * `minRoom` of that price before it. INSIDE when any price known — the mark, the book's middle, and the mark Hyperliquid
 * valued the position at when it said the liquidation price (`held`) — is past that place or within `clear` of it: a
 * stop there would fire the moment it was placed. A stale price alone never lets it through: every one must be clear.
 */
export function guardPlace(input: Readonly<{ side: 'long' | 'short'; entry: number | null; liquidation: number | null; mark: number | null; mid?: number | null; held?: number | null; szDecimals: number }>, config: GuardConfig = GUARD): GuardPlace {
  const { side, entry, liquidation } = input;
  if (liquidation === null || !(liquidation > 0)) return { trigger: null, liquidation: null, room: null, problem: 'NO_LIQUIDATION' };
  if (entry === null || !(entry > 0)) return { trigger: null, liquidation, room: null, problem: 'NO_PRICE' };
  const long = side === 'long';
  const distance = long ? entry - liquidation : liquidation - entry;
  const room = Math.max((1 - config.way) * Math.max(distance, 0), config.minRoom * liquidation);
  const raw = long ? liquidation + room : liquidation - room;
  if (!(raw > 0)) return { trigger: null, liquidation, room, problem: 'NO_PRICE' };
  const trigger = Number(wirePrice(raw, input.szDecimals));
  const prices = [input.mark, input.mid, input.held].filter((p): p is number => typeof p === 'number' && p > 0);
  if (prices.length === 0) return { trigger: null, liquidation, room, problem: 'NO_PRICE' };
  if (prices.some((p) => (long ? p <= trigger * (1 + config.clear) : p >= trigger * (1 - config.clear)))) return { trigger: null, liquidation, room, problem: 'INSIDE' };
  return { trigger, liquidation, room, problem: null };
}

/** A position's Guard as the tools say it. */
export type GuardView = Readonly<{
  coin: string;
  side: 'long' | 'short';
  /** A Guard order stands on Hyperliquid. */
  on: boolean;
  oid: number | null;
  cloid: string | null;
  /** Where it stands now and for how much; null with none. */
  trigger: number | null;
  size: number | null;
  /** Where it should stand. */
  target: number | null;
  liquidation: number | null;
  room: number | null;
  problem: GuardProblem | null;
  /**
   * How far before the liquidation it fires, a share of the liquidation price — of the one standing, else of the target.
   * Zero or below: the one standing is past the liquidation (margin taken out elsewhere) and protects nothing.
   */
  beforeLiquidation: number | null;
  /** Its place is off by more than `moveOver` of its room, or its size is not the position's. */
  stale: boolean;
  /**
   * It must move now, not after a pause: it covers less than the position, or the liquidation came nearer and its place
   * with it. A Guard left further from the liquidation than it need be (margin went in) only fires earlier: that waits.
   */
  urgent: boolean;
  /** The position's size, coins. */
  positionSize: number;
  /** The one standing is clear of every price known — it may be resized where it is without firing. */
  standsClear: boolean;
  /** Guard orders past the first on this market, and any on the wrong side of the position: one right one is enough. */
  extra: readonly number[];
}>;

/** The Guard orders of a market, newest first. */
export function guardOrders(orders: readonly PerpOrder[], coin: string): readonly PerpOrder[] {
  return orders.filter((o) => o.coin === coin && isGuardCloid(o.cloid)).sort((a, b) => b.time - a.time);
}

/** A Guard that can guard a position of this side: a stop that only reduces, on the other side of the book. */
const guards = (o: PerpOrder, side: 'long' | 'short') => o.reduceOnly && o.triggerPrice !== null && o.side === (side === 'long' ? 'sell' : 'buy');

/** Every position's Guard: what stands, where it should, and whether it must move. */
export function guardViews(account: PerpAccount, orders: readonly PerpOrder[], marketOf: (coin: string) => Pick<PerpMarket, 'mark' | 'mid' | 'szDecimals'> | null, config: GuardConfig = GUARD): readonly GuardView[] {
  return account.positions
    .filter((p) => p.size !== 0)
    .map((p) => {
      const market = marketOf(p.coin);
      const side = p.size > 0 ? 'long' : 'short';
      /* The mark Hyperliquid valued the position at, read with the liquidation price — as fresh as the account. */
      const held = p.value !== null && p.size ? Math.abs(p.value / p.size) : null;
      const place: GuardPlace = market ? guardPlace({ side, entry: p.entry, liquidation: p.liquidation, mark: market.mark, mid: market.mid, held, szDecimals: market.szDecimals }, config) : { trigger: null, liquidation: p.liquidation, room: null, problem: 'NO_MARKET' };
      const all = guardOrders(orders, p.coin);
      const [order, ...rest] = all.filter((o) => guards(o, side));
      const trigger = order?.triggerPrice ?? null;
      const size = Math.abs(p.size);
      const off = trigger !== null && place.trigger !== null && place.room !== null && Math.abs(trigger - place.trigger) > config.moveOver * place.room;
      const resized = order !== undefined && Math.abs(order.size - size) > 1e-12;
      const nearer = trigger !== null && place.trigger !== null && (side === 'long' ? place.trigger > trigger : place.trigger < trigger);
      const prices = [market?.mark, market?.mid, held].filter((x): x is number => typeof x === 'number' && x > 0);
      const standsClear = trigger !== null && prices.length > 0 && prices.every((x) => (side === 'long' ? x > trigger * (1 + config.clear) : x < trigger * (1 - config.clear)));
      const at = trigger ?? place.trigger;
      return {
        coin: p.coin,
        side,
        on: order !== undefined,
        oid: order?.oid ?? null,
        cloid: order?.cloid ?? null,
        trigger,
        size: order ? order.size : null,
        target: place.trigger,
        liquidation: place.liquidation,
        room: place.room,
        problem: place.problem,
        beforeLiquidation: at !== null && place.liquidation ? (side === 'long' ? at - place.liquidation : place.liquidation - at) / place.liquidation : null,
        stale: order !== undefined && (off || resized),
        urgent: order !== undefined && ((off && nearer) || order.size < size - 1e-12),
        positionSize: size,
        standsClear,
        extra: [...rest, ...all.filter((o) => !guards(o, side))].map((o) => o.oid),
      } satisfies GuardView;
    });
}

/** One step of keeping the Guards where they belong. */
export type GuardStep =
  | Readonly<{ kind: 'place'; coin: string; trigger: number }>
  | Readonly<{ kind: 'move'; coin: string; oid: number; cloid: string; trigger: number }>
  | Readonly<{ kind: 'cancel'; coin: string; oids: readonly number[] }>;

/**
 * What to do so every Guard stands where it belongs: placed where wanted and missing, moved where stale (to its place —
 * or, when the price is inside its room, resized where it is while that is clear of every price), extras and any on the
 * wrong side cancelled, cancelled where not wanted, where the position has no liquidation price any more, and where no
 * position is left.
 */
export function guardPlan(views: readonly GuardView[], orders: readonly PerpOrder[], wanted: (coin: string) => boolean): readonly GuardStep[] {
  const steps: GuardStep[] = [];
  const held = new Set(views.map((v) => v.coin));
  for (const v of views) {
    const want = wanted(v.coin);
    if (!want || (v.problem === 'NO_LIQUIDATION' && (v.on || v.extra.length > 0))) {
      const oids = guardOrders(orders, v.coin).map((o) => o.oid);
      if (oids.length > 0) steps.push({ kind: 'cancel', coin: v.coin, oids });
      continue;
    }
    if (v.extra.length > 0) steps.push({ kind: 'cancel', coin: v.coin, oids: v.extra });
    if (!v.on && v.target !== null) steps.push({ kind: 'place', coin: v.coin, trigger: v.target });
    else if (v.on && v.stale && v.oid !== null && v.cloid !== null) {
      /* Inside its room it may only be resized where it stands, and only while that is clear of every price. */
      const to = v.target ?? (v.problem === 'INSIDE' && v.standsClear ? v.trigger : null);
      if (to !== null) steps.push({ kind: 'move', coin: v.coin, oid: v.oid, cloid: v.cloid, trigger: to });
    }
  }
  const orphans = new Map<string, number[]>();
  for (const o of orders) if (isGuardCloid(o.cloid) && !held.has(o.coin)) orphans.set(o.coin, [...(orphans.get(o.coin) ?? []), o.oid]);
  for (const [coin, oids] of orphans) steps.push({ kind: 'cancel', coin, oids });
  return steps;
}

/**
 * Whether a Guard is owed on a position — wanted, and no stop standing for it: the read that would place it is the
 * Guard's, a way out's, and goes out of the reader's reserve past the ceiling (`lib/market/info.ts`); a Guard standing,
 * to move or to cancel, is not owed — the page's own tick reads for it as for anything else.
 */
export function guardOwed(views: readonly GuardView[], orders: readonly PerpOrder[], wanted: (coin: string) => boolean): boolean {
  return guardPlan(views, orders, wanted).some((step) => step.kind === 'place');
}
