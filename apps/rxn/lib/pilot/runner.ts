/**
 * A run of the autopilot: one bot — DCA or Trend — on one market of the person's account, under the
 * mandate they signed, driven by the one executor on their computer. Pure: Hyperliquid's word comes in as a view, the
 * orders to send go out as `sends`; the page (`store.ts`) reads, checks each send with the engine's signer before it goes
 * (`engine/pilot-sign.ts`), sends, and hands the answers back here. The bot's own steps are the engine's — the same as in
 * Practice and in the test on history (`engine/bots/`).
 *
 * - **Every order has its id before it goes** (`written`): the run's tag, its id, a sequence (`engine/pilot.ts`); its
 *   stop goes with it (`normalTpsl`), so the stop rests on Hyperliquid the moment an entry fills.
 * - **The market is the bot's own**: an order of the person's on it that could open, or a position grown
 *   past what the run bought, stops the run (`OUTSIDE`); an order of the run it did not write — another executor
 *   (`ELSEWHERE`); its resting order cancelled by someone else — «Stop all» on another device, or a hand (`ELSEWHERE`).
 * - **A refusal of the signer** is a line in the journal with the check that refused, and what the run wrote of the
 *   order as on its way is let go (`unsentRun`); then: a day's loss pauses the run to the next UTC day, the loss limit or
 *   a mandate out of time ends it (`MANDATE`), a market off the list for now skips the order, a stop the signer would not
 *   move or cancel stays where it stands, and anything a bot should never have asked (a kind of action, no stop) ends it
 *   (`REFUSED`).
 * - **On hold or paused** a run opens nothing; its stop line, its exits and its stop's trail go as ever.
 * - **Its stop on Hyperliquid** is found by its cloid — or, Hyperliquid not keeping a stop leg's cloid, by the price the
 *   run set — and moved or taken off by Hyperliquid's id then (`runStopsOf`).
 * - **When it stops** its orders that could open are cancelled; what it holds stays, with its stops on Hyperliquid —
 *   closing it is the person's (or «Stop all»'s second step). Once it ends flat, its stops are taken off: they would
 *   sell a position the person opens there by hand (`stopsLeft`).
 * - **Its money is read to the end** (`endedMoney`): an ended run's fills and funding are read until its market holds
 *   nothing — the close of «Stop all and close» fills after the run's end — and then it is settled: its result is what it
 *   realised, and nothing traded on its market later is its own.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { dcaFill, dcaStart, dcaStep, type DcaParams, type DcaState } from '../../engine/bots/dca.ts';
import { TREND_SLIPPAGE, trendEntered, trendExited, trendSize, trendStart, trendStep, type TrendParams, type TrendState } from '../../engine/bots/trend.ts';
import type { Bar } from '../../engine/backtest.ts';
import { legCloid } from '../../engine/intent.ts';
import { mandateProblem, paramsHash, utcDay, type SignedMandate } from '../../engine/mandate.ts';
import { wireSize } from '../../engine/market.ts';
import { dcaReserveCoins, entryWithStop, fenceProblem, isPilotCloid, movedStop, pilotOperation, runFillsEnd, runMoney, runStops, stopCoverage, takerLimit, CLOSE_BAND, type MarketFill, type OpenOrderLite, type PilotHost, type PilotOrder, type PilotPlace, type RunFill, type RunFunding } from '../../engine/pilot.ts';
import type { PilotRefusal } from '../../engine/pilot-sign.ts';
import { journalWhole, withLine, type JournalLine } from './journal.ts';

export type PilotBot = 'dca' | 'trend';

/**
 * Why a run ended: its own end (`DONE`, `STOP_LINE`), its mandate (`MANDATE`, `EXPIRED`), «Stop» (`HAND`), «Stop all»
 * (`STOP_ALL`), the market not its own (`OUTSIDE`), another executor or a cancel not its own (`ELSEWHERE`), the
 * position closed outside it (`CLOSED`), the signer refusing what a bot should never ask (`REFUSED`), the switch off
 * (`SWITCH`), «Panic» (`PANIC`), its key replaced or gone (`KEY`), a fill left without a stop that could not be stopped —
 * the position closed (`GUARD`); a shadow only: its page away longer than its paper book can play back while it held
 * something (`AWAY`, `shadow.ts`).
 */
export type PilotEnd = 'DONE' | 'STOP_LINE' | 'MANDATE' | 'EXPIRED' | 'HAND' | 'STOP_ALL' | 'OUTSIDE' | 'ELSEWHERE' | 'CLOSED' | 'REFUSED' | 'SWITCH' | 'PANIC' | 'KEY' | 'GUARD' | 'AWAY';
export type PilotStatus = 'running' | 'paused' | 'stopping' | 'stopped';

