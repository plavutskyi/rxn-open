/**
 * A made-up Hyperliquid for RXN Assistant: the tests' info API, and with `RXN_AI_INFO=fixtures` a server that
 * answers the panel on a machine that cannot reach Hyperliquid (refused on Vercel's production — `config.ts`). Prices
 * are round and invented; every shape is Hyperliquid's own, so the real parsers read it.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import type { Info } from './data.ts';

export const FIXTURE_ADDRESS = '0x1111111111111111111111111111111111111111';
/** The live eval's account: funded, flat — every ticket case is made on it, none meets a position of its own. */
export const EVAL_FIXTURE_ADDRESS = '0x2222222222222222222222222222222222222222';

type Coin = Readonly<{ name: string; mid: number; prev: number; sz: number; lev: number; vol: number; oi: number; funding: number; step: number; depth: number }>;

const OWN: readonly Coin[] = [
  { name: 'BTC', mid: 104_250, prev: 101_980, sz: 5, lev: 40, vol: 2_150_000_000, oi: 32_000, funding: 0.0000125, step: 1, depth: 2 },
  { name: 'ETH', mid: 3_412.5, prev: 3_525.1, sz: 4, lev: 25, vol: 980_000_000, oi: 410_000, funding: 0.0000214, step: 0.1, depth: 40 },
  { name: 'SOL', mid: 182.35, prev: 171.2, sz: 2, lev: 20, vol: 410_000_000, oi: 2_600_000, funding: -0.0000082, step: 0.01, depth: 600 },
  { name: 'HYPE', mid: 41.82, prev: 39.05, sz: 2, lev: 10, vol: 160_000_000, oi: 9_800_000, funding: 0.0000431, step: 0.001, depth: 2_500 },
];
const XYZ: readonly Coin[] = [
  { name: 'xyz:TSLA', mid: 431.2, prev: 425.6, sz: 3, lev: 10, vol: 38_000_000, oi: 52_000, funding: 0.0000125, step: 0.05, depth: 120 },
  { name: 'xyz:GOLD', mid: 4_012.4, prev: 4_030.9, sz: 4, lev: 20, vol: 21_000_000, oi: 6_100, funding: 0.0000061, step: 0.1, depth: 15 },
];

const meta = (coins: readonly Coin[]) => [
  { universe: coins.map((c) => ({ name: c.name, szDecimals: c.sz, maxLeverage: c.lev, ...(c.name.includes(':') ? { onlyIsolated: true } : {}) })), marginTables: [], collateralToken: 0 },
  coins.map((c) => ({ markPx: String(c.mid), midPx: String(c.mid), oraclePx: String(c.mid * 1.0002), prevDayPx: String(c.prev), dayNtlVlm: String(c.vol), openInterest: String(c.oi), funding: String(c.funding), premium: '0.0001' })),
];

const all = [...OWN, ...XYZ];

const book = (c: Coin, now: number) => ({
  coin: c.name,
  time: now,
  levels: [
    Array.from({ length: 20 }, (_, i) => ({ px: String(Number((c.mid - c.step / 2 - i * c.step).toFixed(6))), sz: String(c.depth * (1 + i / 4)), n: 3 + i })),
    Array.from({ length: 20 }, (_, i) => ({ px: String(Number((c.mid + c.step / 2 + i * c.step).toFixed(6))), sz: String(c.depth * (1 + i / 4)), n: 3 + i })),
  ],
});

const candles = (c: Coin, now: number) =>
  Array.from({ length: 24 }, (_, i) => {
    const t = Math.floor(now / 3_600_000) * 3_600_000 - (23 - i) * 3_600_000;
    const open = c.prev + ((c.mid - c.prev) * i) / 23;
    const close = c.prev + ((c.mid - c.prev) * (i + 1)) / 23;
    const range = c.mid * 0.004;
    return { t, T: t + 3_599_999, s: c.name, i: '1h', o: String(open), c: String(close), h: String(Math.max(open, close) + range / 2), l: String(Math.min(open, close) - range / 2), v: '100', n: 50 };
  });

const ETH = OWN[1]!;
const SIZE = 0.5;
const ENTRY = 3_380;
const LEV = 5;

