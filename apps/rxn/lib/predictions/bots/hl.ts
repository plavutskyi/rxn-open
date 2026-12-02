/**
 * The ladder bot live on Hyperliquid (`RXN_PREDICT_BOTS_HL`): the record of a run and every step it takes, pure.
 * The ladder is Demo's (`engine/bots/ladder.ts`), counted at RXN's fee as the ticket quotes it
 * (`engine/predict-ladder-hl.ts`); here each of its orders becomes a real one — an ordinary post-only limit buy on the
 * outcome, sent through the event ticket's own tool (the trading tools' `placeOutcome`: RXN's key «RXN», its engine, its
 * checks), paid from the account's spot USDC. Nothing is moved between balances.
 *
 * What a run keeps, so a page opened again — or a tab that takes over, or a page after the site's server came back —
 * never places an order twice:
 *
 * - **Every order is written down before it goes**, under an id of the run's own: «rxnlad» · the run's key · six random
 *   bytes · `00` (`hlOperation`). Hyperliquid answers for an order by that id, so the run asks for what it does not see
 *   resting rather than send it again.
 * - **An order whose answer was not heard is `unknown`**, and so is one left `sending` by a page that is gone
 *   (`recoverHl`): it counts against the budget whole, and nothing new is placed until it is known (`seenHl`) — resting,
 *   filled, taken off, or never placed (Hyperliquid has not heard of it a while after its action's expiry).
 * - **What filled is Hyperliquid's word**: the shares of each order filled, at its own price (post-only: a maker's fill).
 * - **An order the run did not take off that left the book ends the run** (`outside`): «Panic», a cancel by hand, the
 *   venue — the rest comes off and what was bought stays.
 *
 * Its limits, each one said before the start: the budget — what it bought and what rests, fees in, never more; the step —
 * each order about that much, at least Hyperliquid's 10 USDC, in whole shares; Stop — every order off at once; a minute
 * before the market ends — every order off, nothing new; what was bought held to the result.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { HL_LADDER, hlLadderParams, hlLadderProblem, hlLeft, hlRestingUsd, hlSpent, hlSummary, type HlLadderParams, type HlLadderProblem, type HlSummary, type LadderFill, type LadderResting, type LadderSide } from '../../../engine/predict-ladder-hl.ts';
import { isAggEvent } from '../agg-event.ts';
import type { PredictionEvent } from '../hip4.ts';

export const HL_STORE_KEY = 'rxn.predictions.bots.hl.v1';
/** «rxnlad» in hex: the ladder bot's orders on Hyperliquid. No other tag of RXN's starts with it, and it starts with none. */
export const HL_TAG = '72786e6c6164';
/** An order written down this long ago and not in the read of open orders is asked for by its id. */
export const HL_UNSEEN_MS = 8_000;
/** Hyperliquid has not heard of an order this long after it went: its action expired a minute after it was signed — never placed. */
export const HL_NEVER_MS = 120_000;
/** A cancel not seen through after this long is asked again. */
export const HL_CANCEL_AGAIN_MS = 15_000;
/** How long a run waits after the venue would not take an order for the balance, before it tries again. */
export const HL_HOLD_MS = 60_000;
/** Done orders kept on the run's list (the rest are counted): a long run stays a short record. */
export const HL_KEEP_DONE = 300;

export type HlOrderState = 'sending' | 'resting' | 'cancelling' | 'unknown' | 'filled' | 'cancelled' | 'void';

export type HlOrder = Readonly<{
  /** The order's id, written down before it went. */
  cloid: string;
  side: LadderSide;
  price: number;
  /** Shares asked, whole. */
  shares: number;
  /** Shares Hyperliquid says filled. */
  filled: number;
  oid: number | null;
  state: HlOrderState;
  /** When it went. */
  at: number;
  /** Asked off by the run: its plan, its Stop, the market's last minute. A cancel by anyone else ends the run. */
  off: boolean;
  /** When it was last asked off. */
  offAt: number | null;
}>;

export type HlStopWhy = 'person' | 'closing' | 'closed' | 'switchOff' | 'outside' | 'budget' | 'refused';

