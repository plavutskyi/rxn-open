/**
 * A unified account, pure: its money is one balance per token in spot (`userAbstraction`
 * «unifiedAccount», or portfolio margin) — the margin of every dex whose collateral is that token, USDC for
 * Hyperliquid's own perps and for a HIP-3 dex like trade[XYZ]; a dex's own state says nothing of the money
 * (Hyperliquid's docs, «Account abstraction modes»). Its positions stay in the dex's state; what is free is the token's
 * `total − hold` in spot.
 *
 * One place for the page (`account.ts`, `store.ts`), the trade tools' own read (`tools/tools.ts`) and an agent through
 * MCP (`apps/rxn-mcp`): no fetch, no clock, no store.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import type { AccountMode, PerpAccount } from '../../engine/info.ts';

/** USDC's place among Hyperliquid's spot tokens: the collateral of its own perps. */
export const USDC_TOKEN = 0;

/** One spot token of the account: all of it, and what Hyperliquid holds of it — a unified account's margin and orders. */
/** A spot balance: its token, all of it, what resting orders hold, and what the tokens held cost in the quote (`entryNtl`) where the venue says. */
export type SpotBalance = Readonly<{ token: number; coin: string; total: number; hold: number; entryNtl?: number }>;

/**
 * `spotClearinghouseState`: every balance by its token and, for a unified account, what Hyperliquid counts as left of
 * each token after the isolated margin and the cross maintenance of every dex (`tokenToAvailableAfterMaintenance`); null
 * when the answer is not Hyperliquid's shape. `total` already moves with the positions' unrealized PnL (mainnet, 1.11).
 *
 * Shares of outcome markets (HIP-4) sit among the balances too — `+<encoding>` for a live side, `o<outcome>` for
 * one settled — with no token of their own: kept apart in `outcomes`, by that coin, never a reason to call the whole
 * answer unreadable.
 */
export type SpotState = Readonly<{ balances: ReadonlyMap<number, SpotBalance>; available: ReadonlyMap<number, number>; outcomes?: ReadonlyMap<string, Readonly<{ coin: string; total: number; hold: number }>> }>;

/** A balance of outcome shares: `+14730` (outcome 1473, Yes), or `o458` once settled. */
export const OUTCOME_BALANCE = /^(?:\+\d{1,15}|o\d{1,15})$/;

export function parseSpot(body: unknown): SpotState | null {
  const state = body as { balances?: unknown; tokenToAvailableAfterMaintenance?: unknown } | null;
  if (!Array.isArray(state?.balances)) return null;
  const balances = new Map<number, SpotBalance>();
  const outcomes = new Map<string, Readonly<{ coin: string; total: number; hold: number }>>();
  for (const entry of state.balances as unknown[]) {
    const item = entry as { token?: unknown; coin?: unknown; total?: unknown; hold?: unknown; entryNtl?: unknown } | null;
    const token = Number(item?.token);
    const total = Number(item?.total);
    const hold = Number(item?.hold);
    if (typeof item?.coin === 'string' && item.token === undefined && OUTCOME_BALANCE.test(item.coin) && Number.isFinite(total) && Number.isFinite(hold)) {
      outcomes.set(item.coin, { coin: item.coin, total, hold });
      continue;
    }
    if (!Number.isSafeInteger(token) || token < 0 || typeof item?.coin !== 'string' || !Number.isFinite(total) || !Number.isFinite(hold)) return null;
    const cost = item.entryNtl === undefined || item.entryNtl === null || item.entryNtl === '' ? Number.NaN : Number(item.entryNtl);
    balances.set(token, Number.isFinite(cost) ? { token, coin: item.coin, total, hold, entryNtl: cost } : { token, coin: item.coin, total, hold });
  }
  const available = new Map<number, number>();
  const pairs = state.tokenToAvailableAfterMaintenance;
  if (pairs !== undefined && !Array.isArray(pairs)) return null;
  for (const pair of (pairs ?? []) as unknown[]) {
    const token = Number(Array.isArray(pair) ? pair[0] : NaN);
    const value = Number(Array.isArray(pair) ? pair[1] : NaN);
    if (!Number.isSafeInteger(token) || token < 0 || !Number.isFinite(value)) return null;
    available.set(token, value);
  }
  return outcomes.size > 0 ? { balances, available, outcomes } : { balances, available };
}

