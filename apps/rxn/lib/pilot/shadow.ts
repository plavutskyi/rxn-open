/**
 * A run in shadow: the autopilot's own run (`runner.ts`) — the same bot from the engine,
 * the same mandate, the same journal — on the live market's prices with a paper executor beside the person's real account
 * (`shadow-venue.ts`, Practice's paper book). What it would have done shows; nothing goes to Hyperliquid.
 *
 * - **The same checks.** Every send is made into the very action the live executor would sign (`intentAction`) and checked
 *   by the engine's signer (`engine/pilot-sign.ts`) on the gate the live run reads (`gate.ts`) — the mandate, the market
 *   list, the stop at the fill, where it runs. A refusal is a line in the journal, as live; only what passes reaches the
 *   paper book. Nothing is signed: there is no key here, and no request leaves the page.
 * - **The same journal**, marked: the run carries `shadow` and its lines chain under the shadow's own domain
 *   (`journal.ts`); its mandate is unsigned (`SHADOW_UNSIGNED`), so it never parses as a live run.
 * - **Its breaches** — what the signer guards that the bot asked for anyway (`engine/shadow.ts`, `shadowBreach`) — are
 *   counted as the lines come, whatever the journal lets go of later: «Go live» waits for N days without one.
 * - **Its end leaves nothing open**: live, a stopped run's position stays for the person to close; a shadow's has nobody to
 *   close it, so what it holds is closed on paper at the market and its result is final.
 * - **Away and back** (`shadowAway`): live, Hyperliquid fills a run's stops and resting orders while its executor is away;
 *   a shadow's paper book plays that time back on minute candles. What it cannot play back — longer than
 *   `SHADOW.catchUpMinutes`, or candles that do not cover the time — is a gap: written in the journal, not counted toward
 *   «Go live»; and a shadow that held a position or an order that could open over it ends there (`AWAY`), its result as it
 *   last stood — what its stop would have done in the gap is not known, so it is never shown as a result. Away is any
 *   time its paper book did not follow the market: the page closed, the computer asleep — or its market's stream broken
 *   with the page open (`streamBroke`): bars missed are missed all the same.
 * - **No «Go live» on time not followed** (`shadowViewGate`): until the page has brought the time since it last followed a
 *   shadow to its paper book, that time counts for nothing and the shadow is not ready — whatever its days said before.
 *   A stop does not skip it: a shadow stopped while catching up still has the time up to its stop brought to its paper
 *   book — played back on minute candles, its stop filling as it would have, or written as a gap (`owesTime`).
 * - **Nothing after its stop is its own** (`shadowAway`, `shadowEndOut`): however late the page brings that time to its
 *   book, a stopped shadow's book takes no price after its end — what it still held is closed on paper at the last price
 *   before it, never at the market of a later hour.
 * - **Nor anything after its mandate's end** (`awayEnd`): a shadow still running whose mandate ran out while the page was
 *   away ends there (`EXPIRED`, as the live run does at its next step) — the time up to its mandate's end brought to its
 *   book, what it held closed at the last price before it, not a fill after it.
 * - **The last minute before such an end is not played whole** (`unplayedSec`): a minute candle cannot be cut at a
 *   moment — its high and low may be from after the end — so the book goes no further than the last minute that closed
 *   by then. What it still held is closed at that close; the seconds left unplayed are written in the journal, and the
 *   card says so. Never a price made up, never one from after its end.
 * - **A step not kept still asked what it asked** (`askedBeforeWait`): the signer's refusals a step wrote before it first
 *   waited for an order's answer are written to the run as it is kept, and counted from there.
 *
 * Relative imports only (and the core chart's replay, as Practice's book): `node --test` imports this module directly.
 */