export type HlSideRef = Readonly<{ coin: string; label: string }>;

export type HlRun = Readonly<{
  v: 1;
  id: string;
  /** Three bytes: every order id of the run starts with the tag and this key. */
  key: string;
  /** The account, lower case, and the network it trades on. */
  owner: string;
  network: 'mainnet' | 'testnet';
  event: string;
  title: string;
  outcome: number;
  yes: HlSideRef;
  no: HlSideRef;
  feeScale: number | null;
  quote: string;
  closesAt: number;
  startedAt: number;
  budgetUsd: number;
  stepUsd: number;
  /** RXN's fee on the bot's buy as a share of the shares' cost — the ticket's own for a post-only limit buy, at the start. */
  rate: number;
  orders: readonly HlOrder[];
  /** Orders sent and taken off in all, the ones no longer on the list too. */
  placed: number;
  cancelled: number;
  stopped: Readonly<{ at: number; why: HlStopWhy; detail: string | null }> | null;
  /** No new order until then: the venue would not take one for the balance, or turned the run away. */
  hold: Readonly<{ until: number; why: 'balance' | 'venue'; detail: string | null }> | null;
  /** The last look placed nothing: one side at 99¢ and over, no price, or the budget. */
  wait: 'ONE_SIDED' | 'NO_PRICE' | 'BUDGET' | null;
  lastAt: number;
}>;

export type HlRecord = Readonly<{ v: 1; run: HlRun | null }>;

export const emptyHl = (): HlRecord => ({ v: 1, run: null });

const LIVE: ReadonlySet<HlOrderState> = new Set(['sending', 'resting', 'cancelling', 'unknown']);
export const isLiveOrder = (o: HlOrder): boolean => LIVE.has(o.state);

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
const RANDOM = (n: number) => globalThis.crypto.getRandomValues(new Uint8Array(n));

/** A new run key: three random bytes. */
export const hlKey = (random: (n: number) => Uint8Array = RANDOM): string => hex(random(3));

/** A new order id of the run: «rxnlad», its key, six random bytes, `00` — the engine's operation id, its one leg. */
export function hlOperation(key: string, random: (n: number) => Uint8Array = RANDOM): `0x${string}` {
  if (!/^[0-9a-f]{6}$/.test(key)) throw new Error('A run key is three bytes.');
  return `0x${HL_TAG}${key}${hex(random(6))}00`;
}

/** An order of this run by its id. */
export function isHlCloid(run: Pick<HlRun, 'key'>, cloid: string | null | undefined): boolean {
  return typeof cloid === 'string' && /^0x[0-9a-f]{32}$/.test(cloid.toLowerCase()) && cloid.toLowerCase().startsWith(`0x${HL_TAG}${run.key}`);
}

/** The engine's ladder for a run. */
export const hlParams = (run: Pick<HlRun, 'yes' | 'no' | 'feeScale' | 'budgetUsd' | 'stepUsd' | 'rate'>): HlLadderParams =>
  hlLadderParams({ market: { yes: run.yes.coin, no: run.no.coin, feeScale: run.feeScale }, budgetUsd: run.budgetUsd, stepUsd: run.stepUsd, rate: run.rate });

/** The markets a live run is offered on: Hyperliquid's own, one outcome each, with time left past the last minute — the soonest first. */
export function hlMarkets(events: readonly PredictionEvent[], now: number): readonly PredictionEvent[] {
  return events
    .filter((e) => !isAggEvent(e) && e.markets.length === 1 && e.closesAt !== null && e.closesAt - now > HL_LADDER.stopBeforeMs + HL_LADDER.leadMs)
    .sort((a, b) => a.closesAt! - b.closesAt! || a.id.localeCompare(b.id));
}

export type HlMarketFit = 'best' | 'ok' | 'thin';

export type RankedHlMarket = Readonly<{
  event: PredictionEvent;
  score: number;
  fit: HlMarketFit;
  yesMid: number | null;
  spread: number | null;
}>;

