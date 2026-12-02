/**
 * The trader score's reads of Hyperliquid, by RXN's server from public answers only, never from anything a
 * browser says: an address in, the engine's numbers out (`engine/discipline.ts`).
 *
 * - **All fills read** (`readScore` without a month): `userFills` — the account's latest 2,000 fills in one read — then
 *   `historicalOrders` (its latest 2,000 orders: the stops) and `portfolio` (its PnL line: the drawdown). A full page is
 *   «part of history», said on the page from the oldest fill read.
 * - **A month**: `userFillsByTime` from `MONTH_LOOKBACK_MS` before the month (a trade closed in it may have opened before),
 *   page by page up to `PAGES`; the same orders and history.
 * - **A receipt** (`readReceipt`): the fills of the trade's window, page by page; its orders, its funding (`userFunding`)
 *   and the market's candles over it at the finest interval that holds it (`engine/replay.ts` `replaySpan`).
 *
 * The fills must answer: without them nothing is said. The orders, the history, the funding and the candles may fail
 * alone — then the page says that part was not read (`null`), never zeros. Each read goes through `Info`, the score's own
 * budget of Hyperliquid's weight (`budget.ts` `scoreInfoOf`), apart from the REST's and push's.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { disciplineOf, monthWindow, receiptOf, type Discipline, type TradeReceipt } from '../../engine/discipline.ts';
import { replaySpan } from '../../engine/replay.ts';

/** One read of Hyperliquid's `/info`: the body as JSON in, the answer's JSON out; throws when the venue does not answer. */
export type Info = (body: Readonly<Record<string, unknown>>) => Promise<unknown>;

/** A page of `userFills` and `userFillsByTime` holds at most this many fills; at most `PAGES` pages of a window. */
export const FILLS_PAGE = 2_000;
export const PAGES = 3;
const FUNDING_PAGE = 500;
/** A month's fills are read from this long before it: the opening fill of a trade closed in the month. */
export const MONTH_LOOKBACK_MS = 14 * 86_400_000;

/** Every row of a window, page by page from its start; `whole` false past `PAGES` pages. */
async function pages(info: Info, body: (start: number) => Readonly<Record<string, unknown>>, from: number, size: number, timeOf: (row: unknown) => number): Promise<{ rows: unknown[]; whole: boolean }> {
  const rows: unknown[] = [];
  let start = from;
  for (let page = 0; page < PAGES; page += 1) {
    const answer = await info(body(start));
    if (!Array.isArray(answer)) throw new Error('score: not an answer');
    rows.push(...answer);
    if (answer.length < size) return { rows, whole: true };
    // The next page starts at the last row's moment: rows of that moment come again, and the engine keeps each once.
    const last = Math.max(...answer.map(timeOf).filter(Number.isFinite));
    if (!(last > start)) return { rows, whole: false };
    start = last;
  }
  return { rows, whole: false };
}

const timeOf = (row: unknown): number => Number((row as { time?: unknown } | null)?.time);

/** A spent budget, held until the read that waits on it is looked at: a promise left rejected meanwhile would be unhandled. */
class Spent {
  readonly error: unknown;
  constructor(error: unknown) {
    this.error = error;
  }
}

/**
 * A read that may fail alone: null when it does. A spent budget is not such a failure (`Spent`, thrown by `unspent`): the
 * page says busy and is read whole a minute later, never kept a few minutes with a part said «not read» that was only
 * not read yet.
 */
async function maybe(read: Promise<unknown>): Promise<unknown> {
  try {
    return await read;
  } catch (error) {
    return (error as { code?: unknown } | null)?.code === 'WEIGHT_SPENT' ? new Spent(error) : null;
  }
}

/** What `maybe` answered, a spent budget thrown. */
function unspent<T>(value: T): Exclude<T, Spent> {
  if (value instanceof Spent) throw value.error;
  return value as Exclude<T, Spent>;
}

/** The score of an address: all fills read, or one month (`2026-11`). Throws when the fills do not answer. */
export async function readScore(info: Info, address: string, month: string | null, now: number): Promise<Discipline> {
  const user = address.toLowerCase();
  const w = month ? monthWindow(month) : null;
  const ordersRead = maybe(info({ type: 'historicalOrders', user }));
  const historyRead = maybe(info({ type: 'portfolio', user }));
  let fills: unknown[];
  let whole: boolean;
  if (w) {
    const read = await pages(info, (start) => ({ type: 'userFillsByTime', user, startTime: start, endTime: Math.min(w.to, now), aggregateByTime: false }), w.from - MONTH_LOOKBACK_MS, FILLS_PAGE, timeOf);
    fills = read.rows;
    whole = read.whole;
  } else {
    const answer = await info({ type: 'userFills', user, aggregateByTime: false });
    if (!Array.isArray(answer)) throw new Error('score: not an answer');
    fills = answer;
    whole = answer.length < FILLS_PAGE;
  }
  const [orders, portfolio] = (await Promise.all([ordersRead, historyRead])).map(unspent);
  return disciplineOf({
    address: user,
    fills: [fills],
    fillsWhole: whole,
    orders: Array.isArray(orders) ? orders : null,
    portfolio,
    window: w ? { from: w.from, to: w.to, month: w.month } : { from: 0, to: now, month: null },
    readAt: now,
  });
}

/** The receipt of one closed trade; null — the fills hold no such trade. Throws when the fills do not answer. */
export async function readReceipt(info: Info, address: string, key: Readonly<{ coin: string; openedAt: number; closedAt: number }>, now: number): Promise<TradeReceipt | null> {
  const user = address.toLowerCase();
  const fills = await pages(info, (start) => ({ type: 'userFillsByTime', user, startTime: start, endTime: key.closedAt, aggregateByTime: false }), key.openedAt, FILLS_PAGE, timeOf);
  const span = replaySpan(key.openedAt, key.closedAt, now);
  const [orders, funding, candles] = (await Promise.all([
    maybe(info({ type: 'historicalOrders', user })),
    maybe(pages(info, (start) => ({ type: 'userFunding', user, startTime: start, endTime: key.closedAt }), key.openedAt, FUNDING_PAGE, timeOf).then((r) => (r.whole ? r.rows : null))),
    maybe(info({ type: 'candleSnapshot', req: { coin: key.coin, interval: span.interval, startTime: span.start, endTime: span.end } })),
  ])).map(unspent);
  return receiptOf({ address: user, key, fills: [fills.rows], orders: Array.isArray(orders) ? orders : null, funding: Array.isArray(funding) ? funding : null, candles: Array.isArray(candles) ? candles : [], interval: span.interval, readAt: now });
}