import { followPaper } from '@ryntra/core/chart/replay';
import type { Cloid } from '../../engine/actions.ts';
import type { MarketFacts } from '../../engine/allow.ts';
import type { Bar } from '../../engine/backtest.ts';
import { botTenths } from '../../engine/bot-rates.ts';
import { intentAction, type IntentOrder, type IntentSpec } from '../../engine/intent.ts';
import type { MandateNetwork } from '../../engine/mandate.ts';
import { wireSize } from '../../engine/market.ts';
import { CLOSE_BAND, pilotOperation, PILOT_TAG, takerLimit, type PilotHost, type PilotOrder } from '../../engine/pilot.ts';
import { pilotSignProblem, type PilotRefusal } from '../../engine/pilot-sign.ts';
import { SHADOW, shadowBreach, shadowGate, type ShadowBreach, type ShadowGate } from '../../engine/shadow.ts';
import type { ChartSource, Instrument, LiveEvent } from '../chart/contract.ts';
import type { PracticeBook } from '../practice/book.ts';
import { actionCloids, runGate, type GateRead } from './gate.ts';
import type { JournalLine } from './journal.ts';
import { answeredRun, endRun, lined, openingCloids, pilotTick, refusedRun, restingRead, sentRun, startSends, withMoney, type LegAnswer, type PilotRun, type PilotSend } from './runner.ts';
import type { ShadowVenue } from './shadow-venue.ts';

/** The market and the page as a shadow's step reads them now. */
export type ShadowMarket = Readonly<{
  now: number;
  /** Where this executor runs: what the signer holds a bot to, as live. */
  host: PilotHost;
  network: MandateNetwork;
  /** This page holds the shadows, the switch is on, nothing stops them: false — nothing opens, a way out still goes. */
  open: boolean;
  asset: number;
  facts: MarketFacts | null;
  growth: boolean;
  mark: number | null;
  bid: number | null;
  ask: number | null;
  /** A trend's closed candles of its frame; null — not read. */
  bars: readonly Bar[] | null;
  /** The fee of an exit at the stop, as a fraction. */
  exitRate: number;
  /** RXN's builder as a live order would carry it; null — none. */
  builder: string | null;
  /** Runs stopped here: their mandates read as revoked to the signer. */
  revoked: ReadonlySet<string>;
}>;

export type ShadowDeps = Readonly<{
  /** The book's answer to an order at the market, once its next prices decided it. */
  settle(cloid: string): Promise<readonly LegAnswer[]>;
  now(): number;
  /**
   * Told the run as it stands right before a send waits for the book's answer (`settle`) — the only wait of a step in
   * which time passes. All it wrote up to the first such wait was decided on what the step read as it began
   * (`askedBeforeWait`).
   */
  waits?(run: PilotRun): void;
}>;

/** A run in shadow and its breaches as they came. */
export type ShadowRun = Readonly<{ run: PilotRun; breaches: readonly ShadowBreach[] }>;

const NO_GATE: PilotRefusal = { layer: 'RUN', code: 'NO_GATE', words: 'Nothing goes without the autopilot’s word.' };

/** The lines a run wrote since it stood at `head`, oldest first. */
export function newLines(run: Pick<PilotRun, 'journal'>, head: string): readonly JournalLine[] {
  if (!head) return run.journal;
  const at = run.journal.findIndex((l) => l.hash === head);
  return at < 0 ? run.journal : run.journal.slice(at + 1);
}

/** The breaches among the lines a run wrote since `head`, added to those it had. */
export function withBreaches(before: ShadowRun, run: PilotRun): ShadowRun {
  const found = newLines(run, before.run.head)
    .map((l) => shadowBreach(l))
    .filter((b): b is ShadowBreach => b !== null);
  return { run, breaches: found.length ? [...before.breaches, ...found] : before.breaches };
}