/**
 * Ranks eligible Hyperliquid markets for the Ladder Bot by live tradability so the board ALWAYS opens on an active,
 * balanced, liquid market (never a dead 99¢ or unquoted contract):
 * - Balanced mid (12¢–88¢) with real two-sided book & 24h volume scores highest (`best`).
 * - Markets with one side >= 96¢ or <= 4¢ or no mid/volume sink to the bottom (`thin`).
 */
export function rankHlMarkets(
  events: readonly PredictionEvent[],
  tops: Readonly<Record<string, Readonly<{ bid: number | null; ask: number | null }>>>,
  now: number,
): readonly RankedHlMarket[] {
  const eligible = hlMarkets(events, now);
  return eligible
    .map((event): RankedHlMarket => {
      const m = event.markets[0]!;
      const top = tops[m.yes.coin];
      const bid = top?.bid ?? null;
      const ask = top?.ask ?? null;
      const spread = bid !== null && ask !== null && ask >= bid ? ask - bid : null;
      const liveMid = bid !== null && ask !== null && spread !== null && spread <= 0.15 ? (bid + ask) / 2 : null;
      const yesMid = liveMid ?? m.mid;
      const vol = event.volume ?? m.volume ?? 0;
      const leftMs = (event.closesAt ?? now) - now;

      let score = 0;
      const balanced = yesMid !== null && yesMid >= 0.12 && yesMid <= 0.88;
      const extreme = yesMid === null || yesMid <= 0.04 || yesMid >= 0.96;
      if (balanced) score += 1000;
      else if (!extreme) score += 350;
      else score -= 900;

      if (vol > 0) score += 400 + Math.min(350, Math.log10(1 + vol) * 65);
      if (spread !== null) {
        if (spread <= 0.02) score += 260;
        else if (spread <= 0.05) score += 150;
        else if (spread > 0.12) score -= 350;
      }
      if (leftMs >= 30 * 60_000 && leftMs <= 24 * 3_600_000) score += 160;
      else if (leftMs <= 72 * 3_600_000) score += 70;
      if (event.subject.price !== null) score += 90;

      const fit: HlMarketFit = balanced && (vol >= 500 || (spread !== null && spread <= 0.04)) ? 'best' : !extreme && (vol > 0 || yesMid !== null) ? 'ok' : 'thin';
      return { event, score, fit, yesMid, spread };
    })
    .sort((a, b) => b.score - a.score || (b.event.volume ?? 0) - (a.event.volume ?? 0) || a.event.closesAt! - b.event.closesAt!);
}

/* ------------------------------------------------------------------ the start */

export type HlStartProblem = HlLadderProblem | 'NO_MARKET' | 'BALANCE' | 'BUSY';

export type HlStartInput = Readonly<{
  id: string;
  key: string;
  owner: string;
  network: 'mainnet' | 'testnet';
  event: PredictionEvent;
  budgetUsd: number;
  stepUsd: number;
  rate: number;
  /** The spot USDC free to spend now, as read just before the start. */
  spotFreeUsd: number | null;
  now: number;
}>;

/** A new run, or why not: one run at a time; a market with time left; the budget a ladder's; the spot balance holding all of it. */
export function startHl(record: HlRecord, input: HlStartInput): Readonly<{ run: HlRun; problem: null }> | Readonly<{ run: null; problem: HlStartProblem }> {
  if (record.run) return { run: null, problem: 'BUSY' };
  const market = input.event.markets[0];
  if (!market || hlMarkets([input.event], input.now).length === 0) return { run: null, problem: 'NO_MARKET' };
  const seed = { yes: { coin: market.yes.coin, label: market.yes.label }, no: { coin: market.no.coin, label: market.no.label }, feeScale: market.feeScale, budgetUsd: Math.round(input.budgetUsd * 100) / 100, stepUsd: input.stepUsd, rate: input.rate };
  const problem = hlLadderProblem(hlParams(seed));
  if (problem) return { run: null, problem };
  if (!finite(input.spotFreeUsd) || input.spotFreeUsd + 1e-9 < seed.budgetUsd) return { run: null, problem: 'BALANCE' };
  return {
    problem: null,
    run: {
      v: 1,
      id: input.id,
      key: input.key,
      owner: input.owner.toLowerCase(),
      network: input.network,
      event: input.event.id,
      title: input.event.title,
      outcome: market.outcome,
      ...seed,
      quote: market.quote,
      closesAt: input.event.closesAt!,
      startedAt: input.now,
      orders: [],
      placed: 0,
      cancelled: 0,
      stopped: null,
      hold: null,
      wait: null,
      lastAt: input.now,
    },
  };
}