function account(user: string, dex: string, now: number) {
  if (user === EVAL_FIXTURE_ADDRESS) return { marginSummary: { accountValue: '50000', totalNtlPos: '0', totalRawUsd: '50000', totalMarginUsed: '0' }, crossMarginSummary: { accountValue: '50000' }, crossMaintenanceMarginUsed: '0', withdrawable: '50000', assetPositions: [], time: now };
  if (user !== FIXTURE_ADDRESS || dex) return { marginSummary: { accountValue: '0', totalNtlPos: '0', totalRawUsd: '0', totalMarginUsed: '0' }, crossMarginSummary: { accountValue: '0' }, crossMaintenanceMarginUsed: '0', withdrawable: '0', assetPositions: [], time: now };
  const margin = (SIZE * ENTRY) / LEV;
  const pnl = (ETH.mid - ENTRY) * SIZE;
  return {
    marginSummary: { accountValue: String(1_200 + pnl), totalNtlPos: String(SIZE * ETH.mid), totalRawUsd: '1200', totalMarginUsed: String(margin) },
    crossMarginSummary: { accountValue: String(1_200 - margin) },
    crossMaintenanceMarginUsed: '0',
    withdrawable: String(1_200 - margin),
    assetPositions: [
      { type: 'oneWay', position: { coin: 'ETH', szi: String(SIZE), leverage: { type: 'isolated', value: LEV }, entryPx: String(ENTRY), positionValue: String(SIZE * ETH.mid), unrealizedPnl: String(pnl), returnOnEquity: String(pnl / margin), liquidationPx: '2731.6', marginUsed: String(margin + pnl), cumFunding: { allTime: '0.4', sinceOpen: '0.2', sinceChange: '0.2' } } },
    ],
    time: now,
  };
}

/** The made-up info API. */
export function fixtureInfo(now: () => number = Date.now, { anyUser = false } = {}): Info {
  return async (body) => {
    const b = body as Record<string, unknown>;
    /* On a look at the panel, every address signed in is the made-up account. */
    const user = anyUser && b.user ? FIXTURE_ADDRESS : String(b.user ?? '').toLowerCase();
    const dex = String(b.dex ?? '');
    switch (b.type) {
      case 'perpDexs':
        return [null, { name: 'xyz', fullName: 'XYZ', deployer: '0x88806a71d74ad0a510b350545c9ae490912f0888', oracleUpdater: null, feeRecipient: null, assetToStreamingOiCap: [] }];
      case 'perpConciseAnnotations':
        return [
          ['xyz:TSLA', { category: 'stocks', displayName: 'Tesla' }],
          ['xyz:GOLD', { category: 'commodities', displayName: 'Gold' }],
        ];
      case 'metaAndAssetCtxs':
        return dex === 'xyz' ? meta(XYZ) : meta(OWN);
      case 'l2Book': {
        const c = all.find((x) => x.name === b.coin);
        return c ? book(c, now()) : null;
      }
      case 'candleSnapshot': {
        const c = all.find((x) => x.name === (b.req as { coin?: string })?.coin);
        return c ? candles(c, now()) : [];
      }
      case 'userAbstraction':
        return 'default';
      case 'clearinghouseState':
        return account(user, dex, now());
      case 'spotClearinghouseState':
        return { balances: [] };
      case 'userFees':
        return { userCrossRate: '0.00045', userAddRate: '0.00015' };
      case 'frontendOpenOrders':
        return user === FIXTURE_ADDRESS && !dex ? [{ coin: 'ETH', side: 'A', limitPx: '2900', sz: String(SIZE), oid: 9001, timestamp: now() - 60_000, triggerCondition: 'Price below', isTrigger: true, triggerPx: '3250', children: [], isPositionTpsl: true, reduceOnly: true, orderType: 'Stop Market', origSz: String(SIZE), tif: null, cloid: null }] : [];
      case 'userNonFundingLedgerUpdates':
        return user === FIXTURE_ADDRESS ? [{ time: now() - 90 * 86_400_000, hash: '0x0', delta: { type: 'deposit', usdc: '1200' } }] : [];
      case 'userFillsByTime':
      case 'twapHistory':
        return [];
      default:
        return null;
    }
  };
}
