/**
 * Made-up bots for this machine's look at the bots' pages (`RXN_FOLLOW_STORE=fixtures`, refused on every deployment):
 * seven grids, their authors and accounts invented, and the answers Hyperliquid's info API would give about them —
 * `userFillsByTime`, `userFunding`, `metaAndAssetCtxs`, `clearinghouseState`, `activeAssetData`, `frontendOpenOrders`,
 * `candleSnapshot` — in the venue's own shape. The prices are one deterministic path
 * per market by the hour, so a page drawn twice within the hour says the same; nothing in them is a real price, a real
 * account or a real result.
 *
 * Each bot is its grid played on that path: a long grid buys at each line down and sells one line up; a short grid
 * sells at each line up and buys back one line down; every fill pays Hyperliquid's maker rate and RXN's algorithm rate,
 * and the position pays or receives funding each hour. One bot trades against its market's trend and loses; one, at high
 * leverage against the trend, is liquidated by the venue and stops; one is too young for the shelf; one has not filled
 * yet, its orders resting; one its author took down (`fixtureStatus`).
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import type { BotListing, BotNetwork } from './bots.ts';

const H = 3_600_000;
const D = 24 * H;
/** Hyperliquid's maker rate at the first tier and RXN's rate on a resting order of an algorithm: what a grid's fill pays. */
const HL_MAKER = 0.00015;
const RXN_ALGO = 0.0001;
/** Funding a long pays each hour (a short receives it), as a share of its notional. */
const FUNDING_HOURLY = 0.0000125;
/** Price samples within each hour: a line crossed between two samples fills. */
const SAMPLES = 4;
/** Hyperliquid answers at most this many fills a request, this many funding rows, this many candles. */
const FILLS_PAGE = 2_000;
const FUNDING_PAGE = 500;
const CANDLES_PAGE = 5_000;
/** A liquidation's fee, and the share of the position's notional the account must keep before the venue closes it. */
const LIQ_FEE = 0.00045;
const MAINTENANCE = 0.02;
const INTERVALS: Readonly<Record<string, number>> = { '15m': 15 * 60_000, '1h': H, '4h': 4 * H, '1d': D };

type Path = Readonly<{ base: number; drift: number; swing: number; sz: number }>;

/** Each made-up market's path: its price, its trend a day, its swing, its lot. */
const PATHS: Readonly<Record<string, Path>> = {
  BTC: { base: 96_400, drift: 0, swing: 0.022, sz: 5 },
  ETH: { base: 3_380, drift: 0.0065, swing: 0.02, sz: 4 },
  SOL: { base: 182, drift: -0.0004, swing: 0.03, sz: 2 },
  HYPE: { base: 31.6, drift: 0.0005, swing: 0.012, sz: 2 },
};

function noise(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return ((h >>> 0) % 1_000_000) / 1_000_000 - 0.5;
}

/** The made-up price of a market at a moment: a trend from a fixed day, slow waves and a little noise by the quarter hour. */
export function fixturePrice(coin: string, t: number): number {
  const p = PATHS[coin];
  if (!p) return 0;
  const day = (t - Date.UTC(2026, 9, 1)) / D;
  const wave = p.swing * Math.sin(day * 1.9 + noise(coin) * 6) + p.swing * 0.55 * Math.sin(day * 5.3 + 1.1) + p.swing * 0.3 * Math.sin(day * 13.7 + 2.3);
  return p.base * (1 + p.drift * day + wave + 0.0025 * noise(`${coin}:${Math.floor(t / (H / SAMPLES))}`));
}

const round = (n: number, decimals: number) => Number(n.toFixed(decimals));
const pxOf = (coin: string, price: number) => String(round(price, Math.max(0, Math.min(6 - (PATHS[coin]?.sz ?? 2), 5 - Math.floor(Math.log10(price)) - 1))));

type Made = Readonly<{ listing: BotListing; fills: readonly Record<string, unknown>[]; funding: readonly Record<string, unknown>[]; mark: number; held: number; resting: readonly Record<string, unknown>[] }>;

type Spec = Readonly<{ id: string; author: string | null; account: string; key: string; coin: string; side: 'long' | 'short'; share: number; lines: number; leverage: number; capitalUsd: number; days: number; liquidates?: boolean; quiet?: boolean; withdrawn?: boolean }>;

