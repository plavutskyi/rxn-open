import { candlesOf, FRAME_MS, type Bar } from '../../engine/backtest.ts';
import { dcaStep, type DcaParams } from '../../engine/bots/dca.ts';
import { trendStep, trendWarmup, type TrendParams } from '../../engine/bots/trend.ts';
import { launchProblem, ORDER_SLIPPAGE, orderProblem, runUsage, utcDay, type LaunchRisk, type MandateProblem, type MandateV2 } from '../../engine/mandate.ts';
import { INFO_URL } from '../market/hyperliquid.ts';
import { useMarket } from '../market/store.ts';
import type { PracticeBook } from './book.ts';
import { botAfterTrades } from './bot-trades.ts';
import { botOn, botWriter, putBot, rereadBots, usePracticeBots, withLine, type BotEnd, type PracticeBot, type PracticeDca, type PracticeTrend } from './bot-store.ts';
import { finishNext, keepNext } from './bots-next.ts';
import { bookSettling, botClose, botMarket, botStop, cancelGridLine, liveBook, pageAllowsBatch, placeGridOrder, syncRules, tell } from './engine.ts';
import { gridOn, isGridLine } from './grid-store.ts';
import { practiceFees } from './rules.ts';
import { setPracticeGuard, usePractice } from './store.ts';
import type { PaperState } from './types.ts';
import { hlFetch } from '../market/info.ts';

/**
 * Practice's DCA and Trend: the engine's bots (`engine/bots/`) on a market's live paper book, every order
 * checked first by the engine's mandate v2 (`engine/mandate.ts`) as it would be live — unsigned here, practice has no
 * wallet. The same rules as the grid's: the market is the bot's own while it runs, the Guard on; the page away,
 * the book catches up and the bot reads what filled meanwhile before anything else.
 *
 * - **DCA** rests one post-only buy at a time just under the price (paper fills a limit when the price trades through it);
 *   its stop line is a stop-loss on the position the moment it holds one. A scheduled buy that fell while the page was away
 *   is skipped, not made up at today's price.
 * - **Trend** reads closed candles of its frame from Hyperliquid; its entry goes at the market with its stop on it, the
 *   stop trails on the book; the opposite signal closes it.
 * - **The mandate** stops what it would stop live: a day's loss pauses it to the next UTC day, the loss limit ends it,
 *   a trade above its risk or the notional is not sent. Its way out is never stopped.
 */

const TICK_MS = 1000;
const MARK_FRESH_MS = 10_000;
/** A trend's entry not filled in this long was not filled: an order at the market that did not go. */
const PENDING_MS = 10_000;
const CANDLES_AGAIN_MS = 5_000;

const id = () => Math.random().toString(36).slice(2, 10);
const practising = () => usePractice.getState().on && !usePractice.getState().elsewhere;

const attached = new Map<string, { book: PracticeBook; off: () => void; seen: Set<string> }>();
const candles = new Map<string, { bars: readonly Bar[]; at: number; loading: boolean }>();
let timer: ReturnType<typeof setInterval> | null = null;

const takerRate = () => practiceFees().taker;

/** The mark while it is fresh, else the book's last price. */
const markSeen = new Map<string, { mark: number; at: number }>();
function markOf(coin: string, book: PracticeBook | null): number | null {
  const ctx = useMarket.getState().ctx[coin];
  const kept = markSeen.get(coin);
  if (ctx?.markPx && (!kept || kept.mark !== ctx.markPx)) markSeen.set(coin, { mark: ctx.markPx, at: Date.now() });
  const seen = markSeen.get(coin);
  if (seen && Date.now() - seen.at <= MARK_FRESH_MS) return seen.mark;
  const last = book?.last ? Number(book.last.price) : null;
  return last && last > 0 ? last : null;
}

/** The bot's own lines on its book: a DCA's resting buy (a plain limit — the only one its market holds). */
const linesOf = (state: PaperState | null) => (state ? state.lines.filter(isGridLine) : []);

/** What the bot holds now, and its result said whole: realised, the position at the mark, funding, every fee. */
export function botTotals(bot: PracticeDca | PracticeTrend, state: PaperState | null, mark: number | null): Readonly<{ coins: number; entry: number | null; unrealised: number; net: number }> {
  if (bot.status === 'stopped' && bot.final) return { coins: bot.final.coins, entry: null, unrealised: bot.final.unrealised, net: bot.realised + bot.final.unrealised + bot.funding - bot.fees };
  const p = state?.position;
  const coins = p ? Number(p.size) : 0;
  const entry = p ? Number(p.entry) : null;
  const unrealised = p && mark !== null && entry !== null ? (mark - entry) * coins : 0;
  return { coins, entry, unrealised, net: bot.realised + unrealised + bot.funding - bot.fees };
}

