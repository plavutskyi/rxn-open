/**
 * A live run of the ladder bot on one AGG event: the record of what it may do and what it did. The person picks
 * the market and the side — in an event of many markets («Who wins the nomination?») one name and Yes or No, never a
 * default — and sets three limits before the start — the whole sum (fees in), the highest price of a share, fees in, the
 * time it stops. The market's name and the side are part of what the person signs: the outcome the run buys is taken
 * from them at the start and is the only one it ever quotes; a quote for any other is never sent. The engine splits the
 * sum into rungs under that price (`engine/predict-ladder.ts`). At each look at the market the run
 * says whether a rung is to be bought now; the loop (`live-loop.ts`) buys it as the ticket would — a quote, then the
 * order, on RXN's AGG routes — and hands back what came of it.
 *
 * The guards, each one a reason the run stops and says so (`LiveStop`):
 *
 * - **the time** — at `endsAt` nothing more is bought (`deadline`);
 * - **the market** — once it is not open (closed, resolving, resolved, cancelled) the run stops (`settled`);
 * - **the price** — a look that could not read the market, or read a price older than `LIVE_PRICE_AGE_MS`, stops it
 *   (`price`); the age is judged by the server's clock where the look carries it (`serverNow`), so a device clock that
 *   runs ahead never makes a fresh price look old; an event that states no price for the side stops it too (`noPrice`):
 *   the bot never buys on a price it has not seen;
 * - **the sum** — a hard ceiling: an order out, or one whose result is not known, holds its worst fill — the quote with
 *   the route's whole slip on top (`predictWorst`) — and an order is asked for only as much as what is left can hold at
 *   that worst; so even when every fill takes its whole slip, what is spent never passes the sum. Under a dollar left, it
 *   stops (`budget`). An order whose result is not known counts whole, as spent, until it is (`unknown`, asked after by
 *   its quote's id);
 * - **the highest price** — a quote whose share, fees in, with the route's slip cap is over it is not sent
 *   (`predictLadderGuard`); a fill that came dearer after all stops the run (`overPrice`);
 * - **the pick** — a quote for another outcome than the one picked is never sent, and the run stops (`mismatch`);
 * - **no quote, or nothing sent** — short of balance, the route could not price the rung, or the order was refused before
 *   anything reached a venue (`../not-sent.ts`): nothing is counted spent, the rung waits with a short reason the page
 *   says, and the route is asked again after a pause that grows (`LIVE_RETRY_MS`); a refusal that will not pass by
 *   waiting (the session, the cap, trading closed) stops the run with its reason;
 * - **one order at a time** — while a rung is out, no other is sent; a rung is claimed in this browser's record before its
 *   quote is asked for, and the quote's id kept before its order is sent, so a reload or a crash never sends the same
 *   rung twice (`claimLive`, `recoverLive`); one page at a time moves the run, under the browser's lock (`live-loop.ts`).
 *
 * «Stop» takes every rung not yet bought off; an order already out cannot be called back and is said as such.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { isNotSentReason, type NotSentReason } from '../not-sent.ts';
import { PREDICT_LADDER, predictFill, predictLadderGuard, predictLadderPlan, predictLeft, predictSpend, predictWorst, type PredictGuardProblem, type PredictLadderProblem, type PredictQuote } from '../../../engine/predict-ladder.ts';

export const LIVE_STORE_KEY = 'rxn.predictions.bots.live.v2';
/**
 * RXN's rate on an AGG buy where the deployment states none to the page: the routes' own default (`RXN_AGG_FEE_BIPS`, 50
 * bps, `agg/ticket.ts` — the test holds the two equal). The live quote always says the rate AGG charges.
 */
