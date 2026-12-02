import type { PerpOrder } from '../../engine/info.ts';
import { isGuardCloid } from '../../lib/trading/tools/guard.ts';

/**
 * What clears a market for a grid: a grid starts on a market with no position and no order of
 * the person's own (`grid-store.ts`, `NOT_FLAT`). The live grid's button then asks for the one step that clears it —
 * the position first, then the orders, each listed as it stood at the press — and the answer does exactly that.
 *
 * The Guard is never one of «the orders»: it closes a position before its liquidation, and with no position its keeper
 * takes it off by itself (`tools/guard.ts`, the orphans) — a market with nothing of the person's but that stop waits a
 * moment (`SETTLING`), no button asks to cancel it.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

export type GridFixAsk = Readonly<{ what: 'position'; coin: string }> | Readonly<{ what: 'orders'; coin: string; orders: readonly PerpOrder[] }>;

/** The market as the grid sees it: why it cannot start now, and the one step its button offers. */
export function gridFixOf(coin: string, held: boolean, orders: readonly PerpOrder[] | null): Readonly<{ blocked: 'NOT_FLAT' | 'SETTLING' | null; ask: GridFixAsk | null; mine: readonly PerpOrder[] }> {
  const here = (orders ?? []).filter((o) => o.coin === coin);
  const mine = here.filter((o) => !isGuardCloid(o.cloid));
  if (held) return { blocked: 'NOT_FLAT', ask: { what: 'position', coin }, mine };
  if (mine.length > 0) return { blocked: 'NOT_FLAT', ask: { what: 'orders', coin, orders: mine }, mine };
  if (here.length > 0) return { blocked: 'SETTLING', ask: null, mine };
  return { blocked: null, ask: null, mine };
}

export type GridFixAnswer =
  | Readonly<{ kind: 'none' }>
  | Readonly<{ kind: 'close' }>
  | Readonly<{ kind: 'cancel'; oids: readonly number[] }>
  | Readonly<{ kind: 'ask'; ask: GridFixAsk }>;

/**
 * The question answered «yes», against the market as it stands now: the position closed while it is still held; the
 * orders the question listed — those of them still resting, and no other — cancelled; none once a position stands there
 * (their exits they may now be); and an order come since makes the question again, with it, never cancelled unseen.
 */
export function gridFixAnswer(asked: GridFixAsk | null, now: Readonly<{ coin: string; held: boolean; mine: readonly PerpOrder[] }>): GridFixAnswer {
  if (!asked || asked.coin !== now.coin) return { kind: 'none' };
  if (asked.what === 'position') return now.held ? { kind: 'close' } : { kind: 'none' };
  if (now.held) return { kind: 'none' };
  const listed = new Set(asked.orders.map((o) => o.oid));
  if (now.mine.some((o) => !listed.has(o.oid))) return { kind: 'ask', ask: { what: 'orders', coin: now.coin, orders: now.mine } };
  const resting = new Set(now.mine.map((o) => o.oid));
  const oids = asked.orders.map((o) => o.oid).filter((oid) => resting.has(oid));
  return oids.length > 0 ? { kind: 'cancel', oids } : { kind: 'none' };
}