/** The mandate's usage now: lost, the day's, and what stands at risk to the stop line or the trend's stop. */
function usageOf(bot: PracticeDca | PracticeTrend, state: PaperState | null, mark: number | null, now: number) {
  const p = state?.position;
  const coins = p ? Math.abs(Number(p.size)) : 0;
  const entry = p ? Number(p.entry) : 0;
  const bound = bot.kind === 'dca' ? bot.params.stopLine : (bot.state.position?.stop ?? null);
  const long = p ? Number(p.size) > 0 : true;
  const from = mark === null ? entry : long ? Math.max(entry, mark) : Math.min(entry, mark);
  /* To the stop, its fee and its slippage — as `orderProblem` counted it when the order went. */
  let riskUsd = coins > 0 && bound !== null ? Math.max(0, long ? from - bound : bound - from) * coins + bound * coins * (takerRate() + ORDER_SLIPPAGE) : 0;
  let notionalUsd = coins * (mark ?? entry);
  if (bot.kind === 'dca' && bot.state.resting) {
    riskUsd += (bot.state.resting.price - bot.params.stopLine) * bot.state.resting.size;
    notionalUsd += bot.state.resting.price * bot.state.resting.size;
  }
  return runUsage(bot.mandate, bot.rows, { riskUsd, notionalUsd }, bot.opens, now);
}

/** What the run has used of its loss limit, as the mandate counts it: lost from its high-water mark and at risk now. */
export function botUsed(bot: PracticeDca | PracticeTrend, state: PaperState | null, mark: number | null): number {
  /* A stopped bot's position may still be on the book with its stop: what stands at risk there counts too. */
  const u = usageOf(bot, state, mark, Date.now());
  return u.lostUsd + u.openRiskUsd;
}

/** A refusal said once in the journal while it lasts: the same code again is not a new line. */
function refusedLine<B extends PracticeDca | PracticeTrend>(bot: B, now: number, code: string): B {
  const last = bot.journal.at(-1);
  return last?.what === 'mandate' && last.detail.code === code ? bot : withLine(bot, now, 'mandate', { code });
}

/** What the mandate says of an order that opens: null — it goes; `pause` — the day's loss; `end` — the loss limit. */
function check(bot: PracticeDca | PracticeTrend, state: PaperState | null, mark: number | null, order: Readonly<{ side: 'buy' | 'sell'; price: number; size: number; stop: number | null }>, now: number): Readonly<{ problem: MandateProblem; then: 'pause' | 'end' | 'skip' }> | null {
  const problem = orderProblem(bot.mandate, { coin: bot.coin, ...order, leverage: bot.leverage, reduces: false, exitRate: takerRate() }, usageOf(bot, state, mark, now), now, new Set());
  if (!problem) return null;
  return { problem, then: problem.code === 'DAILY' ? 'pause' : problem.code === 'LOSS' || problem.code === 'ENDED' ? 'end' : 'skip' };
}

function read(coin: string): void {
  const bot = botOn(coin);
  const a = attached.get(coin);
  if (!bot || !a) return;
  const out = botAfterTrades(bot, a.book.state().trades, { generation: a.book.generation, seen: a.seen, isMarket: (order) => a.book.kindOf(order) === 'market' });
  if (out.changed) putBot(out.bot);
  if (out.end) queueMicrotask(() => finish(coin, out.end!));
}

function attach(coin: string, book: PracticeBook | null): void {
  const was = attached.get(coin);
  if (was?.book === book) return;
  was?.off();
  attached.delete(coin);
  if (!book) return;
  const entry = { book, off: () => {}, seen: new Set<string>() };
  attached.set(coin, entry);
  entry.off = book.subscribe(() => read(coin));
  read(coin);
}