export const LIVE_FEE_BIPS_DEFAULT = 50;
/** A price read longer ago than this is not the market now: the run stops rather than buy on it. */
export const LIVE_PRICE_AGE_MS = 60_000;
/** A rung out from another page for longer than this is that page's no more: its order is asked after, never sent again. */
export const LIVE_SEND_STALE_MS = 90_000;
/** After a quote over the highest price, the rung is asked for again only this much later: the routes are not asked every look. */
export const LIVE_REQUOTE_MS = 30_000;
/** The least time between the start and the end a run is set for. */
export const LIVE_LEAST_MS = 5 * 60_000;
/** After no quote — short of balance, or the route could not price it — the pause before the route is asked again: it grows. */
export const LIVE_RETRY_MS = [10_000, 20_000, 40_000, 80_000, 160_000, 300_000] as const;
/** An order whose result is unknown is asked after again and again, the pause growing, for a day. */
export const LIVE_CHECK_MS = [30_000, 60_000, 120_000, 300_000, 600_000] as const;
export const LIVE_CHECK_FOR_MS = 24 * 60 * 60_000;
/** A record whose spending passes its sum by more than a fill's slip on it is not one. */
const RECORD_SLACK = 1 + PREDICT_LADDER.slipBps / 10_000;

export type LiveRungState = 'waiting' | 'sending' | 'bought' | 'partly' | 'failed' | 'unknown' | 'off';

/** The side picked: the first of a market's two outcomes, or the second. */
export type LivePick = 'yes' | 'no';

export type LiveRung = Readonly<{
  i: number;
  price: number;
  usd: number;
  state: LiveRungState;
  /** The quote its order is sent on, kept before the order goes. */
  quoteId: string | null;
  /** The page that claimed it, and when. */
  tab: string | null;
  at: number | null;
  /** What its quote was asked for: until its result is known, the rung holds at least this much of the sum. */
  askedUsd: number;
  /** What it takes, fees in, and the shares and price it buys: the quote's until the fill says, then the fill's. */
  spentUsd: number;
  shares: number;
  avg: number | null;
  /** The quote's fees (RXN's, the venue's, gas), counted on top of what the venues fill. */
  feesUsd: number;
  /** An order whose result is unknown: how often it was asked after, and when next. */
  checks: number;
  nextCheck: number | null;
}>;

export type LiveStop = 'person' | 'deadline' | 'settled' | 'price' | 'noPrice' | 'budget' | 'signedOut' | 'unread' | 'refused' | 'switchOff' | 'paper' | 'modeUnknown' | 'overPrice' | 'mismatch';

/**
 * A rung no quote came for, or whose order sent nothing, and why: short of balance, or the route — its own words for the
 * record, and the short reason the page says (`reason`, `../not-sent.ts`); asked again after `until`.
 */
export type LiveHold = Readonly<{ i: number; why: 'short' | 'route'; words: string | null; reason: NotSentReason | null; at: number; until: number; tries: number }>;

export type LiveLimits = Readonly<{ budgetUsd: number; maxPrice: number; endsAt: number }>;

export type LiveRun = Readonly<{
  v: 2;
  id: string;
  /**
   * The event (`agg:<id>`) and its title; the market picked — its name in the event (the title itself for a lone
   * market) — and the side picked: which of the two, and its own name. `outcome` — AGG's id of that side, taken from them.
   */
  event: string;
  title: string;
  market: string;
  pick: LivePick;
  outcome: string;
  side: string;
  limits: LiveLimits;
  /** The deployment's cap on one order and RXN's rate, as they were at the start. */
  maxOrderUsd: number;
  feeBips: number;
  /** The wallet signed in to AGG: the run buys for it alone. */
  wallet: string;
  startedAt: number;
  rungs: readonly LiveRung[];
  lastAsk: number | null;
  lastAt: number;
  /** The last quote not sent, and why: the price moved over the limit, or the route would spend more than is left. */
  refused: Readonly<{ at: number; why: PredictGuardProblem }> | null;
  /** No quote came for the rung due: why, and when the route is asked again. */
  hold: LiveHold | null;
  /** Why it stopped; on a refusal that sent nothing, the route's words for the record and the reason the page says. */
  stopped: Readonly<{ at: number; why: LiveStop; words: string | null; reason: NotSentReason | null }> | null;
}>;

/** What this browser keeps: the run. */
export type LiveRecord = Readonly<{ v: 2; run: LiveRun | null }>;

export const emptyLive = (): LiveRecord => ({ v: 2, run: null });

/**
 * What one look at the market read: its ask for the outcome, its state, and when the price was read — by the server's
 * clock; `serverNow` — the server's clock at the moment of the look, where the answer said it (its `Date`), so the
 * price's age never depends on this device's clock.
 */
