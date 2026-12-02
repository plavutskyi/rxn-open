/**
 * The newcomer's path in Demo: five short steps from two buttons to a plan a bot can keep — the first trade,
 * a stop with the Guard behind it, the way out, a plan of three lines, and the same plan handed to a bot — each one
 * action and one line of why, on the terminal's own parts. What the page can see is taken by itself: a paper trade
 * opened is the first step done, a stop on a position the second, a close the third, a plan kept the fourth, a Demo bot
 * or grid started the fifth. Any step can be skipped and come back to; one tap puts the path away for good.
 *
 * Kept in this browser under Demo's own name (`rxn.practice.path.v1`, the Cookie Policy's «Demo»): the steps done and
 * skipped, the step looked at, whether the path is folded, closed or finished, and the plan's three lines. No wallet, no
 * address, nothing sent — the funnel hears only the step's name, once a browser (`lib/visits/first.ts`).
 *
 * Pure: tested by `lib/path/path.test.mjs`. Relative imports only.
 */

import { PATH_STEPS, type PathStep, type PathWord } from './words.ts';

export { PATH_STEPS, PATH_WORDS, type PathStep, type PathWord } from './words.ts';

export const PATH_KEY = 'rxn.practice.path.v1';

export type Side = 'long' | 'short';

/** Why I enter: the same four reasons as the ticket's plan card — the trend, a level, news, something else. */
export const PATH_WHYS = ['trend', 'level', 'news', 'other'] as const;
export type PathWhy = (typeof PATH_WHYS)[number];

/** The plan's three lines: why I enter · where I'm wrong · where I take — on a market, for a side. */
export type PathPlan = Readonly<{ coin: string; side: Side; why: PathWhy; wrong: number; take: number | null; at: number }>;

export type PathState = Readonly<{
  done: readonly PathStep[];
  skipped: readonly PathStep[];
  /** The step the person picked from the row of five; null — the first one still to do. */
  at: PathStep | null;
  /** Folded to one line: the room it stands in is the terminal's again. */
  folded: boolean;
  /** Closed for good: the path never comes back. */
  closed: boolean;
  /** «Not now» on the way in from Live: the offer stays away until then (ms); null — it may stand. */
  later: number | null;
  /** Walked to the end and finished: closed too. */
  finished: boolean;
  plan: PathPlan | null;
}>;

export const PATH_FRESH: PathState = { done: [], skipped: [], at: null, folded: false, closed: false, later: null, finished: false, plan: null };

/** How long «Not now» keeps the way in from Live away: a day — not now, and not never. */
export const PATH_LATER_MS = 24 * 60 * 60_000;

const STEP_SET: ReadonlySet<string> = new Set<string>(PATH_STEPS);
const isStep = (x: unknown): x is PathStep => typeof x === 'string' && STEP_SET.has(x);
const inOrder = (steps: readonly PathStep[]): PathStep[] => PATH_STEPS.filter((s) => steps.includes(s));
const price = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) && x > 0 ? x : null);

function parsePlan(raw: unknown): PathPlan | null {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Record<string, unknown>;
  const wrong = price(p.wrong);
  if (typeof p.coin !== 'string' || !/^[A-Za-z0-9:._-]{1,40}$/.test(p.coin) || (p.side !== 'long' && p.side !== 'short') || !(PATH_WHYS as readonly unknown[]).includes(p.why) || wrong === null) return null;
  const at = typeof p.at === 'number' && Number.isFinite(p.at) ? p.at : 0;
  return { coin: p.coin, side: p.side, why: p.why as PathWhy, wrong, take: price(p.take), at };
}

/** What the browser kept, or a path never walked: anything broken reads as fresh; a step this build has not is dropped. */
export function parsePath(raw: string | null): PathState {
  if (!raw) return PATH_FRESH;
  try {
    const v = JSON.parse(raw) as Record<string, unknown>;
    const list = (x: unknown) => (Array.isArray(x) ? inOrder(x.filter(isStep)) : []);
    const done = list(v.done);
    return {
      done,
      skipped: list(v.skipped).filter((s) => !done.includes(s)),
      at: isStep(v.at) ? v.at : null,
      folded: v.folded === true,
      closed: v.closed === true || v.finished === true,
      later: typeof v.later === 'number' && Number.isFinite(v.later) && v.later > 0 ? v.later : null,
      finished: v.finished === true,
      plan: parsePlan(v.plan),
    };
  } catch {
    return PATH_FRESH;
  }
}