export type PilotRun = Readonly<{
  v: 1;
  /**
   * A run in shadow (`shadow.ts`): the same bot and mandate on a paper executor, nothing sent to Hyperliquid. Its
   * mandate is never signed (an empty signature, one no live executor takes) and its journal is chained under the shadow's
   * own domain (`journal.ts`). A live run has no such field: each parses only as what it is (`parseRun`).
   */
  shadow?: true;
  runId: string;
  bot: PilotBot;
  coin: string;
  /** The market's index on Hyperliquid and its lot. */
  asset: number;
  szDecimals: number;
  host: PilotHost;
  params: DcaParams | TrendParams;
  mandate: SignedMandate;
  leverage: number;
  status: PilotStatus;
  end: PilotEnd | null;
  /** The last refusal's words, for the page. */
  words: string | null;
  startedAt: number;
  endedAt: number | null;
  pausedAt: number | null;
  /** The last sequence used. */
  seq: number;
  /** Every cloid the run sent, every leg — written before it went. */
  written: readonly string[];
  /** Cloids the run itself is taking off: their cancel is its own. */
  cancelling: readonly string[];
  /** Times of its opening orders: the mandate's pace. */
  opens: readonly number[];
  dca: DcaState | null;
  /** How much of the DCA's resting buy was counted filled. */
  restingFilled: number;
  trend: TrendState | null;
  /** A trend's entry on its way: its operation, side, size and stop. */
  pending: Readonly<{ op: string; side: 'long' | 'short'; size: number; stop: number; at: number }> | null;
  /** The stop leg on Hyperliquid that bounds a trend's position: its cloid as sent. */
  stopCloid: string | null;
  /** That stop's price as it stands on Hyperliquid — what finds it should Hyperliquid not keep its cloid; null — none. */
  stopPx?: number | null;
  /** That stop's id on Hyperliquid, once seen in the list; null — not seen yet. */
  stopOid?: number | null;
  /** The run's realised dollars when the trend's position opened. */
  entryRealised: number;
  /** From Hyperliquid's fills of its market since it began, and its funding. */
  fills: readonly RunFill[];
  funding: readonly RunFunding[];
  fees: number;
  realised: number;
  journal: readonly JournalLine[];
  head: string;
  /** The journal's milestones — its start, every fill, every stop placed, its end — kept whole however long the journal grows. */
  marks: readonly JournalLine[];
  /** The last refusal of the signer: its code, when, how many times in a row. */
  lastRefusal: Readonly<{ code: string; at: number; n: number }> | null;
  /** The same refusal again: no new entry until then. */
  holdUntil: number | null;
  /** A stop the run sent apart for a fill left without one, on its way. */
  guarding: Readonly<{ op: string; at: number }> | null;
  /** When the run last asked to close what it holds at the market (its stop could not be placed). */
  closingAt: number | null;
  /** When an entry last filled: its stop leg needs a moment to show in the list. */
  enteredAt: number | null;
  /**
   * When an ended run's money was read whole: its market flat, its last fills and funding counted (`endedMoney`). From then
   * on it holds nothing and its result is what it realised. Absent — not yet (or a run kept before this was written).
   */
  settledAt?: number | null;
  /**
   * Where the next read of its money starts: the time of the last row Hyperliquid gave of the account's fills and of its
   * funding — any market's (`moneyRead`). Hyperliquid cuts each answer (2 000 fills, 500 payments, oldest first): read
   * from the run's start every time, an account with a long history would never show the run's newest fills. Absent — not
   * read yet this way (a run kept before this was written): from its start, once.
   */
  readTo?: Readonly<{ fills: number; funding: number }>;
}>;

/** Lines the journal keeps apart, whatever its length: the start, the fills, the stops, a shadow's gap, the end. */
const MILESTONES = new Set(['start', 'leverage', 'filled', 'entered', 'closed', 'stop_line_set', 'guard', 'guard_failed', 'stop_by_price', 'stops_off', 'gap', 'end', 'settled']);
const MARKS_KEPT = 200;

/** One more line in the run's journal — and in its milestones when it is one. */
export function lined(run: PilotRun, t: number, what: string, detail: Readonly<Record<string, string | number | null>> = {}): PilotRun {
  const next = withLine(run, t, what, detail);
  if (!MILESTONES.has(what)) return next;
  const marks = [...next.marks, next.journal.at(-1)!];
  return { ...next, marks: marks.length > MARKS_KEPT ? marks.slice(-MARKS_KEPT) : marks };
}

/**
 * A run written back after a step that awaited: never alive again once it stopped meanwhile («Stop», «Stop all», its key)
 * — the stopped one stands, whatever the step thought.
 */
export function mergeRun(now: PilotRun | null, next: PilotRun): PilotRun {
  if (now && now.status === 'stopped' && next.status !== 'stopped') return now;
  return next;
}

/** How long a run holds after the same refusal twice: no new entry, its stops and exits as ever. */
export const HOLD_MS = 15 * 60_000;
/** How long a stop sent apart for a bare fill is waited for, and a close is asked again. */
export const GUARD_WAIT_MS = 30_000;
/** How long after an entry fills its stop leg is given to show in the list. */
export const ENTRY_SETTLE_MS = 10_000;

/** A send: what the page asks the signer for. */
export type PilotSend =
  | Readonly<{ kind: 'place'; op: `0x${string}`; place: PilotPlace; why: string; opens: boolean }>
  | Readonly<{ kind: 'cancel'; cloids: readonly string[]; why?: 'STOPS_LEFT' }>
  /** A stop whose cloid Hyperliquid did not keep: taken off by Hyperliquid's id. */
  | Readonly<{ kind: 'cancelOid'; oids: readonly number[]; why?: 'STOPS_LEFT' }>
  /** A stop moved: by its cloid, or by Hyperliquid's id. */
  | Readonly<{ kind: 'modify'; target: string | number; order: PilotOrder }>;

/** Hyperliquid's word on the run's market now. */
export type PilotView = Readonly<{
  now: number;
  mark: number | null;
  bid: number | null;
  ask: number | null;
  /** The account's position on the market, signed; null — not read. */
  position: number | null;
  /** The account's open orders on the market; null — not read. */
  orders: readonly OpenOrderLite[] | null;
  /** A trend's closed candles of its frame; null — not read. */
  bars: readonly Bar[] | null;
  /** What the account is worth (a trend sizes against it); null — not read. */
  equity: number | null;
}>;

export type PilotStep = Readonly<{ run: PilotRun; sends: readonly PilotSend[]; ask: string | null }>;

/** An order placed this long ago and no longer in the list is asked for by its id. */
export const UNSEEN_MS = 8_000;
/** A trend's entry at the market not answered in this long is let go: the next candle decides again. */
export const PENDING_MS = 60_000;

const lotOf = (run: Pick<PilotRun, 'szDecimals'>) => 10 ** -run.szDecimals;
const same = (run: PilotRun): PilotStep => ({ run, sends: [], ask: null });

export type NewRun = Readonly<{ bot: PilotBot; coin: string; asset: number; szDecimals: number; host: PilotHost; params: DcaParams | TrendParams; mandate: SignedMandate; leverage: number; now: number; shadow?: true }>;

/** A run in shadow is never signed: its mandate carries this signature, one no live executor takes (`parseRun`). */
export const SHADOW_UNSIGNED = '';

/** A run as it starts: its state at the start, the first line of its journal. */
export function newRun(input: NewRun): PilotRun {
  const run: PilotRun = {
    v: 1,
    ...(input.shadow ? { shadow: true as const } : {}),
    runId: input.mandate.runId,
    bot: input.bot,
    coin: input.coin,
    asset: input.asset,
    szDecimals: input.szDecimals,
    host: input.host,
    params: input.params,
    mandate: input.mandate,
    leverage: input.leverage,
    status: 'running',
    end: null,
    words: null,
    startedAt: input.now,
    endedAt: null,
    pausedAt: null,
    seq: 0,
    written: [],
    cancelling: [],
    opens: [],
    dca: input.bot === 'dca' ? dcaStart(input.params as DcaParams, input.now) : null,
    restingFilled: 0,
    trend: input.bot === 'trend' ? trendStart() : null,
    pending: null,
    stopCloid: null,
    stopPx: null,
    stopOid: null,
    entryRealised: 0,
    fills: [],
    funding: [],
    fees: 0,
    realised: 0,
    journal: [],
    head: '',
    marks: [],
    lastRefusal: null,
    holdUntil: null,
    guarding: null,
    closingAt: null,
    enteredAt: null,
  };
  return lined(run, input.now, 'start', { bot: input.bot, coin: input.coin, host: input.host, maxLossUsd: input.mandate.maxLossUsd, leverage: input.leverage, until: input.mandate.validUntil, ...(input.shadow ? { mode: 'shadow' } : {}) });
}

