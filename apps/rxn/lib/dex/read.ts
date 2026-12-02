/**
 * What a HIP-3 dex's page reads of Hyperliquid, on the server — the public info API only, nothing signed, no
 * key, each read kept and shared as the markets' pages keep theirs (`../markets/read.ts` `keep`):
 *
 * - **the dexes** — the venue's own list (`perpDexs`), the one read the markets' pages make too (`readDexList`), parsed
 *   by the engine (`engine/dexes.ts` `parsePerpDexs`): each dex's short name, full name, deployer, oracle updater, fee
 *   recipient and open-interest caps, never a name typed in;
 * - **its markets and their day** — the markets' own read (`readMeta`, `readDexMarkets`): a market without a real day has
 *   no row, as it has no page;
 * - **the first day of its newest markets** — the venue's daily candles from the first (`candleSnapshot`, «1d»), one read
 *   per market for at most `NEWEST` of them, kept six hours: a first candle never moves.
 */

import { firstCandleAt } from '../../engine/dex-facts.ts';
import { parsePerpDexs, type PerpDex } from '../../engine/dexes.ts';
import { info, keep, readDexList } from '../markets/read.ts';

/** How long a market's first candle is kept: it does not change, and each read weighs on the venue's minute. */
const FIRST_MS = 6 * 60 * 60_000;

/** Every dex the venue lists, Hyperliquid's own first (index 0, no name), as the engine reads the list. */
export async function readPerpDexes(): Promise<readonly PerpDex[]> {
  const dexes = parsePerpDexs(await readDexList());
  if (!dexes) throw new Error('perpDexs is not a list');
  return dexes;
}

/** The time of a market's first daily candle on the venue; null with none. */
export const readFirstCandle = (coin: string, now = Date.now()): Promise<number | null> =>
  keep(`first:${coin}`, FIRST_MS, async () => {
    const body = await info({ type: 'candleSnapshot', req: { coin, interval: '1d', startTime: 0, endTime: now } });
    if (!Array.isArray(body)) throw new Error('candleSnapshot is not a list');
    return firstCandleAt(body);
  });
