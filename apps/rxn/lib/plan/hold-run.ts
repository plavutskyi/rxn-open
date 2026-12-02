import { DAY_LIMIT_NONE } from '../../engine/day-limit.ts';
import { holdCancel, holdOf, holdOrderProblem, holdStep, NO_BOOKS, type HoldEntry, type HoldProblem, type HoldState } from '../../engine/hold.ts';
import { newRunId, runUsage, type MandateProblem } from '../../engine/mandate.ts';
import { rulesCheck, weekStanding, type Plan, type Rules, type RulesVerdict } from '../../engine/plan.ts';
import { wirePrice } from '../../engine/market.ts';
import { useMarket } from '@/lib/market/store';
import { hlFetch } from '@/lib/market/info';
import { DAY_LIMIT } from '@/lib/network';
import { useMe } from '@/lib/points/me';
import { usePaperAlgos } from '@/lib/practice/algo-store';
import { botOn, usePracticeBots } from '@/lib/practice/bot-store';
import { bookSettling, botClose, botExits, botMarket, ensureBook, liveBook, onReset, practiceGuardOf } from '@/lib/practice/engine';
import { gridOn } from '@/lib/practice/grid-store';
import { funding30 } from '@/lib/practice/history';
import { practiceFees, practiceOpens } from '@/lib/practice/rules';
import { setPracticeGuard, usePractice } from '@/lib/practice/store';
import { dayLimitKept } from '@/lib/trading/day-limit-kept';
import { info } from '@/lib/trading/venue';
import { demoTallies, holdAfterTrades } from './hold-demo';
import { DEMO_RULES, holdOn, holdWriter, putHold, rereadHolds, resetHolds, usePlanHolds, type DemoHold, type HoldSaid } from './hold-store';
import { rulesKept, rulesWith } from './rules-kept';
import { createTrendReader } from './trend-read';

/**
 * «Hold this plan for me» in Demo: the engine's bot (`engine/hold.ts`) on a market's live paper book — Demo's
 * prices are Hyperliquid's own, its fees Hyperliquid's and RXN's — every opening asked first by the mandate a live run
 * would sign and by the plan itself (`holdOrderProblem`), and by the person's own rules as an order of theirs is
 * (`rulesCheck`): a wallet's rules where this browser knows one, else Demo's own.
 *
 * - **The start** (`startDemoHold`): on a market Demo trades, flat, with no grid, bot or algorithm on it — and only when
 *   the engine draws the mandate (`holdOf`). The Guard is turned on with the entry.
 * - **Once a second** while Demo runs in this tab, each plan held looks at its market: what filled (`holdAfterTrades`),
 *   then one step (`holdStep`) — enter, put its stop and take back, close at «where I'm wrong» or at the take, or end.
 * - **Cancel** ends it at once; a position it holds stays on paper with its stop and take, the person's again.
 *
 * The page away, nothing runs: the paper book catches up when Demo is back, and the bot reads what filled meanwhile first.
 */

const TICK_MS = 1_000;
/** Its order not seen filled in this long was not filled: it may send again. */
const PENDING_MS = 10_000;
const MARK_FRESH_MS = 10_000;

const practising = () => usePractice.getState().on && !usePractice.getState().elsewhere;
const deviceOffset = (at: number): number => new Date(at).getTimezoneOffset();
const trend = createTrendReader({ info: (body) => info(body, undefined, hlFetch) });
let timer: ReturnType<typeof setInterval> | null = null;

/** Whose rules a plan in Demo holds to: the wallet this browser knows, else Demo's own. */
export const demoRulesOwner = (): string => useMe.getState().address ?? DEMO_RULES;

/** The rules in force for `owner` now: what this browser keeps, with the day limit from its own place. */
export function rulesOf(owner: string, now: number = Date.now()): Rules {
  return rulesWith(rulesKept(owner, now).rules, DAY_LIMIT ? dayLimitKept(owner, now).limit : DAY_LIMIT_NONE);
}

/** The paper account's week and day, as the rules count them. */
export function demoWeek(rules: Rules, now: number) {
  const st = usePractice.getState();
  const cut = st.carried.trades > 0 || st.carried.funding !== 0;
  const tallies = demoTallies(st.ledger, cut, now, deviceOffset);
  return { week: weekStanding(rules, tallies.week, now, deviceOffset), day: tallies.day };
}

/** The rules on an opening of this plan now. */
function verdictOf(h: Pick<DemoHold, 'coin' | 'plan' | 'rulesOf' | 'params'>, now: number): RulesVerdict {
  const rules = rulesOf(h.rulesOf, now);
  const { week, day } = demoWeek(rules, now);
  return rulesCheck({ rules, action: { opens: true, coin: h.coin, side: h.params.side, size: h.params.size, valueUsd: h.params.size * h.params.planPrice, leverage: h.params.leverage }, plan: h.plan, day, week, exits: [], now });
}