/** Whether a run still drives its market (its orders may go): running or paused. */
export const runLive = (run: PilotRun) => run.status === 'running' || run.status === 'paused';

/** The run ended: what could open is the page's to cancel; the journal says why. */
export function endRun(run: PilotRun, end: PilotEnd, now: number, detail: Readonly<Record<string, string | number | null>> = {}): PilotRun {
  if (run.status === 'stopped') return run;
  return lined({ ...run, status: 'stopped', end: run.end ?? end, endedAt: now, pending: null, guarding: null }, now, 'end', { why: run.end ?? end, ...detail });
}

/** A run's orders on Hyperliquid that could open, by cloid: what a stop cancels. */
export function openingCloids(run: PilotRun, orders: readonly OpenOrderLite[]): readonly string[] {
  return orders.filter((o) => isPilotCloid(o.cloid, run.runId) && !(o.reduceOnly && o.trigger)).map((o) => o.cloid!.toLowerCase());
}

/** The cloids of every leg of a send that places: written before it goes. */
export function sendCloids(send: PilotSend): readonly string[] {
  return send.kind === 'place' ? send.place.orders.map((_, leg) => legCloid(send.op, leg)) : [];
}

/** A send about to go: its ids written, its opens counted, a line in the journal. */
export function sentRun(run: PilotRun, send: PilotSend, now: number): PilotRun {
  if (send.kind === 'place') {
    const opens = send.opens ? [...run.opens.filter((t) => t > now - 3_600_000), now] : run.opens;
    const entry = send.place.orders[0]!;
    const what = send.opens ? 'place' : send.why === 'GUARD' ? 'guard' : send.why === 'STOP_LINE_SET' ? 'stop_line_set' : 'close';
    const guarding = send.why === 'GUARD' ? { op: send.op, at: now } : run.guarding;
    return lined({ ...run, written: [...run.written, ...sendCloids(send)], opens, guarding }, now, what, { why: send.why, side: entry.isBuy ? 'buy' : 'sell', price: entry.price, size: entry.size, stop: send.place.orders[1] && 'trigger' in send.place.orders[1].kind ? send.place.orders[1].kind.trigger.triggerPx : null, cloid: send.op });
  }
  if (send.kind === 'cancel' || send.kind === 'cancelOid') {
    const cancelling = send.kind === 'cancel' ? [...run.cancelling, ...send.cloids] : run.cancelling;
    return lined({ ...run, cancelling }, now, send.why === 'STOPS_LEFT' ? 'stops_off' : 'cancel', { orders: send.kind === 'cancel' ? send.cloids.length : send.oids.length, by: send.kind === 'cancel' ? 'cloid' : 'oid' });
  }
  return lined(run, now, 'move_stop', { stop: 'trigger' in send.order.kind ? send.order.kind.trigger.triggerPx : null, by: typeof send.target === 'number' ? 'oid' : 'cloid' });
}

/** A trend's stop that did not move: the run's word on it goes back to the stop standing on Hyperliquid. */
function keptStop(run: PilotRun): PilotRun {
  const pos = run.trend?.position;
  const px = run.stopPx ?? null;
  if (!pos || px === null || pos.stop === px) return run;
  return { ...run, trend: { ...run.trend!, position: { ...pos, stop: px } } };
}

/**
 * A send the signer refused before it went: what the run wrote of it as on its way is let go — a DCA's buy as resting (or
 * it would wait for a buy that is not there, and read the account every 3 s meanwhile), a trend's entry, a stop apart;
 * a stop it would not move stays where it stands.
 */
export function unsentRun(run: PilotRun, send: PilotSend): PilotRun {
  if (send.kind === 'modify') return keptStop(run);
  if (send.kind !== 'place') return run;
  const op = send.op.toLowerCase();
  let next = run;
  if (next.dca?.resting && next.dca.resting.key.toLowerCase() === op) next = { ...next, dca: { ...next.dca, resting: null }, restingFilled: 0 };
  if (next.pending && next.pending.op.toLowerCase() === op) next = { ...next, pending: null };
  if (next.guarding && next.guarding.op.toLowerCase() === op) next = { ...next, guarding: null };
  return next;
}

/** The refusals of a stop's move or cancel while a position is held: the stop on Hyperliquid stands, the run goes on. */
const STOP_KEPT = new Set(['STOP_HELD', 'STOP_UNKNOWN', 'STOP_SIDE', 'STOP_SIZE', 'STOP_LOOSER']);

/**
 * What the run does with a refusal of the engine's signer: the line (once — the same refusal again is counted, not
 * written again), then: a day's loss pauses it to the next UTC day; the loss limit or a mandate out of time ends it; a
 * market off the list, the pace, a run that may not open now — skipped, and the same refusal twice holds the run for
 * 15 minutes rather than asking every step; anything a bot should never ask ends it.
 */