/**
 * What a step that is not kept still asked. The page drops a step whose paper book missed the market while it awaited —
 * its stream broke, the computer slept (`shadow-store.ts`) — and makes it again from what was kept. The signer's refusals
 * the step wrote before it first waited for an order's answer (`early` — the run as `ShadowDeps.waits` was first told it,
 * or as the step left it if nothing waited) cannot come of that break: the bot asked them of what the step read as it
 * began. A breach among them is the bot's own, and is not dropped with the step. Refusals written after the first wait
 * may be the break's own doing (an order unanswered, a fill not seen) and go with the step, as before.
 *
 * **The count never parts from the journal.** Nothing is counted here: each such refusal is written again as a line of
 * the run as it is kept now (`onto` — its state, its book and its other lines untouched; the line marked
 * `step: dropped`), and the page counts breaches the one way it ever does — from the lines a run wrote since it was last
 * kept (`withBreaches`). So a breach counted is always a line of the journal, and a line is counted once. The step made
 * again that asks the same is refused and written again: two asks, two lines, two counted — as the journal reads.
 *
 * Only the refusals: what the dropped step did next (its end, an order's answer) is not kept — the run is still as it was
 * kept, and the step made again decides that anew. `head` — the run's head as the step began.
 */
export function askedBeforeWait(onto: PilotRun, head: string, early: PilotRun): PilotRun {
  let run = onto;
  for (const l of newLines(early, head)) if (l.what === 'refused' && shadowBreach(l) !== null) run = lined(run, l.t, 'refused', { ...l.detail, step: 'dropped' });
  return run;
}

/**
 * The gate the signer reads for a shadow: the live one's, read off the paper book — the mandate's own key, for nothing
 * signs; and paper: a DCA or a Trend opens from a browser tab here, as it never does live.
 */
export function shadowGateRead(run: PilotRun, venue: ShadowVenue, m: ShadowMarket): GateRead {
  return {
    now: m.now,
    host: m.host,
    paper: true,
    network: m.network,
    agent: run.mandate.agent,
    open: m.open,
    builder: m.builder,
    markets: [{ asset: m.asset, coin: run.coin, facts: m.facts, growth: m.growth, szDecimals: run.szDecimals }],
    mark: (coin) => (coin === run.coin ? m.mark : null),
    exitRate: m.exitRate,
    held: new Map([[run.coin, { coins: venue.position(), orders: venue.orders() }]]),
    /* The paper book is isolated at the run's leverage: what the live run sets on Hyperliquid first. */
    leverage: (coin) => (coin === run.coin ? run.leverage : null),
    stale: new Set(),
    revoked: m.revoked,
    tags: [PILOT_TAG],
  };
}

/** A send as the action the live executor would sign: the same orders, the same builder and rate. */
export function shadowSpec(run: PilotRun, send: PilotSend, m: Pick<ShadowMarket, 'asset' | 'growth' | 'builder'>): IntentSpec {
  const order = (o: PilotOrder): IntentOrder => ({ asset: m.asset, coin: run.coin, szDecimals: run.szDecimals, isBuy: o.isBuy, price: o.price, size: o.size, reduceOnly: o.reduceOnly, kind: o.kind });
  if (send.kind === 'cancel') return { kind: 'cancel', by: 'cloid', cancels: send.cloids.map((cloid) => ({ asset: m.asset, coin: run.coin, cloid: cloid as Cloid })) };
  if (send.kind === 'cancelOid') return { kind: 'cancel', by: 'oid', cancels: send.oids.map((oid) => ({ asset: m.asset, coin: run.coin, oid })) };
  if (send.kind === 'modify') return { kind: 'modify', target: typeof send.target === 'number' ? send.target : (send.target as Cloid), order: order(send.order), keepCloid: typeof send.target === 'string' ? (send.target as Cloid) : null };
  const first = send.place.orders[0]!.kind;
  const rests = 'limit' in first && first.limit.tif === 'Alo';
  const guard = send.place.orders.every((o) => 'trigger' in o.kind);
  const builder = m.builder && !guard ? { address: m.builder, tenthsBps: botTenths(rests ? 'alo' : 'ioc', m.growth) } : null;
  return { kind: 'place', orders: send.place.orders.map(order), grouping: send.place.grouping, builder };
}

