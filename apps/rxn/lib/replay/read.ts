/**
 * A trade read from Hyperliquid for its replay, by RXN's server and never from what a browser says of it: the
 * browser names the account, the market, the side and the moments the trade opened and closed (the portfolio found them
 * in the account's fills, `engine/replay.ts` `replayTargets`), with the account's own signature of those words
 * (`sign.ts`, checked in `serve.ts` before anything is read); the server reads the fills of that window itself
 * (`userFillsByTime`, page by page), rebuilds the trade with the engine and makes a replay only of a trade that opened out
 * of flat at that very moment and closed back to flat at that very one, on the side signed. Then the funding of the
 * window (`userFunding`), the account's orders (`historicalOrders`, for the stop and the take-profit — the venue keeps the
 * last 2 000: an older trade's are said to be unknown, `ordersReach`) and the market's candles around it
 * (`candleSnapshot`). Every number of the replay is the engine's (`replayOf`). Each read takes its weight from the
 * project's one budget of Hyperliquid's weight (`serve.ts` `replayInfoOf`): spent, the read is refused, never queued.
 * One replay's own reads are counted too, as the reader counts them: a trade whose reads alone weigh more than two thirds
 * of what the reader may spend in a minute (`replayOwnMostOf`) is `long`, never «spent, try again» — the public REST and
 * push spend from the same window, and a trade that needed nearly all of it would wait for a quiet minute that may never
 * come.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { levelsOfTrade, ordersReach, parseReplayCandles, parseReplayFills, parseReplayFunding, REPLAY_COIN, REPLAY_LONGEST_MS, replayOf, replaySpan, replayTradeAt, type ReplayFill, type ReplayFunding, type ReplayNetwork, type ReplayShow, type ReplaySide, type ReplayView } from '../../engine/replay.ts';
import { createHlReader, rowsWeightOf, weightOf, type SharedWeight } from '../reads/hl.ts';
import { isSignature } from './sign.ts';

/** One read of Hyperliquid's `/info`: the body as JSON in, the answer's JSON out; throws when the venue does not answer. */
export type Info = (body: Readonly<Record<string, unknown>>) => Promise<unknown>;

/** What a browser asks a replay of. */
export type ReplayAsk = Readonly<{ address: string; coin: string; side: ReplaySide; openedAt: number; closedAt: number }>;

/** The ask as sent: the trade, what the page shows, and the account's signature of the words (`sign.ts`). */
export type SignedAsk = ReplayAsk & Readonly<{ show: Readonly<{ address: boolean; usd: boolean }>; signedAt: string; signature: `0x${string}` | null }>;

/** A page of `userFillsByTime` and of `userFunding` holds at most this many rows; past `PAGES` pages the trade is too long. */
const FILLS_PAGE = 2_000;
const FUNDING_PAGE = 500;
const PAGES = 6;

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

/**
 * What a browser sent, checked field by field; anything else, or anything more, is null. A signature that is missing
 * is `null` here — the server refuses it in words (`serve.ts`, `unsigned`), not as a body that is not one.
 */
export function parseAsk(raw: unknown, now: number): SignedAsk | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (Object.keys(r).some((k) => !['address', 'coin', 'side', 'openedAt', 'closedAt', 'show', 'signedAt', 'signature'].includes(k))) return null;
  // The one filter of a market's name (`engine/replay.ts`): what the portfolio offers is what the server takes.
  if (typeof r.address !== 'string' || !ADDRESS.test(r.address) || typeof r.coin !== 'string' || !REPLAY_COIN.test(r.coin)) return null;
  if (r.side !== 'long' && r.side !== 'short') return null;
  const { openedAt, closedAt } = r;
  if (typeof openedAt !== 'number' || typeof closedAt !== 'number' || !Number.isSafeInteger(openedAt) || !Number.isSafeInteger(closedAt)) return null;
  if (openedAt < Date.parse('2023-01-01T00:00:00Z') || closedAt < openedAt || closedAt > now + 60_000 || closedAt - openedAt > REPLAY_LONGEST_MS) return null;
  const show = r.show as Record<string, unknown> | undefined;
  if (!show || typeof show !== 'object' || typeof show.address !== 'boolean' || typeof show.usd !== 'boolean' || Object.keys(show).length !== 2) return null;
  const signedAt = r.signedAt === undefined ? '' : r.signedAt;
  if (typeof signedAt !== 'string' || signedAt.length > 32) return null;
  if (r.signature !== undefined && r.signature !== null && !isSignature(r.signature)) return null;
  const signature = isSignature(r.signature) ? r.signature : null;
  return { address: r.address.toLowerCase(), coin: r.coin, side: r.side, openedAt, closedAt, show: { address: show.address, usd: show.usd }, signedAt, signature };
}

/** Every row of a window, page by page from its start; null past `PAGES` pages (a window too full to read whole). */
async function pages<T>(read: (from: number) => Promise<unknown>, parse: (body: unknown) => T[], timeOf: (row: T) => number, idOf: (row: T) => string, size: number, from: number): Promise<T[] | null> {
  const seen = new Map<string, T>();
  let start = from;
  for (let page = 0; page < PAGES; page += 1) {
    const body = await read(start);
    if (!Array.isArray(body)) throw new Error('replay: not an answer');
    const rows = parse(body);
    for (const row of rows) seen.set(idOf(row), row);
    if (body.length < size) return [...seen.values()].sort((a, b) => timeOf(a) - timeOf(b));
    // The next page starts at the last row's moment: rows of that same moment come again, and are kept once.
    const last = Math.max(...rows.map(timeOf));
    if (!(last > start)) return null;
    start = last;
  }
  return null;
}