export function refusedRun(run: PilotRun, refusal: PilotRefusal, now: number, send?: PilotSend): PilotRun {
  if (send) run = unsentRun(run, send);
  const last = run.lastRefusal;
  const n = last && last.code === refusal.code && now - last.at < 2 * HOLD_MS ? last.n + 1 : 1;
  const keeps = refusal.layer === 'GUARD' && STOP_KEPT.has(refusal.code);
  let lined_: PilotRun = { ...run, words: refusal.words, lastRefusal: { code: refusal.code, at: now, n } };
  if (n === 1) lined_ = lined(lined_, now, keeps ? 'stop_kept' : 'refused', { layer: refusal.layer, code: refusal.code });
  /* A stop apart for a bare fill the signer would not let go: as if Hyperliquid refused it — the position is closed. */
  if (send?.kind === 'place' && (send.why === 'GUARD' || send.why === 'STOP_LINE_SET')) return answeredRun(lined_, send, [], refusal.words, now);
  /* A stop the signer would not move or cancel while its position is held: it stands where it is; the run goes on. */
  if (keeps) return lined_;
  if (refusal.layer === 'MANDATE' && refusal.code === 'DAILY') return { ...lined_, status: 'paused', pausedAt: now };
  if (refusal.layer === 'MANDATE' && ['LOSS', 'ENDED', 'REVOKED', 'FUTURE', 'AGENT', 'NETWORK', 'CHAIN', 'NOTIONAL'].includes(refusal.code)) return endRun(lined_, 'MANDATE', now);
  if (refusal.layer === 'MARKET' || (refusal.layer === 'MANDATE' && refusal.code === 'PACE') || refusal.layer === 'RUN') {
    return n >= 2 && !(run.holdUntil && run.holdUntil > now) ? lined({ ...lined_, holdUntil: now + HOLD_MS }, now, 'hold', { code: refusal.code, minutes: HOLD_MS / 60_000 }) : lined_;
  }
  /* A kind of action, a shape, a missing stop: what a bot should never ask — it stops rather than ask again. */
  return endRun(lined_, 'REFUSED', now);
}

/**
 * Whether something of a run is on its way — the account read every 3 s then, every 20 s otherwise: its buy resting, its
 * entry, a stop apart, its close, a position changed whose fills are not read. A run on hold or paused for the day opens
 * nothing: it is read at the calm pace, its stops and exits as ever.
 */
export function runBusy(run: PilotRun, now: number, stale: boolean): boolean {
  if (run.status === 'stopped') return false;
  if (run.status === 'stopping' || run.guarding || stale) return true;
  const waiting = run.status === 'paused' || (run.holdUntil !== null && now < run.holdUntil);
  return !waiting && Boolean(run.dca?.resting || run.pending);
}

/** The prices a run's stops stand at: a DCA's stop line; a trend's stop as it stands and as the run last asked it. */
function stopPrices(run: PilotRun): readonly number[] {
  if (run.bot === 'dca') return [(run.params as DcaParams).stopLine];
  return [run.stopPx, run.trend?.position?.stop].filter((p): p is number => typeof p === 'number' && p > 0);
}

/** A run's stops on Hyperliquid's list: by its cloid, or with none at a price it set (`engine/pilot.ts`, `runStops`). */
export function runStopsOf(run: PilotRun, orders: readonly OpenOrderLite[]): readonly OpenOrderLite[] {
  return runStops(orders, { runId: run.runId, coin: run.coin, prices: stopPrices(run) });
}

/**
 * A run that ended with nothing held: its stops still resting — by its cloid or the price it set — once nothing of it that
 * could open rests (a fill on its way would need them). Left, they would sell a position the person opens there by hand.
 * `others` — another run lives on the market: only the stops carrying this run's cloid, never one found by its price.
 */
export function stopsLeft(run: PilotRun, orders: readonly OpenOrderLite[], position: number, others = false): readonly OpenOrderLite[] {
  if (run.status !== 'stopped' || Math.abs(position) > 0) return [];
  if (openingCloids(run, orders).length > 0) return [];
  const stops = runStopsOf(run, orders);
  return others ? stops.filter((o) => isPilotCloid(o.cloid, run.runId)) : stops;
}

/** The sends that take a run's left stops off: by their cloid, and by Hyperliquid's id those that carry none. */
export function stopsOffSends(stops: readonly OpenOrderLite[]): readonly PilotSend[] {
  const cloids = stops.flatMap((o) => (o.cloid ? [o.cloid] : []));
  const oids = stops.flatMap((o) => (o.cloid ? [] : [o.oid]));
  return [...(cloids.length ? [{ kind: 'cancel' as const, cloids, why: 'STOPS_LEFT' as const }] : []), ...(oids.length ? [{ kind: 'cancelOid' as const, oids, why: 'STOPS_LEFT' as const }] : [])];
}

/** The market is the bot's own: an order of someone else's that could open, or another executor's order of this run. */
function watched(run: PilotRun, v: PilotView): PilotEnd | null {
  if (!v.orders) return null;
  if (fenceProblem(run.runId, v.orders, new Set(run.written)).length > 0) return 'ELSEWHERE';
  if (v.orders.some((o) => o.coin === run.coin && !isPilotCloid(o.cloid, run.runId) && !o.reduceOnly)) return 'OUTSIDE';
  return null;
}

/** The stop that bounds what a run holds: a DCA's stop line, a trend's own stop. */
function boundOf(run: PilotRun): number | null {
  return run.bot === 'dca' ? (run.params as DcaParams).stopLine : (run.trend?.position?.stop ?? null);
}

/** A reduce-only order at the market for all it holds, 8 % from the mark at most («Stop all»'s band). */
function closeSend(run: PilotRun, position: number, mark: number, seq: number): PilotSend {
  const isBuy = position < 0;
  return { kind: 'place', op: pilotOperation(run.runId, seq), why: 'CLOSE', opens: false, place: { grouping: 'na', orders: [{ isBuy, price: takerLimit(mark, isBuy, run.szDecimals, CLOSE_BAND), size: wireSize(Math.abs(position), run.szDecimals), reduceOnly: true, kind: { limit: { tif: 'Ioc' } } }] } };
}

/**
 * A stop on every fill, checked each step: the reduce-only stops resting against what the market holds. A fill left
 * without one — a stop leg Hyperliquid did not keep, a part fill — gets a stop of its own at once, apart; if that stop
 * cannot be placed, the run closes what it holds and stops (`GUARD`).
 */