export const serializePath = (state: PathState): string => JSON.stringify(state);

/** What the page sees now: each fact is one step's action taken, wherever it was taken. */
export type PathFacts = Readonly<{ traded: boolean; stop: boolean; closed: boolean; bot: boolean }>;

const FACT_OF: Readonly<Record<Exclude<PathStep, 'plan'>, keyof PathFacts>> = { trade: 'traded', stop: 'stop', exit: 'closed', bot: 'bot' };

/** The steps the page saw taken, marked done; the same state when nothing new — so a caller can tell. */
export function withFacts(state: PathState, facts: PathFacts): PathState {
  const seen = PATH_STEPS.filter((s) => (s === 'plan' ? state.plan !== null : facts[FACT_OF[s]]) && !state.done.includes(s));
  if (!seen.length) return state;
  const done = inOrder([...state.done, ...seen]);
  /* A step picked and now done gives the row back to the next one. */
  return { ...state, done, skipped: state.skipped.filter((s) => !done.includes(s)), at: state.at && done.includes(state.at) ? null : state.at };
}

/** The step shown: the one picked, else the first neither done nor skipped, else the first not done; null — all done. */
export function stepNow(state: PathState): PathStep | null {
  if (state.at) return state.at;
  return PATH_STEPS.find((s) => !state.done.includes(s) && !state.skipped.includes(s)) ?? PATH_STEPS.find((s) => !state.done.includes(s)) ?? null;
}

/** «1 of 5»: the step's place on the row; null — every step done. */
export function placeOf(step: PathStep | null): Readonly<{ n: number; total: number }> | null {
  return step ? { n: PATH_STEPS.indexOf(step) + 1, total: PATH_STEPS.length } : null;
}

/** A step from the row picked: shown, done or not — the person comes back to it as they like. */
export const pick = (state: PathState, step: PathStep): PathState => ({ ...state, at: step, folded: false });

/** «Skip»: the step left for later, the next one not done shown. */
export function skip(state: PathState, step: PathStep): PathState {
  const skipped = state.done.includes(step) ? state.skipped : inOrder([...state.skipped, step]);
  const after = PATH_STEPS.slice(PATH_STEPS.indexOf(step) + 1).find((s) => !state.done.includes(s) && !skipped.includes(s)) ?? null;
  return { ...state, skipped, at: after };
}

/** The plan's three lines kept: the fourth step is done with it. */
export const keepPlan = (state: PathState, plan: PathPlan): PathState => withFacts({ ...state, plan, at: state.at === 'plan' ? null : state.at }, { traded: false, stop: false, closed: false, bot: false });

export const fold = (state: PathState, folded: boolean): PathState => (state.folded === folded ? state : { ...state, folded });

/** Closed for good — by its cross, or by «Finish» at the end. */
export const close = (state: PathState, finished = false): PathState => (state.closed && state.finished === finished ? state : { ...state, closed: true, finished: state.finished || finished, folded: false });

/** «Not now» on the way in from Live: away for a day, then it may stand again. The path itself is not closed. */
export const later = (state: PathState, now: number): PathState => ({ ...state, later: now + PATH_LATER_MS });

/** Whether the way in from Live stands: the path not closed, and no «Not now» still running. */
export const offerShown = (state: PathState, now: number): boolean => !state.closed && !(state.later !== null && now < state.later && state.later - now <= PATH_LATER_MS);

/**
 * The fifth step's way to a bot in Demo without a sentence: on a desk whose ticket opens this market in Demo, the grid in
 * the ticket; anywhere else — a phone, or a market Demo's ticket does not open — the Bots section, whose Demo starts a
 * grid, DCA or a TWAP on any market. Never a line that sends the person to another device.
 */
export const botWay = (place: 'desk' | 'phone', ticketOpens: boolean): 'grid' | 'bots' => (place === 'desk' && ticketOpens ? 'grid' : 'bots');

/**
 * What «Keep the plan» says, as it happened: kept in this browser or not, and set on the open position or not — with
 * its take, or its stop alone when the plan has no take. Never «kept» when the browser did not keep it, never «take»
 * when there is none: `take` has no default, so a caller says whether the plan has one.
 */
