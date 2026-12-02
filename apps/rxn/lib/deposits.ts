/**
 * The ways money comes into a person's Hyperliquid account through RXN — each one turned on by
 * the deployment on its own, after its own canary:
 *
 * - `unit` — real BTC, ETH, SOL and the rest from a wallet or an exchange to the person's Unit address
 *   (`deposit/unit.ts`);
 * - `arbitrum` — USDC on Arbitrum through Hyperliquid's own bridge, from the person's wallet (`deposit/bridge.ts`);
 * - `route` — Solana or any EVM chain through a cross-chain router, USDC on Hyperliquid in one signature
 *   (`deposit/route.ts`);
 * - `exchange` — from an exchange: a direct withdrawal to the Hyperliquid network where the exchange has it, otherwise
 *   the Unit address. Never the bridge contract from an exchange: Hyperliquid credits the sender — the exchange.
 *
 * `RXN_DEPOSITS` names them, comma-separated, read when the site is built (`buildEnv`). Mainnet offers only the ones it
 * names — nothing named, nothing offered; a testnet build offers every path that moves test money unless it names its
 * own. A build without trading code offers none: the window lives behind the trading door with the wallet.
 *
 * The page's policy opens to a path's service only when the build offers that path (`depositOrigins`, `csp.ts`).
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import type { Network } from './network.ts';

export const DEPOSIT_PATHS = ['unit', 'arbitrum', 'route', 'exchange'] as const;
export type DepositPath = (typeof DEPOSIT_PATHS)[number];

/** The paths that move test money on Hyperliquid's testnet. */
export const TESTNET_PATHS: readonly DepositPath[] = ['unit', 'arbitrum', 'exchange'];

const isPath = (word: string): word is DepositPath => (DEPOSIT_PATHS as readonly string[]).includes(word);

/** The paths a build offers, in the window's order. */
export function depositsOf(network: Network, trading: boolean, value: string | undefined): readonly DepositPath[] {
  if (!trading) return [];
  const words = (value ?? '').split(',').map((w) => w.trim().toLowerCase()).filter(Boolean);
  if (network === 'testnet' && words.length === 0) return TESTNET_PATHS;
  const named = new Set(words.filter(isPath));
  return DEPOSIT_PATHS.filter((path) => named.has(path) && (network === 'mainnet' || TESTNET_PATHS.includes(path)));
}

/** The paths in the word `buildEnv` writes out. */
export const depositsIn = (word: string | undefined): readonly DepositPath[] => (word ?? '').split(',').filter(isPath);

/** The build's paths, as `next.config.ts` wrote them out (`buildEnv`). */
export const DEPOSITS: readonly DepositPath[] = depositsIn(process.env.NEXT_PUBLIC_RXN_DEPOSITS);

/**
 * The ways the deposit window shows (one way to deposit). Where the build
 * offers the bridge (`RXN_BRIDGE`), Relay's card first — any token of any network into the account — and beside it only
 * Hyperliquid's own bridge from Arbitrum; Unit and the exchange path stay in the code, not on screen. Without the
 * bridge, the window as it was.
 */
export type DepositWay = 'relay' | DepositPath;

export function waysOf(paths: readonly DepositPath[], bridge: boolean): readonly DepositWay[] {
  if (!bridge || paths.length === 0) return paths;
  return ['relay', ...paths.filter((p) => p === 'arbitrum')];
}

/** The build's ways, in the window's order. */
export const WAYS: readonly DepositWay[] = waysOf(DEPOSITS, process.env.NEXT_PUBLIC_RXN_BRIDGE === 'on');