/** The mark while it is fresh, else the book's last price. */
function priceOf(coin: string, last: number | null): number | null {
  const ctx = useMarket.getState().ctx[coin];
  if (ctx?.markPx && Date.now() - (markSeen.get(coin)?.at ?? 0) <= MARK_FRESH_MS) return ctx.markPx;
  return last && last > 0 ? last : (ctx?.markPx ?? null);
}
const markSeen = new Map<string, { mark: number; at: number }>();
function noteMark(coin: string): void {
  const mark = useMarket.getState().ctx[coin]?.markPx;
  const kept = markSeen.get(coin);
  if (mark && (!kept || kept.mark !== mark)) markSeen.set(coin, { mark, at: Date.now() });
}

const said = (what: HoldSaid['what'], code: string | null = null): HoldSaid => ({ what, code, at: Date.now() });
/**
 * The plan's own stop or take on the book: its price as typed or on the venue's step, within a basis point — a line the
 * book rounded is still the plan's, and is never placed again on every tick.
 */
const near = (a: string | null | undefined, b: number, sz: number) => {
  const at = Number(a);
  if (a == null || !(at > 0)) return false;
  return Math.min(Math.abs(at - b), Math.abs(at - Number(wirePrice(b, sz)))) <= b * 1e-4;
};

/** Over: kept with its end and its result, for the card to say until it is put away. */
function ended(h: DemoHold): void {
  putHold({ ...h, pending: null, wait: null });
}

function keep(h: DemoHold): void {
  const book = liveBook(h.coin);
  if (!book) {
    void ensureBook(h.coin);
    return;
  }
  if (bookSettling(h.coin)) return;
  noteMark(h.coin);
  const now = Date.now();
  const st = book.state();
  const read = holdAfterTrades({ ...h, side: h.params.side }, st.trades, { generation: book.generation, guardAt: h.guardAt, isMarket: (order) => book.kindOf(order) === 'market' });
  let next: DemoHold = read.changed ? { ...h, state: read.state, books: read.books, pending: read.pending, seen: read.seen } : h;
  if (next.state.phase === 'over') return ended(next);
  if (next.pending && now - next.pending.at > PENDING_MS) next = { ...next, pending: null };

  const p = next.params;
  const position = st.position ? Number(st.position.size) : 0;
  const stopOn = st.lines.some((l) => l.role === 'stop_loss' && near(l.trigger, p.stop, p.szDecimals));
  const takeOn = p.target === null || st.lines.some((l) => l.role === 'take_profit' && near(l.trigger, p.target!, p.szDecimals));
  const last = book.last ? Number(book.last.price) : null;
  const price = priceOf(h.coin, last);
  const waiting = next.state.phase === 'waiting';
  if (waiting && p.entry.kind === 'trend') void trend.read(h.coin);
  const board = waiting && p.entry.kind === 'trend' ? trend.view(h.coin).board : null;
  const verdict: RulesVerdict = waiting ? verdictOf(next, now) : { ok: true, problem: null, resetsAt: null };
  const step = holdStep(p, next.state, { now, price, board, position, stopOn, takeOn, verdict, pending: next.pending !== null });
  next = { ...next, state: step.state, wait: step.wait, guardAt: next.state.phase === 'holding' ? practiceGuardOf(h.coin, st, book.instrument.lot) : next.guardAt };

  for (const a of step.actions) {
    if (a.kind === 'enter') {
      const fees = practiceFees();
      const order = { coin: h.coin, side: a.side === 'long' ? ('buy' as const) : ('sell' as const), price: a.price, size: a.size, leverage: p.leverage, reduces: false, stop: a.stop, exitRate: fees.taker };
      const usage = runUsage(next.mandate, [], { riskUsd: 0, notionalUsd: 0 }, [], now);
      const problem = holdOrderProblem(p, next.mandate, next.state, order, usage, now, new Set());
      if (problem) {
        next = { ...next, said: next.said?.what === 'refused' && next.said.code === problem.code ? next.said : said('refused', problem.code) };
        if (problem.code === 'ENDED' || problem.code === 'LOSS') next = { ...next, state: { ...next.state, phase: 'over', end: 'MANDATE', endedAt: now } };
        continue;
      }
      if (usePractice.getState().guardOff[h.coin]) setPracticeGuard(h.coin, true);
      const answer = botMarket(h.coin, order.side, a.size, p.szDecimals, a.stop, { tp: a.take, leverage: p.leverage });
      next = answer.ok ? { ...next, pending: { kind: 'enter', at: now }, said: said('enter') } : { ...next, said: said('refused', answer.reason) };
    }
    if (a.kind === 'exits') {
      const answer = botExits(h.coin, a.stop, a.take);
      next = { ...next, said: answer.ok ? said('exits') : said('refused', answer.reason) };
    }
    if (a.kind === 'exit') {
      const answer = botClose(h.coin);
      next = answer.ok ? { ...next, pending: { kind: 'exit', why: a.why, at: now }, said: said('exit', a.why) } : { ...next, said: said('refused', answer.reason) };
    }
  }
  if (next.state.phase === 'over') return ended(next);
  if (next !== h) putHold(next);
}

