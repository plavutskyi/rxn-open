/**
 * A week of Hyperliquid for Versus's tests and its load check: hourly and four-hour candles of BTC, ETH and SOL
 * from 60 days before the week to its end — a slow rise, a dip on Wednesday — and Hyperliquid's public info answering
 * from them as `info` would. No network.
 */

import { resample } from '../../engine/demo-league.ts';

const H = 3_600_000;
const DAY = 24 * H;

/** The week's candles and funding, by market and frame, from `monday` (00:00 UTC). */
export function weekData(monday) {
  const bars = new Map();
  const funding = new Map();
  const start = monday - 60 * DAY;
  for (const [coin, base] of [['BTC', 90_000], ['ETH', 3_000], ['SOL', 140]]) {
    const out = [];
    let p = base;
    let seed = base;
    for (let t = start; t < monday + 7 * DAY; t += H) {
      seed = (seed * 16807) % 2147483647;
      const dip = t >= monday + 2 * DAY && t < monday + 3 * DAY ? -0.002 : 0.0003;
      const o = p;
      p = Number((p * (1 + dip + (seed / 2147483647 - 0.5) * 0.004)).toPrecision(8));
      out.push({ t, o, h: Math.max(o, p) * 1.001, l: Math.min(o, p) * 0.999, c: p });
    }
    bars.set(`${coin}|1h`, out);
    bars.set(`${coin}|4h`, resample(out, 4 * H));
    funding.set(coin, out.map((b) => ({ t: b.t, rate: 0.00001 })));
  }
  return { bars, funding };
}

/** Hyperliquid's info on those candles: `candleSnapshot` and `fundingHistory`, as the venue writes them. */
export function venueOf(data, counted = { reads: 0 }) {
  return async (body) => {
    counted.reads += 1;
    const coin = body.req?.coin ?? body.coin;
    if (body.type === 'fundingHistory') return data.funding.get(coin).filter((r) => r.t >= body.startTime && r.t <= body.endTime).map((r) => ({ coin, fundingRate: String(r.rate), premium: '0', time: r.t }));
    const interval = body.req.interval;
    const source = data.bars.get(`${coin}|${interval === '4h' ? '4h' : '1h'}`);
    return source.filter((b) => b.t >= body.req.startTime && b.t <= body.req.endTime).slice(0, 5_000).map((b) => ({ t: b.t, T: b.t + H - 1, s: coin, i: interval, o: String(b.o), c: String(b.c), h: String(b.h), l: String(b.l), v: '1', n: 1 }));
  };
}

/** The hourly open of a market at `t`: what a test's paper fill is priced at. */
export const openAt = (data, coin, t) => data.bars.get(`${coin}|1h`).find((b) => b.t + H > t && b.t <= t).o;