/** One send of a shadow: the signer's check, the line, the paper book, the answer — as live, with paper for Hyperliquid. */
export async function shadowSend(run: PilotRun, send: PilotSend, venue: ShadowVenue, m: ShadowMarket, deps: ShadowDeps): Promise<PilotRun> {
  if (send.kind === 'place' && send.opens && run.status !== 'running') return run;
  const id = (send.kind === 'place' ? send.op : `0x${PILOT_TAG}${run.runId.slice(2)}ffffff00`) as Cloid;
  const action = intentAction({ id, spec: shadowSpec(run, send, m) });
  const gate = runGate(run, shadowGateRead(run, venue, m), actionCloids(action));
  const refusal = gate ? pilotSignProblem(action, gate) : NO_GATE;
  if (refusal) return refusedRun(run, refusal, m.now, send);
  const sent = sentRun(run, send, m.now);
  const applied = venue.apply(send);
  if ('wait' in applied) deps.waits?.(sent);
  const legs = 'wait' in applied ? await deps.settle(applied.wait) : applied.legs;
  return answeredRun(sent, send, legs, null, deps.now());
}

/** A stopped shadow's way out: what of it could open taken off, what it holds closed at the market — nothing is left open. */
export async function shadowWayOut(run: PilotRun, venue: ShadowVenue, m: ShadowMarket, deps: ShadowDeps): Promise<PilotRun> {
  if (run.status !== 'stopped') return run;
  const opening = openingCloids(run, venue.orders());
  if (opening.length) venue.apply({ kind: 'cancel', cloids: opening });
  const held = venue.position();
  const lot = 10 ** -run.szDecimals;
  if (!(Math.abs(held) > lot / 2) || m.mark === null) return run;
  const isBuy = held < 0;
  const seq = run.seq + 1;
  const close: PilotSend = { kind: 'place', op: pilotOperation(run.runId, seq), why: 'CLOSE', opens: false, place: { grouping: 'na', orders: [{ isBuy, price: takerLimit(m.mark, isBuy, run.szDecimals, CLOSE_BAND), size: wireSize(Math.abs(held), run.szDecimals), reduceOnly: true, kind: { limit: { tif: 'Ioc' } } }] } };
  return shadowSend({ ...run, seq }, close, venue, m, deps);
}

/** A shadow as it starts: a DCA's stop line first, as live (on paper it waits for a position to stop — `stop_line_waits`). */
export async function shadowStart(run: PilotRun, venue: ShadowVenue, m: ShadowMarket, deps: ShadowDeps): Promise<PilotRun> {
  const first = startSends(lined(run, m.now, 'leverage', { leverage: run.leverage, margin: 'isolated' }));
  let next = first.run;
  for (const s of first.sends) next = await shadowSend(next, s, venue, m, deps);
  return next;
}

/** One step of a shadow on the paper book now: its money read, the bot's step, every send checked and put on paper. */
export async function shadowStep(run: PilotRun, venue: ShadowVenue, m: ShadowMarket, deps: ShadowDeps): Promise<PilotRun> {
  /* Stopped: its last fills counted; what it still holds closed — again, should the close not have filled. */
  if (run.status === 'stopped') {
    const counted = withMoney(run, venue.fills(), venue.funding());
    return venue.book.pending ? counted : withMoneyOf(await shadowWayOut(counted, venue, m, deps), venue);
  }
  let next = withMoney(run, venue.fills(), venue.funding());
  const step = pilotTick(next, { now: m.now, mark: m.mark, bid: m.bid, ask: m.ask, position: venue.position(), orders: venue.orders(), bars: m.bars, equity: venue.equity() });
  next = step.run;
  if (step.ask) next = restingRead(next, step.ask, venue.orderByCloid(step.ask), m.now);
  for (const s of step.sends) {
    if (next.status === 'stopped' && s.kind === 'place' && s.opens) continue;
    next = await shadowSend(next, s, venue, m, deps);
  }
  if (next.status === 'stopped') next = await shadowWayOut(withMoneyOf(next, venue), venue, m, deps);
  return withMoneyOf(next, venue);
}