/** A trend's closed candles of its frame, read again from Hyperliquid once a new one should have closed. */
function closedCandles(p: TrendParams, now: number): readonly Bar[] | null {
  const frame = FRAME_MS[p.frame];
  const key = `${p.coin}:${p.frame}`;
  const kept = candles.get(key);
  const due = !kept || (Math.floor(now / frame) > Math.floor(kept.at / frame) && now - kept.at > CANDLES_AGAIN_MS);
  if (due && !kept?.loading) {
    candles.set(key, { bars: kept?.bars ?? [], at: kept?.at ?? 0, loading: true });
    const startTime = now - (trendWarmup(p) + 4) * frame;
    hlFetch(INFO_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'candleSnapshot', req: { coin: p.coin, interval: p.frame, startTime, endTime: now } }) })
      .then((r) => (r.ok ? r.json() : null))
      .then((body) => candles.set(key, { bars: candlesOf(body) ?? kept?.bars ?? [], at: Date.now(), loading: false }))
      .catch(() => candles.set(key, { bars: kept?.bars ?? [], at: Date.now(), loading: false }));
  }
  const bars = candles.get(key)?.bars ?? [];
  return bars.length ? bars.filter((b) => b.t + frame <= now) : null;
}

function keepDca(bot: PracticeDca, book: PracticeBook, now: number): void {
  const p = bot.params;
  const state = book.state();
  const last = Number(book.last?.price ?? 0);
  const mark = markOf(bot.coin, book);
  if (!(last > 0) || mark === null) return;
  let b: PracticeDca = bot;
  /* Buys due while the page was away are skipped: a DCA does not buy yesterday's buys at today's price. */
  const every = p.everyHours * 3_600_000;
  let missed = 0;
  let s = b.state;
  while (s.done < p.buys && now - s.nextAt > every && !s.resting) {
    s = { ...s, done: s.done + 1, skipped: s.skipped + 1, nextAt: s.nextAt + every };
    missed += 1;
  }
  if (missed) b = withLine({ ...b, state: s }, now, 'missed', { buys: missed });
  /* Its stop line on the book the moment it holds something. */
  const holds = state.position && Number(state.position.size) > 0;
  const stopOn = state.lines.some((l) => l.role === 'stop_loss' && Math.abs(Number(l.trigger) - p.stopLine) <= p.stopLine * 1e-9);
  if (holds && !stopOn) {
    const answer = botStop(b.coin, p.stopLine);
    b = withLine(b, now, answer.ok ? 'stop_line' : 'refused', { price: p.stopLine });
  }
  if (b.status === 'paused') {
    if (utcDay(now) <= utcDay(b.pausedAt ?? now)) return putBot(b);
    b = withLine({ ...b, status: 'running', pausedAt: null }, now, 'resume', {});
  }
  const out = dcaStep(p, b.state, { now, bid: last * (1 - 0.0001), mark }, id);
  let next = b;
  let applied = true;
  /* Its buys of the step weighed whole by a page's own limits, as a batch: refused, none of them goes. */
  const buys = out.actions.flatMap((a) => (a.kind === 'place' ? [{ side: 'buy' as const, price: a.price, size: a.size }] : []));
  if (buys.length > 0 && !pageAllowsBatch(b.coin, buys)) {
    putBot(next);
    return finish(b.coin, 'REFUSED');
  }
  for (const a of out.actions) {
    if (a.kind === 'place') {
      const verdict = check(next, state, mark, { side: 'buy', price: a.price, size: a.size, stop: null }, now);
      if (verdict) {
        applied = false;
        next = refusedLine(next, now, verdict.problem.code);
        if (verdict.then === 'pause') next = { ...next, status: 'paused', pausedAt: now };
        putBot(next);
        if (verdict.then === 'end') return finish(b.coin, 'MANDATE');
        break;
      }
      const answer = placeGridOrder(b.coin, { side: 'buy', price: a.price, size: a.size }, p.szDecimals, true);
      if (!answer.ok) {
        putBot(next);
        return finish(b.coin, 'REFUSED');
      }
      next = withLine({ ...next, opens: [...next.opens.filter((t) => t > now - 3_600_000), now] }, now, 'place', { why: a.why, step: a.step, price: a.price, size: a.size });
    }
    if (a.kind === 'cancel') {
      for (const line of linesOf(state)) cancelGridLine(b.coin, line.id);
      next = withLine(next, now, 'cancel', {});
    }
    if (a.kind === 'skip') next = withLine(next, now, 'skip', { why: a.why });
    if (a.kind === 'close') {
      next = withLine({ ...next, expect: 'close' }, now, 'close', { why: a.why });
      botClose(b.coin);
    }
    if (a.kind === 'end') {
      next = withLine(next, now, 'end', { why: a.why });
      if (a.why === 'DONE') {
        putBot({ ...next, state: out.state });
        return finish(b.coin, 'DONE');
      }
      next = { ...next, status: 'stopping', end: 'STOP_LINE' };
    }
  }
  putBot(applied ? { ...next, state: out.state } : next);
}