function guardStep(run: PilotRun, v: PilotView): PilotStep | null {
  if (v.position === null || !v.orders || v.mark === null) return null;
  const lot = lotOf(run);
  if (!(Math.abs(v.position) > lot / 2)) return null;
  if (run.status === 'stopping' && run.end === 'GUARD') {
    if (run.closingAt && v.now - run.closingAt < GUARD_WAIT_MS) return same(run);
    const seq = run.seq + 1;
    return { run: lined({ ...run, seq, closingAt: v.now }, v.now, 'close', { why: 'GUARD' }), sends: [closeSend(run, v.position, v.mark, seq)], ask: null };
  }
  if (run.guarding && v.now - run.guarding.at < GUARD_WAIT_MS) return null;
  /* A fill just counted, one not counted yet, an entry on its way: its stop leg is given a moment to show first. */
  if (run.enteredAt && v.now - run.enteredAt < ENTRY_SETTLE_MS) return null;
  if (run.pending) return null;
  if (run.dca && Math.abs(v.position) > run.dca.coins + lot / 2) return null;
  const bound = boundOf(run) ?? v.mark * (v.position > 0 ? 1 - CLOSE_BAND : 1 + CLOSE_BAND);
  const { shortfall } = stopCoverage({ coins: v.position, orders: v.orders, bound: boundOf(run) });
  if (!(shortfall > lot / 2)) return run.guarding ? same({ ...run, guarding: null }) : null;
  const seq = run.seq + 1;
  const order = movedStop({ long: v.position > 0, stop: bound, size: shortfall, szDecimals: run.szDecimals });
  if (!(Number(order.size) > 0)) return null;
  return { run: { ...run, seq }, sends: [{ kind: 'place', op: pilotOperation(run.runId, seq), why: 'GUARD', opens: false, place: { grouping: 'na', orders: [order] } }], ask: null };
}

/** One step of a run on Hyperliquid's view now. */
export function pilotTick(run: PilotRun, v: PilotView): PilotStep {
  if (run.status === 'stopped') return same(run);
  if (v.now >= run.mandate.validUntil) return same(endRun(run, 'EXPIRED', v.now));
  const outside = watched(run, v);
  if (outside) return same(endRun(run, outside, v.now));
  const guard = guardStep(run, v);
  if (guard) return guard;
  if (run.status === 'stopping' && run.end === 'GUARD') return same(v.position !== null && Math.abs(v.position) < lotOf(run) / 2 ? endRun(run, 'GUARD', v.now) : run);
  /* On hold, or paused for the day: nothing opens — a way out (its stop line, an exit, a trail) goes as ever. */
  let entries = !(run.holdUntil && v.now < run.holdUntil);
  if (run.status === 'paused') {
    if (utcDay(v.now) <= utcDay(run.pausedAt ?? v.now)) entries = false;
    else run = lined({ ...run, status: 'running', pausedAt: null, words: null }, v.now, 'resume', {});
  }
  return run.bot === 'dca' ? dcaTick(run, v, entries) : trendTick(run, v, entries);
}

/** The stops a run places as it starts: a DCA's one reduce-only stop at its stop line on all it may ever hold. */
export function startSends(run: PilotRun): Readonly<{ run: PilotRun; sends: readonly PilotSend[] }> {
  if (run.bot !== 'dca') return { run, sends: [] };
  const p = run.params as DcaParams;
  const order = movedStop({ long: true, stop: p.stopLine, size: dcaReserveCoins(p), szDecimals: p.szDecimals });
  if (!(Number(order.size) > 0)) return { run, sends: [] };
  const seq = run.seq + 1;
  return { run: { ...run, seq }, sends: [{ kind: 'place', op: pilotOperation(run.runId, seq), why: 'STOP_LINE_SET', opens: false, place: { grouping: 'na', orders: [order] } }] };
}

function dcaTick(run: PilotRun, v: PilotView, entries: boolean): PilotStep {
  const p = run.params as DcaParams;
  let s = run.dca!;
  if (v.mark === null || v.bid === null || v.position === null || !v.orders) return same(run);
  if (s.resting) {
    /* Its resting buy: what of it filled counted first; gone from the list — Hyperliquid is asked by its id before anything else. */
    const key = s.resting.key;
    const o = v.orders.find((x) => x.cloid?.toLowerCase() === key);
    if (!o) return v.now - s.resting.at > UNSEEN_MS ? { run, sends: [], ask: key } : same(run);
    if ((o.filled ?? 0) > run.restingFilled + lotOf(run) / 2) {
      run = restingRead(run, key, { status: 'open', originalSize: o.size + (o.filled ?? 0), size: o.size }, v.now);
      s = run.dca!;
    }
  }
  /* What it holds is what it bought: more on its market is not the bot's. */
  if (Math.abs(v.position) > s.coins + lotOf(run) / 2 + 1e-12) return same(endRun(run, 'OUTSIDE', v.now));
  if (s.coins > lotOf(run) / 2 && Math.abs(v.position) < lotOf(run) / 2) return same(endRun(run, v.mark <= p.stopLine * 1.02 ? 'STOP_LINE' : 'CLOSED', v.now));
  if (run.status === 'stopping') return same(Math.abs(v.position) < lotOf(run) / 2 ? endRun(run, run.end ?? 'STOP_LINE', v.now) : run);
  /* On hold or paused: no buy — its stop line as ever. */
  if (!entries && !(v.mark <= p.stopLine || v.bid <= p.stopLine)) return same(run);
  /* Buys due while the executor was away are skipped: a DCA does not buy yesterday's buys at today's price. */
  const every = p.everyHours * 3_600_000;
  let missed = 0;
  while (s.done < p.buys && v.now - s.nextAt > every && !s.resting) {
    s = { ...s, done: s.done + 1, skipped: s.skipped + 1, nextAt: s.nextAt + every };
    missed += 1;
  }
  if (missed) run = lined({ ...run, dca: s }, v.now, 'missed', { buys: missed });
  let seq = run.seq;
  const key = () => pilotOperation(run.runId, (seq += 1));
  const out = dcaStep(p, s, { now: v.now, bid: v.bid, mark: v.mark }, key);
  const sends: PilotSend[] = [];
  let next: PilotRun = run;
  for (const a of out.actions) {
    if (a.kind === 'place') {
      const place = entryWithStop({ isBuy: true, price: a.price, size: a.size, tif: 'Alo', stop: p.stopLine, szDecimals: p.szDecimals });
      if (!place) return same(lined(run, v.now, 'skip', { why: 'SIZE' }));
      sends.push({ kind: 'place', op: a.key as `0x${string}`, place, why: a.why, opens: true });
    }
    if (a.kind === 'cancel') sends.push({ kind: 'cancel', cloids: [a.key] });
    if (a.kind === 'skip') next = lined(next, v.now, 'skip', { why: a.why });
    if (a.kind === 'close' && v.position > lotOf(run) / 2) {
      const op = pilotOperation(run.runId, (seq += 1));
      sends.push({ kind: 'place', op, why: 'STOP_LINE', opens: false, place: { grouping: 'na', orders: [{ isBuy: false, price: takerLimit(v.bid, false, p.szDecimals), size: wireSize(v.position, p.szDecimals), reduceOnly: true, kind: { limit: { tif: 'Ioc' } } }] } });
    }
    if (a.kind === 'end') next = a.why === 'DONE' ? endRun({ ...next, dca: out.state }, 'DONE', v.now) : lined({ ...next, status: 'stopping', end: 'STOP_LINE' }, v.now, 'stop_line', { mark: v.mark });
  }
  const restingNew = out.state.resting && out.state.resting.key !== s.resting?.key;
  return { run: { ...next, seq, dca: next.status === 'stopped' ? next.dca : out.state, restingFilled: restingNew ? 0 : next.restingFilled }, sends, ask: null };
}