export type ReplayRead = { ok: true; replay: ReplayView } | { ok: false; why: 'missing' | 'long' };

/**
 * The most one replay's own reads may weigh, of `budget` — what the reader may spend a minute: two thirds of it. The
 * public REST and push read from the same window; with a third of it always left to them, a trade that fits is refused
 * (`spent`) only while they spend more than that third, and fits a minute later, never «spent» for good.
 */
export const replayOwnMostOf = (budget: number): number => Math.floor((budget * 2) / 3);

/** A read this replay's own reads could never fit in a minute's budget: the trade is too long to read. */
const PAST = Symbol('past the budget');

/**
 * The replay of the trade asked: `missing` when the account's fills hold no closed trade of that side that opened and
 * closed at those moments on that market (or the venue's candles do not reach it), `long` when its fills or its funding
 * run past what one replay reads — `PAGES` pages, or more weight than two thirds of `budget`, what the reader may spend a
 * minute (`replayOwnMostOf`, `serve.ts` `replayInfoOf`). This replay's own weight is counted as the reader counts it
 * (`lib/reads/hl.ts`): a read's weight before it goes, a long list's rows after it answers; a read that would take it
 * past that share is never made. The account's orders are read whole before the funding's pages and the candles: their
 * rows — up to a hundred of weight — are counted before the next read is weighed, so a trade near the share is `long`
 * every time, never sent on while those rows are still on their way and refused by the window as `spent`. Throws when
 * the venue does not answer, and `WeightSpentError` when the budget is spent by other reads (the public REST, push, other
 * replays): then it fits a minute later.
 */
export async function readReplay(info: Info, network: ReplayNetwork, ask: ReplayAsk, show: ReplayShow, now: number, budget: number): Promise<ReplayRead> {
  const most = replayOwnMostOf(budget);
  let own = 0;
  const fits = (...bodies: readonly Readonly<Record<string, unknown>>[]) => own + bodies.reduce((sum, body) => sum + weightOf(body), 0) <= most;
  const read = async (body: Readonly<Record<string, unknown>>): Promise<unknown> => {
    if (!fits(body)) throw PAST;
    own += weightOf(body);
    const answer = await info(body);
    own += rowsWeightOf(body, answer);
    return answer;
  };
  const user = ask.address.toLowerCase();
  try {
    const fills = await pages<ReplayFill>(
      (start) => read({ type: 'userFillsByTime', user, startTime: start, endTime: ask.closedAt, aggregateByTime: false }),
      (body) => parseReplayFills(body, user),
      (f) => f.time,
      (f) => `${f.tid ?? ''}:${f.hash ?? ''}:${f.time}:${f.coin}:${f.px}:${f.sz}`,
      FILLS_PAGE,
      ask.openedAt,
    );
    if (!fills) return { ok: false, why: 'long' };
    const trade = replayTradeAt(fills, ask.coin, ask.openedAt, ask.closedAt);
    if (!trade || trade.side !== ask.side) return { ok: false, why: 'missing' };
    const span = replaySpan(trade.openedAt, ask.closedAt, now);
    const fundingAt = (start: number) => ({ type: 'userFunding', user, startTime: start, endTime: ask.closedAt });
    const ordersAsk = { type: 'historicalOrders', user };
    const candlesAsk = { type: 'candleSnapshot', req: { coin: ask.coin, interval: span.interval, startTime: span.start, endTime: span.end } };
    // None of the three is sent unless all three fit. The orders go first and alone: their rows' weight is known before
    // the funding's pages and the candles are weighed. The candles weigh nothing after they answer, so they go with the
    // funding's pages.
    if (!fits(ordersAsk, fundingAt(ask.openedAt), candlesAsk)) return { ok: false, why: 'long' };
    const orders = await read(ordersAsk);
    if (!fits(fundingAt(ask.openedAt), candlesAsk)) return { ok: false, why: 'long' };
    const [funding, candles] = await Promise.all([
      pages<ReplayFunding>((start) => read(fundingAt(start)), parseReplayFunding, (f) => f.time, (f) => `${f.time}:${f.coin}`, FUNDING_PAGE, ask.openedAt),
      read(candlesAsk),
    ]);
    if (!funding) return { ok: false, why: 'long' };
    const replay = replayOf({ network, trade, funding, levels: levelsOfTrade(orders, trade), levelsKnown: ordersReach(orders, trade), candles: parseReplayCandles(candles), span }, { address: show.address, usd: show.usd });
    return replay ? { ok: true, replay } : { ok: false, why: 'missing' };
  } catch (error) {
    if (error === PAST) return { ok: false, why: 'long' };
    throw error;
  }
}

/**
 * `/info` within the project's budget of Hyperliquid's weight (`lib/reads/hl.ts`, the reader under the public REST): each
 * read takes its weight before it is made — from the budget every instance of the server shares (`shared`: the public
 * REST's own window, `hl-weight` in the project's Redis, `lib/v1/budget.ts`) and from this instance's own `budget` a
 * minute — and a long list's rows after it (`userFillsByTime`, `userFunding`, `historicalOrders`: one more for each 20).
 * Spent: `WeightSpentError`, never a queue. A read that outlasts `timeoutMs` or answers no 200 throws.
 */
export function infoOf(options: Readonly<{ network: ReplayNetwork; shared: SharedWeight | null; budget: number; fetch?: typeof fetch; now?: () => number; timeoutMs?: number }>): Info {
  const hl = createHlReader({ network: options.network, fetch: options.fetch, budget: options.budget, reserve: 0, shared: options.shared, now: options.now, timeoutMs: options.timeoutMs ?? 8_000 });
  return (body) => hl.info(body);
}
