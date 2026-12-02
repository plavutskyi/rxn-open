/**
 * An account as an agent reads it — by its public address, nothing signed, only as Hyperliquid's own public API reads it:
 * where it keeps its margin, what it holds on every dex, its open orders, each position's Guard and how close each is to
 * its liquidation.
 *
 * A unified account keeps its money in spot, one balance per token; a dex's own state shows zeros. Its
 * dexes are weighed against their collateral token (`apps/rxn/lib/trading/unified.ts`), and the total counts each token
 * once — never the same USDC on every dex. An unread mode is an error, never taken for standard.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { dexBody } from '../../engine/dexes.ts';
import { hyperliquidAccountUrl, parseAccount, parseAccountMode, parseOpenOrders, type AccountMode, type PerpAccount, type PerpOrder } from '../../engine/info.ts';
import { guardViews, isGuardCloid, type GuardView } from '../trading/tools/guard.ts';
import { orderViews, positionViews } from '../trading/tools/tools.ts';
import { mergeAccounts, parseSpot, unifiedDex, type DexAccount } from '../trading/unified.ts';
import { APP, type HlReader } from './hl.ts';
import { findMarket, pct, round, usd, type MarketData } from './market.ts';
import { ReadError } from './error.ts';

/** Under this distance to its liquidation, a position is flagged — the bot's default alarm (`apps/rxn-bot`). */
export const LIQUIDATION_ALARM = 0.05;

export type AccountRead = Readonly<{
  address: string;
  mode: AccountMode;
  accounts: Readonly<Record<string, DexAccount>>;
  merged: PerpAccount;
  orders: readonly PerpOrder[];
  guards: readonly GuardView[];
  unanswered: readonly string[];
}>;

/**
 * Every dex's account of an address, for its mode, its open orders where it holds anything, and its Guards. Hyperliquid's
 * own dex must answer; a HIP-3 dex that does not is named in `unanswered` — its positions are not shown as closed.
 */
export async function readAccount(hl: HlReader, data: MarketData, address: string): Promise<AccountRead> {
  const user = address.toLowerCase();
  const mode = parseAccountMode(await hl.info({ type: 'userAbstraction', user }));
  if (!mode) throw new ReadError('Hyperliquid did not say where this account keeps its margin; try again.', undefined, 502);
  const dexes = ['', ...data.dexes.filter((d) => d.index > 0).map((d) => d.name)];
  const [states, spotBody] = await Promise.all([
    Promise.all(dexes.map(async (dex) => ({ dex, account: parseAccount(await hl.info(dexBody({ type: 'clearinghouseState', user }, dex)).catch(() => null)) }))),
    mode === 'unified' ? hl.info({ type: 'spotClearinghouseState', user }) : Promise.resolve(null),
  ]);
  const spot = mode === 'unified' ? parseSpot(spotBody) : null;
  if (mode === 'unified' && !spot) throw new ReadError('Hyperliquid did not answer with this unified account’s balances; try again.', undefined, 502);
  if (!states[0]?.account) throw new ReadError('Hyperliquid did not answer with this account; try again.', undefined, 502);
  const accounts: Record<string, DexAccount> = {};
  const unanswered: string[] = [];
  for (const { dex, account } of states) {
    if (!account) {
      unanswered.push(dex);
      continue;
    }
    const token = data.collateral.get(dex) ?? (dex === '' ? 0 : null);
    accounts[dex] = spot && token !== null ? unifiedDex(account, spot, token) : account;
  }
  const merged = mergeAccounts(accounts)!;
  /* Orders where the account holds anything: Hyperliquid's own always, a HIP-3 dex with a position or margin of its own. */
  const busy = Object.entries(accounts)
    .filter(([dex, a]) => dex === '' || a.positions.length > 0 || (a.unified ? a.unified.own : a.accountValue) > 0)
    .map(([dex]) => dex);
  const orderLists = await Promise.all(busy.map((dex) => hl.info(dexBody({ type: 'frontendOpenOrders', user }, dex)).then(parseOpenOrders).catch(() => null)));
  orderLists.forEach((list, at) => {
    if (list === null && !unanswered.includes(busy[at]!)) unanswered.push(busy[at]!);
  });
  const orders = orderLists.flatMap((list) => list ?? []);
  const guards = guardViews(merged, orders, (coin) => findMarket(data, coin));
  return { address: user, mode, accounts, merged, orders, guards, unanswered };
}