export type LiveLook = Readonly<{ kind: 'error' }> | Readonly<{ kind: 'read'; ask: number | null; status: string; readAt: number; serverNow?: number }>;

export type LiveStartProblem = PredictLadderProblem | 'ENDS' | 'NO_EVENT' | 'NO_MARKET' | 'NO_SIDE' | 'BUSY';

/** A market as the start reads it: its name, and its two sides — each its own name and AGG's outcome id. */
export type LiveMarket = Readonly<{ label: string; yes: Readonly<{ label: string; outcome: string }>; no: Readonly<{ label: string; outcome: string }> }>;

export type LiveStartInput = Readonly<{
  id: string;
  event: string;
  title: string;
  /** The market and the side the person picked; null — not picked yet: no run starts on a default. */
  market: LiveMarket | null;
  pick: LivePick | null;
  /** When the event is due; the run's end is never after it. Null where AGG states no time. */
  closesAt: number | null;
  limits: LiveLimits;
  maxOrderUsd: number;
  feeBips: number;
  wallet: string;
  now: number;
}>;

const OUTCOME = /^[A-Za-z0-9:_-]{1,140}$/;
/** A sum as typed, to the cent below: a third place is never a limit. */
export const liveCents = (usd: number): number => (Number.isFinite(usd) ? Math.floor(usd * 100 + 1e-6) / 100 : Number.NaN);

/** The run a start would make, or why it cannot start. */
export function startLive(input: LiveStartInput): Readonly<{ run: LiveRun; problem: null }> | Readonly<{ run: null; problem: LiveStartProblem }> {
  if (!input.event.startsWith('agg:')) return { run: null, problem: 'NO_EVENT' };
  const market = input.market;
  if (!market || !market.label.trim()) return { run: null, problem: 'NO_MARKET' };
  if (input.pick !== 'yes' && input.pick !== 'no') return { run: null, problem: 'NO_SIDE' };
  const side = market[input.pick];
  if (!side || !OUTCOME.test(side.outcome) || !side.label.trim() || market.yes.outcome === market.no.outcome) return { run: null, problem: 'NO_MARKET' };
  const budgetUsd = liveCents(input.limits.budgetUsd);
  const { maxPrice } = input.limits;
  const plan = predictLadderPlan({ budgetUsd, maxPrice, maxOrderUsd: input.maxOrderUsd, feeBips: input.feeBips });
  if (plan.problem) return { run: null, problem: plan.problem };
  const endsAt = input.closesAt !== null ? Math.min(input.limits.endsAt, input.closesAt) : input.limits.endsAt;
  if (!Number.isFinite(endsAt) || endsAt - input.now < LIVE_LEAST_MS) return { run: null, problem: 'ENDS' };
  const rungs: LiveRung[] = plan.rungs.map((r) => ({ i: r.i, price: r.price, usd: r.usd, state: 'waiting', quoteId: null, tab: null, at: null, askedUsd: 0, spentUsd: 0, shares: 0, avg: null, feesUsd: 0, checks: 0, nextCheck: null }));
  return {
    run: { v: 2, id: input.id, event: input.event, title: input.title, market: market.label.trim().slice(0, 300), pick: input.pick, outcome: side.outcome, side: side.label.trim().slice(0, 120), limits: { budgetUsd, maxPrice, endsAt }, maxOrderUsd: input.maxOrderUsd, feeBips: input.feeBips, wallet: input.wallet.toLowerCase(), startedAt: input.now, rungs, lastAsk: null, lastAt: input.now, refused: null, hold: null, stopped: null },
    problem: null,
  };
}

/**
 * What a rung is said to have spent: a rung out, or one whose result is unknown, what its quote was asked for — or what
 * the quote said, if more — counted whole until its result is known; a filled one, what the fill took.
 */
function heldUsd(r: LiveRung): number {
  if (r.state === 'sending' || r.state === 'unknown') return Math.max(r.askedUsd, r.quoteId ? r.spentUsd : 0);
  if (r.state === 'bought' || r.state === 'partly') return r.spentUsd;
  return 0;
}

/** What a rung holds of the sum: one out or unknown, its worst fill — the route may fill past the quote by its slip. */
function holdsUsd(r: LiveRung): number {
  if (r.state === 'sending' || r.state === 'unknown') return predictWorst(heldUsd(r));
  return heldUsd(r);
}

