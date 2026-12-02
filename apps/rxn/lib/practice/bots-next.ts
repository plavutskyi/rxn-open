import { guardFilled, guardRisk, guardStart, guardStep, type GuardParams } from '../../engine/bots/earnings-guard.ts';
import { legBound, legMarginLost, legsAnswered, legsOpenRisk, legsStart, legsStep, legsStop, roundTrip, type LegId, type LegRates, type LegsAction, type LegsParams, type LegsQuote, type LegsState } from '../../engine/bots/legs.ts';
import { rehearsalClose, rehearsalPosition, rehearsalResult, rehearsalStopFill } from '../../engine/bots/rehearsal.ts';
import { botRateOn } from '../../engine/bot-rates.ts';
import { HYPERLIQUID_BASE_TAKER_RATE } from '../../engine/market.ts';
import { launchProblem, orderProblem, runUsage, utcDay, type LaunchRisk, type MandateProblem, type MandateV2 } from '../../engine/mandate.ts';
import { useMarket } from '../market/store.ts';
import type { PracticeBook } from './book.ts';
import { botOn, putBot, usePracticeBots, withLine, type BotEnd, type GuardRehearsal, type PracticeGuard, type PracticeLegs } from './bot-store.ts';
import { legsAfterTrades } from './bot-trades.ts';
import { bookSettling, botClose, botMarket, cancelGridLine, ensureBook, liveBook, placeGridOrder, syncRules } from './engine.ts';
import { gridOn, isGridLine } from './grid-store.ts';
import { practiceFees, practiceOpens, PRACTICE_SLIPPAGE_BPS } from './rules.ts';
import { reportOf } from './report.ts';
import { setPracticeGuard, usePractice } from './store.ts';

/**
 * Practice's second-wave bots: the engine's Earnings Guard and two legs (`engine/bots/`), every order the
 * mandate's (`engine/mandate.ts`) as it would be live — unsigned here, practice has no wallet.
 *
 * - **Earnings Guard — a rehearsal.** The practice account trades Hyperliquid's own perps; a stock's perp is HIP-3. So the
 *   guard guards a position of its own — a side, dollars, a leverage set at the start, entered at the live mark — and
 *   acts on it by RXN's calendar (`report.ts`), exactly as it would on the person's: its close at the live price less the
 *   slippage, with Hyperliquid's fee on that market and RXN's; its stop at the live mark. Nothing of it touches the
 *   practice account. The page says so.
 * - **Two legs — a pair on Hyperliquid's own perps**, on two live paper books: the thin leg rests as a limit, the liquid
 *   one goes at the market, the second leg not filled unwinds both; both close together. Funding between dexes needs a
 *   HIP-3 leg, which practice does not open: it is the test on history's alone here. The depth of the book is not read in
 *   practice — the live start reads it.
 * - **The market is the bot's own**: two legs hold both their markets (`botOn`); a grid, DCA or Trend there waits.
 */

const MARK_FRESH_MS = 10_000;
/** A market order's answer on a paper book is at once; after this long, an IOC with nothing filled did not fill. */
const ANSWER_MS = 3_000;
/** Earnings Guard stays after the report's last moment this long, to show what the night did. */
const AFTER_MS = 3_600_000;

const id = () => Math.random().toString(36).slice(2, 10);
const slip = PRACTICE_SLIPPAGE_BPS / 10_000;

const markSeen = new Map<string, { mark: number; at: number }>();
/** A market's mark while it is fresh (a HIP-3 market's too: the market data reads every dex), else the book's last price. */
export function freshMark(coin: string, book: PracticeBook | null = null): number | null {
  const ctx = useMarket.getState().ctx[coin];
  const kept = markSeen.get(coin);
  if (ctx?.markPx && (!kept || kept.mark !== ctx.markPx)) markSeen.set(coin, { mark: ctx.markPx, at: Date.now() });
  const seen = markSeen.get(coin);
  if (seen && Date.now() - seen.at <= MARK_FRESH_MS) return seen.mark;
  const last = book?.last ? Number(book.last.price) : null;
  return last && last > 0 ? last : null;
}

