import { averageFunding, candlesOf, FRAME_MS, fundingOf, type Bar, type BotFrame, type FundingRow } from '../../engine/backtest.ts';
import { INFO_URL } from '../market/hyperliquid.ts';
import { hlFetch } from '../market/info.ts';

/**
 * Hyperliquid's past for the practice bots: hourly candles and funding of a market, read from the public info
 * API — the 30-day funding average a start counts against the position, and the test on history. Read only; nothing here
 * is the person's.
 */

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

async function info(body: unknown): Promise<unknown> {
  const res = await hlFetch(INFO_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(`info ${res.status}`);
  return res.json();
}

/** Every hourly funding row of a market from `from` to now (Hyperliquid gives 500 a read). */
export async function fundingSince(coin: string, from: number, now = Date.now()): Promise<FundingRow[]> {
  const out: FundingRow[] = [];
  for (let at = from, reads = 0; at < now && reads < 6; reads += 1) {
    const rows = fundingOf(await info({ type: 'fundingHistory', coin, startTime: at, endTime: now })) ?? [];
    if (!rows.length) break;
    out.push(...rows);
    at = rows.at(-1)!.t + 1;
    if (rows.length < 500) break;
  }
  return out;
}

const averages = new Map<string, Promise<number | null>>();

/** The 30-day average hourly funding of a market (above zero — longs pay), read once a page; null when it could not be. */
export function funding30(coin: string): Promise<number | null> {
  let kept = averages.get(coin);
  if (!kept) {
    kept = fundingSince(coin, Date.now() - 30 * DAY)
      .then((rows) => (rows.length >= 24 ? averageFunding(rows) : null))
      .catch(() => null);
    averages.set(coin, kept);
    void kept.then((v) => v === null && averages.delete(coin));
  }
  return kept;
}

/** The last `days` of a frame's candles (15m candles reach back ≈ 52 days: Hyperliquid keeps 5 000) and funding, and `warm` candles before them for a bot's averages. */
export async function history(coin: string, days: number, warm = 0, frame: BotFrame = '1h'): Promise<Readonly<{ bars: Bar[]; funding: FundingRow[]; from: number; to: number }>> {
  const step = FRAME_MS[frame];
  const to = Math.floor(Date.now() / step) * step;
  const from = to - days * DAY;
  const [bars, funding] = await Promise.all([info({ type: 'candleSnapshot', req: { coin, interval: frame, startTime: from - warm * step, endTime: to - 1 } }).then(candlesOf), fundingSince(coin, from, to)]);
  if (!bars || bars.length < 24) throw new Error('No candles.');
  return { bars, funding, from, to };
}