/* ------------------------------------------------------------------ what the engine sees */

/** What may still fill of an order: what rests of it; all it asked while its fate is not known. */
const openShares = (o: HlOrder) => Math.max(0, o.shares - o.filled);

/** The run's orders that may still fill, as the engine weighs them, and what filled. */
export function hlBook(run: HlRun): Readonly<{ resting: readonly LadderResting[]; fills: readonly LadderFill[] }> {
  const resting: LadderResting[] = [];
  const fills: LadderFill[] = [];
  for (const o of run.orders) {
    if (isLiveOrder(o) && openShares(o) > 0) resting.push({ id: o.cloid, side: o.side, price: o.price, shares: openShares(o) });
    if (o.filled > 0) fills.push({ side: o.side, price: o.price, shares: o.filled });
  }
  return { resting, fills };
}

/** Whether anything of the run may still be on Hyperliquid's book or on its way there. */
export const hlLive = (run: HlRun | null): boolean => !!run && run.orders.some(isLiveOrder);

/** Whether an order of the run is of a fate not known: nothing new is placed until it is. */
export const hlUnknown = (run: HlRun): boolean => run.orders.some((o) => o.state === 'unknown' || o.state === 'sending');

/* ------------------------------------------------------------------ the steps */

/** Kept short: every live order and every one that bought, the newest done ones up to `HL_KEEP_DONE`; the rest only counted. */
function trim(orders: readonly HlOrder[]): readonly HlOrder[] {
  const done = orders.filter((o) => !isLiveOrder(o) && o.filled > 0);
  if (done.length <= HL_KEEP_DONE && orders.every((o) => isLiveOrder(o) || o.filled > 0)) return orders;
  const keepDone = new Set(done.slice(-HL_KEEP_DONE));
  return orders.filter((o) => isLiveOrder(o) || keepDone.has(o));
}

const patch = (run: HlRun, cloid: string, change: (o: HlOrder) => HlOrder): HlRun => ({ ...run, orders: run.orders.map((o) => (o.cloid === cloid ? change(o) : o)) });

/** Left by a page that is gone: an order still «sending» may or may not have gone — its fate is asked for, never sent again. */
export function recoverHl(run: HlRun): HlRun {
  return run.orders.some((o) => o.state === 'sending') ? { ...run, orders: run.orders.map((o) => (o.state === 'sending' ? { ...o, state: 'unknown' as const } : o)) } : run;
}

/** An order written down before it goes. */
export function claimHl(run: HlRun, order: Readonly<{ cloid: string; side: LadderSide; price: number; shares: number }>, now: number): HlRun {
  return { ...run, orders: [...run.orders, { cloid: order.cloid.toLowerCase(), side: order.side, price: order.price, shares: order.shares, filled: 0, oid: null, state: 'sending', at: now, off: false, offAt: null }], placed: run.placed + 1, lastAt: now };
}

/**
 * What came of an order sent: resting, filled now (a post-only buy does not take — kept for a venue that says so),
 * never placed (refused before signing, or refused by Hyperliquid — nothing spent), or not known (asked for later).
 * `hold` — never placed, and no order goes for a while: the balance, or the venue turned the run away for a moment.
 */
export type HlPlaceAnswer =
  | Readonly<{ kind: 'resting'; oid: number }>
  | Readonly<{ kind: 'filled'; oid: number; shares: number }>
  | Readonly<{ kind: 'void'; detail: string | null }>
  | Readonly<{ kind: 'hold'; why: 'balance' | 'venue'; detail: string | null }>
  | Readonly<{ kind: 'stop'; detail: string | null }>
  | Readonly<{ kind: 'unknown' }>;

