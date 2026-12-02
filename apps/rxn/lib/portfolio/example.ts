/**
 * «View example» on rxn.gg/portfolio without a wallet: a made-up account on a made-up address, so a person sees
 * in five seconds what the page gives them — the value, PnL and volume of a period, the chart with a losing stretch and a
 * winning one, positions, orders, balances, trades, funding and money in and out.
 *
 * Nothing here is read from Hyperliquid and nothing is a real account: the answers are written in Hyperliquid's own
 * shapes and go through the very parsers a real account's answers go through (`view.ts`, `engine/account-history.ts`,
 * `engine/info.ts`), so every figure on screen is counted the way a real one is. The page marks it «Example wallet»
 * everywhere it shows. Times are counted back from `now`, so the example is always «recent».
 *
 * Pure: tested by `example.test.mjs`. Relative imports only.
 */

import { parseAccount, type PerpAccount } from '../../engine/info.ts';
import type { Account, Portfolio } from './read.ts';
import { FUNDING_DAYS } from './read.ts';
import { fundingTotal, parseFunding, parseHistory, parseMoves, parseOrders, parsePerps, parseSpotBalances, parseTrades } from './view.ts';

/** The stand's address: made up, never read, never signed for. */
export const EXAMPLE_ADDRESS = '0x00000000000000000000000000000000000e4a01';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const s = (n: number) => String(Number(n.toFixed(6)));

/** The account's value at a moment `back` ms before now: deposits as they came, and the trading's path between them. */
function valueAt(back: number): number {
  const days = back / DAY;
  if (days > 118) return 0;
  const deposits = 10_000 + (days <= 40 ? 2_500 : 0) - (days <= 12 ? 600 : 0);
  return deposits + pnlAt(back);
}

/** The trading's own path's wobble: small moves either way, none at the start. */
const wave = (d: number) => (Math.sin(d * 1.7) * 38 + Math.sin(d * 0.45) * 22) * Math.min(1, d / 10);
/** Today's PnL since the first deposit: what the positions, spot and cash below add up to, less the money put in. */
const TODAY = 1_232.1;
/** The last climb's slope, so the path ends exactly at `TODAY`. */
const CLIMB = (TODAY + 140 - wave(118)) / 18;

/** The trading's own path over 118 days: up, three weeks that give back more than they made, then a climb to `TODAY`. */
function pnlAt(back: number): number {
  const d = 118 - back / DAY;
  if (d <= 0) return 0;
  const drift = d < 80 ? d * 9.5 : d < 100 ? 760 - (d - 80) * 45 : -140 + (d - 100) * CLIMB;
  return drift + wave(d);
}

/** A window of `points` moments over `span`, oldest first, each a value and the PnL since the window began. */
function window(span: number, points: number, volume: number, now: number) {
  const value: [number, string][] = [];
  const pnl: [number, string][] = [];
  const from = Math.min(span, 118 * DAY);
  const start = pnlAt(from);
  for (let i = 0; i <= points; i += 1) {
    const back = from - (from * i) / points;
    value.push([Math.round(now - back), s(valueAt(back))]);
    pnl.push([Math.round(now - back), s(pnlAt(back) - start)]);
  }
  return { accountValueHistory: value, pnlHistory: pnl, vlm: s(volume) };
}

const position = (coin: string, szi: number, entry: number, mark: number, lev: number, type: 'cross' | 'isolated', liq: number | null, sinceOpen: number) => {
  const value = Math.abs(szi) * mark;
  const upnl = szi * (mark - entry);
  const margin = value / lev;
  return { type: 'oneWay', position: { coin, szi: s(szi), leverage: { type, value: lev }, entryPx: s(entry), positionValue: s(value), unrealizedPnl: s(upnl), returnOnEquity: s(upnl / margin), liquidationPx: liq === null ? null : s(liq), marginUsed: s(margin), cumFunding: { allTime: s(sinceOpen), sinceOpen: s(sinceOpen), sinceChange: s(sinceOpen) } } };
};