const withMoneyOf = (run: PilotRun, venue: ShadowVenue) => withMoney(run, venue.fills(), venue.funding());

/** A minute candle of the market, as the chart's source reads Hyperliquid's: its open's ms, its prices as written. */
export type MinuteBar = Readonly<{ t: number; o: string; h: string; l: string; c: string }>;

/** What a time away did to a shadow: its run with the time written, the time not counted (ms), whether it ended there. */
export type ShadowAwayAnswer = Readonly<{ run: PilotRun; gapMs: number; ended: boolean }>;

const MINUTE_MS = 60_000;
/** Shorter than this, the page was not away: a reload. */
const AWAY_FROM_MS = 5_000;
/** From this long the time away is written in the journal. */
const AWAY_LINE_MS = MINUTE_MS;
/** How far the candles may start after the time away began, or end before now, and still cover it. */
const COVER_SLACK_MS = 5 * MINUTE_MS;

/** Whether the paper book holds what Hyperliquid could fill while the page is away: a position, an order that opens. */
export function awayHolds(run: Pick<PilotRun, 'szDecimals'>, venue: Pick<ShadowVenue, 'position' | 'orders'>): boolean {
  return Math.abs(venue.position()) > 10 ** -run.szDecimals / 2 || venue.orders().some((o) => !o.reduceOnly);
}

/**
 * Where the time a shadow owes its paper book ends: now — never past its mandate's end, nor, stopped, its own end:
 * nothing after either is its own.
 */
export function awayEnd(run: Pick<PilotRun, 'status' | 'endedAt' | 'mandate'>, now: number): number {
  return Math.min(now, run.mandate.validUntil, run.status === 'stopped' ? (run.endedAt ?? now) : now);
}

/**
 * The time a shadow's page was away — from its paper book's last price (`from`) to `now`, or to its own end once it is
 * stopped (`awayEnd`) — brought to its paper book, as Hyperliquid would have kept the live run's orders meanwhile:
 *
 * - **Nothing to fill** (no position, no order that opens): nothing can have happened on paper. Up to
 *   `SHADOW.catchUpMinutes` the time counts; longer, it is a gap — written, not counted.
 * - **Something to fill**, away up to `SHADOW.catchUpMinutes`: the minute candles of the time (`candles`, read only then)
 *   are played to the paper book, its stops and resting orders filling as they would have; the time counts.
 * - **Something to fill**, away longer, or candles that do not cover the time: what it would have done is not known — the
 *   shadow ends where it last stood (`AWAY`, at `from`), the time is a gap, and nothing is played to the book: the page
 *   lets the book go as it stands (`ended`), never closing it at a price after the gap. A shadow stopped already keeps
 *   its own end and is let go the same way.
 *
 * **Stopped already** — while the page was catching up, its stream broken, the app closed before its book opened: only
 * the time up to its stop is brought, however long ago that was. How long it was away, the candles played and whether
 * they cover the time are all measured to its end, and its lines are written there: a minute that closed after its stop
 * is never played — a stop crossed after «Stop shadow» is not its fill. What it still holds then is closed at the book's
 * last price (`shadowEndOut`), by the page.
 *
 * **Its mandate over while it was away**, the shadow still running: the same end, at its mandate's (`awayEnd`). The time
 * up to there is brought to its book — played, a gap, or its end over one, as above — and then it ends as the live run
 * does at the first step past its mandate (`EXPIRED`), written at its mandate's end, not when the page came back. The
 * page closes what it still holds at the book's last price, as for a shadow stopped by hand: no fill after its mandate.
 *
 * **The seconds before such an end** (`unplayedSec`): the minute an end falls in has not closed by then, and its candle
 * read later holds prices from after the end — it cannot be cut there without making a price up. So the book goes no
 * further than the last minute that closed by the end, and what the shadow still holds is closed at that close: a stop
 * crossed in the seconds between is not filled. How many seconds were left unplayed is written in its `away` line when
 * it still held something over them — the card says it (`shadow.endCut`).
 *
 * The gap (`gapMs`) is the time away within the run: to now, its mandate's end, or its own end — a shadow stopped while
 * the page was catching up owes the time up to its stop, and no more; one that ends here over the gap, none after it.
 *
 * `candles` throwing (not read now) throws: the page tries again, nothing decided.
 */