function keepTrend(bot: PracticeTrend, book: PracticeBook, now: number): void {
  const p = bot.params;
  const state = book.state();
  const mark = markOf(bot.coin, book);
  const last = Number(book.last?.price ?? 0);
  if (mark === null || !(last > 0)) return;
  let b: PracticeTrend = bot;
  if (b.pending && now - b.pending.at > PENDING_MS) b = withLine({ ...b, pending: null }, now, 'unfilled', {});
  if (b.status === 'paused') {
    if (utcDay(now) <= utcDay(b.pausedAt ?? now)) return putBot(b);
    b = withLine({ ...b, status: 'running', pausedAt: null }, now, 'resume', {});
  }
  if (b.pending || b.expect === 'close') return putBot(b);
  const closed = closedCandles(p, now);
  if (!closed) return putBot(b);
  const out = trendStep(p, b.state, closed, usePractice.getState().account.free);
  let next: PracticeTrend = { ...b, state: out.state };
  for (const a of out.actions) {
    if (a.kind === 'enter') {
      const side = a.side === 'long' ? 'buy' : 'sell';
      const verdict = check(next, state, mark, { side, price: last, size: a.size, stop: a.stop }, now);
      if (verdict) {
        next = refusedLine(next, now, verdict.problem.code);
        if (verdict.then === 'pause') next = { ...next, status: 'paused', pausedAt: now };
        putBot(next);
        if (verdict.then === 'end') return finish(b.coin, 'MANDATE');
        return;
      }
      const answer = botMarket(b.coin, side, a.size, p.szDecimals, a.stop);
      if (!answer.ok) {
        putBot(next);
        return finish(b.coin, 'REFUSED');
      }
      next = withLine({ ...next, pending: { side: a.side, size: a.size, stop: a.stop, at: now }, opens: [...next.opens.filter((t) => t > now - 3_600_000), now] }, now, 'enter', { side: a.side, size: a.size, stop: a.stop, price: last });
    }
    if (a.kind === 'move_stop') {
      const answer = botStop(b.coin, a.stop);
      /* A trail the book refused is not the stop: the bot keeps counting to the one that is there. */
      next = answer.ok ? withLine(next, now, 'move_stop', { stop: a.stop }) : withLine({ ...next, state: { ...next.state, position: b.state.position } }, now, 'refused', { stop: a.stop });
    }
    if (a.kind === 'exit') {
      next = withLine({ ...next, expect: 'close' }, now, 'exit', { why: a.why });
      botClose(b.coin);
    }
  }
  putBot(next);
}

function keep(coin: string): void {
  const bot = botOn(coin);
  if (!bot) return;
  /* Earnings Guard and two legs: their own steps — a rehearsal without a book, a pair on two. */
  if (bot.kind === 'earnings' || bot.kind === 'legs') return keepNext(bot, Date.now());
  const book = liveBook(coin);
  attach(coin, book);
  if (!book || bookSettling(coin)) return;
  if (bot.status === 'stopping') {
    if (book.flat || !book.state().position) finish(coin, bot.end ?? 'HAND');
    return;
  }
  if (usePractice.getState().guardOff[coin]) return finish(coin, 'GUARD_OFF');
  const now = Date.now();
  if (now >= bot.mandate.validUntil) return finish(coin, 'EXPIRED');
  if (bot.kind === 'dca') keepDca(bot, book, now);
  else keepTrend(bot, book, now);
}

function tick(): void {
  if (!practising()) return;
  for (const b of Object.values(usePracticeBots.getState().bots)) if (b.status !== 'stopped') keep(b.coin);
}

/** The runner, once a page: once a second while practice runs in this tab; it alone writes the bots. */
export function runBots(): void {
  if (timer || typeof window === 'undefined') return;
  botWriter(practising);
  usePractice.subscribe((now, before) => {
    if (now.on && !now.elsewhere && (!before.on || before.elsewhere)) rereadBots();
    if (!now.on || now.elsewhere) for (const coin of [...attached.keys()]) attach(coin, null);
  });
  timer = setInterval(tick, TICK_MS);
}

