/**
 * What a route is, and RXN's fee on it: the rates live in the deployment, never in the code.
 *
 * - **deposit** — anything into the person's Hyperliquid account (HyperCore, Relay's chain 1337): always 0, whatever the
 *   deployment says — RXN takes no fee on a deposit;
 * - **bridge** — the same asset to another chain (USDC → USDC, ETH → ETH), by Relay's own id of the asset on both sides:
 *   `RXN_BRIDGE_BRIDGE_BPS`;
 * - **swap** — the asset changes, on one chain or across two: `RXN_BRIDGE_SWAP_BPS`.
 *
 * A rate is whole basis points, 0 to 100 (1 %); anything else — unset, a word, a fraction, more — is 0. Without a
 * recipient (`RXN_BRIDGE_FEE_RECIPIENT`, the EVM address Relay credits app fees to and that claims them) every rate is 0:
 * a fee nobody can collect is not asked for.
 *
 * Relay takes the fee as `appFees` in basis points of what goes in, in the input's own currency, and keeps it off-chain
 * for the recipient to claim; the quote says how much (`fees.app`). `appFeeProblem` holds that number to the rate asked:
 * never more (a rounding unit aside), and none at all on a deposit.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { isEvmAddress } from '../../engine/address.ts';

export type RouteKind = 'deposit' | 'bridge' | 'swap';

export const MAX_BPS = 100;

/** A rate as the deployment writes it: whole basis points within 0–100, otherwise 0. */
export function bpsOf(value: string | undefined | null): number {
  const text = (value ?? '').trim();
  if (!/^\d{1,3}$/.test(text)) return 0;
  const n = Number(text);
  return n <= MAX_BPS ? n : 0;
}

export type FeeConfig = Readonly<{ swapBps: number; bridgeBps: number; recipient: string | null }>;

/** The deployment's rates and recipient (server only). */
export function feeConfig(env: Readonly<Record<string, string | undefined>>): FeeConfig {
  const recipient = env.RXN_BRIDGE_FEE_RECIPIENT?.trim() ?? '';
  return { swapBps: bpsOf(env.RXN_BRIDGE_SWAP_BPS), bridgeBps: bpsOf(env.RXN_BRIDGE_BRIDGE_BPS), recipient: isEvmAddress(recipient) ? recipient.toLowerCase() : null };
}

/**
 * The route's kind from what goes in and what comes out. `asset` is Relay's id of each side's asset where Relay names
 * one; the same id on two chains is a bridge. Null when nothing would change (the same currency on the same chain).
 */
export function routeKind(input: Readonly<{ fromChain: number; fromCurrency: string; fromAsset: string | null; toChain: number; toCurrency: string; toAsset: string | null; hypercore: number }>): RouteKind | null {
  if (input.toChain === input.hypercore && input.fromChain !== input.hypercore) return 'deposit';
  if (input.fromChain === input.toChain) return input.fromCurrency === input.toCurrency ? null : 'swap';
  return input.fromAsset !== null && input.fromAsset === input.toAsset ? 'bridge' : 'swap';
}

/** RXN's rate on a route of this kind. */
export function feeBps(kind: RouteKind, config: FeeConfig): number {
  if (kind === 'deposit' || !config.recipient) return 0;
  return kind === 'bridge' ? config.bridgeBps : config.swapBps;
}

/**
 * RXN's mark on every quote it asks Relay for (`referrer`, a top-level string of `/quote/v2`'s body): the one filter Relay's
 * requests API offers that names a front end, so RXN's requests can be told from anyone's (the app fee alone is
 * not searchable and is held off-chain). A label, not a fee: it pays no one, and anyone may write it — what proves a
 * request is RXN's is the app fee paid to RXN's recipient. The page cannot change it.
 */
export const RELAY_REFERRER = 'rxn.gg';

/** Relay's `appFees` for the rate, or nothing at 0. */
export function appFees(bps: number, config: FeeConfig): Readonly<{ appFees?: readonly Readonly<{ recipient: string; fee: string }>[] }> {
  return bps > 0 && config.recipient ? { appFees: [{ recipient: config.recipient, fee: String(bps) }] } : {};
}

/** The most RXN may take of `units` at `bps`, rounded up by one unit (Relay rounds its share). */
export const feeCap = (units: bigint, bps: number): bigint => (units * BigInt(bps)) / 10_000n + 1n;

/**
 * Why Relay's app fee does not match the rate asked, or null when it does. `fee` is Relay's `fees.app`: its amount, and
 * whether it is in the input's own currency; when it is in another one, its dollars are held to the input's dollars.
 */
export function appFeeProblem(input: Readonly<{ bps: number; units: bigint; fee: Readonly<{ amount: bigint; sameCurrency: boolean; usd: number | null }> | null; inputUsd: number | null }>): string | null {
  const amount = input.fee?.amount ?? 0n;
  if (amount === 0n) return null;
  if (input.bps === 0) return 'Relay’s quote carries a fee RXN did not ask for.';
  if (input.fee!.sameCurrency) return amount <= feeCap(input.units, input.bps) ? null : 'Relay’s quote carries more than RXN’s fee.';
  const usd = input.fee!.usd;
  if (usd === null || input.inputUsd === null || input.inputUsd <= 0) return 'Relay’s quote does not say what RXN’s fee is.';
  /* Another currency: its price moves, so a cent and 1 % of the fee are let through, never more. */
  return usd <= (input.inputUsd * input.bps) / 10_000 * 1.01 + 0.01 ? null : 'Relay’s quote carries more than RXN’s fee.';
}