/** A place's answer into the run. */
export function answeredHl(run: HlRun, cloid: string, answer: HlPlaceAnswer, now: number): HlRun {
  const id = cloid.toLowerCase();
  const known = run.orders.find((o) => o.cloid === id);
  if (!known) return run;
  switch (answer.kind) {
    case 'resting':
      return patch(run, id, (o) => ({ ...o, state: o.off ? 'cancelling' : 'resting', oid: answer.oid }));
    case 'filled':
      return patch(run, id, (o) => ({ ...o, oid: answer.oid, filled: Math.min(o.shares, Math.max(0, Math.floor(answer.shares + 1e-9))), state: answer.shares + 1e-9 >= o.shares ? 'filled' : o.off ? 'cancelling' : 'resting' }));
    case 'void': {
      const next = patch(run, id, (o) => ({ ...o, state: 'void' }));
      return { ...next, orders: trim(next.orders), placed: Math.max(0, run.placed - 1) };
    }
    case 'hold': {
      const next = patch(run, id, (o) => ({ ...o, state: 'void' }));
      return { ...next, orders: trim(next.orders), placed: Math.max(0, run.placed - 1), hold: { until: now + HL_HOLD_MS, why: answer.why, detail: answer.detail } };
    }
    case 'stop': {
      const next = patch(run, id, (o) => ({ ...o, state: 'void' }));
      return stopHl({ ...next, orders: trim(next.orders), placed: Math.max(0, run.placed - 1) }, now, 'refused', answer.detail);
    }
    default:
      return patch(run, id, (o) => ({ ...o, state: 'unknown' }));
  }
}

/** An order on the book as Hyperliquid's list of open orders says it. */
export type HlOpen = Readonly<{ cloid: string | null; oid: number; size: number; originalSize: number }>;
/** Hyperliquid's word on an order asked for by its id. */
export type HlStatus = Readonly<{ oid: number; status: string; size: number; originalSize: number }>;

/** Hyperliquid's words for an order taken off the book, by anyone or anything. */
const CANCELLED = /cancel/i;

/**
 * The orders as Hyperliquid has them now: `open` — the account's resting outcome orders, read this look; `statuses` —
 * its word on each order of the run asked for by id (null: never heard of; absent: not asked or not read). Returns the
 * run and the orders that left the book without the run asking — each one a reason to stop.
 */
export function seenHl(run: HlRun, open: readonly HlOpen[], statuses: ReadonlyMap<string, HlStatus | null>, now: number): Readonly<{ run: HlRun; outside: readonly HlStatus[] }> {
  const byCloid = new Map<string, HlOpen>();
  for (const o of open) if (o.cloid && isHlCloid(run, o.cloid)) byCloid.set(o.cloid.toLowerCase(), o);
  const outside: HlStatus[] = [];
  let cancelled = 0;
  const orders = run.orders.map((o): HlOrder => {
    if (!isLiveOrder(o) || o.state === 'sending') return o;
    const resting = byCloid.get(o.cloid);
    if (resting) {
      const filled = Math.min(o.shares, Math.max(o.filled, Math.round(resting.originalSize - resting.size)));
      return { ...o, oid: resting.oid, filled, state: o.off ? 'cancelling' : 'resting' };
    }
    if (!statuses.has(o.cloid)) return o;
    const word = statuses.get(o.cloid);
    if (word === null) return now - o.at >= HL_NEVER_MS ? { ...o, state: 'void' } : { ...o, state: 'unknown' };
    if (!word) return o;
    const filledNow = Math.min(o.shares, Math.max(o.filled, word.status === 'filled' ? o.shares : Math.round(word.originalSize - word.size)));
    if (word.status === 'open') return { ...o, oid: word.oid, filled: filledNow, state: o.off ? 'cancelling' : 'resting' };
    if (word.status === 'filled') return { ...o, oid: word.oid, filled: o.shares, state: 'filled' };
    if (word.status === 'rejected') return { ...o, oid: word.oid, state: 'void' };
    if (CANCELLED.test(word.status)) {
      cancelled += 1;
      if (!o.off) outside.push(word);
      return { ...o, oid: word.oid, filled: filledNow, state: 'cancelled' };
    }
    /* A word this run does not know: not counted done — asked again next look. */
    return o;
  });
  const placedVoid = orders.filter((o, i) => o.state === 'void' && run.orders[i]!.state !== 'void').length;
  return { run: { ...run, orders: trim(orders), cancelled: run.cancelled + cancelled, placed: Math.max(0, run.placed - placedVoid), lastAt: now }, outside };
}