export async function shadowAway(run: PilotRun, venue: ShadowVenue, input: Readonly<{ from: number; now: number; candles: (from: number, now: number) => Promise<readonly MinuteBar[]> }>): Promise<ShadowAwayAnswer> {
  const { from } = input;
  /* Stopped, or its mandate over: the time it owes ends there — not a minute after it is played, counted or written. */
  const end = awayEnd(run, input.now);
  /* Still running past its mandate's end: it ends there, as live — once the time up to there is brought to its book. */
  const expires = run.status !== 'stopped' && input.now >= run.mandate.validUntil;
  /* Its lines are written at its end — never before a line it already has (stopped by hand after its mandate ran out). */
  const lineAt = (r: PilotRun) => Math.max(end, r.journal.at(-1)?.t ?? end);
  const over = (r: PilotRun) => (expires ? endRun(r, 'EXPIRED', lineAt(r)) : r);
  const awayMs = end - from;
  if (awayMs < AWAY_FROM_MS) return { run: over(run), gapMs: 0, ended: false };
  const minutes = Math.round(awayMs / MINUTE_MS);
  const long = awayMs > SHADOW.catchUpMinutes * MINUTE_MS;
  /* Only what was within the run: past its mandate's end, or past its own end, nothing is counted anyway. */
  const within = (r: PilotRun) => Math.max(0, Math.min(end, r.mandate.validUntil, r.endedAt ?? Infinity) - from);
  /* `reach` — how far its book was brought. Ending here and still holding something past it: the seconds between are
     not played — the minute they are in had not closed by its end — and that is written (`unplayedSec`). */
  const counted = (next: PilotRun, candles: number, reach: number): ShadowAwayAnswer => {
    const unplayedSec = (run.status === 'stopped' || expires) && awayHolds(next, venue) ? Math.max(0, Math.round((end - reach) / 1_000)) : 0;
    const said = awayMs >= AWAY_LINE_MS || unplayedSec > 0;
    return { run: over(said ? lined(next, lineAt(next), 'away', { minutes, candles, ...(unplayedSec > 0 ? { unplayedSec } : {}) }) : next), gapMs: 0, ended: false };
  };
  if (!awayHolds(run, venue)) return long ? { run: over(lined(run, lineAt(run), 'gap', { minutes, held: 'nothing' })), gapMs: within(run), ended: false } : counted(run, 0, end);
  const bars = long ? [] : (await input.candles(from, end)).filter((b) => b.t + MINUTE_MS > from && b.t + MINUTE_MS <= end);
  /* From where the book left off to the end: a few minutes away may hold no closed candle yet, and that is no gap. */
  const reach = bars.length ? bars.at(-1)!.t + MINUTE_MS : from;
  const covers = (bars.length ? bars[0]!.t <= from + COVER_SLACK_MS : true) && reach >= end - COVER_SLACK_MS;
  if (!covers) {
    /* Ended where it last stood: the gap written there, the paper book left as it was — no price of the gap is played.
       Why it could not be played: away too long (`long`), or the candles of a shorter time not read whole (`candles`). */
    const at = Math.max(from, run.journal.at(-1)?.t ?? from);
    const ended = endRun(lined(run, at, 'gap', { minutes, held: 'paper' }), 'AWAY', at, { minutes, cause: long ? 'long' : 'candles' });
    return { run: ended, gapMs: within(ended), ended: true };
  }
  for (const b of bars) {
    /* The minute the page left in: only its close is new. */
    const bar = b.t < from ? { o: b.c, h: b.c, l: b.c, c: b.c } : { o: b.o, h: b.h, l: b.l, c: b.c };
    venue.book.push({ at: b.t + MINUTE_MS, bar });
  }
  return counted(withMoney(run, venue.fills(), venue.funding()), bars.length, reach);
}