function trendTick(run: PilotRun, v: PilotView, entries: boolean): PilotStep {
  const p = run.params as TrendParams;
  let s = run.trend!;
  if (v.mark === null || v.position === null || !v.orders) return same(run);
  if (run.pending) return same(v.now - run.pending.at > PENDING_MS ? lined({ ...run, pending: null }, v.now, 'unfilled', {}) : run);
  const held = s.position ? s.position.size * (s.position.side === 'long' ? 1 : -1) : 0;
  if (Math.abs(v.position - held) > lotOf(run) / 2 + Math.abs(held) * 1e-9) {
    /* Closed on Hyperliquid — its stop fired, or a close: the trade counted. More than it holds: not the bot's. */
    if (s.position && Math.abs(v.position) < lotOf(run) / 2) {
      s = trendExited(s, run.realised - run.entryRealised);
      run = lined({ ...run, trend: s }, v.now, 'closed', { net: Math.round((run.realised - run.entryRealised) * 100) / 100 });
      if (run.status === 'stopping') return same(endRun(run, run.end ?? 'HAND', v.now));
    } else return same(endRun(run, 'OUTSIDE', v.now));
  }
  if (run.status === 'stopping') return same(run);
  /* Its stop on Hyperliquid's list: by its cloid — or, Hyperliquid not keeping a stop leg's cloid, by the price it set. */
  const stops = runStopsOf(run, v.orders);
  const stop = (run.stopCloid ? stops.find((o) => o.cloid === run.stopCloid) : undefined) ?? stops.find((o) => o.cloid === null) ?? null;
  if (stop && stop.oid !== run.stopOid) {
    /* Found by its price, its cloid not kept: from now on it is moved and taken off by Hyperliquid's id. */
    run = stop.cloid === null && run.stopCloid ? lined({ ...run, stopOid: stop.oid, stopCloid: null }, v.now, 'stop_by_price', { oid: stop.oid, price: stop.triggerPx ?? null }) : { ...run, stopOid: stop.oid };
  }
  /* Flat, and the stop of a closed trade: taken off while it still rests, let go once it does not. */
  if (!s.position && (run.stopCloid || run.stopPx != null)) {
    const clear: PilotRun = { ...run, stopCloid: null, stopPx: null, stopOid: stop && !stop.cloid ? stop.oid : null };
    if (!stop) return same(clear);
    return { run: clear, sends: [stop.cloid ? { kind: 'cancel', cloids: [stop.cloid] } : { kind: 'cancelOid', oids: [stop.oid] }], ask: null };
  }
  /* On hold or paused: no new entry — with a position, its trail and exit as ever. */
  if (!entries && !s.position) return same(run);
  if (!v.bars) return same(run);
  const out = trendStep(p, s, v.bars, v.equity ?? 0);
  let next: PilotRun = { ...run, trend: out.state };
  const sends: PilotSend[] = [];
  let seq = run.seq;
  for (const a of out.actions) {
    if (a.kind === 'enter') {
      const isBuy = a.side === 'long';
      /* At the market: the limit 0.1 % past the mark, the size worked out again at that limit — its risk to the stop stays the person's. */
      const limit = Number(takerLimit(v.mark, isBuy, p.szDecimals, TREND_SLIPPAGE));
      const size = trendSize(p, limit, a.stop, v.equity ?? 0);
      const place = size > 0 ? entryWithStop({ isBuy, price: limit, size, tif: 'Ioc', stop: a.stop, szDecimals: p.szDecimals }) : null;
      if (!place) {
        next = lined(next, v.now, 'skip', { why: 'SIZE' });
        continue;
      }
      const op = pilotOperation(run.runId, (seq += 1));
      sends.push({ kind: 'place', op, place, why: 'SIGNAL', opens: true });
      next = { ...next, pending: { op, side: a.side, size: Number(place.orders[0]!.size), stop: a.stop, at: v.now } };
    }
    if (a.kind === 'move_stop' && s.position) {
      /* Its stop not in the list: nothing to move — the run's word on it stays where it stands. */
      if (!stop) next = lined({ ...next, trend: { ...out.state, position: s.position } }, v.now, 'stop_unseen', {});
      else sends.push({ kind: 'modify', target: stop.cloid ?? stop.oid, order: movedStop({ long: s.position.side === 'long', stop: a.stop, size: Math.abs(v.position), szDecimals: p.szDecimals }) });
    }
    if (a.kind === 'exit' && Math.abs(v.position) > lotOf(run) / 2) {
      const op = pilotOperation(run.runId, (seq += 1));
      const isBuy = v.position < 0;
      sends.push({ kind: 'place', op, why: 'SIGNAL', opens: false, place: { grouping: 'na', orders: [{ isBuy, price: takerLimit(v.mark, isBuy, p.szDecimals), size: wireSize(Math.abs(v.position), p.szDecimals), reduceOnly: true, kind: { limit: { tif: 'Ioc' } } }] } });
    }
  }
  return { run: { ...next, seq }, sends, ask: null };
}

/** What Hyperliquid said of a send: one outcome a leg, as the engine reads it. */
export type LegAnswer = Readonly<{ kind: 'resting' | 'filled' | 'error' | 'success' | 'waiting'; size?: number; averagePrice?: number; detail?: string; oid?: number }>;