/** What the run has spent or has out at its worst, fees in: never more than the sum. */
export const liveCommitted = (run: Pick<LiveRun, 'rungs'>): number => Math.round(run.rungs.reduce((s, r) => s + holdsUsd(r) * 100, 0)) / 100;

const replace = (run: LiveRun, i: number, rung: Partial<LiveRung>): LiveRun => ({ ...run, rungs: run.rungs.map((r) => (r.i === i ? { ...r, ...rung } : r)) });

/** Stops the run: every rung not yet bought comes off; an order already out stays out — it cannot be called back. */
export function stopLive(run: LiveRun, now: number, why: LiveStop, words: string | null = null, reason: NotSentReason | null = null): LiveRun {
  if (run.stopped) return run;
  return { ...run, rungs: run.rungs.map((r) => (r.state === 'waiting' ? { ...r, state: 'off' } : r)), hold: null, stopped: { at: now, why, words: words ? words.slice(0, 200) : null, reason }, lastAt: now };
}

/**
 * One look at the market: the run stops where a guard says so; else it says the rung to buy now, if the ask has come
 * down to one, with what it may spend — or nothing, and waits.
 */
export function lookLive(run: LiveRun, look: LiveLook, now: number): Readonly<{ run: LiveRun; next: Readonly<{ i: number; spendUsd: number }> | null }> {
  if (run.stopped) return { run, next: null };
  if (now >= run.limits.endsAt) return { run: stopLive(run, now, 'deadline'), next: null };
  /* The price's age by the server's clock where the look says it: a device clock ahead never stops a run on a fresh price. */
  const at = look.kind === 'read' && typeof look.serverNow === 'number' && Number.isFinite(look.serverNow) ? look.serverNow : now;
  if (look.kind === 'error' || !Number.isFinite(look.readAt) || at - look.readAt > LIVE_PRICE_AGE_MS) return { run: stopLive(run, now, 'price'), next: null };
  if (look.status !== 'open') return { run: stopLive(run, now, 'settled'), next: null };
  const ask = typeof look.ask === 'number' && Number.isFinite(look.ask) && look.ask > 0 && look.ask < 1 ? look.ask : null;
  /* The event states no price for the side: nothing to weigh a rung against — the run stops rather than wait on nothing. */
  if (ask === null) return { run: stopLive({ ...run, lastAsk: null, lastAt: now }, now, 'noPrice'), next: null };
  const seen: LiveRun = { ...run, lastAsk: ask, lastAt: now };
  /* One order at a time. */
  if (run.rungs.some((r) => r.state === 'sending')) return { run: seen, next: null };
  const left = predictLeft(run.limits.budgetUsd, liveCommitted(run));
  const waiting = run.rungs.filter((r) => r.state === 'waiting');
  if (waiting.length === 0 || left < PREDICT_LADDER.leastOrderUsd) return { run: stopLive(seen, now, 'budget'), next: null };
  /* No quote came last time — short of balance, or the route could not price it: the pause runs out first. */
  if (run.hold && now < run.hold.until) return { run: seen, next: null };
  /* The last quote was over the highest price: the market is given time before the route is asked again. */
  if (run.refused && (run.refused.why === 'PRICE' || run.refused.why === 'NO_PRICE') && now - run.refused.at < LIVE_REQUOTE_MS) return { run: seen, next: null };
  /* The dearest rung the ask has come down to: prices compared in whole cents and tenths of a cent. */
  const rung = waiting.find((r) => Math.round(ask * 1000) <= Math.round(r.price * 1000));
  if (!rung) return { run: seen, next: null };
  const spendUsd = predictSpend(rung.usd, left, run.maxOrderUsd);
  if (spendUsd === 0) return { run: stopLive(seen, now, 'budget'), next: null };
  return { run: seen, next: { i: rung.i, spendUsd } };
}

/**
 * The rung claimed by this page before its quote is asked for, with what the quote is asked for — or null: it is not
 * waiting, or another rung is out.
 */