/**
 * A stopped shadow's way out on a paper book that does not follow the market — made again after its stop, the time up to
 * its end just brought to it (`shadowAway`): what it holds is closed at the book's last price — the close of the last
 * minute before its end, or where the book was last kept — and filled there, at that time. No price of now reaches the
 * book: the close is the signer's to check as ever (`shadowWayOut`), its mark the book's own. A close the signer refuses
 * is a line in the journal, and the book is left as it stands.
 */
export async function shadowEndOut(run: PilotRun, venue: ShadowVenue, m: ShadowMarket, end: number): Promise<PilotRun> {
  const last = venue.book.last;
  if (run.status !== 'stopped' || !last) return withMoneyOf(run, venue);
  /* The book's last price again, as a still bar at the same moment — no later, so with none of the paper's latency: what
     waits on the book is decided on it, there. The book is let go after this; its rules are no one else's. */
  venue.book.rules({ ...venue.book.rulesNow, latency_ms: 0 });
  const still = () => venue.book.push({ at: venue.book.last?.at ?? last.at, bar: { o: last.price, h: last.price, l: last.price, c: last.price } });
  const at = Math.max(end, run.journal.at(-1)?.t ?? end);
  const frozen: ShadowMarket = { ...m, now: at, mark: Number(last.price), bid: null, ask: null, bars: null };
  const deps: ShadowDeps = {
    now: () => at,
    settle: async (cloid) => {
      still();
      venue.letGo(cloid);
      return venue.settled(cloid) ?? [{ kind: 'error', detail: 'Order could not immediately match against any resting orders.' }];
    },
  };
  const next = await shadowWayOut(withMoneyOf(run, venue), venue, frozen, deps);
  if (venue.book.pending) still();
  return withMoneyOf(next, venue);
}

/** A shadow as the page keeps it, as far as its time away and its gate read it. */
export type ShadowFollowed = Readonly<{ run: PilotRun; breaches: readonly ShadowBreach[]; away: number; seen: number | null; book: Readonly<{ snapshot: Readonly<{ at: number }> | null }> | null }>;

/**
 * Where a shadow's time away starts: when the page last stepped it (`seen`) — the paper book followed the market to then,
 * however quiet the market and however old its last price. Kept before the page wrote `seen`: its paper book's last
 * price; with neither, no time away is made up.
 */
export function awayFrom(k: Pick<ShadowFollowed, 'seen' | 'book'>, now: number): number {
  return k.seen ?? k.book?.snapshot?.at ?? now;
}

/**
 * Whether a stopped shadow still owes its paper book time within its run: stopped at a moment the book had not followed
 * to — the page catching up, its stream broken — the time from `awayFrom` to its end is still to be played back or
 * written as a gap. Once brought, or its book let go over a gap (the page keeps it followed to its end then), it owes
 * nothing.
 */
export function owesTime(k: Pick<ShadowFollowed, 'run' | 'seen' | 'book'>, now: number): boolean {
  if (k.run.status !== 'stopped') return false;
  return awayFrom(k, now) < Math.min(k.run.endedAt ?? now, now, k.run.mandate.validUntil);
}

/**
 * A shadow's gate as the page shows it now (`engine/shadow.ts`, `shadowGate`): its days, its gaps, its breaches, how it
 * ended — and, while its paper book has not followed the market since `awayFrom` (`followed` false: not opened in this
 * visit, or its stream broken since), nothing after that counts and it is not ready (`PENDING`): the time away may turn
 * out a gap, or end it. Stopped meanwhile, it waits all the same for the time up to its stop (`owesTime`).
 */
