/**
 * An account's fills and funding as Hyperliquid's public info answers them (`userFillsByTime`, `userFunding`), read as
 * the agents' ledger counts them (`ledger.ts`): whole micro-USDC, the `cloid` that names an agent, and what the passport
 * reads besides — the order, the side, the position before the fill, whether it took from the book, a liquidation of the
 * account. The weekly job reads the same way (`apps/rxn-partners/src/agents.ts`; a test holds the two equal); the arena
 * reads with it on the server, every day.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import type { AgentFill, AgentFunding } from './ledger.ts';

/** A fill as `userFillsByTime` answers it, in whole micro-USDC; null when not one. */
export function agentFillOf(user: string, raw: Record<string, unknown>): AgentFill | null {
  const px = Number(raw.px);
  const sz = Number(raw.sz);
  const at = Number(raw.time);
  const fee = Number(raw.fee ?? 0);
  const builderFee = raw.builderFee === undefined || raw.builderFee === null ? 0 : Number(raw.builderFee);
  const closed = Number(raw.closedPnl ?? 0);
  if (typeof raw.coin !== 'string' || !(px > 0) || !(sz > 0) || !Number.isFinite(at) || ![fee, builderFee, closed].every(Number.isFinite)) return null;
  const oid = Number(raw.oid);
  const start = raw.startPosition === undefined || raw.startPosition === null ? Number.NaN : Number(raw.startPosition);
  const liquidated = raw.liquidation && typeof raw.liquidation === 'object' ? String((raw.liquidation as { liquidatedUser?: unknown }).liquidatedUser ?? '').toLowerCase() : '';
  return {
    user: user.toLowerCase(),
    at,
    coin: raw.coin,
    px,
    sz,
    cloid: typeof raw.cloid === 'string' ? raw.cloid.toLowerCase() : null,
    notionalMicro: Math.round(px * sz * 1_000_000),
    feeMicro: Math.round(fee * 1_000_000),
    builderFeeMicro: Math.round(builderFee * 1_000_000),
    closedPnlMicro: Math.round(closed * 1_000_000),
    ...(Number.isSafeInteger(oid) && raw.oid !== undefined ? { oid } : {}),
    ...(raw.side === 'B' || raw.side === 'A' ? { side: raw.side } : {}),
    ...(Number.isFinite(start) ? { startPosition: start } : {}),
    ...(typeof raw.crossed === 'boolean' ? { crossed: raw.crossed } : {}),
    ...(liquidated ? { liquidation: liquidated === user.toLowerCase() } : {}),
  };
}

/** An hour's funding as `userFunding` answers it, in whole micro-USDC; null when not one. */
export function agentFundingOf(user: string, raw: Record<string, unknown>): AgentFunding | null {
  const delta = raw.delta as Record<string, unknown> | undefined;
  const at = Number(raw.time);
  const usdc = Number(delta?.usdc);
  const szi = Number(delta?.szi);
  if (!delta || delta.type !== 'funding' || typeof delta.coin !== 'string' || !Number.isFinite(at) || !Number.isFinite(usdc) || !Number.isFinite(szi)) return null;
  return { user: user.toLowerCase(), at, coin: delta.coin, usdcMicro: Math.round(usdc * 1_000_000), szi };
}