export function claimLive(run: LiveRun, i: number, tab: string, now: number, askedUsd: number): LiveRun | null {
  const rung = run.rungs.find((r) => r.i === i);
  if (run.stopped || !rung || rung.state !== 'waiting' || run.rungs.some((r) => r.state === 'sending')) return null;
  if (!(askedUsd >= PREDICT_LADDER.leastOrderUsd) || askedUsd > predictLeft(run.limits.budgetUsd, liveCommitted(run)) + 1e-9) return null;
  return replace(run, i, { state: 'sending', tab, at: now, quoteId: null, askedUsd, spentUsd: 0, shares: 0, avg: null, feesUsd: 0, checks: 0, nextCheck: null });
}

/** A live quote: its id, the outcome it prices, its figures, and the fees it holds past the shares' own cost. */
export type LiveQuote = PredictQuote & Readonly<{ quoteId: string; outcomeId: string; feesUsd: number }>;

/**
 * The quote for a claimed rung: within the guards, its id and figures are kept before the order goes (`send` true);
 * over the highest price the rung waits again; for more than is left or the cap, or for nothing, it is passed over. A
 * quote for another outcome than the one picked is never sent, and the run stops.
 */
export function quotedLive(run: LiveRun, i: number, quote: LiveQuote, now: number): Readonly<{ run: LiveRun; send: boolean }> {
  const rung = run.rungs.find((r) => r.i === i);
  if (!rung || rung.state !== 'sending' || rung.quoteId !== null) return { run, send: false };
  if (quote.outcomeId !== run.outcome) return { run: stopLive(replace(run, i, { state: 'failed', tab: null }), now, 'mismatch'), send: false };
  const others = liveCommitted({ rungs: run.rungs.filter((r) => r.i !== i) });
  const why = predictLadderGuard({ quote, maxPrice: run.limits.maxPrice, leftUsd: predictLeft(run.limits.budgetUsd, others), maxOrderUsd: run.maxOrderUsd });
  if (why === 'PRICE' || why === 'NO_PRICE') return { run: { ...replace(run, i, { state: 'waiting', tab: null, at: null, askedUsd: 0 }), refused: { at: now, why }, hold: null }, send: false };
  if (why !== null) return { run: { ...replace(run, i, { state: 'failed', tab: null, askedUsd: 0 }), refused: { at: now, why }, hold: null }, send: false };
  return { run: { ...replace(run, i, { quoteId: quote.quoteId, spentUsd: Math.round(quote.totalUsd * 100) / 100, shares: quote.shares, avg: quote.price, feesUsd: quote.feesUsd }), refused: null, hold: null }, send: true };
}

/** Stopped between the claim and the order: the rung comes off — its order was never sent. */
export function droppedLive(run: LiveRun, i: number): LiveRun {
  const rung = run.rungs.find((r) => r.i === i);
  return rung && rung.state === 'sending' ? replace(run, i, { state: 'off', tab: null, at: null, quoteId: null, askedUsd: 0, spentUsd: 0, shares: 0, avg: null, feesUsd: 0 }) : run;
}

/** Not sent this time — the switch could not be asked right before the order: the rung waits again, nothing was sent. */
export function releasedLive(run: LiveRun, i: number): LiveRun {
  const rung = run.rungs.find((r) => r.i === i);
  return rung && rung.state === 'sending' ? replace(run, i, { state: 'waiting', tab: null, at: null, quoteId: null, askedUsd: 0, spentUsd: 0, shares: 0, avg: null, feesUsd: 0 }) : run;
}

/** The pause after the `tries`-th answer with no quote in a row: it grows, to five minutes. */
export const liveRetryMs = (tries: number): number => LIVE_RETRY_MS[Math.min(Math.max(1, tries), LIVE_RETRY_MS.length) - 1]!;

/**
 * No quote came for a claimed rung — short of balance, or the route could not price it, in its own words — or the
 * quote's order was refused as gone (expired): nothing was sent, the rung waits again, and the route is asked again only
 * after a pause that grows with each answer like it in a row.
 */
export function unquotedLive(run: LiveRun, i: number, why: LiveHold['why'] = 'route', words: string | null = null, now: number = run.lastAt, reason: NotSentReason | null = null): LiveRun {
  const rung = run.rungs.find((r) => r.i === i);
  if (!rung || rung.state !== 'sending') return run;
  const tries = (run.hold?.i === i ? run.hold.tries : 0) + 1;
  const waiting = replace(run, i, { state: 'waiting', tab: null, at: null, quoteId: null, askedUsd: 0, spentUsd: 0, shares: 0, avg: null, feesUsd: 0 });
  return { ...waiting, hold: { i, why, words: words ? words.slice(0, 200) : null, reason: why === 'short' ? 'balance' : reason, at: now, until: now + liveRetryMs(tries), tries } };
}