/** The orders the run asks off, each marked before the cancel goes: a cancel seen later is its own, not someone else's. */
export function offHl(run: HlRun, cloids: readonly string[], now: number): HlRun {
  const off = new Set(cloids.map((c) => c.toLowerCase()));
  return { ...run, orders: run.orders.map((o) => (off.has(o.cloid) && isLiveOrder(o) ? { ...o, off: true, offAt: now, state: o.state === 'resting' ? 'cancelling' : o.state } : o)) };
}

/** The orders to take off now: every one on the book that the run wants off and has not asked off lately — by Hyperliquid's id. */
export function hlToCancel(run: HlRun, wanted: ReadonlySet<string> | 'all', now: number): readonly HlOrder[] {
  return run.orders.filter((o) => o.oid !== null && (o.state === 'resting' || o.state === 'cancelling') && (wanted === 'all' || wanted.has(o.cloid)) && (o.offAt === null || now - o.offAt >= HL_CANCEL_AGAIN_MS || !o.off));
}

/** Stopped: why and when — the first reason stands. Every order comes off at the next look; what was bought stays. */
export function stopHl(run: HlRun, now: number, why: HlStopWhy, detail: string | null = null): HlRun {
  return run.stopped ? run : { ...run, stopped: { at: now, why, detail: detail ? detail.slice(0, 200) : null }, hold: null };
}

/* ------------------------------------------------------------------ as the screen says it */

export type HlPhase = 'quoting' | 'waiting' | 'oneSided' | 'held' | 'closing' | 'stopping' | 'stopped' | 'ended';

export type HlRow = Readonly<{ cloid: string; side: LadderSide; price: number; shares: number; filled: number; usd: number; state: 'resting' | 'bought' | 'part' | 'off' | 'sending' | 'checking' }>;

export type HlView = Readonly<{
  phase: HlPhase;
  restingCount: number;
  restingUsd: number;
  spentUsd: number;
  leftUsd: number;
  shares: Readonly<{ yes: number; no: number }>;
  summary: HlSummary;
  /** Every order on the run's list, the dearest first: what rests, what bought, what came off after buying part. */
  rows: readonly HlRow[];
  /** Orders that bought and orders on the book now. */
  boughtCount: number;
}>;

/** A run as the screen says it: the engine's figures from Hyperliquid's word on each order. */
export function hlView(run: HlRun, now: number): HlView {
  const { resting, fills } = hlBook(run);
  const restingUsd = hlRestingUsd(resting, run.rate);
  const spentUsd = hlSpent(fills, run.rate);
  const live = hlLive(run);
  const phase: HlPhase = run.stopped
    ? live
      ? 'stopping'
      : now >= run.closesAt || run.stopped.why === 'closing' || run.stopped.why === 'closed'
        ? 'ended'
        : 'stopped'
    : run.closesAt - now <= HL_LADDER.stopBeforeMs
      ? 'closing'
      : run.hold && now < run.hold.until
        ? 'held'
        : run.wait === 'ONE_SIDED'
          ? 'oneSided'
          : resting.length > 0
            ? 'quoting'
            : 'waiting';
  const summary = hlSummary(fills, run.feeScale, run.rate, null);
  const rows = run.orders
    .filter((o) => o.state !== 'void' && (isLiveOrder(o) || o.filled > 0))
    .map((o): HlRow => {
      const state: HlRow['state'] = o.state === 'sending' ? 'sending' : o.state === 'unknown' ? 'checking' : o.state === 'filled' ? 'bought' : !isLiveOrder(o) ? (o.filled > 0 ? 'part' : 'off') : o.filled > 0 ? 'part' : 'resting';
      return { cloid: o.cloid, side: o.side, price: o.price, shares: o.shares, filled: o.filled, usd: Math.round(o.price * (o.filled > 0 && !isLiveOrder(o) ? o.filled : o.shares) * (1 + run.rate) * 100) / 100, state };
    })
    .sort((a, b) => (a.side === b.side ? b.price - a.price : a.side === 'yes' ? -1 : 1));
  return {
    phase,
    restingCount: run.orders.filter((o) => isLiveOrder(o)).length,
    restingUsd,
    spentUsd,
    leftUsd: hlLeft(hlParams(run), { spentUsd, restingUsd }),
    shares: summary.shares,
    summary,
    rows,
    boughtCount: run.orders.filter((o) => o.filled > 0).length,
  };
}