/** A taker's fee on a market, as a fraction: Hyperliquid's base rate as the market scales it, and RXN's on a bot's order. */
export function takerOn(coin: string): number {
  const asset = useMarket.getState().known[coin];
  return botRateOn('ioc', HYPERLIQUID_BASE_TAKER_RATE, { coin, growth: asset?.growth === true, feeScale: asset?.feeScale ?? null });
}

const runsNow = () =>
  Object.values(usePracticeBots.getState().bots)
    .filter((b) => b.status !== 'stopped')
    .map((b) => ({ mandate: b.mandate }));

function common(mandate: MandateV2, coin: string, now: number, leverage: number) {
  return {
    id: id(),
    runId: mandate.runId,
    coin,
    mandate,
    leverage,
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
}

// ---------- Earnings Guard ----------

export type GuardStartProblem = 'RUNNING' | 'NO_PRICE' | 'NO_DATE';

/** The guard's rehearsal position at the start: entered at the mark, its margin the dollars over the leverage. */
export function rehearsalOf(input: Readonly<{ side: 'long' | 'short'; usd: number; leverage: number; mark: number; szDecimals: number }>): GuardRehearsal {
  const at = rehearsalPosition(input);
  return { side: input.side, usd: input.usd, leverage: input.leverage, ...at, stop: null, mark: input.mark, markAt: Date.now() };
}

/** What the guard's own close of its rehearsal position may cost at most: the whole of it at the band's edge with the taker's fee. */
export function guardLaunchRisk(coin: string, rehearsal: Pick<GuardRehearsal, 'size'>, mark: number): LaunchRisk {
  return guardRisk(rehearsal, mark, takerOn(coin));
}

/** Earnings Guard begins on a HIP-3 stock's perp with a date in the calendar, its rehearsal position at the mark now — when the mandate takes its worst case. */
export function startPracticeGuard(input: Readonly<{ params: GuardParams; side: 'long' | 'short'; usd: number; leverage: number; mandate: MandateV2 }>): GuardStartProblem | MandateProblem | null {
  const coin = input.params.coin;
  if (gridOn(coin) || botOn(coin)) return 'RUNNING';
  const mark = freshMark(coin);
  if (mark === null) return 'NO_PRICE';
  const now = Date.now();
  if (!reportOf(coin, now)) return 'NO_DATE';
  const rehearsal = rehearsalOf({ side: input.side, usd: input.usd, leverage: input.leverage, mark, szDecimals: input.params.szDecimals });
  const risk = guardLaunchRisk(coin, rehearsal, mark);
  const problem = launchProblem(input.mandate, { risk, runs: runsNow(), revoked: new Set(), accountValueUsd: usePractice.getState().account.equity, now, personOnMarket: true });
  if (problem) return problem;
  const bot: PracticeGuard = { ...common(input.mandate, coin, now, 1), kind: 'earnings', params: input.params, state: guardStart(), rehearsal };
  putBot(withLine(bot, now, 'start', { bot: 'earnings', run: input.mandate.runId, params: input.mandate.strategy.paramsHash, maxLoss: input.mandate.maxLossUsd, worst: Math.round(risk.usd * 100) / 100, side: input.side, usd: input.usd }));
  return null;
}

/** The rehearsal position's part closed at a price, less the slippage: its result realised, the guard's fee and slippage its own cost. */
function closeRehearsal(b: PracticeGuard, size: number, price: number, now: number, why: string): PracticeGuard {
  const r = b.rehearsal;
  const done = rehearsalClose({ side: r.side, held: r.size, entry: r.entry, size, price, slip, takerRate: takerOn(b.coin), szDecimals: b.params.szDecimals });
  if (!done) return b;
  const { coins, exit, fee, realised, cost, left } = done;
  const next: PracticeGuard = {
    ...b,
    fees: b.fees + fee,
    realised: b.realised + realised,
    fills: b.fills + 1,
    rows: [...b.rows, { time: now, pnl: -cost, key: `g:${now}:${b.fills}` }],
    rehearsal: { ...r, size: left, stop: left > 0 ? r.stop : null },
  };
  return withLine(next, now, 'fill', { cause: why, side: r.side === 'long' ? 'sell' : 'buy', price: Number(exit.toPrecision(8)), size: coins, fee: Number(fee.toFixed(6)), realised: Number(realised.toFixed(6)) });
}

function keepGuard(bot: PracticeGuard, now: number): void {
  if (bot.status === 'stopping') return finishNext(bot.coin, bot.end ?? 'HAND');
  if (now >= bot.mandate.validUntil) return finishNext(bot.coin, 'EXPIRED');
  const mark = freshMark(bot.coin);
  let b: PracticeGuard = mark === null ? bot : { ...bot, rehearsal: { ...bot.rehearsal, mark, markAt: now } };
  const r = b.rehearsal;
  /* Its stop on the rehearsal, at the live mark: past it, filled there — or at the mark when the price jumped past. */
  const stopFill = r.size > 0 ? rehearsalStopFill(r.side, r.stop, mark) : null;
  if (stopFill !== null) b = closeRehearsal(b, r.size, stopFill, now, 'stop_loss');
  const report = reportOf(b.coin, now);
  const held = b.rehearsal;
  const out = guardStep(b.params, b.state, { now, mark, report, position: held.size > 0 ? { side: held.side, size: held.size, entry: held.entry, backing: held.backing, liquidation: null, stop: held.stop } : null, exitRate: takerOn(b.coin) });
  let state = out.state;
  for (const a of out.actions) {
    if (a.kind === 'idle') b = withLine(b, now, 'idle', { why: a.why });
    if (a.kind === 'wait') b = withLine(b, now, 'wait', { from: a.from, until: a.until });
    if (a.kind === 'within') b = withLine(b, now, 'within', { why: a.why });
    if (a.kind === 'passed') b = withLine(b, now, 'passed', {});
    if (a.kind === 'stop') b = withLine({ ...b, rehearsal: { ...b.rehearsal, stop: Number(a.trigger) } }, now, 'guard_stop', { stop: Number(a.trigger) });
    if (a.kind === 'close' && mark !== null) {
      /* The mandate's word first, as live: a way out always goes. */
      const problem = orderProblem(b.mandate, { coin: b.coin, side: a.side, price: mark, size: Number(a.size), leverage: 1, reduces: true, stop: null, exitRate: takerOn(b.coin) }, runUsage(b.mandate, b.rows, { riskUsd: 0, notionalUsd: 0 }, b.opens, now), now, new Set());
      if (problem) {
        b = withLine(b, now, 'mandate', { code: problem.code });
        continue;
      }
      b = closeRehearsal(b, Number(a.size), mark, now, 'close');
      state = guardFilled(state, { size: Number(a.size) }, b.rehearsal.size, b.rehearsal.size);
    }
  }
  b = { ...b, state };
  putBot(b);
  /* Its job over: what the night did is shown for an hour after the report's last moment; then the run ends. */
  const last = report?.moments.at(-1);
  const over = state.status === 'done' || state.status === 'passed' || state.status === 'gone';
  if (over && (last === undefined || now >= last + AFTER_MS)) finishNext(b.coin, state.status === 'passed' ? 'PASSED' : state.status === 'gone' ? 'GONE' : 'DONE');
}

/** The rehearsal's result now: the position at the mark, what its closes realised, every fee. */
export function guardTotals(bot: PracticeGuard): Readonly<{ coins: number; entry: number; unrealised: number; net: number; used: number }> {
  const r = bot.rehearsal;
  const mark = bot.status === 'stopped' && bot.final ? bot.final.mark : (r.mark ?? r.entry);
  const { unrealised, net } = rehearsalResult({ side: r.side, size: r.size, entry: r.entry, mark, realised: bot.realised, fees: bot.fees });
  const used = runUsage(bot.mandate, bot.rows, { riskUsd: 0, notionalUsd: 0 }, bot.opens, Date.now()).lostUsd;
  return { coins: r.size, entry: r.entry, unrealised, net, used };
}

// ---------- Two legs ----------

export type LegsStartProblem = 'MARKET' | 'RUNNING' | 'NO_BOOK' | 'SETTLING' | 'NOT_FLAT';

const books = new Map<string, { book: PracticeBook; off: () => void; seen: Set<string> }>();

/** Each leg's fees as fractions on its market: the paper book's maker for the thin leg's rest, the taker's for the rest. */
export function legRates(): Readonly<Record<LegId, LegRates>> {
  const f = practiceFees();
  return { a: { maker: f.grid, taker: f.taker }, b: { maker: f.grid, taker: f.taker } };
}

const coinOf = (bot: Pick<PracticeLegs, 'coin' | 'other'>, leg: LegId) => (leg === 'a' ? bot.coin : bot.other);
const lotOf = (p: LegsParams, leg: LegId) => (leg === 'a' ? p.a.szDecimals : p.b.szDecimals);

function readLegs(coin: string): void {
  const bot = botOn(coin);
  const at = books.get(coin);
  if (!bot || bot.kind !== 'legs' || !at) return;
  const out = legsAfterTrades(bot, coin, at.book.state().trades, { generation: at.book.generation, seen: at.seen, isMarket: (order) => at.book.kindOf(order) === 'market' });
  if (out.changed) putBot(out.bot);
  if (out.end) queueMicrotask(() => finishNext(out.bot.coin, out.end!));
}

function attachLeg(coin: string, book: PracticeBook | null): void {
  const was = books.get(coin);
  if (was?.book === book) return;
  was?.off();
  books.delete(coin);
  if (!book) return;
  const entry = { book, off: () => {}, seen: new Set<string>() };
  books.set(coin, entry);
  entry.off = book.subscribe(() => readLegs(coin));
  readLegs(coin);
}

/** The second leg's live book, made ready as soon as its market is chosen: the start then finds it read. */
export function prepareLeg(coin: string): void {
  if (practiceOpens(coin) && !liveBook(coin)) void ensureBook(coin);
}

/** Two legs begin on two of Hyperliquid's own perps whose live books hold nothing, no other bot on either — when the mandate takes the unit's worst case. */
export function startPracticeLegs(input: Readonly<{ params: LegsParams; mandate: MandateV2; risk: LaunchRisk }>): LegsStartProblem | MandateProblem | null {
  const { a, b } = input.params;
  if (!practiceOpens(a.coin) || !practiceOpens(b.coin)) return 'MARKET';
  for (const coin of [a.coin, b.coin]) if (gridOn(coin) || botOn(coin)) return 'RUNNING';
  const both = [liveBook(a.coin), liveBook(b.coin)];
  if (!both[0] || !both[1]) {
    void ensureBook(a.coin);
    void ensureBook(b.coin);
    return 'NO_BOOK';
  }
  if (bookSettling(a.coin) || bookSettling(b.coin)) return 'SETTLING';
  if (!both[0].flat || !both[1].flat) return 'NOT_FLAT';
  const now = Date.now();
  const problem = launchProblem(input.mandate, { risk: input.risk, runs: runsNow(), revoked: new Set(), accountValueUsd: usePractice.getState().account.equity, now });
  if (problem) return problem;
  for (const coin of [a.coin, b.coin]) {
    if (usePractice.getState().guardOff[coin]) setPracticeGuard(coin, true);
  }
  const bot: PracticeLegs = { ...common(input.mandate, a.coin, now, input.params.leverage), kind: 'legs', params: input.params, state: legsStart(now), other: b.coin, sentAt: null };
  putBot(withLine(bot, now, 'start', { bot: 'legs', run: input.mandate.runId, params: input.mandate.strategy.paramsHash, maxLoss: input.mandate.maxLossUsd, worst: Math.round(input.risk.usd * 100) / 100 }));
  syncRules(a.coin);
  syncRules(b.coin);
  attachLeg(a.coin, both[0]);
  attachLeg(b.coin, both[1]);
  return null;
}

/** What a leg's margin has lost of the way from its entry to its liquidation, a share (the engine's `legMarginLost`); null with nothing held. */
function marginLost(book: PracticeBook, mark: number | null): number | null {
  const p = book.state().position;
  if (!p) return null;
  return legMarginLost({ long: !p.size.startsWith('-'), entry: Number(p.entry), liquidation: p.liquidation === null ? null : Number(p.liquidation), mark });
}

function legsQuote(bot: PracticeLegs, pair: Readonly<Record<LegId, PracticeBook>>, now: number): LegsQuote | null {
  const leg = (l: LegId) => {
    const book = pair[l];
    const coin = coinOf(bot, l);
    const mark = freshMark(coin, book);
    const last = Number(book.last?.price ?? 0);
    return mark !== null && last > 0 ? { bid: last * (1 - 0.0001), ask: last * (1 + 0.0001), mark, depthUsd: 1e12 } : null;
  };
  const a = leg('a');
  const b = leg('b');
  if (!a || !b) return null;
  const ctx = useMarket.getState().ctx;
  return {
    now,
    a,
    b,
    funding: { a: ctx[bot.coin]?.funding ?? null, b: ctx[bot.other]?.funding ?? null },
    margin: { a: marginLost(pair.a, a.mark), b: marginLost(pair.b, b.mark) },
    blackout: false,
    event: false,
    trip: roundTrip(bot.params, legRates()),
  };
}

/** What the unit stands to lose now, as its mandate counts it (the engine's `legsOpenRisk`): each leg held to its bound, at the quote's marks or — none — its entry. */
function openRiskOf(bot: PracticeLegs, q: LegsQuote | null): Readonly<{ riskUsd: number; notionalUsd: number }> {
  return legsOpenRisk(bot.params, bot.state, q ? { a: q.a.mark, b: q.b.mark } : null, practiceFees().taker);
}

/** The unit's result now: realised, both legs at the mark, funding, every fee. */
export function legsTotals(bot: PracticeLegs): Readonly<{ unrealised: number; net: number; used: number }> {
  const pair = { a: liveBook(bot.coin), b: liveBook(bot.other) };
  let unrealised = bot.final?.unrealised ?? 0;
  if (bot.status !== 'stopped') {
    unrealised = 0;
    for (const l of ['a', 'b'] as const) {
      const book = pair[l];
      const p = book?.state().position;
      const mark = freshMark(coinOf(bot, l), book);
      if (p && mark !== null) unrealised += (mark - Number(p.entry)) * Number(p.size);
    }
  }
  const u = runUsage(bot.mandate, bot.rows, openRiskOf(bot, null), bot.opens, Date.now());
  return { unrealised, net: bot.realised + unrealised + bot.funding - bot.fees, used: u.lostUsd + u.openRiskUsd };
}

function keepLegs(bot: PracticeLegs, now: number): void {
  const pair = { a: liveBook(bot.coin), b: liveBook(bot.other) };
  if (!pair.a || !pair.b) {
    void ensureBook(bot.coin);
    void ensureBook(bot.other);
    return;
  }
  attachLeg(bot.coin, pair.a);
  attachLeg(bot.other, pair.b);
  if (bookSettling(bot.coin) || bookSettling(bot.other)) return;
  if (bot.status === 'stopping' && bot.state.phase === 'done') return finishNext(bot.coin, bot.end ?? 'HAND');
  const q = legsQuote(bot, { a: pair.a, b: pair.b }, now);
  if (!q) return;
  /* Its time over: both legs close together, as «Stop» closes them. */
  if (now >= bot.mandate.validUntil && bot.status !== 'stopping') return applyLegs(bot, legsStop(bot.params, bot.state, q, id), { a: pair.a, b: pair.b }, now, 'EXPIRED', q);
  let b: PracticeLegs = bot;
  /* A day's loss pauses what opens — a unit not open waits to the next UTC day; an open one keeps its exits. */
  if (b.status === 'paused') {
    if (utcDay(now) > utcDay(b.pausedAt ?? now)) b = withLine({ ...b, status: 'running', pausedAt: null }, now, 'resume', {});
    else if (b.state.phase === 'idle') return putBot(b);
  }
  const actions: LegsAction[] = [];
  let state: LegsState = b.state;
  /* The IOCs out: a paper book answers a market order at once — after a few seconds, what did not fill did not. */
  if (state.ioc.length > 0 && b.sentAt != null && now - b.sentAt >= ANSWER_MS) {
    const answered = legsAnswered(b.params, state, q, id);
    state = answered.state;
    actions.push(...answered.actions);
  }
  if (state.ioc.length === 0) {
    const out = legsStep(b.params, state, q, id);
    state = out.state;
    actions.push(...out.actions);
  }
  applyLegs({ ...b, state }, { state, actions }, { a: pair.a, b: pair.b }, now, null, q);
}

/** The unit's actions on the two books, each order the mandate's first; a second leg the mandate turns away unwinds the first (rule 3). */
function applyLegs(bot: PracticeLegs, out: Readonly<{ state: LegsState; actions: readonly LegsAction[] }>, pair: Readonly<Record<LegId, PracticeBook>>, now: number, ending: BotEnd | null, quote?: LegsQuote | null): void {
  let b: PracticeLegs = { ...bot, state: out.state, ...(ending ? { status: 'stopping' as const, end: ending } : {}) };
  const p = b.params;
  const taker = practiceFees().taker;
  for (const a of out.actions) {
    if (a.kind === 'wait') b = withLine(b, now, 'wait', { why: a.why });
    if (a.kind === 'unwind') b = withLine(b, now, 'unwind', {});
    if (a.kind === 'close') b = withLine(b, now, 'close', { why: a.why });
    if (a.kind === 'cancel') {
      for (const line of pair[a.leg].state().lines.filter(isGridLine)) cancelGridLine(coinOf(b, a.leg), line.id);
      b = withLine(b, now, 'cancel', {});
    }
    if (a.kind === 'end') {
      putBot(b);
      return finishNext(b.coin, a.why);
    }
    if (a.kind !== 'place') continue;
    const o = a.order;
    const coin = coinOf(b, o.leg);
    if (!o.reduce) {
      const usage = runUsage(b.mandate, b.rows, openRiskOf(b, quote ?? null), b.opens, now);
      const problem = orderProblem(b.mandate, { coin, side: o.side, price: Number(o.price), size: Number(o.size), leverage: p.leverage, reduces: false, stop: legBound(o.side, Number(o.price), p.spreadStopBps), exitRate: taker }, usage, now, new Set());
      if (problem) {
        b = withLine(b, now, 'mandate', { code: problem.code });
        if (b.state.phase === 'second' && quote) {
          /* The liquid leg turned away: the first is not left alone — the unit unwinds now. */
          const unwind = legsAnswered(p, { ...b.state, ioc: [] , phase: 'second' }, quote, id);
          return applyLegs({ ...b, status: problem.code === 'DAILY' ? 'paused' : b.status, pausedAt: problem.code === 'DAILY' ? now : b.pausedAt }, unwind, pair, now, problem.code === 'LOSS' || problem.code === 'ENDED' ? 'MANDATE' : null, quote);
        }
        b = { ...b, state: { ...bot.state, resting: null, phase: b.state.phase === 'first' ? 'idle' : b.state.phase } };
        if (problem.code === 'DAILY') b = { ...b, status: 'paused', pausedAt: now };
        putBot(b);
        if (problem.code === 'LOSS' || problem.code === 'ENDED') finishNext(b.coin, 'MANDATE');
        return;
      }
      b = { ...b, opens: [...b.opens.filter((t) => t > now - 3_600_000), now] };
    }
    const answer = o.kind === 'alo' ? placeGridOrder(coin, { side: o.side, price: Number(o.price), size: Number(o.size) }, lotOf(p, o.leg)) : o.reduce ? botClose(coin) : botMarket(coin, o.side, Number(o.size), lotOf(p, o.leg), null);
    b = withLine({ ...b, sentAt: o.kind === 'ioc' ? now : b.sentAt }, now, o.reduce ? 'exit' : o.kind === 'alo' ? 'place' : 'enter', { coin, side: o.side, price: Number(o.price), size: Number(o.size) });
    if (!answer.ok && !o.reduce) {
      putBot(b);
      return finishNext(b.coin, 'REFUSED');
    }
  }
  putBot(b);
}

/** «Stop» of two legs: what rests goes, both legs close together; the run ends once they are flat. */
export function stopPracticeLegs(coin: string): void {
  const bot = botOn(coin);
  if (!bot || bot.kind !== 'legs') return;
  const pair = { a: liveBook(bot.coin), b: liveBook(bot.other) };
  if (!pair.a || !pair.b) return finishNext(bot.coin, 'HAND');
  const q = legsQuote(bot, { a: pair.a, b: pair.b }, Date.now());
  if (!q) return finishNext(bot.coin, 'HAND');
  applyLegs(bot, legsStop(bot.params, bot.state, q, id), { a: pair.a, b: pair.b }, Date.now(), 'HAND', q);
}

// ---------- The runner's hooks ----------

/** One tick of a second-wave bot: the runner's (`bots.ts`). */
export function keepNext(bot: PracticeGuard | PracticeLegs, now: number): void {
  if (bot.kind === 'earnings') keepGuard(bot, now);
  else keepLegs(bot, now);
}

/**
 * A second-wave bot over: the guard's result kept; two legs — what rests off both books and anything still held closed,
 * both together: a pair without its bot has no stop on its spread, and one leg alone is not a pair.
 */
export function finishNext(coin: string, end: BotEnd): void {
  const bot = usePracticeBots.getState().bots[coin];
  if (!bot || bot.status === 'stopped' || (bot.kind !== 'earnings' && bot.kind !== 'legs')) return;
  const now = Date.now();
  if (bot.kind === 'earnings') {
    const t = guardTotals(bot);
    putBot(withLine({ ...bot, status: 'stopped', end, endedAt: now, final: { mark: bot.rehearsal.mark ?? bot.rehearsal.entry, coins: t.coins, unrealised: t.unrealised } }, now, 'stopped', { why: end }));
    return;
  }
  const t = legsTotals(bot);
  for (const leg of ['a', 'b'] as const) {
    const c = coinOf(bot, leg);
    const book = liveBook(c);
    if (!book) continue;
    for (const line of book.state().lines.filter(isGridLine)) cancelGridLine(c, line.id);
    if (book.state().position) botClose(c);
  }
  putBot(withLine({ ...bot, status: 'stopped', end, endedAt: now, final: { mark: 0, coins: 0, unrealised: t.unrealised } }, now, 'stopped', { why: end }));
  attachLeg(bot.coin, null);
  attachLeg(bot.other, null);
  syncRules(bot.coin);
  syncRules(bot.other);
}
