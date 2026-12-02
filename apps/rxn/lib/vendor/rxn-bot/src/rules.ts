/**
 * When the bot speaks — every rule a pure function of what was read before and what is read now, so the tests and the
 * tick decide the same way:
 *
 * - **Guard**: a fill that closes a position under the Guard's id («rxnguard» in its `cloid`) — the Guard fired.
 * - **Liquidated**: a fill whose liquidation names the person's own account.
 * - **Liquidation risk**: a position whose mark is within the chat's threshold of its liquidation price — said once, and
 *   again only after it was clear (the distance back above `rearm` times the threshold) or the position changed side.
 * - **Alerts**: price, funding or basis crossing the value set — once, then the alert goes.
 * - **Listings**: a market Hyperliquid lists that the bot has not seen; the first read only learns the list.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import type { Address } from './address.ts';
import type { Fill, Position } from './hyperliquid.ts';
import type { Side } from './links.ts';
import type { Alert, AlertOp, PositionSnap } from './store.ts';

/** «rxnguard» in hex — the first eight bytes of every Guard order's id (`apps/rxn/lib/trading/tools/guard.ts`). */
export const GUARD_TAG = '0x72786e6775617264';

export const isGuardFill = (fill: Fill): boolean => fill.cloid !== null && fill.cloid.startsWith(GUARD_TAG) && fill.direction.startsWith('Close');

/**
 * «rxngrid» in hex — the first seven bytes of every grid order's id, then the grid's key, three bytes
 * (`apps/rxn/lib/trading/algo/grid.ts` `GRID_TAG`, tested in `tests/contract.test.mjs`).
 */
export const GRID_TAG = '0x72786e67726964';

/** The grid an order's id names — its key — or null for any other order. */
export function gridKeyOf(cloid: string | null): string | null {
  return cloid !== null && /^0x[0-9a-f]{32}$/.test(cloid) && cloid.startsWith(GRID_TAG) ? cloid.slice(GRID_TAG.length, GRID_TAG.length + 6) : null;
}

export type CloseEvent = Readonly<{
  kind: 'guard' | 'liquidated';
  coin: string;
  /** The position's side — the one that was closed. */
  side: Side;
  size: number;
  /** Average price of the fills. */
  price: number;
  /** Realised PnL of the fills. */
  pnl: number;
  /** `coin:oid` — told once. */
  key: string;
  at: number;
}>;

/**
 * The Guard's closes and the liquidations among an account's fills, one event an order, leaving out those already told.
 */
export function closeEvents(fills: readonly Fill[], address: Address, told: ReadonlySet<string>): readonly CloseEvent[] {
  const byKey = new Map<string, CloseEvent>();
  for (const fill of fills) {
    const kind = fill.liquidatedUser === address ? 'liquidated' : isGuardFill(fill) ? 'guard' : null;
    if (!kind) continue;
    const key = `${fill.coin}:${fill.oid}`;
    if (told.has(key)) continue;
    const seen = byKey.get(key);
    if (!seen) {
      byKey.set(key, { kind, coin: fill.coin, side: fill.buy ? 'short' : 'long', size: fill.size, price: fill.price, pnl: fill.closedPnl, key, at: fill.time });
      continue;
    }
    const size = seen.size + fill.size;
    byKey.set(key, {
      ...seen,
      // A liquidation outranks the Guard: if the venue liquidated what was left, that is the news.
      kind: seen.kind === 'liquidated' || kind === 'liquidated' ? 'liquidated' : 'guard',
      size,
      price: size > 0 ? (seen.price * seen.size + fill.price * fill.size) / size : seen.price,
      pnl: seen.pnl + fill.closedPnl,
      at: Math.max(seen.at, fill.time),
    });
  }
  return [...byKey.values()].sort((a, b) => a.at - b.at);
}

/** A position as kept between reads. */
export const snapOf = (p: Position): PositionSnap => ({ coin: p.coin, side: p.side, size: p.size, mark: p.mark, liquidation: p.liquidation, distance: p.distance });

/** The markets where a position closed, flipped or got smaller since the last read: where a Guard or a liquidation may have been. */
export function shrank(before: readonly PositionSnap[], after: readonly PositionSnap[]): readonly string[] {
  const now = new Map(after.map((p) => [p.coin, p]));
  return before.filter((p) => {
    const later = now.get(p.coin);
    return !later || later.side !== p.side || later.size < p.size * (1 - 1e-9);
  }).map((p) => p.coin);
}

export type RiskStep = Readonly<{
  /** Positions to warn about now. */
  warn: readonly PositionSnap[];
  /** What stays warned. */
  warned: Readonly<Record<string, Side>>;
}>;

/** Which positions are newly near their liquidation for a chat's threshold, and which stay warned. */
export function riskSteps(positions: readonly PositionSnap[], riskPct: number | null, warned: Readonly<Record<string, Side>>, rearm: number): RiskStep {
  if (riskPct === null) return { warn: [], warned: {} };
  const threshold = riskPct / 100;
  const warn: PositionSnap[] = [];
  const kept: Record<string, Side> = {};
  for (const p of positions) {
    if (p.distance === null) continue;
    const was = warned[p.coin] === p.side;
    if (p.distance < threshold) {
      if (!was) warn.push(p);
      kept[p.coin] = p.side;
    } else if (was && p.distance < threshold * rearm) {
      kept[p.coin] = p.side;
    }
  }
  return { warn, warned: kept };
}

/** The figures an alert is weighed against, for its market. */
export type AlertFigures = Readonly<{ mark: number | null; funding: number | null; basis: number | null }>;

/** The figure an alert of this kind watches; null when not known. */
export function figureOf(kind: Alert['kind'], figures: AlertFigures): number | null {
  return kind === 'price' ? figures.mark : kind === 'funding' ? figures.funding : figures.basis;
}

/** Whether an alert has crossed — false when its figure is not known. */
export function alertFires(alert: Pick<Alert, 'kind' | 'op' | 'value'>, figures: AlertFigures): boolean {
  const now = figureOf(alert.kind, figures);
  if (now === null) return false;
  return alert.op === 'above' ? now >= alert.value : now <= alert.value;
}

/** The side of an alert set without one: above when the value is above where the figure stands now. */
export function opFor(value: number, now: number): AlertOp {
  return value > now ? 'above' : 'below';
}

export type ListingStep = Readonly<{ added: readonly string[]; listed: readonly string[] }>;

/** New markets of a dex since the last read; the first read learns the list and announces nothing. */
export function newListings(seen: readonly string[] | undefined, now: Iterable<string>): ListingStep {
  const coins = [...now];
  if (!seen) return { added: [], listed: [...new Set(coins)].sort() };
  const known = new Set(seen);
  const added = coins.filter((coin) => !known.has(coin));
  return { added: [...new Set(added)].sort(), listed: [...new Set([...seen, ...coins])].sort() };
}