export type BotStartProblem = 'NOT_FLAT' | 'RUNNING' | 'NO_BOOK' | 'SETTLING';

/**
 * A bot begins on a market whose live book holds nothing, with no grid or bot on it, the Guard on — and only when the
 * mandate takes its worst case (`launchProblem`): the same refusal the live start gives.
 */
export function startPracticeBot(
  input: Readonly<{ kind: 'dca'; params: DcaParams; mandate: MandateV2; risk: LaunchRisk | null }> | Readonly<{ kind: 'trend'; params: TrendParams; mandate: MandateV2; risk: LaunchRisk | null }>,
): BotStartProblem | MandateProblem | null {
  const coin = input.params.coin;
  if (gridOn(coin) || botOn(coin)) return 'RUNNING';
  const book = liveBook(coin);
  if (!book) return 'NO_BOOK';
  if (bookSettling(coin)) return 'SETTLING';
  if (!book.flat) return 'NOT_FLAT';
  const now = Date.now();
  const runs = Object.values(usePracticeBots.getState().bots)
    .filter((b) => b.status !== 'stopped')
    .map((b) => ({ mandate: b.mandate }));
  const problem = launchProblem(input.mandate, { risk: input.risk, runs, revoked: new Set(), accountValueUsd: usePractice.getState().account.equity, now });
  if (problem) return problem;
  if (usePractice.getState().guardOff[coin]) {
    setPracticeGuard(coin, true);
    tell('gridGuardOn', { coin });
  }
  const common = {
    id: id(),
    runId: input.mandate.runId,
    coin,
    mandate: input.mandate,
    leverage: input.mandate.maxLeverage,
    startedAt: now,
    status: 'running' as const,
    end: null,
    endedAt: null,
    rows: [],
    fees: 0,
    funding: 0,
    realised: 0,
    fills: 0,
    opens: [],
    final: null,
    journal: [],
    head: '',
    expect: null,
    pausedAt: null,
  };
  const detail = { bot: input.kind, run: input.mandate.runId, params: input.mandate.strategy.paramsHash, maxLoss: input.mandate.maxLossUsd, worst: input.risk ? Math.round(input.risk.usd * 100) / 100 : null };
  if (input.kind === 'dca') putBot(withLine({ ...common, kind: 'dca', params: input.params, state: { startedAt: now, nextAt: now, done: 0, bought: 0, skipped: 0, dipsDone: [], first: null, coins: 0, cost: 0, resting: null, ended: null } }, now, 'start', detail));
  else putBot(withLine({ ...common, kind: 'trend', params: input.params, state: { lastBar: null, position: null, trades: 0, wins: 0, small: 0 }, pending: null, entryFee: 0 }, now, 'start', detail));
  syncRules(coin);
  attach(coin, book);
  keep(coin);
  if (botOn(coin)) tell('botStarted', { coin, bot: input.kind }, 'good');
  return null;
}

/** The bot over: its resting buy off, its result kept; the position stays with its stop. */
function finish(coin: string, end: BotEnd): void {
  const bot = usePracticeBots.getState().bots[coin];
  if (!bot || bot.status === 'stopped') return;
  if (bot.kind === 'earnings' || bot.kind === 'legs') return finishNext(coin, end);
  const book = liveBook(coin);
  if (!book) return void putBot({ ...bot, status: 'stopping', end });
  for (const line of linesOf(book.state())) cancelGridLine(coin, line.id);
  const mark = markOf(coin, book);
  const totals = botTotals(bot, book.state(), mark);
  putBot(withLine({ ...bot, status: 'stopped', end, endedAt: Date.now(), final: { mark: mark ?? 0, coins: totals.coins, unrealised: totals.unrealised } }, Date.now(), 'stopped', { why: end }));
  attach(coin, null);
  syncRules(coin);
  tell('botStopped', { coin, why: end, bot: bot.kind }, end === 'HAND' || end === 'DONE' ? 'info' : 'bad');
}

/** «Stop»: its resting buy goes now; the position stays with its stop. */
export function stopPracticeBot(coin: string): void {
  finish(coin, 'HAND');
}

/** The trend's candles as the panel draws its next one: when the frame's current candle closes. */
export const nextClose = (p: Pick<TrendParams, 'frame'>, now: number) => (Math.floor(now / FRAME_MS[p.frame]) + 1) * FRAME_MS[p.frame];