const fill = (now: number, o: Readonly<{ back: number; coin: string; px: number; sz: number; side: 'B' | 'A'; dir: string; closedPnl?: number; oid: number; crossed?: boolean }>) => ({
  coin: o.coin,
  px: s(o.px),
  sz: s(o.sz),
  side: o.side,
  time: Math.round(now - o.back),
  startPosition: '0',
  dir: o.dir,
  closedPnl: s(o.closedPnl ?? 0),
  hash: `0x${o.oid.toString(16).padStart(64, '0')}`,
  oid: o.oid,
  tid: o.oid * 7,
  crossed: o.crossed ?? true,
  fee: s(o.px * o.sz * (o.crossed === false ? 0.00015 : 0.00045)),
  builderFee: '0',
  feeToken: 'USDC',
});

/** The example account's answers, as Hyperliquid would give them, at `now`. */
export function exampleAnswers(now: number) {
  const main = {
    marginSummary: { accountValue: '9850.0', totalNtlPos: '22707.0', totalRawUsd: '9850.0', totalMarginUsed: '3444.9' },
    crossMarginSummary: { accountValue: '9850.0' },
    crossMaintenanceMarginUsed: '256.1',
    withdrawable: '6405.1',
    assetPositions: [position('BTC', 0.12, 96_400, 97_850, 5, 'cross', 18_420, -6.84), position('ETH', -3, 3_620, 3_655, 10, 'cross', 6_710, 4.12)],
    time: now,
  };
  const xyz = {
    marginSummary: { accountValue: '1620.0', totalNtlPos: '6108.0', totalRawUsd: '1620.0', totalMarginUsed: '1527.0' },
    crossMarginSummary: { accountValue: '93.0' },
    crossMaintenanceMarginUsed: '0.0',
    withdrawable: '93.0',
    assetPositions: [position('xyz:GOLD', 1.5, 4_010, 4_072, 4, 'isolated', 3_045, -1.37)],
    time: now,
  };
  const spot = { balances: [{ coin: 'USDC', token: 0, total: '920.5', hold: '0.0', entryNtl: '0.0' }, { coin: 'HYPE', token: 150, total: '18.0', hold: '0.0', entryNtl: '702.0' }] };
  const portfolio = [
    ['day', window(DAY, 24, 21_480.6, now)],
    ['week', window(7 * DAY, 42, 96_210.35, now)],
    ['month', window(30 * DAY, 30, 184_320.55, now)],
    ['allTime', window(120 * DAY, 60, 642_905.1, now)],
  ];
  const orders = [
    { coin: 'BTC', side: 'A', limitPx: '93000.0', sz: '0.12', oid: 9001, timestamp: Math.round(now - 3 * DAY), triggerCondition: 'Price below 93000', isTrigger: true, triggerPx: '93000.0', orderType: 'Stop Market', origSz: '0.12', tif: null, reduceOnly: true, isPositionTpsl: true, cloid: null },
    { coin: 'ETH', side: 'B', limitPx: '3450.0', sz: '3.0', oid: 9002, timestamp: Math.round(now - 20 * HOUR), triggerCondition: 'N/A', isTrigger: false, triggerPx: '0.0', orderType: 'Limit', origSz: '3.0', tif: 'Gtc', reduceOnly: true, isPositionTpsl: false, cloid: null },
  ];
  const fills = [
    fill(now, { back: 3 * DAY, coin: 'BTC', px: 96_400, sz: 0.12, side: 'B', dir: 'Open Long', oid: 8001 }),
    fill(now, { back: 26 * HOUR, coin: 'ETH', px: 3_620, sz: 3, side: 'A', dir: 'Open Short', oid: 8002, crossed: false }),
    fill(now, { back: 5 * DAY, coin: 'xyz:GOLD', px: 4_010, sz: 1.5, side: 'B', dir: 'Open Long', oid: 8003 }),
    fill(now, { back: 6 * DAY, coin: 'SOL', px: 188.4, sz: 40, side: 'A', dir: 'Close Long', closedPnl: -214.0, oid: 8004 }),
    fill(now, { back: 9 * DAY, coin: 'SOL', px: 193.75, sz: 40, side: 'B', dir: 'Open Long', oid: 8005, crossed: false }),
    fill(now, { back: 11 * DAY, coin: 'HYPE', px: 41.6, sz: 120, side: 'A', dir: 'Close Long', closedPnl: 310.8, oid: 8006 }),
    fill(now, { back: 14 * DAY, coin: 'HYPE', px: 39.01, sz: 120, side: 'B', dir: 'Open Long', oid: 8007, crossed: false }),
    fill(now, { back: 17 * DAY, coin: 'ETH', px: 3_498, sz: 2, side: 'B', dir: 'Close Short', closedPnl: 151.0, oid: 8008 }),
    fill(now, { back: 19 * DAY, coin: 'ETH', px: 3_573.5, sz: 2, side: 'A', dir: 'Open Short', oid: 8009 }),
  ];
  const funding = [];
  for (let h = 1; h <= 72; h += 1) {
    funding.push({ time: Math.round(now - h * HOUR), hash: '0x', delta: { type: 'funding', coin: 'BTC', usdc: s(-0.0000125 * 0.12 * 97_850 * (1 + Math.sin(h / 5) * 0.4)), szi: '0.12', fundingRate: '0.0000125', nSamples: null } });
    if (h <= 26) funding.push({ time: Math.round(now - h * HOUR), hash: '0x', delta: { type: 'funding', coin: 'ETH', usdc: s(0.00001 * 3 * 3_655 * (1 + Math.cos(h / 4) * 0.3)), szi: '-3.0', fundingRate: '0.00001', nSamples: null } });
  }
  const ledger = [
    { time: Math.round(now - 118 * DAY), hash: '0xa1', delta: { type: 'deposit', usdc: '10000.0' } },
    { time: Math.round(now - 40 * DAY), hash: '0xa2', delta: { type: 'deposit', usdc: '2500.0' } },
    { time: Math.round(now - 12 * DAY), hash: '0xa3', delta: { type: 'withdraw', usdc: '599.0', nonce: 1, fee: '1.0' } },
    { time: Math.round(now - 5 * DAY - HOUR), hash: '0xa4', delta: { type: 'accountClassTransfer', usdc: '1700.0', toPerp: true } },
  ];
  return { main, xyz, spot, portfolio, orders, fills, funding, ledger };
}