export type LiveFill = 'filled' | 'partly' | 'notFilled' | 'refused' | 'unknown';

/** What the venues say they filled: the shares and the sum; null — not said. */
export type LiveFilled = Readonly<{ shares?: number | null; filledUsd?: number | null }>;

/**
 * What came of a rung's order — one out, or one whose result was unknown until now. Filled or partly — what the fill
 * took, from the venues' sum and shares and the quote's fees (`predictFill`); a share dearer than the highest price, fees
 * in, stops the run (`overPrice`). Not filled or refused — nothing taken. Unknown — counted whole, as spent, and asked
 * after again: never bought again on a guess, never said as not bought.
 */
export function orderedLive(run: LiveRun, i: number, fill: LiveFill, filled: LiveFilled | null = null, now: number = run.lastAt): LiveRun {
  const rung = run.rungs.find((r) => r.i === i);
  if (!rung || (rung.state !== 'sending' && rung.state !== 'unknown')) return run;
  if (fill === 'filled' || fill === 'partly') {
    const f = predictFill({ quote: { totalUsd: rung.spentUsd, feesUsd: rung.feesUsd, shares: rung.shares, price: rung.avg }, filledUsd: filled?.filledUsd ?? null, filledShares: filled?.shares ?? null, maxPrice: run.limits.maxPrice });
    const next = replace(run, i, { state: fill === 'filled' ? 'bought' : 'partly', tab: null, spentUsd: f.spentUsd, shares: f.shares, avg: f.avg, nextCheck: null });
    return f.over ? stopLive(next, now, 'overPrice') : next;
  }
  if (fill === 'unknown') return replace(run, i, { state: 'unknown', tab: null, checks: rung.state === 'unknown' ? rung.checks + 1 : 0, nextCheck: now + LIVE_CHECK_MS[Math.min(rung.state === 'unknown' ? rung.checks + 1 : 0, LIVE_CHECK_MS.length - 1)]! });
  return replace(run, i, { state: 'failed', tab: null, askedUsd: 0, spentUsd: 0, shares: 0, avg: null, feesUsd: 0, nextCheck: null });
}

/** The orders whose result is unknown that are due to be asked after now: within a day of their claim. */
export function liveChecksDue(run: LiveRun, now: number): readonly Readonly<{ i: number; quoteId: string }>[] {
  return run.rungs.filter((r) => r.state === 'unknown' && r.quoteId !== null && liveChecking(r, now) && (r.nextCheck ?? 0) <= now).map((r) => ({ i: r.i, quoteId: r.quoteId! }));
}

/** An unknown result still asked after: its order went out less than a day ago. */
export const liveChecking = (r: LiveRung, now: number): boolean => r.state === 'unknown' && r.quoteId !== null && (r.at === null || now - r.at < LIVE_CHECK_FOR_MS);

/**
 * Rungs a page left out — shut mid-order, or reloaded: one with no quote id never had its order sent and waits again;
 * one with an id is asked after (`ask`), never sent again. `mine` — the rungs this page has out now, left alone; `all` —
 * no other page can be moving the run (this one has just taken the browser's lock), so every other rung out is left
 * over; else only one out longer than `LIVE_SEND_STALE_MS`.
 */
export function recoverLive(run: LiveRun, now: number, mine: ReadonlySet<number>, all: boolean): Readonly<{ run: LiveRun; ask: readonly Readonly<{ i: number; quoteId: string }>[] }> {
  let next = run;
  const ask: { i: number; quoteId: string }[] = [];
  for (const r of run.rungs) {
    if (r.state !== 'sending' || mine.has(r.i)) continue;
    if (!all && r.at !== null && now - r.at < LIVE_SEND_STALE_MS) continue;
    if (r.quoteId === null) next = replace(next, r.i, { state: 'waiting', tab: null, at: null, askedUsd: 0 });
    else ask.push({ i: r.i, quoteId: r.quoteId });
  }
  return { run: next, ask };
}