function tick(): void {
  if (!practising()) return;
  for (const h of Object.values(usePlanHolds.getState().holds)) if (h.state.phase !== 'over') keep(h);
}

/** The runner, once a page: once a second while Demo runs in this tab; it alone writes the holds. */
export function runHolds(): void {
  if (timer || typeof window === 'undefined') return;
  holdWriter(practising);
  usePractice.subscribe((now, before) => {
    if (now.on && !now.elsewhere && (!before.on || before.elsewhere)) rereadHolds();
  });
  onReset(() => resetHolds());
  timer = setInterval(tick, TICK_MS);
}

export type HoldStartProblem = 'OFF' | 'MARKET' | 'RUNNING' | 'NO_BOOK' | 'SETTLING' | 'NOT_FLAT' | HoldProblem;
export type HoldStart = Readonly<{ ok: true; hold: DemoHold }> | Readonly<{ ok: false; problem: HoldStartProblem; resetsAt: number | null; mandate: MandateProblem | null }>;

const no = (problem: HoldStartProblem, more: Partial<{ resetsAt: number | null; mandate: MandateProblem | null }> = {}): HoldStart => ({ ok: false, problem, resetsAt: more.resetsAt ?? null, mandate: more.mandate ?? null });

/** Stand-in addresses: Demo has no wallet and no key, and signs nothing. */
const DEMO_ACCOUNT = '0x0000000000000000000000000000000000000001';
const DEMO_AGENT = '0x0000000000000000000000000000000000000002';

/**
 * A plan handed to a bot in Demo, in one tap: on a flat market of Demo's with nothing else running on it, when the
 * engine draws its mandate from the plan and the rules (`holdOf`).
 */
export async function startDemoHold(plan: Plan, entry: HoldEntry | null = null): Promise<HoldStart> {
  runHolds();
  const coin = plan.coin;
  if (!practising()) return no('OFF');
  if (!practiceOpens(coin)) return no('MARKET');
  if (holdOn(coin) || gridOn(coin) || botOn(coin) || usePaperAlgos.getState().algos[coin]?.state === 'running') return no('RUNNING');
  const book = liveBook(coin) ?? (await ensureBook(coin));
  if (!book) return no('NO_BOOK');
  if (bookSettling(coin)) return no('SETTLING');
  if (!book.flat) return no('NOT_FLAT');
  const known = useMarket.getState().known[coin];
  if (!known) return no('NO_BOOK');
  const fundingHourly = await funding30(coin);
  const now = Date.now();
  const owner = demoRulesOwner();
  const rules = rulesOf(owner, now);
  const { week, day } = demoWeek(rules, now);
  const account = usePractice.getState().account;
  const runs = [...Object.values(usePracticeBots.getState().bots).filter((b) => b.status !== 'stopped'), ...Object.values(usePlanHolds.getState().holds).filter((x) => x.state.phase !== 'over')].map((r) => ({ mandate: r.mandate }));
  const mid = useMarket.getState().ctx[coin]?.midPx ?? useMarket.getState().ctx[coin]?.markPx ?? (book.last ? Number(book.last.price) : null);
  const res = holdOf({
    plan,
    szDecimals: known.szDecimals,
    entry,
    rules,
    week,
    day,
    exits: [],
    price: mid,
    takerRate: practiceFees().taker,
    marketMaxLeverage: known.maxLeverage,
    freeUsd: account.free,
    fundingHourly,
    account: DEMO_ACCOUNT,
    agent: DEMO_AGENT,
    network: 'testnet',
    chainId: 1,
    runId: newRunId(),
    keyValidUntil: now + 30 * 86_400_000,
    runs,
    revoked: new Set(),
    accountValueUsd: account.equity,
    now,
  });
  if (!res.ok) return no(res.problem, { resetsAt: res.resetsAt, mandate: res.mandate });
  const state: HoldState = { phase: 'waiting', entered: null, end: null, endedAt: null };
  const hold: DemoHold = { id: res.mandate.runId, coin, plan, params: res.params, mandate: res.mandate, rulesOf: owner, state, startedAt: now, books: NO_BOOKS, pending: null, seen: book.state().trades.map((t) => `${book.generation}:${t.id}`).slice(-200), wait: null, said: said('start'), guardAt: null };
  putHold(hold);
  keep(hold);
  return { ok: true, hold: usePlanHolds.getState().holds[coin] ?? hold };
}

/** «Cancel»: over now; a position it holds stays with its stop and take. */
export function cancelDemoHold(coin: string): void {
  const h = usePlanHolds.getState().holds[coin];
  if (!h || h.state.phase === 'over') return;
  putHold({ ...h, state: holdCancel(h.state, Date.now()), pending: null, wait: null });
}