/** The spot prices the example counts its tokens at. */
const PRICES: ReadonlyMap<string, number> = new Map([
  ['USDC', 1],
  ['HYPE', 41.2],
]);

/** The example account as the page shows any account: every part read, each through its own parser. */
export function examplePortfolio(now: number = Date.now()): Portfolio {
  const a = exampleAnswers(now);
  const bodies = [
    ['', a.main],
    ['xyz', a.xyz],
  ] as const;
  const perps = parsePerps(bodies);
  const balances = parseSpotBalances(a.spot, PRICES)!;
  const accounts: Record<string, PerpAccount> = {};
  for (const [dex, body] of bodies) accounts[dex] = parseAccount(body)!;
  const account: Account = {
    dexes: perps.dexes,
    positions: perps.positions,
    spot: balances.tokens,
    shares: balances.shares,
    unified: false,
    mode: { kind: 'standard', name: 'default' },
    margin: { accounts, spot: a.spot, unread: [], listed: true },
  };
  const funding = parseFunding([a.funding.filter((f) => f.time >= now - FUNDING_DAYS * DAY)])!;
  return {
    history: { ok: true, value: parseHistory(a.portfolio)! },
    account: { ok: true, value: account },
    orders: { ok: true, value: parseOrders([a.orders]) },
    trades: { ok: true, value: parseTrades(a.fills)! },
    funding: { ok: true, value: { rows: funding, total: fundingTotal(funding), days: FUNDING_DAYS } },
    moves: { ok: true, value: parseMoves([a.ledger], EXAMPLE_ADDRESS)! },
  };
}