export type PathKept = 'kept' | 'keptStop' | 'keptNoPosition' | 'notKept' | 'notKeptOnPosition' | 'notKeptOnPositionStop';
export function keptWords(stored: boolean, onPosition: boolean, take: boolean): PathKept {
  if (!onPosition) return stored ? 'keptNoPosition' : 'notKept';
  if (stored) return take ? 'kept' : 'keptStop';
  return take ? 'notKeptOnPosition' : 'notKeptOnPositionStop';
}

/**
 * The bot step's action line once a plan is kept and a sentence carries it: «stop and take» only when the plan has a
 * take, its stop alone when it has none — the line says what the sentence (`sayKey`) will hold.
 */
export type PathDoPlan = 'bot.doPlan' | 'bot.doPlanTake';
export const doPlanKey = (take: boolean): PathDoPlan => (take ? 'bot.doPlanTake' : 'bot.doPlan');

/** Where each step stands on the row of five. */
export type PathMark = 'done' | 'now' | 'skipped' | 'later';
export function marksOf(state: PathState, current: PathStep | null): readonly (readonly [PathStep, PathMark])[] {
  return PATH_STEPS.map((s) => [s, s === current ? 'now' : state.done.includes(s) ? 'done' : state.skipped.includes(s) ? 'skipped' : 'later'] as const);
}

/** Whether the path stands: Demo on, nobody's wallet ever on this device, and the path neither closed nor finished. */
export const pathShown = (state: PathState, now: Readonly<{ practice: boolean; account: boolean }>): boolean => now.practice && !now.account && !state.closed;

/**
 * The plan's lines in the right order for its side: a long is wrong below the price and takes above it, a short the
 * other way round. With the Guard on the position the plan is set on (`guard`: its price, as the field shows it), a stop
 * beyond it is no stop: the price meets the Guard first, and the Guard closes the whole position at the market — so the
 * stop is not taken, and no loss is figured at a price the position never reaches. A stop at the Guard's own price is
 * taken. The first line that is not in order — or null, all in order.
 */
export function planProblem(side: Side, price: number | null, wrong: number | null, take: number | null, guard: number | null = null): 'wrong' | 'guard' | 'take' | 'price' | null {
  if (price === null || !(price > 0)) return 'price';
  if (wrong === null || !(wrong > 0) || (side === 'long' ? wrong >= price : wrong <= price)) return 'wrong';
  if (guard !== null && guard > 0 && (side === 'long' ? wrong < guard : wrong > guard)) return 'guard';
  if (take !== null && (side === 'long' ? take <= price : take >= price)) return 'take';
  return null;
}

/**
 * What the funnel hears of the path (`lib/visits/first.ts`): the path seen in Demo, each step done, finished or closed
 * before the end — between two states, each word once.
 */
export function pathWords(before: PathState | null, after: PathState, shown: boolean): readonly PathWord[] {
  const out: PathWord[] = [];
  if (shown) out.push('seen');
  for (const s of after.done) if (!before?.done.includes(s)) out.push(s);
  if (after.finished && !before?.finished) out.push('finished');
  else if (after.closed && !after.finished && !before?.closed) out.push('closed');
  return out;
}

/**
 * The words of the sentence handed to a bot from the plan: «when the trend agrees» only when the plan's reason is the
 * trend — a level, news or another reason sets no such condition — and the take only when the plan has one.
 */
export type PathSay = 'bot.say' | 'bot.sayTake' | 'bot.sayTrend' | 'bot.sayTrendTake';
export const sayKey = (why: PathWhy, take: boolean): PathSay => (why === 'trend' ? (take ? 'bot.sayTrendTake' : 'bot.sayTrend') : take ? 'bot.sayTake' : 'bot.say');

/**
 * The bot step's two lines from the plan kept, read in one place so they cannot disagree: the action line (`do`) — the
 * plan's own once a sentence carries it (`sentence`: the build offers a bot from one sentence), else the step's plain
 * line — and the sentence handed over (`say`; null with no plan). A take is named in both or in neither: both read it
 * from the plan itself.
 */
export type PathBotWords = Readonly<{ do: 'bot.do' | PathDoPlan; say: PathSay | null }>;
export function botWords(plan: PathPlan | null, sentence: boolean): PathBotWords {
  if (!plan) return { do: 'bot.do', say: null };
  const take = plan.take !== null;
  return { do: sentence ? doPlanKey(take) : 'bot.do', say: sayKey(plan.why, take) };
}