/** How long after the account's mode changed its margin says nothing: Hyperliquid's reads catch up well within it. */
export const MODE_SETTLE_MS = 30_000;

/**
 * Whether what the page holds of the margin may decide anything. A unified account read as standard is not its
 * money: a dex's own `withdrawable` there is a few dollars whatever the balance, so a mode that changed unseen (on
 * Hyperliquid, in another window, a moment ago) would read as an empty account. It decides only under the mode Hyperliquid
 * says now, and not just after a change; a mode that did not answer decides nothing.
 */
export function marginDecides(input: Readonly<{ known: AccountMode | null; now: AccountMode | null; changedAt: number; at: number }>): boolean {
  return input.now !== null && input.now === input.known && input.at - input.changedAt >= MODE_SETTLE_MS;
}

/** A dex's account for a unified account: what is the dex's own in its state, and which token in spot stands behind it. */
export type UnifiedShare = Readonly<{ token: number; coin: string | null; own: number }>;
export type DexAccount = PerpAccount & Readonly<{ unified?: UnifiedShare }>;

/**
 * A unified account's dex as the ticket and the trade tools weigh it: the dex's positions, and as money its collateral
 * token in spot —
 * - free: `total − hold` (every dex's margin and every order held, `hold` as Hyperliquid writes it);
 * - its value: `total` (which already carries the unrealized PnL);
 * - behind a cross position: what Hyperliquid leaves after every isolated margin and every dex's cross maintenance, with
 *   this dex's own maintenance given back (`crossMaintenance` stays this dex's) — so a new cross position's liquidation
 *   is weighed on the equity the exchange weighs it on, not on money held in isolated positions.
 * `own` keeps what the dex's state says it holds, so a dex with nothing of its own still reads as idle. No balance of the
 * token: nothing free, nothing behind. Without Hyperliquid's figure for the token, behind a cross position stands only
 * what is free — never more than the exchange would weigh. `nameOf` names a token the account holds none of.
 */
export function unifiedDex(account: PerpAccount, spot: SpotState, token: number, nameOf: (token: number) => string | null = (t) => (t === USDC_TOKEN ? 'USDC' : null)): DexAccount {
  const balance = spot.balances.get(token) ?? null;
  const total = balance?.total ?? 0;
  const free = Math.max(0, total - (balance?.hold ?? 0));
  const available = spot.available.get(token);
  const crossValue = available === undefined ? free : Math.max(0, available + (account.crossMaintenance ?? 0));
  return {
    ...account,
    accountValue: total,
    withdrawable: free,
    crossValue,
    unified: { token, coin: balance?.coin ?? nameOf(token), own: account.accountValue },
  };
}

/**
 * Every dex's account as one: each position (a HIP-3 coin names its dex), the dollars of all dexes summed; the cross
 * figures are Hyperliquid's own dex's. A unified account's dexes share their token in spot: each token counts once —
 * its balance (the unrealized PnL already in it) and what is free of it.
 */
export function mergeAccounts(accounts: Readonly<Record<string, DexAccount>>): PerpAccount | null {
  const main = accounts[''];
  if (!main) return null;
  const all = ['', ...Object.keys(accounts).filter((dex) => dex !== '')].map((dex) => accounts[dex]!);
  const positions = all.flatMap((a) => a.positions);
  if (main.unified) {
    const tokens = new Map<number, DexAccount>();
    for (const a of all) if (a.unified && !tokens.has(a.unified.token)) tokens.set(a.unified.token, a);
    const shared = [...tokens.values()];
    return {
      accountValue: shared.reduce((sum, a) => sum + a.accountValue, 0),
      withdrawable: shared.reduce((sum, a) => sum + a.withdrawable, 0),
      positions,
      crossValue: main.crossValue,
      crossMaintenance: main.crossMaintenance,
    };
  }
  return {
    accountValue: all.reduce((sum, a) => sum + a.accountValue, 0),
    withdrawable: all.reduce((sum, a) => sum + a.withdrawable, 0),
    positions,
    crossValue: main.crossValue,
    crossMaintenance: main.crossMaintenance,
  };
}
