/**
 * Made-up players for leagues' tests and eyes, in the venue's own shapes — `portfolio` (each window's value and
 * PnL as `[ms, "string"]` points), `userFillsByTime`, `candleSnapshot`, `fundingHistory` and `allMids` — and Practice lines in the browser's own
 * journal shape (`lib/practice/ledger.ts`). Never a request to the venue. Prices walk the trader score's one path of time
 * (`lib/score/recorded.ts` `priceAt`), so a Practice fill stands on its candle and the price check passes for the right
 * reason. Every moment is counted back from `base`.
 *
 * - `liveAccountOf(seed)` — a live account: a deposit 30–90 days ago, a week of results with one dip, fills on some days.
 *   `YOUNG` — an account first used five days ago: not yet in the live league without a passed Challenge.
 * - `practiceLinesOf(seed, base, days)` — a Practice account's trades, one a day, each closing at a result chosen in
 *   advance — the Challenge's own line in `CHALLENGE_DAYS`: +8 % over six days, no day worse than −5 %, no trade over 40 %.
 *
 * Served only where leagues are on with fixtures, never on a deployment (`flag.ts`). Pure.
 */

import type { PracticeLine } from '../../engine/league.ts';
import { priceAt, recordedInfo } from '../score/recorded.ts';

const H = 3_600_000;
const DAY = 24 * H;

export const YOUNG = '0x7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a';

/** A made-up wallet of the seeded live group. */
export const liveWalletOf = (i: number): string => `0xa11ce${'0'.repeat(31)}${i.toString(16).padStart(4, '0')}`;

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

const seedOf = (address: string): number => [...address.toLowerCase()].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);

type Account = Readonly<{ portfolio: unknown; fills: readonly Record<string, unknown>[] }>;

/** A live account's `portfolio` and fills: hourly points over its life, a result walking from its deposit. */
export function liveAccountOf(address: string, base: number): Account {
  const r = rng(seedOf(address));
  const young = address.toLowerCase() === YOUNG;
  const from = base - (young ? 5 : 30 + Math.floor(r() * 60)) * DAY;
  const deposit = 500 + Math.floor(r() * 20) * 250;
  const drift = (r() - 0.45) * 0.004;
  const shake = 0.002 + r() * 0.01;
  const dip = r() < 0.15 ? 0.3 : r() * 0.12;
  const dipAt = base - Math.floor(r() * 5 + 1) * DAY;
  const points: [number, number, number][] = [];
  let pnl = 0;
  for (let t = from; t <= base; t += 4 * H) {
    pnl += deposit * (drift / 6 + (r() - 0.5) * shake);
    const fall = Math.abs(t - dipAt) < 12 * H ? -deposit * dip * (1 - Math.abs(t - dipAt) / (12 * H)) : 0;
    points.push([t, deposit + pnl + fall, pnl + fall]);
  }
  const w = (start: number) => {
    const inside = points.filter(([t]) => t >= start);
    return { accountValueHistory: inside.map(([t, v]) => [t, v.toFixed(2)]), pnlHistory: inside.map(([t, , p]) => [t, p.toFixed(2)]), vlm: '0.0' };
  };
  const portfolio = [
    ['day', w(base - DAY)],
    ['week', w(base - 7 * DAY)],
    ['month', w(base - 30 * DAY)],
    ['allTime', w(0)],
  ];
  const fills: Record<string, unknown>[] = [];
  let tid = seedOf(address) % 100_000;
  for (let t = Math.max(from, base - 21 * DAY); t < base; t += DAY) {
    if (r() < 0.45) continue;
    const at = t + Math.floor(r() * 20) * H;
    const px = priceAt('BTC', at);
    for (const side of ['B', 'A'] as const) {
      tid += 1;
      fills.push({ coin: 'BTC', px: String(px), sz: '0.01', side, time: at + (side === 'A' ? H : 0), startPosition: side === 'B' ? '0' : '0.01', dir: side === 'B' ? 'Open Long' : 'Close Long', closedPnl: '0.0', hash: `0x${tid.toString(16).padStart(64, '0')}`, oid: tid, crossed: true, fee: '0.4', builderFee: '0.0', tid, feeToken: 'USDC', twapId: null });
    }
  }
  return { portfolio, fills };
}