/** A send answered — or refused before it went (`legs` empty, `detail` the reason). */
export function answeredRun(run: PilotRun, send: PilotSend, legs: readonly LegAnswer[], detail: string | null, now: number): PilotRun {
  const first = legs[0];
  const said = (first?.detail ?? detail ?? '').slice(0, 120);
  const placed = first?.kind === 'resting' || first?.kind === 'waiting' || first?.kind === 'success' || first?.kind === 'filled';
  if (send.kind === 'place' && send.why === 'GUARD') {
    /* The stop for a bare fill did not go: what the run holds is closed, and the person is told. */
    if (placed) return run;
    return lined({ ...run, status: 'stopping', end: 'GUARD', guarding: null, words: `A fill was left without its stop and Hyperliquid did not take one (${said || 'no answer'}): the position is being closed.` }, now, 'guard_failed', { detail: said });
  }
  if (send.kind === 'place' && send.why === 'STOP_LINE_SET') return placed ? run : lined(run, now, 'stop_line_waits', { detail: said });
  if (send.kind === 'place' && run.bot === 'dca' && send.opens) {
    if (first?.kind === 'resting' || first?.kind === 'filled') return run;
    /* Not placed (a post-only that would have taken, a refusal): its slot rests nothing; the next step places again. */
    return lined({ ...run, dca: run.dca ? { ...run.dca, resting: null } : run.dca }, now, 'not_placed', { detail: (first?.detail ?? detail ?? '').slice(0, 120) });
  }
  if (send.kind === 'place' && run.bot === 'trend' && send.opens && run.pending?.op === send.op) {
    if (first?.kind === 'filled' && (first.size ?? 0) > 0 && run.trend) {
      const trend = trendEntered(run.trend, { side: run.pending.side, price: first.averagePrice ?? 0, size: first.size!, stop: run.pending.stop });
      return lined({ ...run, trend, pending: null, stopCloid: legCloid(send.op, 1), stopPx: run.pending.stop, stopOid: null, entryRealised: run.realised, enteredAt: now }, now, 'entered', { side: run.pending.side, price: first.averagePrice ?? null, size: first.size!, stop: run.pending.stop });
    }
    return lined({ ...run, pending: null }, now, 'unfilled', { detail: (first?.detail ?? detail ?? '').slice(0, 120) });
  }
  if (send.kind === 'modify' && run.trend?.position) {
    /* A trail Hyperliquid refused is not the stop: the run keeps the one there. */
    if (first?.kind === 'error' || (legs.length === 0 && detail)) return lined(keptStop(run), now, 'stop_kept', { detail: said });
    /* Moved: its price is the new one; its id is read again from the list (a change may give it another). */
    const px = 'trigger' in send.order.kind ? Number(send.order.kind.trigger.triggerPx) : null;
    return { ...run, stopPx: px ?? run.stopPx ?? null, stopOid: null };
  }
  if (first?.kind === 'error' || (legs.length === 0 && detail)) return lined(run, now, 'venue_said', { detail: (first?.detail ?? detail ?? '').slice(0, 120) });
  return run;
}

/** Hyperliquid's word on the DCA's resting buy, asked by its id: what it filled counted, a cancel not its own — the end. */
export function restingRead(run: PilotRun, key: string, order: Readonly<{ status: string; originalSize: number; size: number; price?: number }> | null | undefined, now: number): PilotRun {
  const s = run.dca;
  if (!s?.resting || s.resting.key !== key || order === undefined) return run;
  if (order === null) return lined({ ...run, dca: { ...s, resting: null } }, now, 'not_placed', {});
  const filled = order.status === 'filled' ? order.originalSize : Math.max(0, order.originalSize - order.size);
  const delta = filled - run.restingFilled;
  let next: PilotRun = run;
  if (delta > lotOf(run) / 2) {
    const p = run.params as DcaParams;
    const dca = dcaFill(p, s, { key, price: s.resting.price, size: delta });
    next = lined({ ...run, dca, restingFilled: dca.resting ? filled : 0, enteredAt: now }, now, 'filled', { price: s.resting.price, size: Number(wireSize(delta, run.szDecimals)) });
  }
  if (order.status === 'open') return next;
  const still = next.dca?.resting?.key === key;
  if (!still) return next;
  const ours = run.cancelling.includes(key);
  next = { ...next, dca: { ...next.dca!, resting: null }, restingFilled: 0 };
  return ours ? next : endRun(next, 'ELSEWHERE', now, { cancelled: key });
}

/** The run's fills and funding of its market since it began, as Hyperliquid has them: what the mandate counts. */
export function withMoney(run: PilotRun, fills: readonly RunFill[], funding: readonly RunFunding[]): PilotRun {
  const money = runMoney(fills, funding);
  return { ...run, fills, funding, fees: money.fees, realised: money.realised };
}

/** After a run ended, Hyperliquid's list of fills is given this long to show its last one before the run is settled on a flat market. */
export const SETTLE_MS = 4_000;
/** For this long after a run ended unsettled the account is read at the busy pace: its close is filling, its result is on its way. */
export const SETTLE_BUSY_MS = 30_000;

/** Whether a run just ended and its money is not read whole yet: read often for a moment (`SETTLE_BUSY_MS`). */
export function runSettling(run: PilotRun, now: number): boolean {
  return run.status === 'stopped' && !run.settledAt && now - (run.endedAt ?? 0) < SETTLE_BUSY_MS;
}

/** Whether the run a line on the page speaks of still goes: «Started» is said only while it does. */
export function runStillOn(runs: readonly Pick<PilotRun, 'runId' | 'status'>[], runId: string | null): boolean {
  return runId !== null && runs.some((r) => r.runId === runId && r.status !== 'stopped');
}

/** A fill of the run's market as Hyperliquid wrote it, with what it did to the position. */
export type MoneyFill = RunFill & MarketFill;

const cents = (usd: number) => Math.round(usd * 100) / 100;

/**
 * A run's money read from Hyperliquid — to its end. A live run: every fill and funding payment of its market since it began
 * (`withMoney`). An ended one: the same, until its market holds nothing — «Stop all and close» closes it after its end, a
 * stop it left may fire days later — and then it is settled: its fills stop where the market went flat
 * (`engine/pilot.ts`, `runFillsEnd`), funding after that is not its own, a line in its journal says the result, and it is
 * read no more. Flat by its fills but for a fill Hyperliquid has not listed yet: it waits `SETTLE_MS` after its end and for
 * the account itself (`position`) to hold nothing.
 */