/* ------------------------------------------------------------------ this browser's record */

const SIDE = (v: unknown): v is HlSideRef => !!v && typeof v === 'object' && /^#\d{1,15}$/.test(String((v as HlSideRef).coin)) && typeof (v as HlSideRef).label === 'string';
const STATES: ReadonlySet<string> = new Set(['sending', 'resting', 'cancelling', 'unknown', 'filled', 'cancelled', 'void']);
const WHY: ReadonlySet<string> = new Set(['person', 'closing', 'closed', 'switchOff', 'outside', 'budget', 'refused']);

function orderOf(raw: unknown): HlOrder | null {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
  if (!o || typeof o.cloid !== 'string' || !/^0x[0-9a-f]{32}$/.test(o.cloid) || (o.side !== 'yes' && o.side !== 'no')) return null;
  if (!finite(o.price) || !(o.price > 0 && o.price < 1) || !Number.isSafeInteger(o.shares) || (o.shares as number) <= 0 || !finite(o.filled) || o.filled < 0 || !finite(o.at)) return null;
  if (typeof o.state !== 'string' || !STATES.has(o.state)) return null;
  return { cloid: o.cloid, side: o.side, price: o.price, shares: o.shares as number, filled: Math.min(o.shares as number, o.filled), oid: Number.isSafeInteger(o.oid) ? (o.oid as number) : null, state: o.state as HlOrderState, at: o.at, off: o.off === true, offAt: finite(o.offAt) ? o.offAt : null };
}

function runOf(raw: unknown): HlRun | null {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
  if (!r || r.v !== 1 || typeof r.id !== 'string' || typeof r.key !== 'string' || !/^[0-9a-f]{6}$/.test(r.key)) return null;
  if (typeof r.owner !== 'string' || !/^0x[0-9a-f]{40}$/.test(r.owner) || (r.network !== 'mainnet' && r.network !== 'testnet')) return null;
  if (typeof r.event !== 'string' || typeof r.title !== 'string' || !Number.isSafeInteger(r.outcome) || !SIDE(r.yes) || !SIDE(r.no) || typeof r.quote !== 'string') return null;
  if (![r.closesAt, r.startedAt, r.budgetUsd, r.stepUsd, r.rate, r.placed, r.cancelled, r.lastAt].every((v) => finite(v) && v >= 0)) return null;
  if (!Array.isArray(r.orders)) return null;
  const orders = r.orders.map(orderOf);
  if (orders.some((o) => o === null)) return null;
  const s = r.stopped && typeof r.stopped === 'object' ? (r.stopped as Record<string, unknown>) : null;
  const stopped = s && finite(s.at) && typeof s.why === 'string' && WHY.has(s.why) ? { at: s.at, why: s.why as HlStopWhy, detail: typeof s.detail === 'string' ? s.detail.slice(0, 200) : null } : null;
  const h = r.hold && typeof r.hold === 'object' ? (r.hold as Record<string, unknown>) : null;
  const hold = h && finite(h.until) && (h.why === 'balance' || h.why === 'venue') ? { until: h.until, why: h.why as 'balance' | 'venue', detail: typeof h.detail === 'string' ? h.detail.slice(0, 200) : null } : null;
  const run: HlRun = {
    v: 1,
    id: r.id,
    key: r.key,
    owner: r.owner,
    network: r.network,
    event: r.event,
    title: r.title,
    outcome: r.outcome as number,
    yes: { coin: r.yes.coin, label: r.yes.label },
    no: { coin: r.no.coin, label: r.no.label },
    feeScale: finite(r.feeScale) ? r.feeScale : null,
    quote: r.quote,
    closesAt: r.closesAt as number,
    startedAt: r.startedAt as number,
    budgetUsd: r.budgetUsd as number,
    stepUsd: r.stepUsd as number,
    rate: r.rate as number,
    orders: orders as HlOrder[],
    placed: r.placed as number,
    cancelled: r.cancelled as number,
    stopped,
    hold,
    wait: r.wait === 'ONE_SIDED' || r.wait === 'NO_PRICE' || r.wait === 'BUDGET' ? r.wait : null,
    lastAt: r.lastAt as number,
  };
  /* A record whose orders carry another run's ids, or whose ladder could not run, is not one. */
  if (!run.orders.every((o) => isHlCloid(run, o.cloid))) return null;
  return hlLadderProblem(hlParams(run)) === null ? run : null;
}