/** The markets' list as `meta` writes it, the fields read here: each market's name and its own maximum leverage. */
export const RECORDED_META = { universe: [{ name: 'BTC', szDecimals: 5, maxLeverage: 40 }, { name: 'ETH', szDecimals: 4, maxLeverage: 25 }, { name: 'SOL', szDecimals: 2, maxLeverage: 20 }, { name: 'HYPE', szDecimals: 2, maxLeverage: 10 }] };

/** A made-up market's funding rate at an hour: around Hyperliquid's own baseline of 0.00125 % an hour, now and then below zero. */
export const fundingRateAt = (coin: string, hour: number): number => Number((0.0000125 * (1 + 1.6 * Math.sin(hour / H / 7 + coin.length))).toPrecision(6));

/** `fundingHistory` of a made-up market: one payment at each hour's start, a few milliseconds after it, as the venue writes it. */
export function fundingHistoryOf(coin: string, from: number, to: number): unknown[] {
  if (!RECORDED_META.universe.some((u) => u.name === coin)) return [];
  const out: unknown[] = [];
  for (let h = Math.ceil(from / H) * H; h <= to; h += H) out.push({ coin, fundingRate: String(fundingRateAt(coin, h)), premium: '0.0', time: h + 37 });
  return out;
}

/** What Hyperliquid would answer about made-up accounts at `base`: history, the week's fills, candles on the one path, the markets' list. */
export function recordedLeagueInfo(base: () => number) {
  return async (body: Readonly<Record<string, unknown>>): Promise<unknown> => {
    if (body.type === 'candleSnapshot') return recordedInfo(body);
    if (body.type === 'meta') return RECORDED_META;
    if (body.type === 'fundingHistory') return fundingHistoryOf(String(body.coin), Number(body.startTime), Math.min(Number(body.endTime ?? base()), base()));
    if (body.type === 'allMids') return body.dex ? {} : Object.fromEntries(RECORDED_META.universe.map((u) => [u.name, String(priceAt(u.name, base()))]));
    const user = typeof body.user === 'string' ? body.user.toLowerCase() : '';
    const a = liveAccountOf(user, base());
    if (body.type === 'portfolio') return a.portfolio;
    if (body.type === 'userFillsByTime') {
      const from = Number(body.startTime);
      const to = Number(body.endTime ?? Number.POSITIVE_INFINITY);
      return a.fills.filter((f) => (f.time as number) >= from && (f.time as number) <= to).slice(0, 2_000);
    }
    throw new Error(`not recorded: ${String(body.type)}`);
  };
}

/** The Challenge's line, a result each day in dollars: +8 % of $10,000 over six days after fees, the best trade under a third of it. */
export const CHALLENGE_DAYS: readonly number[] = [200, -120, 260, 170, 210, 190];

/**
 * A Practice account's journal: one trade a day on BTC or ETH, opened and closed an hour apart at the path's prices, its
 * size chosen so it ends at the day's result (`results`) — as the server's own fills of market orders (`book`): the only
 * lines the league counts.
 */
export function practiceLinesOf(seed: number, from: number, results: readonly number[]): PracticeLine[] {
  const out: PracticeLine[] = [];
  results.forEach((usd, d) => {
    const coin = (seed + d) % 2 ? 'ETH' : 'BTC';
    const open = from + d * DAY + (2 + ((seed * 7 + d) % 9)) * H;
    let close = open + H;
    let a = priceAt(coin, open);
    let b = priceAt(coin, close);
    for (let k = 2; Math.abs(b - a) < a * 0.006 && k < 12; k += 1) {
      close = open + k * H;
      b = priceAt(coin, close);
    }
    const long = (b > a) === usd >= 0;
    const size = Number((Math.abs(usd) / Math.abs(b - a)).toFixed(4));
    const fee = (p: number) => (p * size * 0.0001).toFixed(6);
    const id = (k: string, t: number) => `${coin}:${seed}:paper-${d}${k}:${t}`;
    out.push({ id: id('o', open), coin, t: open, what: 'market', side: long ? 'buy' : 'sell', price: String(a), size: String(size), fee: fee(a), realised: '0', after: String(long ? size : -size), book: 'entry' });
    out.push({ id: id('c', close), coin, t: close, what: 'close', side: long ? 'sell' : 'buy', price: String(b), size: String(size), fee: fee(b), realised: String(((b - a) * size * (long ? 1 : -1)).toFixed(6)), after: '0', book: 'exit' });
    a = b;
  });
  return out;
}