export type LivePhase = 'watching' | 'buying' | 'checking' | 'stopped' | 'done';

export type LiveView = Readonly<{
  phase: LivePhase;
  /** Shares bought (a part-filled rung counts the quote's shares as «up to»). */
  shares: number;
  sharesUpTo: boolean;
  spentUsd: number;
  leftUsd: number;
  avg: number | null;
  /** Rungs still waiting, out, taken off; orders whose result is not known yet (counted in `spentUsd`, whole). */
  waiting: number;
  out: number;
  off: number;
  unknown: number;
  /** If the side wins: what the shares pay, and that less what was spent. */
  ifWinsUsd: number;
}>;

export function liveView(run: LiveRun, now: number = run.lastAt): LiveView {
  const done = run.rungs.filter((r) => r.state === 'bought' || r.state === 'partly');
  const shares = done.reduce((s, r) => s + r.shares, 0);
  const cost = done.reduce((s, r) => s + (r.avg ?? 0) * r.shares, 0);
  const spentUsd = Math.round(run.rungs.reduce((s, r) => s + (r.state === 'bought' || r.state === 'partly' || r.state === 'unknown' ? heldUsd(r) * 100 : 0), 0)) / 100;
  const out = run.rungs.filter((r) => r.state === 'sending').length;
  const waiting = run.rungs.filter((r) => r.state === 'waiting').length;
  const unknown = run.rungs.filter((r) => r.state === 'unknown').length;
  const checking = run.rungs.some((r) => liveChecking(r, now));
  /* Stopped is said as stopped at once, an order still out or not: that order cannot be called back, and the card says so. */
  const phase: LivePhase = run.stopped ? (checking ? 'checking' : out === 0 && run.stopped.why === 'budget' && waiting === 0 && unknown === 0 && !run.rungs.some((r) => r.state === 'off') ? 'done' : 'stopped') : out > 0 ? 'buying' : 'watching';
  return {
    phase,
    shares: Math.round(shares * 100) / 100,
    sharesUpTo: run.rungs.some((r) => r.state === 'partly'),
    spentUsd,
    leftUsd: predictLeft(run.limits.budgetUsd, liveCommitted(run)),
    avg: shares > 0 ? cost / shares : null,
    waiting,
    out,
    off: run.rungs.filter((r) => r.state === 'off').length,
    unknown,
    ifWinsUsd: Math.round((shares - spentUsd) * 100) / 100,
  };
}

/* ------------------------------------------------------------------ this browser's record */

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const STATES: ReadonlySet<string> = new Set(['waiting', 'sending', 'bought', 'partly', 'failed', 'unknown', 'off']);
const STOPS: ReadonlySet<string> = new Set(['person', 'deadline', 'settled', 'price', 'noPrice', 'budget', 'signedOut', 'unread', 'refused', 'switchOff', 'paper', 'modeUnknown', 'overPrice', 'mismatch']);
const GUARDS: ReadonlySet<string> = new Set(['NO_PRICE', 'PRICE', 'BUDGET', 'CAP', 'EMPTY']);
const ID = /^[A-Za-z0-9:_-]{1,140}$/;
const text = (v: unknown, most = 300): v is string => typeof v === 'string' && v.length <= most;

function rungOf(raw: unknown, at: number): LiveRung | null {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
  if (!r || r.i !== at || !finite(r.price) || r.price <= 0 || r.price >= 1 || !finite(r.usd) || r.usd <= 0 || !STATES.has(String(r.state))) return null;
  if (![r.askedUsd, r.spentUsd, r.shares, r.feesUsd, r.checks].every((v) => finite(v) && v >= 0)) return null;
  const quoteId = typeof r.quoteId === 'string' && ID.test(r.quoteId) ? r.quoteId : null;
  return { i: at, price: r.price, usd: r.usd, state: r.state as LiveRungState, quoteId, tab: text(r.tab, 64) ? r.tab : null, at: finite(r.at) ? r.at : null, askedUsd: r.askedUsd as number, spentUsd: r.spentUsd as number, shares: r.shares as number, avg: finite(r.avg) && r.avg > 0 && r.avg < 1 ? r.avg : null, feesUsd: r.feesUsd as number, checks: r.checks as number, nextCheck: finite(r.nextCheck) ? r.nextCheck : null };
}