/** What this browser kept, read back defensively: a damaged record is dropped, never trusted. */
export function readHl(raw: string | null): HlRecord {
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    const p = parsed && typeof parsed === 'object' && (parsed as { v?: unknown }).v === 1 ? (parsed as Record<string, unknown>) : null;
    return p ? { v: 1, run: runOf(p.run) } : emptyHl();
  } catch {
    return emptyHl();
  }
}

/* ------------------------------------------------------------------ the trading tools' answers, read */

/** A leg of an action as the engine says it. */
type Leg = Readonly<{ kind: string; oid?: number; size?: number; detail?: string }>;
/** The trading tools' answer to a place, as far as a run reads it. */
export type PlaceOutcomeLike = Readonly<{ state: string; problems: readonly string[]; legs: readonly Leg[]; detail: string | null }>;

/** Refusals before signing that waiting mends: the balance short, the day's limit, a book that moved under a post-only order. */
const HOLD_BALANCE = new Set(['NOT_ENOUGH']);
const VOID_AGAIN = new Set(['POST_ONLY_CROSSES', 'NO_PRICE', 'DEPTH', 'BELOW_MINIMUM']);

/**
 * The trading tools' answer to one order into what a run does with it. Taken (resting or filled); refused before signing
 * — the balance short holds the run a minute, a book that moved is placed again at the next look, anything else (no key,
 * trading closed, the day's limit, RXN's fee not approved) stops the run: waiting would not mend it; refused by Hyperliquid
 * — a post-only that would take is placed again next look, the balance short holds the run; not known — asked for by id.
 */
export function placeAnswerOf(outcome: PlaceOutcomeLike): HlPlaceAnswer {
  const leg = outcome.legs[0];
  if (leg?.kind === 'resting' && Number.isSafeInteger(leg.oid)) return { kind: 'resting', oid: leg.oid! };
  if (leg?.kind === 'filled' && Number.isSafeInteger(leg.oid)) return { kind: 'filled', oid: leg.oid!, shares: finite(leg.size) ? leg.size : 0 };
  if (outcome.state === 'refused') {
    const code = outcome.problems[0] ?? null;
    if (code && HOLD_BALANCE.has(code)) return { kind: 'hold', why: 'balance', detail: code };
    if (code && VOID_AGAIN.has(code)) return { kind: 'void', detail: code };
    return { kind: 'stop', detail: code ?? outcome.detail };
  }
  const words = leg?.kind === 'error' ? (leg.detail ?? '') : (outcome.detail ?? '');
  if (outcome.state === 'expired') return { kind: 'void', detail: 'EXPIRED' };
  if (outcome.state === 'rejected' || leg?.kind === 'error') {
    if (/insufficient|balance|margin/i.test(words)) return { kind: 'hold', why: 'balance', detail: words.slice(0, 200) || null };
    if (/post only|would have immediately matched|tick|price/i.test(words)) return { kind: 'void', detail: words.slice(0, 200) || null };
    if (/too many|rate limit|429/i.test(words)) return { kind: 'hold', why: 'venue', detail: words.slice(0, 200) || null };
    return { kind: 'stop', detail: words.slice(0, 200) || null };
  }
  return { kind: 'unknown' };
}
