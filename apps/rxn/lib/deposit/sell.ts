/**
 * «Sell for USDC»: what arrived through Unit (UBTC, UETH, USOL…) sold on Hyperliquid's spot in one tap, so a unified
 * account has it as margin at once. One immediate-or-cancel sell of everything free of the token on its USDC pair, no
 * worse than 2 % under the middle of the book — what the book does not take at that price stays, never chased.
 *
 * RXN takes nothing here: the order carries no builder (no fee on a deposit). Hyperliquid's own spot fee
 * applies. The RXN key in this browser signs it (`key.ts`), as it signs every order; the order is built with the
 * engine's wire (`engine/actions.ts`) and its answer read with the engine's reader. Silence is never sent again: the
 * page reads the balance instead.
 *
 * Spot's price rule is not perps': up to 8 − szDecimals decimals and 5 significant figures (Hyperliquid's docs,
 * «Tick and lot size») — a token worth a millionth of a dollar still gets its own price.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { orderWire } from '../../engine/actions.ts';
import { readAnswer, type LegOutcome } from '../../engine/intent.ts';
import type { L1Action } from '../../engine/signing.ts';
import { signTradingAction, type StoredAgent } from '../trading/key.ts';
import { postExchange, VenueSilentError } from '../trading/venue.ts';

/** How far under the middle the sale may go: the most a tap gives away to a thin book. */
export const SELL_SLIPPAGE = 0.02;
/** Hyperliquid's minimum order value. */
export const SPOT_MIN_USD = 10;
const SPOT_MAX_DECIMALS = 8;

/** A decimal as Hyperliquid's wire takes it: no exponent, no trailing zeros. */
export function plain(value: number, decimals: number): string {
  const fixed = value.toFixed(decimals);
  return fixed.includes('.') ? fixed.replace(/0+$/, '').replace(/\.$/, '') : fixed;
}

/** A sell's limit on a spot pair: `mid × (1 − slippage)`, down to 5 significant figures and 8 − szDecimals decimals. */
export function spotSellPrice(mid: number, szDecimals: number, slippage: number = SELL_SLIPPAGE): string | null {
  const raw = mid * (1 - slippage);
  if (!(raw > 0) || !Number.isFinite(raw)) return null;
  const decimals = Math.max(0, SPOT_MAX_DECIMALS - szDecimals);
  /* Whole numbers are always taken; under that, five significant figures. */
  const magnitude = Math.floor(Math.log10(raw));
  const sigDecimals = Math.max(0, 4 - magnitude);
  const keep = Math.min(decimals, sigDecimals);
  const factor = 10 ** keep;
  const down = Math.floor(raw * factor + 1e-9) / factor;
  return down > 0 ? plain(down, keep) : null;
}

/** All of a balance a sale may take: free of holds, cut down to the token's lot. */
export function spotSellSize(free: number, szDecimals: number): string | null {
  if (!(free > 0)) return null;
  const factor = 10 ** szDecimals;
  const down = Math.floor(free * factor + 1e-9) / factor;
  return down > 0 ? plain(down, szDecimals) : null;
}

export type SpotPair = Readonly<{ asset: number; coin: string; base: string; szDecimals: number }>;

export type SalePlan =
  | Readonly<{ ok: true; size: string; price: string; worth: number }>
  | Readonly<{ ok: false; problem: 'none' | 'minimum' | 'price' }>;

/** What a tap would sell and at what limit, from the free balance and the book's middle — $10 at the limit itself, as Hyperliquid weighs it. */
export function salePlan(pair: SpotPair, free: number, mid: number | null): SalePlan {
  const size = spotSellSize(free, pair.szDecimals);
  if (!size) return { ok: false, problem: 'none' };
  if (mid === null || !(mid > 0)) return { ok: false, problem: 'price' };
  const price = spotSellPrice(mid, pair.szDecimals);
  if (!price) return { ok: false, problem: 'price' };
  if (Number(size) * Number(price) < SPOT_MIN_USD) return { ok: false, problem: 'minimum' };
  return { ok: true, size, price, worth: Number(size) * mid };
}

/** The action: one IOC sell on the pair, no builder: RXN takes no fee on a deposit. */
export function saleAction(pair: SpotPair, plan: Extract<SalePlan, { ok: true }>): L1Action {
  const order = orderWire({ asset: pair.asset, isBuy: false, price: plan.price, size: plan.size, reduceOnly: false, kind: { limit: { tif: 'Ioc' } } });
  return { type: 'order', orders: [order], grouping: 'na' } as unknown as L1Action;
}

export type SaleOutcome =
  | Readonly<{ kind: 'sold'; size: number; averagePrice: number; usdc: number; all: boolean }>
  /** The book had no buyer within the limit: nothing sold — said in plain words, not the venue's. */
  | Readonly<{ kind: 'unmatched' }>
  | Readonly<{ kind: 'refused'; detail: string }>
  | Readonly<{ kind: 'silent' }>;

/** Hyperliquid's answer to the sale, in the page's terms. */
export function saleOutcome(body: unknown, plan: Extract<SalePlan, { ok: true }>): SaleOutcome {
  const answer = readAnswer(body);
  const leg: LegOutcome | undefined = answer.legs[0];
  if (answer.state === 'confirmed' && leg?.kind === 'filled') {
    return { kind: 'sold', size: leg.size, averagePrice: leg.averagePrice, usdc: leg.size * leg.averagePrice, all: leg.size >= Number(plan.size) - 1e-12 };
  }
  if (leg?.kind === 'error') return /could not immediately match/i.test(leg.detail) ? { kind: 'unmatched' } : { kind: 'refused', detail: leg.detail };
  return { kind: 'refused', detail: answer.detail ?? 'Hyperliquid did not fill it.' };
}

/** Sign with the RXN key and send — once. */
export async function sell(agent: StoredAgent, pair: SpotPair, plan: Extract<SalePlan, { ok: true }>): Promise<SaleOutcome> {
  const action = saleAction(pair, plan);
  const signed = await signTradingAction(agent, action);
  try {
    const body = await postExchange({ action, nonce: signed.nonce, signature: signed.signature, vaultAddress: null });
    return saleOutcome(body, plan);
  } catch (error) {
    if (error instanceof VenueSilentError) return { kind: 'silent' };
    throw error;
  }
}