function holdOf(raw: unknown, rungs: number): LiveHold | null {
  const h = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
  if (!h || !finite(h.i) || h.i < 0 || h.i >= rungs || (h.why !== 'short' && h.why !== 'route') || !finite(h.at) || !finite(h.until) || !finite(h.tries) || h.tries < 1) return null;
  return { i: h.i, why: h.why, words: text(h.words, 200) ? h.words : null, reason: isNotSentReason(h.reason) ? h.reason : null, at: h.at, until: h.until, tries: h.tries };
}

function runOf(raw: unknown): LiveRun | null {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
  if (!r || r.v !== 2 || !text(r.id, 64) || !text(r.event, 140) || !String(r.event).startsWith('agg:') || !text(r.title) || !text(r.market) || !String(r.market).trim() || (r.pick !== 'yes' && r.pick !== 'no') || !text(r.outcome, 140) || !ID.test(String(r.outcome)) || !text(r.side, 120) || !text(r.wallet, 42)) return null;
  const l = r.limits && typeof r.limits === 'object' ? (r.limits as Record<string, unknown>) : null;
  if (!l || !finite(l.budgetUsd) || !finite(l.maxPrice) || !finite(l.endsAt)) return null;
  if (![r.maxOrderUsd, r.feeBips, r.startedAt, r.lastAt].every((v) => finite(v) && v >= 0)) return null;
  if (!Array.isArray(r.rungs) || r.rungs.length === 0 || r.rungs.length > PREDICT_LADDER.maxRungs) return null;
  const rungs = r.rungs.map((x, i) => rungOf(x, i));
  if (rungs.some((x) => x === null)) return null;
  const s = r.stopped && typeof r.stopped === 'object' ? (r.stopped as Record<string, unknown>) : null;
  const stopped = s && finite(s.at) && STOPS.has(String(s.why)) ? { at: s.at, why: s.why as LiveStop, words: text(s.words, 200) ? s.words : null, reason: isNotSentReason(s.reason) ? s.reason : null } : null;
  const f = r.refused && typeof r.refused === 'object' ? (r.refused as Record<string, unknown>) : null;
  const refused = f && finite(f.at) && GUARDS.has(String(f.why)) ? { at: f.at, why: f.why as PredictGuardProblem } : null;
  const run: LiveRun = {
    v: 2,
    id: r.id as string,
    event: r.event as string,
    title: r.title as string,
    market: r.market as string,
    pick: r.pick as LivePick,
    outcome: r.outcome as string,
    side: r.side as string,
    limits: { budgetUsd: l.budgetUsd, maxPrice: l.maxPrice, endsAt: l.endsAt },
    maxOrderUsd: r.maxOrderUsd as number,
    feeBips: r.feeBips as number,
    wallet: r.wallet as string,
    startedAt: r.startedAt as number,
    rungs: rungs as LiveRung[],
    lastAsk: finite(r.lastAsk) ? r.lastAsk : null,
    lastAt: r.lastAt as number,
    refused,
    hold: holdOf(r.hold, rungs.length),
    stopped,
  };
  /* A record whose rungs say more than its sum is not one: it is dropped, never trusted. */
  const plan = predictLadderPlan({ budgetUsd: run.limits.budgetUsd, maxPrice: run.limits.maxPrice, maxOrderUsd: run.maxOrderUsd, feeBips: run.feeBips });
  if (plan.problem || plan.rungs.length !== run.rungs.length || plan.rungs.some((p, i) => p.price !== run.rungs[i]!.price || p.usd !== run.rungs[i]!.usd)) return null;
  /* What a fill took may pass what was asked by its slip at most; past that, the record was not written by a run. */
  if (liveCommitted(run) > run.limits.budgetUsd * RECORD_SLACK + 0.01) return null;
  return run;
}

/** What this browser kept, read back defensively: a damaged or foreign record is dropped. */
export function readLive(raw: string | null): LiveRecord {
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    const p = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
    if (!p || p.v !== 2) return emptyLive();
    return { v: 2, run: runOf(p.run) };
  } catch {
    return emptyLive();
  }
}