/**
 * The ways in for an account opened with a Solana wallet: the build's own paths that need no EVM transaction
 * — Unit's address (SOL in one signature of the same wallet), Relay's route from Solana, an exchange's withdrawal —
 * whatever the bridge's card does for everyone else. That card and Hyperliquid's bridge from Arbitrum are paid by an EVM
 * wallet, which this account does not have: on a build with the bridge they were the whole window, and a person who
 * came with a Seeker's wallet had no way to add money (seen on rxn.gg in RXN for Android, 14.11.2026).
 *
 * Where the build offers Relay's route, it is the way in and Unit's address is not shown: SOL or USDC from the same
 * wallet arrives as USDC on the account in seconds, from cents up. Through Unit the same SOL needed 0.12 at least, came
 * as USOL that sells only from $10, and Unit gives no address to a visitor from the United States.
 */
export function solanaWaysOf(paths: readonly DepositPath[]): readonly DepositWay[] {
  const own = paths.filter((p) => p !== 'arbitrum');
  return own.includes('route') ? ['route', ...own.filter((p) => p !== 'route' && p !== 'unit')] : own;
}

/** The build's ways for an account opened with a Solana wallet. */
export const SOLANA_WAYS: readonly DepositWay[] = solanaWaysOf(DEPOSITS);

/**
 * The ways money goes out of the account: only where the build
 * offers the bridge (`RXN_BRIDGE`, a mainnet build that trades) — Relay's card from the Hyperliquid account to any
 * network and token, and beside it Hyperliquid's own bridge to Arbitrum (`withdraw3`). Without the bridge, none: the
 * terminal stays as it was.
 */
export type WithdrawWay = 'unit' | 'relay' | 'arbitrum';

export const withdrawWaysOf = (bridge: boolean): readonly WithdrawWay[] => (bridge ? ['relay', 'arbitrum'] : []);

/** The build's ways out, in the window's order. */
export const WITHDRAW_WAYS: readonly WithdrawWay[] = withdrawWaysOf(process.env.NEXT_PUBLIC_RXN_BRIDGE === 'on');

/**
 * The ways out for an account opened with a Solana wallet: first SOL back to that same wallet through Unit —
 * wherever the build offers Unit's way in, the way back is Unit's too — then Relay's card where the build has it.
 * Hyperliquid's bridge to Arbitrum is left out: it pays the account's own EVM address there, which a Solana wallet does
 * not hold (the deposits' `SOLANA_WAYS`, the other way round). Without Unit's way back, SOL that came in through Unit
 * had none at all.
 *
 * Where the build offers Relay's route in and Relay's card out, the way out is Relay's card alone: SOL to the same wallet
 * in a second, with neither Unit's minimum nor Hyperliquid's dollar for a new address.
 */
export function solanaWithdrawWaysOf(paths: readonly DepositPath[], ways: readonly WithdrawWay[]): readonly WithdrawWay[] {
  if (paths.includes('route') && ways.includes('relay')) return ['relay'];
  return [...(paths.includes('unit') ? (['unit'] as const) : []), ...ways.filter((w) => w !== 'arbitrum' && w !== 'unit')];
}

/** The build's ways out for an account opened with a Solana wallet. */
export const SOLANA_WITHDRAW_WAYS: readonly WithdrawWay[] = solanaWithdrawWaysOf(DEPOSITS, WITHDRAW_WAYS);

/** Unit's API on each network (docs.hyperunit.xyz, «API»). */
export const UNIT_API: Readonly<Record<Network, string>> = {
  mainnet: 'https://api.hyperunit.xyz',
  testnet: 'https://api.hyperunit-testnet.xyz',
};

/**
 * Where each path's page talks besides Hyperliquid: Unit's API for Unit and for the exchange path (its addresses are
 * Unit's); nothing for Arbitrum — the wallet's own node reads and sends — nor for the router, which this site's server
 * asks (`app/api/deposit/route.ts`).
 */
export function depositOrigins(network: Network, paths: readonly DepositPath[]): readonly string[] {
  const out = new Set<string>();
  if (paths.includes('unit') || paths.includes('exchange')) out.add(UNIT_API[network]);
  return [...out];
}