/** The account as the tool says it: money, positions with their risk, orders, Guards — and what could not be read. */
export function accountView(read: AccountRead, data: MarketData, network: 'mainnet' | 'testnet') {
  const positions = positionViews(read.merged, (coin) => findMarket(data, coin)?.mark ?? null).map((p) => {
    const market = findMarket(data, p.coin);
    const guard = read.guards.find((g) => g.coin === p.coin) ?? null;
    const stop = read.orders.find((o) => o.coin === p.coin && o.reduceOnly && o.triggerPrice !== null && (o.type === 'stopMarket' || o.type === 'stopLimit') && !isGuardCloid(o.cloid)) ?? null;
    const notional = p.value === null ? null : Math.abs(p.value);
    const fundingHourlyUsd = market?.fundingHourly !== null && market?.fundingHourly !== undefined && notional !== null ? (p.side === 'long' ? 1 : -1) * market.fundingHourly * notional : null;
    const flags: string[] = [];
    if (p.liquidationDistance !== null && p.liquidationDistance < LIQUIDATION_ALARM) flags.push(`liquidation within ${(LIQUIDATION_ALARM * 100).toFixed(0)}%`);
    if (!stop && !guard?.on) flags.push('no stop-loss and no Guard');
    if (fundingHourlyUsd !== null && fundingHourlyUsd > 0 && Math.abs(market?.fundingHourly ?? 0) >= 0.0001) flags.push('paying high funding');
    return {
      coin: p.coin,
      side: p.side,
      size: p.size,
      entry: round(p.entry, 6),
      mark: round(p.mark, 6),
      valueUsd: usd(notional),
      pnlUsd: usd(p.pnl),
      roePct: pct(p.roe === null ? null : p.roe * 100, 2),
      liquidation: round(p.liquidation, 6),
      liquidationDistancePct: pct(p.liquidationDistance === null ? null : p.liquidationDistance * 100, 2),
      marginUsd: usd(p.margin),
      leverage: p.leverage,
      marginMode: p.marginMode,
      fundingPaidUsd: usd(p.fundingPaid),
      fundingNowUsdPerHour: round(fundingHourlyUsd, 4),
      stopLoss: stop ? round(stop.triggerPrice, 6) : null,
      guard: guard ? { on: guard.on, trigger: round(guard.trigger ?? guard.target, 6), beforeLiquidationPct: pct(guard.beforeLiquidation === null ? null : guard.beforeLiquidation * 100, 2), problem: guard.problem } : null,
      flags,
    };
  });
  const main = read.accounts[''];
  return {
    address: read.address,
    network,
    marginMode: read.mode,
    note: read.mode === 'unified' ? 'Unified account: one USDC balance in spot margins Hyperliquid perps and USDC-margined HIP-3 markets (trade[XYZ]); counted once.' : undefined,
    accountValueUsd: usd(read.merged.accountValue),
    freeMarginUsd: usd(read.merged.withdrawable),
    crossMaintenanceUsd: usd(main?.crossMaintenance ?? null),
    positions,
    openOrders: orderViews(read.orders).map((o) => ({ ...o, guard: isGuardCloid(o.cloid) })),
    unanswered: read.unanswered.map((dex) => dex || 'hyperliquid'),
    hyperliquid: network === 'mainnet' ? hyperliquidAccountUrl(read.address) : `${APP.testnet}/explorer/address/${read.address}`,
  };
}