export function endedMoney(run: PilotRun, fills: readonly MoneyFill[], funding: readonly RunFunding[], input: Readonly<{ position: number; now: number; more?: boolean }>): PilotRun {
  /* Kept with what each did to the position: the next read goes on from the last row, and the whole is these. */
  const kept = (list: readonly MoneyFill[]): readonly RunFill[] => list.map((f) => ({ time: f.time, closedPnl: f.closedPnl, fee: f.fee, builderFee: f.builderFee, key: f.key, side: f.side, size: f.size }));
  if (run.status !== 'stopped') return withMoney(run, kept(fills), funding);
  if (run.settledAt) return run;
  const endedAt = run.endedAt ?? input.now;
  const lot = lotOf(run);
  const end = runFillsEnd(fills, endedAt, lot);
  /* A later fill shows the market went on without it — or Hyperliquid, too, holds nothing there, its list had its moment and its answer was not cut short. */
  const settled = end !== null && (end.count < fills.length || (Math.abs(input.position) < lot / 2 && input.now - endedAt >= SETTLE_MS && !input.more));
  if (!end || !settled) return withMoney(run, kept(fills), funding);
  const next = withMoney(run, kept(fills.slice(0, end.count)), funding.filter((f) => f.time <= end.at));
  return lined({ ...next, settledAt: input.now }, input.now, 'settled', { result: cents(next.realised), fees: cents(next.fees) });
}

/** Hyperliquid's own cut of one answer: `userFillsByTime` gives 2 000 fills at most, `userFunding` 500 payments — the oldest first. */
export const FILLS_PAGE = 2_000;
export const FUNDING_PAGE = 500;

/** A row of the account as Hyperliquid gave it: a fill or a funding payment of any market. */
export type AccountFill = MoneyFill & Readonly<{ coin: string }>;
export type AccountFunding = RunFunding & Readonly<{ coin: string }>;
export type MoneyAnswer = Readonly<{ fills: readonly AccountFill[]; funding: readonly AccountFunding[] }>;

/** Whether Hyperliquid cut the answer short: a full page — more rows are to come, and the read goes on at once. */
export function moneyMore(answer: MoneyAnswer): boolean {
  return answer.fills.length >= FILLS_PAGE || answer.funding.length >= FUNDING_PAGE;
}

/**
 * Where a run's next read of its money starts: at the last row seen of each list (`readTo`) — the row's own millisecond,
 * so the read gives it again and it is counted once. A run not read this way yet, or one whose kept fills do not say what
 * they did to the position (kept before this was written): from its start.
 */
export function moneyFrom(run: PilotRun): Readonly<{ fills: number; funding: number }> {
  const on = run.readTo && run.fills.every((f) => f.side !== undefined && f.size !== undefined);
  return on ? run.readTo! : { fills: run.startedAt, funding: run.startedAt };
}

/**
 * A read of the account's fills and funding since `moneyFrom(run)`, taken into the run: the rows of its market joined to
 * those it keeps (each once, by its key), the place of the next read moved to the last row seen — another market's too, or
 * an account that trades a lot elsewhere would hold the read back for ever — and then the run's money as ever
 * (`endedMoney`): a live run's count for its mandate, an ended run's until its market holds nothing. A cut answer
 * (`moneyMore`) settles nothing: the run's close may be past the cut.
 */
export function moneyRead(run: PilotRun, answer: MoneyAnswer, input: Readonly<{ position: number; now: number }>): PilotRun {
  if (run.status === 'stopped' && run.settledAt) return run;
  const from = moneyFrom(run);
  /* Read on from the last row — or, a run not read this way yet, from its start: then the answer is all there is so far. */
  const on = from === run.readTo;
  const fresh = answer.fills.filter((f) => f.coin === run.coin).map(({ coin: _, ...f }) => f);
  const paid = answer.funding.filter((f) => f.coin === run.coin).map(({ coin: _, ...f }) => f);
  const joined = <T extends Readonly<{ key: string; time: number }>>(old: readonly T[], next: readonly T[]): readonly T[] => {
    const keys = new Set(next.map((x) => x.key));
    return [...old.filter((x) => !keys.has(x.key)), ...next].sort((a, b) => a.time - b.time);
  };
  const fills = on ? joined(run.fills as readonly MoneyFill[], fresh) : fresh;
  const funding = on ? joined(run.funding, paid) : paid;
  const last = (rows: readonly Readonly<{ time: number }>[], kept: number) => rows.reduce((t, x) => Math.max(t, x.time), kept);
  const readTo = { fills: last(answer.fills, from.fills), funding: last(answer.funding, from.funding) };
  return endedMoney({ ...run, readTo }, fills, funding, { ...input, more: moneyMore(answer) });
}

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** A kept live run, or null when it is not one: its mandate the engine's own rules and signed, its parameters the ones it names, its journal whole — never a shadow. */
export function parseRun(raw: unknown): PilotRun | null {
  return parseAs(raw, 'live');
}

/** A kept run in shadow, or null: the same checks, marked a shadow and unsigned — never a live run. */
export function parseShadowRun(raw: unknown): PilotRun | null {
  return parseAs(raw, 'shadow');
}

function parseAs(raw: unknown, mode: 'live' | 'shadow'): PilotRun | null {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
  if (!r || r.v !== 1 || (r.bot !== 'dca' && r.bot !== 'trend') || typeof r.coin !== 'string' || typeof r.runId !== 'string') return null;
  if (mode === 'live' ? r.shadow !== undefined : r.shadow !== true) return null;
  const m = r.mandate as SignedMandate | undefined;
  if (!m || typeof m !== 'object' || mandateProblem(m) || m.runId !== r.runId || m.strategy.id !== r.bot || !m.markets.includes(r.coin) || typeof m.signature !== 'string') return null;
  if (mode === 'live' ? !/^0x[0-9a-f]{2,}$/i.test(m.signature) : m.signature !== SHADOW_UNSIGNED) return null;
  if (!r.params || typeof r.params !== 'object' || (r.params as { coin?: unknown }).coin !== r.coin || paramsHash(r.params) !== m.strategy.paramsHash) return null;
  if (!['running', 'paused', 'stopping', 'stopped'].includes(String(r.status)) || (r.host !== 'desktop' && r.host !== 'tab')) return null;
  if (![r.asset, r.szDecimals, r.leverage, r.startedAt, r.seq, r.fees, r.realised, r.restingFilled, r.entryRealised].every(finite)) return null;
  if (!Array.isArray(r.written) || !Array.isArray(r.cancelling) || !Array.isArray(r.opens) || !Array.isArray(r.journal) || !Array.isArray(r.marks) || !Array.isArray(r.fills) || !Array.isArray(r.funding) || typeof r.head !== 'string') return null;
  const run = raw as PilotRun;
  return journalWhole(run) ? run : null;
}