/** The made-up bots: by their authors, one of RXN's own, one liquidated, one too young for the shelf, one with no fill yet, one taken down. Addresses invented. */
const SPECS: readonly Spec[] = [
  { id: 'btc-range', author: null, account: '0x7a1e00000000000000000000000000000000b701', key: 'b70101', coin: 'BTC', side: 'long', share: 0.05, lines: 21, leverage: 2, capitalUsd: 1_000, days: 21 },
  { id: 'sol-swing', author: '0x7a1e00000000000000000000000000000000a501', account: '0x7a1e00000000000000000000000000000000a501', key: 'a50101', coin: 'SOL', side: 'long', share: 0.07, lines: 17, leverage: 2, capitalUsd: 600, days: 16 },
  { id: 'eth-fade', author: '0x7a1e00000000000000000000000000000000e301', account: '0x7a1e00000000000000000000000000000000e301', key: 'e30101', coin: 'ETH', side: 'short', share: 0.06, lines: 15, leverage: 3, capitalUsd: 1_500, days: 18 },
  { id: 'hype-fresh', author: '0x7a1e00000000000000000000000000000000c101', account: '0x7a1e00000000000000000000000000000000c101', key: 'c10101', coin: 'HYPE', side: 'long', share: 0.04, lines: 9, leverage: 2, capitalUsd: 400, days: 1 },
  { id: 'eth-squeeze', author: '0x7a1e00000000000000000000000000000000d901', account: '0x7a1e00000000000000000000000000000000d901', key: 'd90101', coin: 'ETH', side: 'short', share: 0.02, lines: 9, leverage: 20, capitalUsd: 500, days: 16, liquidates: true },
  { id: 'btc-quiet', author: '0x7a1e00000000000000000000000000000000f101', account: '0x7a1e00000000000000000000000000000000f101', key: 'f10101', coin: 'BTC', side: 'long', share: 0.3, lines: 11, leverage: 2, capitalUsd: 800, days: 0, quiet: true },
  { id: 'sol-gone', author: '0x7a1e00000000000000000000000000000000f201', account: '0x7a1e00000000000000000000000000000000f201', key: 'f20101', coin: 'SOL', side: 'long', share: 0.07, lines: 17, leverage: 2, capitalUsd: 600, days: 9, withdrawn: true },
];

/** Where a made-up bot's page stands: the one its author took down, and every other public. */
export const fixtureStatus = (id: string): 'public' | 'withdrawn' => (SPECS.find((spec) => spec.id === id)?.withdrawn ? 'withdrawn' : 'public');