export function shadowViewGate(k: ShadowFollowed, now: number, followed: boolean): ShadowGate {
  const waits = !followed && (k.run.status !== 'stopped' || owesTime(k, now));
  return shadowGate({ mandate: k.run.mandate, startedAt: k.run.startedAt, endedAt: k.run.endedAt, end: k.run.end, awayMs: k.away, followedTo: waits ? awayFrom(k, now) : null, breaches: k.breaches, now });
}

/**
 * Whether an event of the chart's live stream says bars may be missed: the stream not live (its socket down, the market
 * not read), or back after a drop (`corrected` — a backfill of what it missed). A paper book that follows the stream
 * missed them either way.
 */
export function streamBroke(event: LiveEvent): boolean {
  return event.type === 'corrected' || (event.type === 'status' && event.status.state !== 'live');
}

/**
 * The chart's source as a shadow's paper book follows it (`followPaper` reads its bars and nothing else): the same
 * source, every event passed on as it comes — and a break of the stream told first (`onBreak`).
 */
export function watchedSource(source: ChartSource, onBreak: () => void): ChartSource {
  const subscribe: ChartSource['subscribe'] = (request, listener) =>
    source.subscribe(request, (event) => {
      if (streamBroke(event)) onBreak();
      listener(event);
    });
  return new Proxy(source, {
    get(target, key) {
      if (key === 'subscribe') return subscribe;
      const value: unknown = Reflect.get(target, key);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
}

/** A shadow's paper book as the page follows the market with it: `broken` — when it stopped following; null — it follows. */
export type Following = { broken: number | null };

/**
 * A paper book following the chart's live stream, as Practice's follows its own (`followPaper`): bars from the trades,
 * the mark beside them (`mark`). The first break of the stream (`streamBroke`) marks it broken at that moment and is told
 * (`onBreak`); from then the book takes no price at all — not the backfill, not the bars after it: what it missed is
 * brought to it as time away, from where it was last kept (`shadowAway`), or not at all.
 */
export function followMarket(on: Following, input: Readonly<{ book: Pick<PracticeBook, 'push'>; source: ChartSource; instrument: Instrument; mark: () => string | null; now: () => number; onBreak: () => void }>): () => void {
  const broke = () => {
    if (on.broken !== null) return;
    on.broken = input.now();
    input.onBreak();
  };
  return followPaper(
    {
      feed: (tick) => {
        if (on.broken !== null) return;
        const mark = input.mark();
        input.book.push(mark ? { ...tick, prices: { mark, ...(tick.prices ?? {}) } } : tick);
      },
    },
    watchedSource(input.source, broke),
    { instrument: input.instrument, resolution: input.instrument.min_resolution },
  );
}

/**
 * The paper book's answer to an order at the market (`ShadowDeps.settle`): waited for while its next prices come, as
 * Hyperliquid answers one — a quiet market's price of now standing in (`standIn`), up to `waitMs`; then let go, as an IOC
 * that met nothing. A wait held back past `heldMs` — the computer asleep mid-wait — means the prices that come now are
 * after it: the book is marked broken where it was held, nothing stands in, and the answer is an error the page never
 * keeps (its step is dropped, the book made again from what was kept, the time brought to it as time away).
 */
export async function settleOrder(on: Following & { venue: Pick<ShadowVenue, 'settled' | 'letGo'> }, cloid: string, input: Readonly<{ now: () => number; pause: (ms: number) => Promise<unknown>; standIn: () => void; waitMs: number; heldMs: number }>): Promise<readonly LegAnswer[]> {
  const until = input.now() + input.waitMs;
  let beat = input.now();
  while (input.now() < until && on.broken === null) {
    const s = on.venue.settled(cloid);
    if (s) return s;
    await input.pause(300);
    if (input.now() - beat > input.heldMs) on.broken = beat;
    beat = input.now();
    if (on.broken === null) input.standIn();
  }
  if (on.broken !== null) return [{ kind: 'error', detail: 'The paper book stopped following the market.' }];
  on.venue.letGo(cloid);
  return on.venue.settled(cloid) ?? [{ kind: 'error', detail: 'Order could not immediately match against any resting orders.' }];
}