/** One made-up bot played on its market's path from its start to the last full hour. */
function play(spec: Spec, now: number, network: BotNetwork): Made {
  const hour = Math.floor(now / H) * H;
  /* A grid with no fill yet started an hour ago, its range wide around the price: nothing has crossed a line. */
  const since = spec.quiet ? hour - H : hour - spec.days * D;
  const start = fixturePrice(spec.coin, since);
  const lower = start * (1 - spec.share);
  const upper = start * (1 + spec.share);
  const lines = Array.from({ length: spec.lines }, (_, i) => lower + ((upper - lower) * i) / (spec.lines - 1));
  const long = spec.side === 'long';
  const opening = spec.lines - 1;
  const lot = 10 ** -(PATHS[spec.coin]?.sz ?? 2);
  const coins = Math.max(lot, Math.floor(((spec.capitalUsd * spec.leverage) / opening / lines[0]!) / lot) * lot);
  /* A slot holds once its opening order filled: a long grid's below the price, a short grid's above it. */
  const holds: boolean[] = Array.from({ length: opening }, () => false);
  let held = 0;
  /* Cash in and out of the position, with every fee and funding: the account's value is its money, this and what it holds. */
  let cash = 0;
  let stopped = false;
  let oid = 4_000_000 + Math.floor(noise(spec.id) * 1_000_000 + 1_000_000);
  let tid = oid * 3;
  const fills: Record<string, unknown>[] = [];
  const funding: Record<string, unknown>[] = [];
  const cloidOf = (n: number) => `0x72786e67726964${spec.key}${(n % 0xff_ffff_ffff).toString(16).padStart(10, '0')}00`;
  const fill = (t: number, isBuy: boolean, price: number) => {
    const before = held;
    held = round(held + (isBuy ? coins : -coins), 8);
    const notional = price * coins;
    cash += (isBuy ? -notional : notional) - notional * (HL_MAKER + RXN_ALGO);
    oid += 1;
    tid += 1;
    fills.push({
      coin: spec.coin,
      px: pxOf(spec.coin, price),
      sz: String(round(coins, 8)),
      side: isBuy ? 'B' : 'A',
      time: t,
      startPosition: String(before),
      dir: isBuy ? (before < 0 ? 'Close Short' : 'Open Long') : before > 0 ? 'Close Long' : 'Open Short',
      closedPnl: '0.0',
      hash: `0x${oid.toString(16).padStart(64, '0')}`,
      oid,
      crossed: false,
      fee: (notional * (HL_MAKER + RXN_ALGO)).toFixed(6),
      tid,
      feeToken: 'USDC',
      builderFee: (notional * RXN_ALGO).toFixed(6),
      cloid: cloidOf(oid),
    });
  };
  /* The venue closes the whole position at the market, by no order of the grid's: no id of its own, marked a liquidation. */
  const liquidate = (t: number, price: number) => {
    const size = Math.abs(held);
    const notional = price * size;
    const isBuy = held < 0;
    cash += (isBuy ? -notional : notional) - notional * LIQ_FEE;
    oid += 1;
    tid += 1;
    fills.push({ coin: spec.coin, px: pxOf(spec.coin, price), sz: String(round(size, 8)), side: isBuy ? 'B' : 'A', time: t, startPosition: String(held), dir: isBuy ? 'Close Short' : 'Close Long', closedPnl: '0.0', hash: `0x${oid.toString(16).padStart(64, '0')}`, oid, crossed: true, fee: (notional * LIQ_FEE).toFixed(6), tid, feeToken: 'USDC', liquidation: { liquidatedUser: spec.account, markPx: pxOf(spec.coin, price), method: 'market' } });
    held = 0;
    stopped = true;
  };
  let last = start;
  for (let t = since + H / SAMPLES; t <= hour && !stopped && !spec.quiet; t += H / SAMPLES) {
    const price = fixturePrice(spec.coin, t);
    if (spec.liquidates && held !== 0 && spec.capitalUsd + cash + held * price <= Math.abs(held) * price * MAINTENANCE) {
      liquidate(t, price);
      break;
    }
    for (let i = 0; i < opening; i += 1) {
      const low = lines[i]!;
      const high = lines[i + 1]!;
      if (long) {
        /* Open: the price came down through the slot's lower line. Close: up through its upper line. */
        if (!holds[i] && last > low && price <= low) {
          holds[i] = true;
          fill(t, true, low);
        } else if (holds[i] && last < high && price >= high) {
          holds[i] = false;
          fill(t, false, high);
        }
      } else if (!holds[i] && last < high && price >= high) {
        holds[i] = true;
        fill(t, false, high);
      } else if (holds[i] && last > low && price <= low) {
        holds[i] = false;
        fill(t, true, low);
      }
    }
    last = price;
    if (t % H === 0 && Math.abs(held) > 1e-12) {
      cash += -held * price * FUNDING_HOURLY;
      funding.push({ time: t, hash: `0x${t.toString(16).padStart(64, '0')}`, delta: { type: 'funding', coin: spec.coin, usdc: (-held * price * FUNDING_HOURLY).toFixed(6), szi: String(held), fundingRate: String(FUNDING_HOURLY), nSamples: null } });
    }
  }
  const listing: BotListing = {
    id: spec.id,
    author: spec.author,
    account: spec.account,
    keys: [spec.key],
    coin: spec.coin,
    rule: { side: spec.side, below: spec.share, above: spec.share, lines: spec.lines, spacing: 'arithmetic', leverage: spec.leverage, follows: true },
    capitalUsd: spec.capitalUsd,
    since,
    network,
  };
  /* A running grid rests an order on each slot; a stopped one rests none. */
  const resting = stopped ? [] : holds.map((h, i) => ({ coin: spec.coin, side: (long ? !h : h) ? 'B' : 'A', limitPx: pxOf(spec.coin, lines[h === long ? i + 1 : i]!), sz: String(round(coins, 8)), oid: 9_000_000 + i, timestamp: hour, origSz: String(round(coins, 8)), cloid: cloidOf(8_000_000 + i), reduceOnly: h, orderType: 'Limit', tif: 'Alo' }));
  return { listing, fills, funding, mark: fixturePrice(spec.coin, now), held, resting };
}

/** The made-up candles of a market: from `from` to `to`, each made of the path's own samples within it and the one before. */
export function fixtureCandles(coin: string, ms: number, from: number, to: number): readonly Record<string, unknown>[] {
  const step = H / SAMPLES;
  const out: Record<string, unknown>[] = [];
  for (let t = Math.floor(from / ms) * ms; t <= to; t += ms) {
    const prices = [fixturePrice(coin, Math.floor(t / step) * step)];
    for (let s = Math.floor(t / step) * step + step; s < t + ms && s <= to; s += step) prices.push(fixturePrice(coin, s));
    out.push({ t, T: t + ms - 1, s: coin, i: '', o: pxOf(coin, prices[0]!), c: pxOf(coin, prices[prices.length - 1]!), h: pxOf(coin, Math.max(...prices)), l: pxOf(coin, Math.min(...prices)), v: '0', n: 0 });
  }
  return out.slice(-CANDLES_PAGE);
}

/** The made-up bots now, each with what its account's answers would say. */
export function fixtureBots(now: number, network: BotNetwork): readonly Made[] {
  return SPECS.map((spec) => play(spec, now, network));
}

/**
 * Hyperliquid's info API as the made-up bots' accounts would answer it — page by page, as the venue pages — and the
 * marks of their markets. Anything else is an empty answer.
 */
export function fixtureInfo(now: number, network: BotNetwork): (body: unknown) => Promise<unknown> {
  const made = fixtureBots(now, network);
  return async (raw) => {
    const body = (raw ?? {}) as { type?: unknown; user?: unknown; startTime?: unknown; endTime?: unknown; req?: { coin?: unknown; interval?: unknown; startTime?: unknown; endTime?: unknown } };
    const of = made.filter((m) => m.listing.account === String(body.user ?? '').toLowerCase());
    const from = typeof body.startTime === 'number' ? body.startTime : 0;
    const to = typeof body.endTime === 'number' ? body.endTime : Number.POSITIVE_INFINITY;
    if (body.type === 'userFillsByTime') return of.flatMap((m) => m.fills).filter((f) => (f.time as number) >= from && (f.time as number) <= to).sort((a, b) => (a.time as number) - (b.time as number)).slice(0, FILLS_PAGE);
    if (body.type === 'userFunding') return of.flatMap((m) => m.funding).filter((f) => (f.time as number) >= from).sort((a, b) => (a.time as number) - (b.time as number)).slice(0, FUNDING_PAGE);
    if (body.type === 'clearinghouseState') return { assetPositions: of.filter((m) => m.held !== 0).map((m) => ({ type: 'oneWay', position: { coin: m.listing.coin, szi: String(m.held), leverage: { type: 'cross', value: m.listing.rule.leverage } } })), marginSummary: { accountValue: String(of.reduce((sum, m) => sum + m.listing.capitalUsd, 0)) } };
    if (body.type === 'activeAssetData') {
      const m = of.find((x) => x.listing.coin === (raw as { coin?: unknown }).coin);
      return m ? { user: m.listing.account, coin: m.listing.coin, leverage: { type: 'cross', value: m.listing.rule.leverage } } : null;
    }
    if (body.type === 'frontendOpenOrders') return of.flatMap((m) => m.resting);
    if (body.type === 'candleSnapshot') {
      const req = body.req ?? {};
      const ms = INTERVALS[String(req.interval)];
      if (!ms || typeof req.coin !== 'string' || !PATHS[req.coin]) return [];
      return fixtureCandles(req.coin, ms, Number(req.startTime) || 0, Math.min(now, Number(req.endTime) || now));
    }
    if (body.type === 'metaAndAssetCtxs') {
      const coins = Object.keys(PATHS);
      return [{ universe: coins.map((name) => ({ name, szDecimals: PATHS[name]!.sz, maxLeverage: 20 })) }, coins.map((name) => ({ markPx: pxOf(name, fixturePrice(name, now)) }))];
    }
    return [];
  };
}
