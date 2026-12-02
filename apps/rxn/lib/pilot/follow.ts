/**
 * A copy run of the autopilot («Follow»): a leader's fills repeated on the person's account at the budget's share,
 * under the mandate they signed, by the one executor on their computer — the desktop app. Pure, as `runner.ts`:
 * Hyperliquid's word comes in as a view, the orders to send go out as `sends`; the page (`follow-store.ts`) reads, checks
 * each send with the engine's signer before it goes (`engine/pilot-sign.ts`, the gate built here — `followGate`), sends,
 * and hands the answers back here. The arithmetic is the engine's (`engine/copy.ts`, `engine/follow.ts`).
 *
 * - **Each order of the leader, once, in time order** (`leaderOrders`, `seen`): an order filled in parts is one fill to
 *   copy. What it closed becomes a close the copy owes on that market (`exits`, `exitOwed`) and goes **at once** —
 *   reduce-only, whatever the price, the day or the switch, with no price and no leader's position read (the leader's own
 *   fill price stands in for a book not read), and however late; with nothing to close, nothing — the leader's exit never
 *   becomes the follower's entry. **It goes again until it fills**: an IOC that did not fill, a refusal, no answer — after
 *   `CLOSE_AGAIN_MS`, then each wait twice the one before, 5 minutes at most (`closeAgainMs`: never 240 refusals an hour
 *   out of the address's requests); a part filled — the rest on the next look; a new exit of the leader there — at once,
 *   its wait starting again (but never sooner than `CLOSE_AGAIN_MS` after a try that did not fill: a leader leaving in
 *   small parts does not send it at every look); the card says when it goes next. The leader's fill is `seen` only once its close filled;
 *   until then the close is kept with the copy (and through a restart), not with the read. A part under $10 closes all
 *   the copy holds there (`exitOrder`); under $10 even whole beside the person's own coins Hyperliquid takes none — the
 *   card says so (`DUST`). «Stop» ends the tries, and the card tells what was left. What it opened goes through
 *   the mandate's gates (`copyPlan`) and the run's own: the market mixed with a trade by hand (`MIXED`), the leader no
 *   longer copyable (`NOT_COPYABLE`), nothing opening here now (`OFF`), no stop on the losing side (`NO_STOP`). Each skip
 *   is a journal line with its code.
 * - **What closes goes first** (the leader's flip, «Long > Short»): an opening on the side opposite a close the copy owes
 *   on that market waits until that close filled — the close goes in the same look, the opening on the look after its
 *   fill — and after `LATE_MS` is let go (`CLOSE_FIRST`). An opening never trades into the copy's own coins.
 * - **Only an opening waits** for the market's price and the leader's position, and for the word on a stop of the copy
 *   in doubt there — after `LATE_MS` it is let go (`UNREAD`).
 *   **A fill that waits holds the cursor**: the next read starts at the earliest fill still waiting, so a later fill on
 *   another market never moves the read past it.
 * - **An agent's copy opens only what the agent opened** (the leader's fills whose cloid names that agent) — and closes
 *   after any fill of the leader's that reduces their position, by hand too: a way out is followed whoever made it.
 * - **Every opening goes with its stop** in the same action (`normalTpsl`), so the stop rests on Hyperliquid the moment it
 *   fills, with the computer off too; every order IOC — a copy takes.
 * - **Its own count, apart from the person's** (`copyHeld`): what it holds is the answers to its own orders and the fills
 *   of its own stops, never more than the account holds the same way; more there than it bought, and the market is
 *   mixed: nothing more opens there, and a close takes no more than the copy's own.
 * - **Its stops come to what it holds** (`stopsDue`): on every look the copy's stops resting on each market are held
 *   against its own count — taken off when it holds nothing there, whatever the person holds by hand; cut when a part was
 *   closed; added to when a part stands with none. A stop the copy places for others never stands farther than they did.
 * - **It knows its own stops by Hyperliquid's id and their side** (`stopLines`): each stop it placed, by its cloid and —
 *   once the list shows it — by its oid; a long's stop sells, a short's buys, and neither ever counts against the other
 *   side. A fill of one moves the copy's count, its cloid kept or not. **A stop gone from the list that the copy did not
 *   take off may have filled**: its market waits (`doubt`) — no stop placed, no reduce-only sent, **nothing opened**
 *   there (the opening waits, as a flip's) — until **Hyperliquid's own word on it** (`orderStatus`, `stopsTold`):
 *   filled — the copy lets go what filled of it; cancelled by hand, or **by Hyperliquid itself when another order closed
 *   the position it reduced** (`reduceOnlyCanceled` — every full close of the copy's, the leader's flip) — it sold
 *   nothing, and goes back if the copy still holds there. Or its fill read, at once. **Only when Hyperliquid did not
 *   answer**, after `DOUBT_MS` — the account's word on the stop's side (`stopSold`), from what it was last seen at moved
 *   by the copy's own fills since (`venueMoved`): fell by its coins — it filled, and the copy lets those coins go;
 *   nothing moved there — it was taken off, and goes back; **the market mixed meanwhile** — a trade by hand there since it
 *   was last seen, or the account moved and holds more than the copy — what it sold is not known, and it filled: the copy
 *   never keeps in its count coins that may be the person's. **So is a stop it placed that the list has not shown in
 *   `STOP_SEEN_MS`** — an opening's stop leg comes with no oid, and its cloid may not be kept: it may have filled before
 *   any look saw it. Until the list shows it its market waits, and in doubt it stands at the account's position when it
 *   was placed; Hyperliquid is asked by its cloid, and its fill is the order that names, or the one naming no cloid that
 *   sold exactly its coins since — its leg, never more than the copy holds on its side (`stopCoins`: an opening filled in
 *   part) — `stopsNamed`. A stop of the copy never sells what the person bought by hand, and nothing the copy sends after
 *   it does either.
 * - **Its result with its count, in one step**: an answer that moves the count books what it closed from the copy's own
 *   entry (`closedUsd`) in the same step — a close in profit is never a fall on the next look. Hyperliquid's own fills,
 *   read later, bring their fees (`counted`); a fill of its stop, or one its answer never came for, moves the count and
 *   the books then. A fill of its stop beyond what the copy held is not the copy's. A mark not read is the last one seen.
 * - **A price-only step on every look** (`copyBooksStep`): the books move with the mark, so the most loss stops the copy
 *   when the price falls, not on its next fill. At the most loss it closes everything it holds and ends (`LOSS`) — and
 *   sends that close again, ever slower as the leader's exit (`closeAgainMs`), until it holds nothing.
 * - **When it ends** nothing more opens; what it holds stays with its stops on Hyperliquid, as any run's — closing is the
 *   person's, or «Stop all and close»'s, which closes the copy's own coins and never the person's (`followCloseAll`).
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import type { MarketFacts } from '../../engine/allow.ts';
import { closeAll, copyPlan, copyStop, exitOrder, exitOwed, leaderLegs, leaderOrders, type CopyExit, type CopyOrder, type CopySkip, type LeaderFill } from '../../engine/copy.ts';
import { copyableLive, type SignedCopyable } from '../../engine/copyable.ts';
import { copyClose, copyEntry, copyStopPlace, copyUsage } from '../../engine/follow-run.ts';
import {
  CLOSE_AGAIN,
  closeAgainMs,
  closedUsd,
  copyBooksStart,
  copyBooksStep,
  copyHeld,
  copyMandateOf,
  copyOperation,
  dayLostMicro,
  FLAT,
  isCopyCloid,
  microOf,
  openMicroOf,
  positionAfter,
  reducedCoins,
  seqLeft,
  stopCoins,
  stopsDue,
  stopSold,
  stopStatus,
  COPY_TAG,
  type CopyBooks,
  type CopyPosition,
  type FollowParams,
  type FollowSkip,
} from '../../engine/follow.ts';
import { legCloid, type IntentOrder, type LegOutcome, type VenueOrder } from '../../engine/intent.ts';
import { bookClosePlan, bookRetries, type BookTop } from '../../engine/book-close.ts';
import { revokedKey, type MandateNetwork, type SignedMandate } from '../../engine/mandate.ts';
import { closeOutcome, type OpenOrderLite, type OpenView, type PilotHost, type PilotPlace, type RunFill, type RunFunding } from '../../engine/pilot.ts';
import type { PilotGate, PilotGateMarket, PilotRefusal } from '../../engine/pilot-sign.ts';
import { agentOfCloid } from '../agents/tag.ts';
import { heldOf } from './gate.ts';
import { withLine, type JournalLine } from './journal.ts';

/** How long an opening waits for its market's price or the leader's position to be read: then it is let go. A close never waits. */
export const LATE_MS = 10 * 60_000;
/** After a stop was asked for on a market, how long before another is: Hyperliquid's list must show the first. */
export const STOP_WAIT_MS = 10_000;
/** After a stop Hyperliquid did not take, how long before it is asked again. */
export const STOP_AGAIN_MS = 5 * 60_000;
/** After an answer moved the copy's count on a market, how long the account's own word on it waits: a read may lag the answer. */
export const SETTLE_MS = 10_000;
/**
 * How soon a close that did not fill is sent again — after the leader's exit, and once the copy ended at its most loss:
 * the first time. Each try more that does not fill waits twice longer, 5 minutes at most (`engine/follow.ts` `closeAgainMs`).
 */
export const CLOSE_AGAIN_MS = CLOSE_AGAIN.firstMs;
/** How long after one of its stops left the list unexplained a read with no fill of it says it did not fill. */
export const DOUBT_MS = 20_000;
/**
 * How long a stop the copy placed may stay off Hyperliquid's list before it is in doubt: it may have filled before any
 * look saw it — and Hyperliquid tells no oid of an opening's stop leg. Until then its market waits, as for a doubt.
 */
export const STOP_SEEN_MS = 15_000;
/**
 * A close of the copy's left on the book: how long after it was asked off, and the list still shows it, it is
 * asked off again.
 */
export const BOOK_OFF_AGAIN_MS = 10_000;
/**
 * How long a close of the copy's gone from the book may wait for Hyperliquid's word on what it filled (`orderStatus`) and
 * for those fills to be read. Then its line ends with no trade written for it: a fill of its own read later still moves
 * the copy's count by its cloid, and the account's own positions still cut the count (`reconciled`) — the copy never
 * makes up a trade Hyperliquid did not tell.
 */
export const BOOK_WORD_MS = 10 * 60_000;
/** The copy's stops it keeps the story of: those resting or in doubt always, filled or taken off for a day. */
const STOP_LINES_KEPT = 64;
const STOP_LINE_DAY_MS = 86_400_000;
/** How far behind the last fill read each read of the account's fills starts: a fill by hand is matched within it. */
export const MONEY_BACK_MS = 60_000;
/** How long the keys of the leader's fills are kept behind the cursor, to read none twice. */
const SEEN_BACK_MS = 60_000;
const SKIPS_KEPT = 60;
const ENTRIES_KEPT = 400;

/**
 * Why a copy ended: its most loss (`LOSS` — it closes what it holds), its days (`EXPIRED`), «Stop» (`HAND`), «Stop all»
 * (`STOP_ALL`), its key replaced (`KEY`), «Panic» (`PANIC`), the signer refusing what a copy never asks (`REFUSED`),
 * another executor driving it (`ELSEWHERE`), its sequence of orders spent (`SPENT` — it closes what it holds).
 */
export type FollowEnd = 'LOSS' | 'EXPIRED' | 'HAND' | 'STOP_ALL' | 'KEY' | 'PANIC' | 'REFUSED' | 'ELSEWHERE' | 'SPENT';
export type FollowStatus = 'running' | 'stopped';

export type FollowMarket = Readonly<{ coin: string; asset: number; szDecimals: number }>;
/** A step of the copy's money as it keeps it: what the mandate counts, and its market, side and price. */
export type CopyFill = RunFill & Readonly<{ coin: string; price: number }>;
export type FollowSkipLine = Readonly<{ t: number; coin: string; code: FollowSkip | string }>;
/** Coins taken off the copy's count by the account's own word — signed, the side they stood on — at the price they were booked at, until their fills are read. */
export type Outside = Readonly<{ coins: number; price: number; at: number }>;

/**
 * A stop of the copy as it knows it: the order it placed (its cloid; the oid once Hyperliquid's list shows it), **its side**
 * (`long` — the stop of a long: it sells; of a short — it buys), its coins and trigger, the account's position on its
 * market when it was last seen resting — or, never seen, when it was placed — **moved since by the copy's own fills its
 * answers told** (`venue`), and what became of it: `placed` (sent, not on the list yet: its market waits), `rests`,
 * `doubt` (gone from the list with no word of the copy's, or never on it `STOP_SEEN_MS` after it was placed: it may have
 * filled — its market waits until Hyperliquid says what became of it, or its fill is read), `fired` (a fill of it read, or
 * Hyperliquid's word that it filled), `off` (taken off by the copy, cancelled or dropped by Hyperliquid, or gone with no
 * fill and no fall). `seen` — when it was placed or last seen resting: what was traded there since is looked at from
 * then. `at` — when it was placed, last seen resting, or went into doubt from the list; a stop never seen keeps when it
 * was placed. `took` — coins of it taken off the copy's count at its trigger with no fill of it read: a fill of it read
 * later brings only its fee and its price.
 */
export type StopLine = Readonly<{ coin: string; long: boolean; oid: number | null; cloid: string | null; size: number; price: number | null; venue: number | null; state: 'placed' | 'rests' | 'doubt' | 'fired' | 'off'; seen: number; at: number; took: number }>;

/**
 * A close the copy owes on a market after the leader's exits (`exitOwed`), until it fills: the coins, the leader's fills
 * behind it and the latest one's time and price, how often it went, how many of those in a row did not fill (`fails`: the
 * wait before the next grows with them, `closeAgainMs`; a new exit of the leader starts them again), when it last did not
 * (`failedAt`: a new exit keeps it while it is younger than `CLOSE_AGAIN_MS` — `exitNextAt`) and why (`BOOK`, `ORACLE`,
 * `VENUE` — `closeOutcome`'s words; `SIGNER`; `DUST`).
 */
/**
 * A close of the copy's left on the book after Hyperliquid refused it at the market for its oracle, until what
 * it filled is known: by its cloid, its side (`isBuy`), its coins and limit, when it went (`at`), whether the list showed it
 * (`listed`), when the copy asked it off (`offAt`), when the list stopped showing it (`gone`), the coins of its fills read
 * so far (`read`) and Hyperliquid's word on all it filled once it is off the book (`said`). **While one stands on a market
 * no close of the copy's goes there at the market**: it would sell the coins this one may have sold already, and then the
 * person's. It ends once the fills read reach Hyperliquid's word; with that word and its fills still not read after
 * `BOOK_WORD_MS`, by the word — the copy's count moves by what Hyperliquid said it filled (`booksTold`); with no word at
 * all for `BOOK_WORD_MS`, it ends with no trade written, and the account's own positions cut the copy's count where it
 * holds less (`reconciled`).
 */
export type BookLine = Readonly<{ coin: string; cloid: string; isBuy: boolean; size: number; price: number; at: number; listed: boolean; offAt: number | null; gone: number | null; read: number; said: number | null }>;

export type FollowExit = CopyExit & Readonly<{ keys: readonly string[]; time: number; price: number; tries: number; fails: number; failedAt: number | null; why: string | null }>;

/**
 * When a close owed that did not fill goes again: `closeAgainMs` of its tries in a row that did not, after the last —
 * and a new exit of the leader whose count started again, `CLOSE_AGAIN_MS` after a try that did not fill just before it.
 */
const exitNextAt = (e: FollowExit): number => (e.failedAt ?? 0) + closeAgainMs(Math.max(1, e.fails ?? 1));

export type FollowRun = Readonly<{
  v: 1;
  runId: string;
  /** The leader and the agent they run (0 — a trader), and the agent's name for the card. */
  leader: string;
  agent: number;
  name: string | null;
  params: FollowParams;
  mandate: SignedMandate;
  copyable: SignedCopyable;
  markets: readonly FollowMarket[];
  host: PilotHost;
  status: FollowStatus;
  end: FollowEnd | null;
  words: string | null;
  startedAt: number;
  endedAt: number | null;
  seq: number;
  /** Every cloid the copy sent, every leg — written before it went. */
  written: readonly string[];
  /** The cloids of its orders that open: a fill of one adds to its count, a fill of any other only reduces it. */
  entries: readonly string[];
  opens: readonly number[];
  /** The leader's fills are read from this time on: the earliest fill still waiting, else the last one read. */
  cursor: number;
  /** The leader's fills already read, by their key, with their time. */
  seen: Readonly<Record<string, number>>;
  /** Orders of the leader whose opening waits, by the key of each of their fills: 1 — their close was owed already. */
  half: Readonly<Record<string, 0 | 1>>;
  /** Its own count by market, from the answers to its own orders and the fills of its stops. */
  pos: Readonly<Record<string, CopyPosition>>;
  /** The stop bounding each market's position: the farthest of its entries' (all of it counts to there). */
  stops: Readonly<Record<string, number>>;
  /** The prices its stops were placed at, by market: a stop leg whose cloid Hyperliquid did not keep is known by them. */
  stopPrices: Readonly<Record<string, readonly number[]>>;
  /** Its stops by their cloid and Hyperliquid's id, and what became of each: a fill is the copy's by either. */
  stopLines: readonly StopLine[];
  /** The closes it owes after the leader's exits, by market: sent until they fill. */
  exits: Readonly<Record<string, FollowExit>>;
  /** Its closes left on the book until what they filled is known: no close at the market goes on their market meanwhile. */
  bookLines: readonly BookLine[];
  /** When a stop was last asked for on a market: the next is not asked before Hyperliquid's list can show it. */
  stopAt: Readonly<Record<string, number>>;
  /** When an answer last moved its count on a market. */
  movedAt: Readonly<Record<string, number>>;
  /** Markets where the account holds more than the copy: a trade by hand. */
  mixed: readonly string[];
  /** The coins its answers already moved its count by, by cloid: their fills, read later, bring only their fees. */
  counted: Readonly<Record<string, number>>;
  outside: Readonly<Record<string, Outside>>;
  /** The last mark read of each market: what a mark not read stands at. */
  marks: Readonly<Record<string, number>>;
  fills: readonly CopyFill[];
  funding: readonly RunFunding[];
  books: CopyBooks;
  /** Orders of the leader copied and skipped, and the last skips. */
  copied: number;
  skipped: Readonly<Record<string, number>>;
  skips: readonly FollowSkipLine[];
  /** Where the next read of its money starts. */
  readTo: Readonly<{ fills: number; funding: number }>;
  /** When the close of everything it holds was last sent — at its most loss, at «Stop all and close». */
  closeAt: number | null;
  /** How many of those went in a row with nothing of them filled: the wait before the next grows with them (`closeAgainMs`). */
  closeFails: number;
  journal: readonly JournalLine[];
  head: string;
}>;

export type NewFollow = Readonly<{ name: string | null; params: FollowParams; mandate: SignedMandate; copyable: SignedCopyable; markets: readonly FollowMarket[]; host: PilotHost; now: number }>;

export function newFollow(input: NewFollow): FollowRun {
  const run: FollowRun = {
    v: 1,
    runId: input.mandate.runId,
    leader: input.params.leader,
    agent: input.params.agent,
    name: input.name,
    params: input.params,
    mandate: input.mandate,
    copyable: input.copyable,
    markets: input.markets,
    host: input.host,
    status: 'running',
    end: null,
    words: null,
    startedAt: input.now,
    endedAt: null,
    seq: 0,
    written: [],
    entries: [],
    opens: [],
    cursor: input.now,
    seen: {},
    half: {},
    pos: {},
    stops: {},
    stopPrices: {},
    stopLines: [],
    exits: {},
    bookLines: [],
    stopAt: {},
    movedAt: {},
    mixed: [],
    counted: {},
    outside: {},
    marks: {},
    fills: [],
    funding: [],
    books: copyBooksStart(input.now),
    copied: 0,
    skipped: {},
    skips: [],
    readTo: { fills: input.now, funding: input.now },
    closeAt: null,
    closeFails: 0,
    journal: [],
    head: '',
  };
  return withLine(run, input.now, 'start', { leader: run.leader, agent: run.agent, budget: run.params.budgetUsd, loss: run.mandate.maxLossUsd, markets: run.mandate.markets.join(','), rate: run.params.rateTenths });
}

export function endFollow(run: FollowRun, why: FollowEnd, now: number, words: string | null = null): FollowRun {
  if (run.status === 'stopped') return run;
  return withLine({ ...run, status: 'stopped', end: why, endedAt: now, words }, now, 'end', { why });
}

/** A copy written back after a step that awaited: never alive again once it stopped meanwhile. */
export function mergeFollow(now: FollowRun | null, next: FollowRun): FollowRun {
  return now && now.status === 'stopped' && next.status !== 'stopped' ? now : next;
}

/* ------------------------------------------------------------ what it reads -- */

/** A fill of the leader as the copy reads it: the arithmetic's own, its time, a key of its own, the order it filled and the agent its cloid names. */
export type LeaderFillRead = LeaderFill & Readonly<{ time: number; key: string; order: number | null; agent: number | null }>;

/** A leader's fill as `userFillsByTime` answers it; null — not one the copy can read (no position before it, no side). */
export function leaderFillOf(raw: Readonly<Record<string, unknown>>): LeaderFillRead | null {
  const price = Number(raw.px);
  const size = Number(raw.sz);
  const time = Number(raw.time);
  const start = raw.startPosition === undefined || raw.startPosition === null ? Number.NaN : Number(raw.startPosition);
  if (typeof raw.coin !== 'string' || !(price > 0) || !(size > 0) || !Number.isFinite(time) || !Number.isFinite(start) || (raw.side !== 'B' && raw.side !== 'A')) return null;
  return {
    coin: raw.coin,
    isBuy: raw.side === 'B',
    price,
    size,
    startPosition: start,
    time,
    key: `${String(raw.hash ?? '')}:${String(raw.tid ?? raw.oid ?? time)}`,
    order: typeof raw.oid === 'number' && Number.isSafeInteger(raw.oid) ? raw.oid : null,
    agent: agentOfCloid(raw.cloid),
  };
}

/** Hyperliquid's word on the leader and the account now. */
export type FollowView = Readonly<{
  now: number;
  /** The leader's fills since the cursor, their capital and their positions now; null — not read. */
  leaderFills: readonly LeaderFillRead[] | null;
  leaderCapitalUsd: number | null;
  leaderPositions: ReadonlyMap<string, number> | null;
  /** The leader's «Copyable» on RXN's list: true — listed; false — withdrawn or never said; null — the list did not answer. Only `true` opens. */
  copyableListed: boolean | null;
  /** The account's positions and open orders; null — not read. */
  positions: ReadonlyMap<string, number> | null;
  orders: readonly OpenOrderLite[] | null;
  mid: (coin: string) => number | null;
  mark: (coin: string) => number | null;
  /** The fee of a taker's order, as a fraction: the copy's every order and its stop's exit. */
  exitRate: number;
  /** The switch is on, this page drives, trading is open, no «Panic». */
  open: boolean;
  /**
   * Markets where a close of the copy's on the book was asked off, or sent, after `orders` were read: what rests
   * there and what it filled are not known from that list. Absent — none.
   */
  stale?: ReadonlySet<string>;
}>;

/**
 * What a place is for: an opening after the leader, a close after them, the close at its most loss, a stop of its own
 * count, «Stop all and close», and one of those closes left on the book after Hyperliquid refused it at the market for its
 * oracle (`book`).
 */
export type FollowWhy = 'copy' | 'close' | 'loss' | 'stop' | 'stop_all' | 'book';

export type FollowSend =
  | Readonly<{ kind: 'place'; op: `0x${string}`; coin: string; place: PilotPlace; opens: boolean; why: FollowWhy }>
  /** Its own stops off: by their cloid, or — a stop leg whose cloid Hyperliquid did not keep — by Hyperliquid's id. One kind a send. `stops` — their oids, in the same order: those taken off are no longer in doubt. */
  | Readonly<{ kind: 'cancel'; coin: string; cloids: readonly string[]; oids?: readonly number[]; stops?: readonly number[]; book?: true }>;

export type FollowStep = Readonly<{ run: FollowRun; sends: readonly FollowSend[] }>;

const lotOf = (m: FollowMarket) => 10 ** -m.szDecimals;
const posOf = (run: FollowRun, coin: string): CopyPosition => run.pos[coin] ?? FLAT;
const without = <T,>(record: Readonly<Record<string, T>>, key: string): Readonly<Record<string, T>> => Object.fromEntries(Object.entries(record).filter(([k]) => k !== key));
const samePrice = (a: number, b: number) => Math.abs(a - b) <= Math.max(Math.abs(a), Math.abs(b)) * 1e-9;
/** Whether the copy holds anything by its own count. */
const holds = (run: FollowRun) => run.markets.some((m) => Math.abs(posOf(run, m.coin).coins) >= lotOf(m) / 2);
/** Whether a copy that ended still closes what it holds: at its most loss, with its sequence spent. */
const closing = (run: FollowRun) => run.status === 'stopped' && (run.end === 'LOSS' || run.end === 'SPENT') && holds(run);

function skipped(run: FollowRun, t: number, coin: string, code: FollowSkip | string, detail: Readonly<Record<string, string | number | null>> = {}): FollowRun {
  const skips = [...run.skips, { t, coin, code }];
  return withLine({ ...run, skipped: { ...run.skipped, [code]: (run.skipped[code] ?? 0) + 1 }, skips: skips.length > SKIPS_KEPT ? skips.slice(-SKIPS_KEPT) : skips }, t, 'skip', { coin, code, ...detail });
}

/**
 * What every position of the copy stands at now, in micro-USDC: at the mark read, else the last one seen, else its entry —
 * never a zero for a mark not read. On a market whose stop is in doubt, no worse than the stop's trigger: coins its stop may
 * have sold are not a fall below it until its fill says so.
 */
function openNow(run: FollowRun, mark: (coin: string) => number | null): number {
  const holding = run.markets.map((m) => ({ coin: m.coin, pos: posOf(run, m.coin) }));
  const at = (coin: string) => {
    const now = mark(coin) ?? run.marks[coin] ?? posOf(run, coin).entry;
    const coins = posOf(run, coin).coins;
    /* A stop in doubt bounds only the side it stands on: a long's stop never sold a short. */
    const line = run.stopLines.find((l) => l.coin === coin && l.state === 'doubt' && l.price !== null && l.long === coins > 0);
    return !line ? now : coins > 0 ? Math.max(now, line.price!) : Math.min(now, line.price!);
  };
  return openMicroOf(holding, at) ?? run.books.netMicro - run.books.realizedMicro;
}

/** One more step of the books, with what is open after it. */
function booked(run: FollowRun, time: number, mark: (coin: string) => number | null, step: Readonly<{ closedUsd?: number; feeUsd?: number; rxnFeeUsd?: number; fundingUsd?: number }> = {}): FollowRun {
  return {
    ...run,
    books: copyBooksStep(
      run.books,
      { time, closedMicro: microOf(step.closedUsd ?? 0), exchangeFeeMicro: microOf(step.feeUsd ?? 0), rxnFeeMicro: Math.max(0, microOf(step.rxnFeeUsd ?? 0)), fundingMicro: microOf(step.fundingUsd ?? 0), openMicro: openNow(run, mark) },
      run.params.authorBps,
    ),
  };
}

/** The copy's count on a market moved by a fill of its own, its closed result — from its own entry — with it. */
function moved(run: FollowRun, coin: string, fill: Readonly<{ isBuy: boolean; size: number; price: number }>): Readonly<{ run: FollowRun; closedUsd: number }> {
  const own = posOf(run, coin);
  const pos = positionAfter(own, fill);
  const stops = pos.coins === 0 ? without(run.stops, coin) : run.stops;
  return { run: { ...run, pos: { ...run.pos, [coin]: pos }, stops }, closedUsd: closedUsd(own, fill) };
}

/** The copy's stops resting on a market: reduce-only triggers carrying its cloid — or none, at a price it placed a stop at. */
function ownStops(run: FollowRun, orders: readonly OpenOrderLite[], coin: string): readonly OpenOrderLite[] {
  const prices = run.stopPrices[coin] ?? [];
  return orders.filter((o) => o.coin === coin && o.reduceOnly && o.trigger && (isCopyCloid(o.cloid, run.runId) || (o.cloid === null && typeof o.triggerPx === 'number' && prices.some((p) => samePrice(p, o.triggerPx as number)))));
}

/** The copy's closes left on the book: reduce-only limits resting on a market, carrying its cloid — never a stop. */
function ownBooks(run: FollowRun, orders: readonly OpenOrderLite[], coin: string): readonly OpenOrderLite[] {
  return orders.filter((o) => o.coin === coin && o.reduceOnly && !o.trigger && isCopyCloid(o.cloid, run.runId));
}

const stopKey = (o: OpenOrderLite) => o.cloid ?? `oid:${o.oid}`;

/** The copy's closes on the book on a market whose fills are not all known yet. */
const bookLinesOn = (run: FollowRun, coin: string) => (run.bookLines ?? []).filter((l) => l.coin === coin);

/**
 * Before a close of the copy's at the market on a market where one of its closes still stands on the book: that
 * one comes off first — asked off by its cloid, again after `BOOK_OFF_AGAIN_MS` while the list still shows it — and the
 * close at the market waits until what it filled is known (`booksTold`). `waits` — a close of the copy's on the book is
 * there: nothing at the market goes this look.
 */
function bookFirst(run0: FollowRun, view: FollowView, coin: string): Readonly<{ run: FollowRun; sends: readonly FollowSend[]; waits: boolean }> {
  const lines = bookLinesOn(run0, coin);
  if (lines.length === 0) return { run: run0, sends: [], waits: false };
  const listed = new Set((view.orders ?? []).filter((o) => o.coin === coin && o.cloid !== null).map((o) => o.cloid!.toLowerCase()));
  const off = lines.filter((l) => listed.has(l.cloid) && (l.offAt === null || view.now - l.offAt >= BOOK_OFF_AGAIN_MS));
  if (off.length === 0) return { run: run0, sends: [], waits: true };
  const cloids = new Set(off.map((l) => l.cloid));
  const run = withLine({ ...run0, bookLines: run0.bookLines.map((l) => (cloids.has(l.cloid) ? { ...l, offAt: view.now } : l)) }, view.now, 'book_first', { coin, n: off.length });
  return { run, sends: [{ kind: 'cancel', coin, cloids: off.map((l) => l.cloid), book: true }], waits: true };
}

/**
 * Hyperliquid's list against the copy's closes on the book: one it shows is there (`listed`); one it no longer shows —
 * or never showed `STOP_SEEN_MS` after it went — is off the book (`gone`): filled or taken off, and what it filled is
 * asked of Hyperliquid (`booksToAsk`) and read with the copy's money.
 */
function booksSeen(run: FollowRun, view: FollowView): FollowRun {
  if (!view.orders || (run.bookLines ?? []).length === 0) return run;
  const listed = new Set(view.orders.filter((o) => o.cloid !== null).map((o) => o.cloid!.toLowerCase()));
  let changed = false;
  const lines = run.bookLines.map((l) => {
    if (listed.has(l.cloid)) {
      if (l.listed && l.gone === null) return l;
      changed = true;
      return { ...l, listed: true, gone: null };
    }
    if (l.gone !== null || (!l.listed && view.now - l.at < STOP_SEEN_MS)) return l;
    changed = true;
    return { ...l, gone: view.now };
  });
  return changed ? { ...run, bookLines: lines } : run;
}

/** A cancel of the copy's stops: by cloid, and — apart, one kind an action — by Hyperliquid's id for those without. */
function cancelSends(coin: string, stops: readonly OpenOrderLite[]): readonly FollowSend[] {
  const byCloid = stops.filter((o) => o.cloid !== null);
  const byOid = stops.filter((o) => o.cloid === null);
  return [
    ...(byCloid.length ? [{ kind: 'cancel' as const, coin, cloids: byCloid.map((o) => o.cloid!), stops: byCloid.map((o) => o.oid) }] : []),
    ...(byOid.length ? [{ kind: 'cancel' as const, coin, cloids: [], oids: byOid.map((o) => o.oid), stops: byOid.map((o) => o.oid) }] : []),
  ];
}

/**
 * Whether a market waits: a stop of the copy there left the list unexplained, and what it sold is not read yet — or one it
 * placed is not on the list yet: it may have filled before any look saw it. Nothing reduce-only goes there meanwhile.
 */
const doubted = (run: FollowRun, coin: string) => run.stopLines.some((l) => l.coin === coin && (l.state === 'doubt' || l.state === 'placed'));
/** Whether a stop of the copy on a market is in doubt: what it holds there is not known — an opening there waits (`half`). */
const inDoubt = (run: FollowRun, coin: string) => run.stopLines.some((l) => l.coin === coin && l.state === 'doubt');

/** The stop lines kept: every one placed, resting or in doubt; those done for a day — the latest of them first to stay. */
function keptLines(lines: readonly StopLine[], now: number): readonly StopLine[] {
  const live = lines.filter((l) => l.state === 'placed' || l.state === 'rests' || l.state === 'doubt');
  const done = lines.filter((l) => (l.state === 'fired' || l.state === 'off') && now - l.at < STOP_LINE_DAY_MS);
  return [...live, ...done.slice(-Math.max(0, STOP_LINES_KEPT - live.length))];
}

/**
 * Hyperliquid's list against the stops the copy knows (`stopLines`): each of its stops resting is known by its oid from
 * now on — matched by its oid, its cloid, or the trigger of a stop placed and not seen yet. **A stop it knew resting that
 * is gone, and was not taken off by the copy, is in doubt**: it may have filled, and its market waits for its fill to be
 * read. **So is one it placed that the list has not shown in `STOP_SEEN_MS`** — it may have filled before any look saw it,
 * with neither its oid told nor its cloid kept — at the account's position when it was placed.
 */
function stopsRead(run0: FollowRun, view: FollowView): FollowRun {
  if (!view.orders) return run0;
  let run = run0;
  let lines = [...run.stopLines];
  for (const m of run.markets) {
    const venue = view.positions ? (view.positions.get(m.coin) ?? 0) : null;
    const seen = new Set<number>();
    for (const o of ownStops(run, view.orders, m.coin)) {
      seen.add(o.oid);
      /* By its oid, its cloid, or — never seen yet, placed or in doubt for it — its trigger. */
      const i = lines.findIndex((l) => l.coin === m.coin && (l.oid === o.oid || (o.cloid !== null && l.cloid === o.cloid) || (l.oid === null && (l.state === 'placed' || l.state === 'doubt') && l.price !== null && typeof o.triggerPx === 'number' && samePrice(l.price, o.triggerPx))));
      const line = i >= 0 ? lines[i]! : null;
      /* A list behind a fill read or a cancel answered: what it says of this stop is already known. */
      if (line && (line.state === 'fired' || line.state === 'off')) {
        if (line.oid === null) lines[i] = { ...line, oid: o.oid };
        continue;
      }
      const next: StopLine = { coin: m.coin, long: o.side === 'sell', oid: o.oid, cloid: o.cloid ?? line?.cloid ?? null, size: o.size, price: o.triggerPx ?? line?.price ?? null, venue: venue ?? line?.venue ?? null, state: 'rests', seen: view.now, at: view.now, took: 0 };
      if (line) lines[i] = next;
      else lines.push(next);
    }
    lines = lines.map((l) => {
      if (l.coin !== m.coin) return l;
      const gone = l.state === 'rests' && l.oid !== null && !seen.has(l.oid);
      const unseen = l.state === 'placed' && view.now - l.at >= STOP_SEEN_MS;
      if (!gone && !unseen) return l;
      run = withLine(run, view.now, gone ? 'stop_doubt' : 'stop_unseen', { coin: m.coin, oid: l.oid, size: l.size, venue: l.venue });
      return gone ? { ...l, state: 'doubt', at: view.now } : { ...l, state: 'doubt' };
    });
  }
  return { ...run, stopLines: keptLines(lines, view.now) };
}

/** The orders a step sends, each with its operation id written before it goes; null — the copy's sequence is spent. */
function placed(run: FollowRun, now: number, coin: string, place: PilotPlace, opens: boolean, why: FollowWhy): Readonly<{ run: FollowRun; send: FollowSend }> | null {
  const left = seqLeft(run.seq);
  if (opens ? !left.opens : !left.any) return null;
  const seq = run.seq + 1;
  const op = copyOperation(run.agent, run.runId, seq);
  const cloids = place.orders.map((_, i) => legCloid(op, i).toLowerCase());
  const entries = opens ? [...run.entries, cloids[0]!] : run.entries;
  const stopPx = place.orders.flatMap((o) => ('trigger' in o.kind ? [Number(o.kind.trigger.triggerPx)] : []));
  const next: FollowRun = {
    ...run,
    seq,
    written: [...run.written, ...cloids],
    entries: entries.length > ENTRIES_KEPT ? entries.slice(-ENTRIES_KEPT) : entries,
    opens: opens ? [...run.opens, now] : run.opens,
    stopPrices: stopPx.length ? { ...run.stopPrices, [coin]: [...new Set([...(run.stopPrices[coin] ?? []), ...stopPx])] } : run.stopPrices,
    stopAt: stopPx.length ? { ...run.stopAt, [coin]: now } : run.stopAt,
  };
  return { run: next, send: { kind: 'place', op, coin, place, opens, why } };
}

/**
 * The copy's stops against its own count, market by market (`stopsDue`): off where it holds nothing — whatever the account
 * holds there by hand; cut where it holds less; one more where a part has none. `busy` — markets an order of this look is
 * on its way to: their stops wait for its answer.
 */
function stopsLook(run0: FollowRun, view: FollowView, busy: ReadonlySet<string>): FollowStep {
  let run = run0;
  const sends: FollowSend[] = [];
  if (!view.orders) return { run, sends };
  for (const m of run.markets) {
    if (busy.has(m.coin)) continue;
    const own = posOf(run, m.coin).coins;
    const flat = Math.abs(own) < lotOf(m) / 2;
    const mine = ownStops(run, view.orders, m.coin);
    /* A stop that covers the copy: on the side that reduces it, one Hyperliquid names a stop. */
    const covers = flat ? [] : mine.filter((o) => (o.side === 'sell') === own > 0 && o.tpsl === 'sl');
    const due = stopsDue(flat ? 0 : own, covers.map((o) => ({ key: stopKey(o), size: o.size, price: o.triggerPx ?? null })), m.szDecimals);
    const off = mine.filter((o) => !covers.includes(o) || due.cancel.includes(stopKey(o)));
    sends.push(...cancelSends(m.coin, off));
    /* Its close left on the book closes the copy's own coins only: off where it holds nothing, on the side that
       would not reduce it, or asking more than it holds — the next close of the copy's puts it back at its count. */
    const books = ownBooks(run, view.orders, m.coin);
    const reduces = own > 0 ? 'sell' : 'buy';
    if (books.length > 0 && (flat || books.some((o) => o.side !== reduces) || books.reduce((sum, o) => sum + o.size, 0) > Math.abs(own) + lotOf(m) / 2)) {
      run = withLine(run, view.now, 'book_off', { coin: m.coin, n: books.length, held: own });
      sends.push({ kind: 'cancel', coin: m.coin, cloids: books.map((o) => o.cloid!), book: true });
    }
    if (flat && mine.length === 0 && (run.stopPrices[m.coin]?.length ?? 0) > 0 && !run.stopLines.some((l) => l.coin === m.coin && (l.state === 'placed' || l.state === 'doubt'))) run = { ...run, stopPrices: without(run.stopPrices, m.coin) };
    /* A stop of its own left the list unexplained: what the copy holds there is not known until its fill is read — none placed on top. */
    if (!due.place || doubted(run, m.coin) || view.now - (run.stopAt[m.coin] ?? 0) < STOP_WAIT_MS) continue;
    const price = due.place.price ?? run.stops[m.coin] ?? null;
    const place = price === null ? null : copyStopPlace({ long: own > 0, stop: price, coins: due.place.coins, szDecimals: m.szDecimals });
    const out = place ? placed(run, view.now, m.coin, place, false, 'stop') : null;
    if (!out) continue;
    run = withLine(out.run, view.now, 'stop_cut', { coin: m.coin, size: place!.orders[0]!.size, stop: price, held: own });
    sends.push(out.send);
  }
  return { run, sends };
}

/**
 * Its own count against the account's: never more than it holds the same way; more there — a trade by hand. What the
 * account's own word takes off the copy's count — its stop, a liquidation, a sale by hand of more than the person's own
 * — is closed in the books in the same step, at the price now, and kept (`outside`) until its fill says what it sold at.
 */
function reconciled(run0: FollowRun, view: FollowView): FollowRun {
  let run = run0;
  if (!view.positions) return run;
  const now = view.now;
  for (const m of run.markets) {
    /* A read may lag the answer that just moved the count: the account's word on this market waits. */
    if (now - (run.movedAt[m.coin] ?? 0) < SETTLE_MS) continue;
    const own = posOf(run, m.coin);
    const venue = view.positions.get(m.coin) ?? 0;
    const held = copyHeld(own.coins, venue, lotOf(m));
    if (Math.abs(held.coins - own.coins) >= lotOf(m) / 2) {
      const gone = Math.abs(own.coins) - Math.abs(held.coins);
      const price = view.mid(m.coin) ?? view.mark(m.coin) ?? run.marks[m.coin] ?? own.entry;
      const fill = { isBuy: own.coins < 0, size: gone, price };
      const out = moved(run, m.coin, fill);
      const before = out.run.outside[m.coin];
      const coins = (before?.coins ?? 0) + Math.sign(own.coins) * gone;
      const outside: Outside = { coins, price: before ? (Math.abs(before.coins) * before.price + gone * price) / Math.abs(coins) : price, at: now };
      const row: CopyFill = { time: now, closedPnl: out.closedUsd, fee: 0, builderFee: 0, key: `outside:${m.coin}:${now}`, side: fill.isBuy ? 'buy' : 'sell', size: gone, coin: m.coin, price };
      run = booked({ ...out.run, outside: { ...out.run.outside, [m.coin]: outside }, fills: [...out.run.fills, row] }, now, view.mark, { closedUsd: out.closedUsd });
      run = withLine(run, now, 'closed_outside', { coin: m.coin, was: own.coins, now: held.coins, price });
    }
    const wasMixed = run.mixed.includes(m.coin);
    if (held.mixed && !wasMixed) run = withLine({ ...run, mixed: [...run.mixed, m.coin] }, now, 'mixed', { coin: m.coin });
    if (!held.mixed && wasMixed) run = withLine({ ...run, mixed: run.mixed.filter((c) => c !== m.coin) }, now, 'unmixed', { coin: m.coin });
  }
  return run;
}

/**
 * What of the copy's count on a market its closes on the book stand for at «Stop all and close», by the orders
 * just read: `listed` — coins its closes the list shows resting there will sell (what each asked, less its fills already
 * read; one the copy has no line for — what rests of it); `unknown` — coins of its closes gone from the book whose fill
 * is not read yet: they may have sold that much already (Hyperliquid's word on it, else all it asked, less what was
 * read). Null — the list not read, or read before a close of the copy's on the book there was asked off or sent
 * (`stale`): a close of its own may rest there — one the copy has no line for too, left before the copy kept lines — and
 * a close at the market beside it could fill as well and sell the person's coins.
 */
function bookAside(run: FollowRun, view: FollowView, coin: string): Readonly<{ listed: number; unknown: number }> | null {
  const lines = bookLinesOn(run, coin);
  const orders = view.orders;
  if (!orders || view.stale?.has(coin)) return null;
  const resting = ownBooks(run, orders, coin);
  const there = new Set(resting.map((o) => o.cloid!.toLowerCase()));
  let listed = resting.filter((o) => !lines.some((l) => l.cloid === o.cloid!.toLowerCase())).reduce((sum, o) => sum + o.size, 0);
  let unknown = 0;
  for (const l of lines) {
    if (there.has(l.cloid)) listed += Math.max(0, l.size - l.read);
    else unknown += Math.max(0, (l.said ?? l.size) - l.read);
  }
  return { listed, unknown };
}

/** Why «Stop all and close» leaves a copy's market (or a part of it) as it is: a close of its own rests there, or one's fill is not read. */
export type FollowAside = 'ON_BOOK' | 'UNREAD';

/**
 * «Stop all and close» on a market where closes of the copy's stand on the book, or went from it with their fill not read
 * (`bookAside`): what they stand for stays aside — a close resting there is that close and stays; one whose fill
 * is unknown may have sold its coins already — and only the rest of the copy's count goes at the market. Nothing of that
 * rest — `aside` says why the market is still open; else the close of the rest, and why a part stays open.
 */
function stopAllOf(run: FollowRun, view: FollowView, order: CopyOrder): Readonly<{ order: CopyOrder | null; aside: FollowAside | null }> {
  const m = run.markets.find((x) => x.coin === order.coin);
  const aside = bookAside(run, view, order.coin);
  if (!m) return { order, aside: null };
  if (aside === null) return { order: null, aside: 'UNREAD' };
  const why: FollowAside | null = aside.unknown >= lotOf(m) / 2 ? 'UNREAD' : aside.listed >= lotOf(m) / 2 ? 'ON_BOOK' : null;
  if (why === null) return { order, aside: null };
  const own = posOf(run, order.coin).coins;
  const rest = Math.abs(own) - aside.listed - aside.unknown;
  const price = view.mid(order.coin) ?? view.mark(order.coin) ?? run.marks[order.coin] ?? posOf(run, order.coin).entry;
  const out = rest >= lotOf(m) / 2 ? closeAll([{ coin: order.coin, size: Math.sign(own) * rest, szDecimals: m.szDecimals, price }])[0] : undefined;
  return { order: out ?? null, aside: why };
}

/**
 * A reduce-only close, at the market, of everything the copy holds by its own count — never the account's. A market in
 * doubt waits for its stop's fill. A market where a close of the copy's stands on the book waits for what it
 * filled: at its most loss that one comes off first (`bookFirst`); at «Stop all and close» it stays — it is that close —
 * and only what it does not stand for goes at the market (`stopAllOf`).
 */
function closesOf(run0: FollowRun, view: FollowView, why: 'loss' | 'stop_all', orders: readonly CopyOrder[], aside: Record<string, FollowAside> = {}): FollowStep {
  let run = run0;
  const sends: FollowSend[] = [];
  for (const order0 of orders) {
    let order = order0;
    if (doubted(run, order.coin)) continue;
    if (why === 'stop_all') {
      const own = stopAllOf(run, view, order);
      if (own.aside) aside[order.coin] = own.aside;
      if (!own.order) continue;
      order = own.order;
    }
    const first = why === 'stop_all' ? { run, sends: [], waits: false } : bookFirst(run, view, order.coin);
    if (first.waits) {
      run = first.run;
      sends.push(...first.sends);
      continue;
    }
    const out = placed(run, view.now, order.coin, copyClose(order), false, why);
    if (!out) break;
    run = out.run;
    sends.push(out.send);
  }
  return { run: sends.some((s) => s.kind === 'place') ? { ...run, closeAt: view.now, closeFails: (run.closeFails ?? 0) + 1 } : run, sends };
}

const ownPositions = (run: FollowRun, view: FollowView) =>
  run.markets.flatMap((m) => {
    const pos = posOf(run, m.coin);
    const price = view.mid(m.coin) ?? view.mark(m.coin) ?? run.marks[m.coin] ?? pos.entry;
    return pos.coins !== 0 && price > 0 ? [{ coin: m.coin, size: pos.coins, szDecimals: m.szDecimals, price }] : [];
  });

/**
 * «Stop all and close» for a copy: a reduce-only close of what the copy holds by its own count, market by market — the
 * person's own coins on the same market are not the copy's and stay. Its stops come off on the look after, with its count.
 * `waits` — markets where a stop of its own left the list unexplained: nothing is sent there until its fill is read.
 * `aside` — markets where closes of its own on the book stand for some of its coins, by the orders in `view`,
 * read just before: `ON_BOOK` — one rests there, and stays: that is its close (Hyperliquid's list shows it now, so the
 * person is told what is true); `UNREAD` — one went from the book and what it filled is not read yet: those coins are
 * not sold at the market beside it; or the orders were not read at all, or read before a close of its own on the book
 * there was asked off or sent (`stale`): nothing goes at the market there, as a close of its own may rest beside it. Only the rest of the count goes at the market; a market with no send in `sends` and
 * a word in `aside` is still open for that reason.
 */
export function followCloseAll(run: FollowRun, view: FollowView): FollowStep & Readonly<{ waits: readonly string[]; aside: Readonly<Record<string, FollowAside>> }> {
  const orders = closeAll(ownPositions(run, view));
  const aside: Record<string, FollowAside> = {};
  const step = closesOf(run, view, 'stop_all', orders, aside);
  return { ...step, waits: orders.filter((o) => doubted(run, o.coin)).map((o) => o.coin), aside };
}

/**
 * A close owed that filled, or has nothing left to close: gone, and the leader's fills behind it seen — but for a fill
 * whose opening still waits (a flip, `half`): it comes back on the next read for its opening, and is seen once that is done.
 */
function exitDone(run: FollowRun, coin: string, now: number, why: string): FollowRun {
  const exit = run.exits[coin];
  if (!exit) return run;
  const seen = { ...run.seen };
  for (const key of exit.keys) if (run.half[key] === undefined) seen[key] = exit.time;
  return withLine({ ...run, seen, exits: without(run.exits, coin) }, now, 'exit_done', { coin, why, tries: exit.tries });
}

/**
 * The closes the copy owes, market by market: each goes — reduce-only, at the book's price, the mark, the last mark seen
 * or the leader's own — until it fills, never more than the copy's own count. One that did not fill waits `CLOSE_AGAIN_MS`,
 * and each time more it does not, twice as long — 5 minutes at most (`closeAgainMs`); a part filled — the rest at once. A
 * market in doubt waits for its stop's fill; one an opening of this very look is on its way to (`busy`) waits for its
 * answer — its coins are owed too, and counted once they are the copy's. Nothing left on that side — done.
 */
function exitsLook(run0: FollowRun, view: FollowView, busy: ReadonlySet<string>): FollowStep {
  let run = run0;
  const sends: FollowSend[] = [];
  const now = view.now;
  for (const m of run.markets) {
    const exit = run.exits[m.coin];
    if (!exit || busy.has(m.coin) || doubted(run, m.coin)) continue;
    const own = posOf(run, m.coin);
    const price = view.mid(m.coin) ?? view.mark(m.coin) ?? run.marks[m.coin] ?? exit.price;
    const out = exitOrder({ coin: m.coin, owed: exit, held: own.coins, venue: view.positions ? (view.positions.get(m.coin) ?? 0) : null, market: { szDecimals: m.szDecimals, price } });
    if (out === null) {
      run = exitDone(run, m.coin, now, 'NO_POSITION');
      continue;
    }
    if (out.skip !== null) {
      if (exit.why !== out.skip) run = skipped({ ...run, exits: { ...run.exits, [m.coin]: { ...exit, why: out.skip } } }, now, m.coin, out.skip, { leg: 'close' });
      continue;
    }
    if (exit.failedAt !== null && now < exitNextAt(exit)) continue;
    /* Its close on the book there first: off, and what it filled known — only then a close at the market. */
    const first = bookFirst(run, view, m.coin);
    if (first.waits) {
      run = first.run;
      sends.push(...first.sends);
      continue;
    }
    const sent = placed(run, now, m.coin, copyClose(out.order), false, 'close');
    if (!sent) continue;
    run = withLine({ ...sent.run, exits: { ...sent.run.exits, [m.coin]: { ...exit, tries: exit.tries + 1 } } }, now, 'copy_close', { coin: m.coin, size: out.order.size, owed: exit.coins, try: exit.tries + 1 });
    sends.push(sent.send);
  }
  return { run, sends };
}

/**
 * One look of the copy: its stops against Hyperliquid's list, its own count against the account's, the books at the mark,
 * its most loss and its days, then the leader's new orders in time order — each close owed at once, each opening through
 * its gates — the closes it owes, and its stops against its count. **What closes goes before what opens on the other
 * side**: an opening of the side opposite a close the copy owes there (the leader's flip, «Long > Short») waits until that
 * close filled — it goes in this very look, and the opening on the look after its fill; never into the copy's own coins.
 */
export function followTick(run0: FollowRun, view: FollowView): FollowStep {
  const now = view.now;
  let run = run0;
  const sends: FollowSend[] = [];
  /* The marks read now are what a mark not read stands at later. */
  const marks = { ...run.marks };
  for (const m of run.markets) {
    const mark = view.mark(m.coin) ?? view.mid(m.coin);
    if (mark !== null && mark > 0) marks[m.coin] = mark;
  }
  run = { ...run, marks };
  run = stopsRead(run, view);
  run = booksSeen(run, view);
  run = reconciled(run, view);

  if (run.status === 'stopped') {
    /* Ended: it only reduces. Still holding at its most loss — the close goes again; its stops follow its count. */
    if (holds(run)) run = booked(run, now, view.mark);
    /* The closes it owed when it stopped are tried no more: the card says what is left, until that side is gone. */
    for (const [coin, exit] of Object.entries(run.exits)) {
      const m = run.markets.find((x) => x.coin === coin);
      const coins = posOf(run, coin).coins;
      if (!m || Math.abs(coins) < lotOf(m) / 2 || coins > 0 !== exit.long) run = exitDone(run, coin, now, 'GONE');
    }
    const again = closing(run) && now - (run.closeAt ?? 0) >= closeAgainMs(run.closeFails ?? 1) ? closesOf(run, view, 'loss', closeAll(ownPositions(run, view))) : { run, sends: [] };
    const stops = stopsLook(again.run, view, new Set(again.sends.map((s) => s.coin)));
    return { run: stops.run, sends: [...again.sends, ...stops.sends] };
  }

  /* A price-only step: the books at the mark now, between fills too. */
  run = booked(run, now, view.mark);

  /* Its most loss: everything it holds closed, reduce-only, and the copy ends. Its sequence spent: the same. */
  const lostUsd = run.books.deepestMicro / 1e6;
  const stop = copyStop(lostUsd, run.mandate.maxLossUsd, ownPositions(run, view));
  const spent = !seqLeft(run.seq).opens;
  if (stop.stopped || spent) {
    const out = closesOf(run, view, 'loss', stop.stopped ? stop.closes : closeAll(ownPositions(run, view)));
    const ended = endFollow(out.run, stop.stopped ? 'LOSS' : 'SPENT', now);
    const stops = stopsLook(ended, view, new Set(out.sends.map((s) => s.coin)));
    return { run: stops.run, sends: [...out.sends, ...stops.sends] };
  }
  if (now >= run.mandate.validUntil || now >= run.mandate.keyValidUntil) {
    const stops = stopsLook(endFollow(run, 'EXPIRED', now), view, new Set());
    return { run: stops.run, sends: stops.sends };
  }

  const copyableOk = view.copyableListed === true && copyableLive(run.copyable, now) === null;
  const opensHere = view.open && run.status === 'running';
  /* A fill of the leader whose close the copy still owes is the copy's to keep, not the read's: never planned twice. */
  const owedKey = (key: string) => Object.values(run.exits).some((e) => e.keys.includes(key));
  const fresh = (view.leaderFills ?? []).filter((f) => f.time >= run.startedAt && run.seen[f.key] === undefined && (run.half[f.key] !== undefined || !owedKey(f.key)));
  /* What this look already sent to open, counted for the next fill of the same look. */
  const pending = new Map<string, number>();
  let waits: number | null = null;
  for (const fill of leaderOrders(fresh)) {
    const market = run.markets.find((m) => m.coin === fill.coin) ?? null;
    const legs = leaderLegs(fill);
    const wasHalf = run.half[fill.key];
    let did = false;

    /* The way out: what it closed of the leader, the same share of the copy's own — a close owed, sent below until it fills. */
    if (legs && legs.closes > 0 && market && wasHalf === undefined) {
      const held = posOf(run, fill.coin).coins + (pending.get(fill.coin) ?? 0);
      const before = run.exits[fill.coin] ?? null;
      const owes = exitOwed(fill, held, before);
      if (owes && owes !== before) {
        const same = before !== null && before.long === owes.long;
        if (before && !same) run = exitDone(run, fill.coin, now, 'SIDE');
        /*
         * A new exit of the leader starts the count again: the tries before it that did not fill are not its own, and the
         * wait they grew to goes with them. It goes at once — unless the last of them did not fill sooner than
         * `CLOSE_AGAIN_MS` ago: then `CLOSE_AGAIN_MS` after it, the first wait, so a leader leaving in small parts never
         * sends the copy's close at every look.
         */
        const recent = same && before.failedAt !== null && now - before.failedAt < CLOSE_AGAIN_MS;
        const exit: FollowExit = { long: owes.long, coins: owes.coins, keys: [...(same ? before.keys : []), ...fill.keys], time: Math.max(same ? before.time : 0, fill.time), price: fill.price, tries: same ? before.tries : 0, fails: 0, failedAt: recent ? before.failedAt : null, why: same ? before.why : null };
        run = withLine({ ...run, exits: { ...run.exits, [fill.coin]: exit } }, now, 'exit_owed', { coin: fill.coin, coins: exit.coins, leader: fill.key });
        did = true;
      }
    }

    /* The opening: only what the leader's agent opened, through the mandate's gates — once what they need is read. */
    if (legs && legs.opens > 0 && (run.agent === 0 || fill.agent === run.agent)) {
      const price = market ? view.mid(fill.coin) : null;
      const leaderNow = view.leaderPositions ? (view.leaderPositions.get(fill.coin) ?? 0) : null;
      /* A close the copy owes on the other side of this market goes first: an opening never trades into the copy's own coins. */
      const owed = market ? run.exits[fill.coin] : undefined;
      const closeFirst = owed !== undefined && owed.long !== (legs.opensLong === true);
      /* A stop of the copy there in doubt: what it holds there is not known until Hyperliquid says what became of the stop. */
      const doubt = market !== null && inDoubt(run, fill.coin);
      if (market && (price === null || leaderNow === null || closeFirst || doubt)) {
        if (now - fill.time < LATE_MS) {
          /* Not read yet, its close not filled yet, or its stop in doubt: the opening waits for the next look, and the read does not move past it. Its close has gone. */
          const half: 0 | 1 = did || wasHalf === 1 ? 1 : 0;
          run = { ...run, half: { ...run.half, ...Object.fromEntries(fill.keys.map((key) => [key, half])) }, copied: did ? run.copied + 1 : run.copied };
          waits = Math.min(waits ?? Number.POSITIVE_INFINITY, fill.time);
          continue;
        }
        run = skipped(run, now, fill.coin, closeFirst ? 'CLOSE_FIRST' : 'UNREAD', { leg: 'open' });
      } else {
        const held = posOf(run, fill.coin).coins + (pending.get(fill.coin) ?? 0);
        const heldNotionalUsd = run.markets.reduce((sum, m) => {
          const coins = posOf(run, m.coin).coins + (pending.get(m.coin) ?? 0);
          return sum + Math.abs(coins) * (view.mark(m.coin) ?? view.mid(m.coin) ?? run.marks[m.coin] ?? 0);
        }, 0);
        const plan = copyPlan({
          fill,
          leaderCapitalUsd: view.leaderCapitalUsd ?? Number.NaN,
          leaderNow: leaderNow ?? 0,
          market: { szDecimals: market?.szDecimals ?? 0, price: price ?? fill.price },
          follower: { budgetUsd: run.params.budgetUsd, held, heldNotionalUsd, dayLostUsd: dayLostMicro(run.books, now) / 1e6, lostUsd },
          mandate: copyMandateOf(run.mandate, run.params),
        });
        const open = plan?.open ?? null;
        const skip: CopySkip | FollowSkip | null = !open
          ? 'UNREAD'
          : (open.skip ?? (!opensHere ? 'OFF' : view.copyableListed === null ? 'UNREAD' : !copyableOk ? 'NOT_COPYABLE' : run.mixed.includes(fill.coin) ? 'MIXED' : null));
        if (skip) run = skipped(run, now, fill.coin, skip, { leg: 'open', moveBps: plan && Number.isFinite(plan.moveBps) ? Math.round(plan.moveBps) : null });
        else {
          const order = open!.order!;
          const place = copyEntry(order, { stopBps: run.params.stopBps, exitRate: view.exitRate, szDecimals: market!.szDecimals });
          const out = place ? placed(run, now, fill.coin, place, true, 'copy') : null;
          if (!place || !out) run = skipped(run, now, fill.coin, 'NO_STOP', { leg: 'open' });
          else {
            const stopPx = Number((place.orders[1]!.kind as { trigger: { triggerPx: string } }).trigger.triggerPx);
            const was = run.stops[fill.coin];
            const farther = was === undefined ? stopPx : order.isBuy ? Math.min(was, stopPx) : Math.max(was, stopPx);
            run = withLine({ ...out.run, stops: { ...out.run.stops, [fill.coin]: farther } }, now, 'copy_open', { coin: fill.coin, size: order.size, limit: order.limitPrice, stop: stopPx, leader: fill.key });
            sends.push(out.send);
            pending.set(fill.coin, (pending.get(fill.coin) ?? 0) + (order.isBuy ? order.coins : -order.coins));
            did = true;
          }
        }
      }
    }

    /* Seen once all it asked is done: a close it owes keeps it unseen until that fills. */
    const copied = did && wasHalf !== 1 ? run.copied + 1 : run.copied;
    const half = Object.fromEntries(Object.entries(run.half).filter(([key]) => !fill.keys.includes(key)));
    if (fill.keys.some(owedKey)) run = { ...run, half, copied };
    else {
      const seen = { ...run.seen };
      for (const key of fill.keys) seen[key] = fill.time;
      run = { ...run, seen, half, copied };
    }
  }

  /* The closes it owes, after the openings of this look: each until it fills. */
  const exits = exitsLook(run, view, new Set(sends.map((s) => s.coin)));
  run = exits.run;
  sends.push(...exits.sends);

  /* The next read starts at the earliest fill still waiting; nothing waits — at the last one read. A close owed is kept with the copy, not the read: it never holds the read back. */
  const cursor = waits ?? [...Object.values(run.seen), ...Object.values(run.exits).map((e) => e.time)].reduce((latest, t) => Math.max(latest, t), run.cursor);
  run = { ...run, cursor, seen: Object.fromEntries(Object.entries(run.seen).filter(([, t]) => t >= cursor - SEEN_BACK_MS)) };

  const stops = stopsLook(run, view, new Set(sends.map((s) => s.coin)));
  return { run: stops.run, sends: [...sends, ...stops.sends] };
}

/* ------------------------------------------------------------ the answers -- */

export type FollowLegAnswer = Readonly<{ kind: 'filled'; size: number; averagePrice: number } | { kind: 'error'; detail: string } | { kind: string; oid?: number }>;

/**
 * A close owed that went and did not fill (or only in part): what is left of it, and — not filled at all — when it may go
 * again and why not: one more try in a row that did not fill, and a longer wait (`closeAgainMs`). A part filled starts
 * the count again.
 */
function exitAnswered(run: FollowRun, coin: string, filled: number, why: string | null, now: number): FollowRun {
  const exit = run.exits[coin];
  const m = run.markets.find((x) => x.coin === coin);
  if (!exit || !m) return run;
  if (filled > 0) {
    const coins = exit.coins - filled;
    return coins < lotOf(m) / 2 ? exitDone(run, coin, now, 'FILLED') : { ...run, exits: { ...run.exits, [coin]: { ...exit, coins, fails: 0, failedAt: null, why: null } } };
  }
  return { ...run, exits: { ...run.exits, [coin]: { ...exit, fails: (exit.fails ?? 0) + 1, failedAt: now, why } } };
}

/**
 * A stop line of a stop just placed: by its cloid until the list shows its oid (or by the oid Hyperliquid answered), at
 * the account's position on its market once it was placed (`venue`; null — not known).
 */
function stopPlaced(run: FollowRun, coin: string, cloid: string, order: PilotPlace['orders'][number], now: number, oid: number | null, venue: number | null): FollowRun {
  const price = 'trigger' in order.kind ? Number(order.kind.trigger.triggerPx) : null;
  /* A stop that sells guards a long; one that buys, a short. */
  return { ...run, stopLines: keptLines([...run.stopLines, { coin, long: !order.isBuy, oid, cloid, size: Number(order.size), price, venue, state: 'placed', seen: now, at: now, took: 0 }], now) };
}

/**
 * The copy's own fill, told by its answer: the account's position its stops on that market were last seen at (`venue`)
 * moves with it — its close, its opening, a turn to the other side is never a fall of the account, nor a trade there.
 */
function venueMoved(run: FollowRun, coin: string, delta: number): FollowRun {
  const live = (l: StopLine) => l.coin === coin && l.venue !== null && (l.state === 'placed' || l.state === 'rests' || l.state === 'doubt');
  return run.stopLines.some(live) ? { ...run, stopLines: run.stopLines.map((l) => (live(l) ? { ...l, venue: Number((l.venue! + delta).toFixed(12)) } : l)) } : run;
}

/** A close of the copy's that went on the book: a line its market waits on until what it filled is known. */
function bookPlaced(run: FollowRun, send: Extract<FollowSend, { kind: 'place' }>, now: number): FollowRun {
  const o = send.place.orders[0]!;
  const cloid = legCloid(send.op, 0).toLowerCase();
  const line: BookLine = { coin: send.coin, cloid, isBuy: o.isBuy, size: Number(o.size), price: Number(o.price), at: now, listed: false, offAt: null, gone: null, read: 0, said: null };
  return { ...run, bookLines: [...(run.bookLines ?? []).filter((l) => l.cloid !== cloid), line] };
}

const legOid = (leg: FollowLegAnswer | undefined): number | null => (leg && 'oid' in leg && typeof leg.oid === 'number' && Number.isSafeInteger(leg.oid) ? leg.oid : null);

/**
 * Hyperliquid's answer to a send. An order filled moves the copy's own count **and books what it closed, from the copy's
 * own entry, in the same step** — the books never see a position gone with no result for it; its fees come with
 * Hyperliquid's fill, read later (`counted`). It moves the account's position its stops there were last seen at too
 * (`venueMoved`): what the copy's own order did there is never read as a stop's fall. A close owed takes off what filled,
 * and what did not goes again (`CLOSE_AGAIN_MS`, then ever slower). A stop it placed — and the stop of an opening that
 * filled — is a line to know it by, at the account's position once it was placed: `venue` — the account's position on the
 * send's market just before it went, as the page last read it with its answers since (null — not read); a stop
 * Hyperliquid did not take is asked again later; a stop taken off is no longer in doubt.
 */
export function followAnswered(run: FollowRun, send: FollowSend, legs: readonly FollowLegAnswer[], error: string | null, now: number, mark: (coin: string) => number | null = () => null, venue: number | null = null): FollowRun {
  if (send.kind === 'cancel' && send.book) {
    /* Not taken off: asked again on the next look that still sees it. */
    const asked = new Set(send.cloids.map((c) => c.toLowerCase()));
    const next = error ? { ...run, bookLines: (run.bookLines ?? []).map((l) => (asked.has(l.cloid) ? { ...l, offAt: null } : l)) } : run;
    return withLine(next, now, error ? 'book_off_failed' : 'book_gone', { coin: send.coin, n: send.cloids.length });
  }
  if (send.kind !== 'place') {
    /* Taken off by the copy's own word: those stops did not fill on their way off the list. Not taken — a look will tell. */
    const off = new Set((send.stops ?? []).filter((_, i) => !error && legs[i]?.kind === 'success'));
    const next = off.size ? { ...run, stopLines: run.stopLines.map((l) => (l.oid !== null && off.has(l.oid) && l.state !== 'fired' ? { ...l, state: 'off' as const, at: now } : l)) } : run;
    return withLine(next, now, error ? 'stops_off_failed' : 'stops_off', { coin: send.coin, n: send.cloids.length + (send.oids?.length ?? 0) });
  }
  const first = send.place.orders[0]!;
  const leg = legs[0];
  const detail = error ?? (leg && leg.kind === 'error' && 'detail' in leg ? leg.detail : (leg?.kind ?? 'silent'));
  if (send.why === 'stop') {
    const rests = !error && leg !== undefined && leg.kind !== 'error';
    if (!rests) return withLine({ ...run, stopAt: { ...run.stopAt, [send.coin]: now + STOP_AGAIN_MS - STOP_WAIT_MS } }, now, 'stop_failed', { coin: send.coin, detail });
    return withLine(stopPlaced(run, send.coin, legCloid(send.op, 0).toLowerCase(), first, now, legOid(leg), venue), now, 'stop_placed', { coin: send.coin, size: first.size });
  }
  if (leg && leg.kind === 'filled' && 'size' in leg && leg.size > 0) {
    const fill = { isBuy: first.isBuy, size: leg.size, price: leg.averagePrice };
    const cloid = legCloid(send.op, 0).toLowerCase();
    const out = moved(run, send.coin, fill);
    let next: FollowRun = { ...out.run, counted: { ...out.run.counted, [cloid]: (out.run.counted[cloid] ?? 0) + leg.size }, movedAt: { ...out.run.movedAt, [send.coin]: now } };
    /* What the copy's own order moved on the account is no fall there, and no trade by hand: its stops' `venue` moves with it. */
    next = venueMoved(next, send.coin, first.isBuy ? leg.size : -leg.size);
    if (out.closedUsd !== 0) next = { ...next, fills: [...next.fills, { time: now, closedPnl: out.closedUsd, fee: 0, builderFee: 0, key: `own:${cloid}`, side: first.isBuy ? 'buy' : 'sell', size: leg.size, coin: send.coin, price: leg.averagePrice }] };
    next = booked(next, now, mark, { closedUsd: out.closedUsd });
    /* The opening filled: its stop stands on Hyperliquid now — a line to know it by, on the account as it is after this fill. */
    const stop = send.opens ? send.place.orders[1] : undefined;
    const after = venue === null ? null : venue + (first.isBuy ? leg.size : -leg.size);
    if (stop && 'trigger' in stop.kind && legs[1]?.kind !== 'error') next = stopPlaced(next, send.coin, legCloid(send.op, 1).toLowerCase(), stop, now, legOid(legs[1]), after);
    if (send.why === 'close' || send.why === 'book') next = exitAnswered(next, send.coin, leg.size, null, now);
    /* A close on the book that filled only in part: the rest waits there, and the market with it. */
    if (send.why === 'book' && leg.size < Number(first.size) - 1e-12) next = bookPlaced(next, send, now);
    /* A close of everything that filled, if only a part: the next goes at once, its wait starts again. */
    if (send.why === 'loss' || send.why === 'stop_all') next = { ...next, closeFails: 0 };
    return withLine(next, now, 'filled', { coin: send.coin, why: send.why, size: leg.size, price: leg.averagePrice });
  }
  /*
   * Left on the book: what it fills later is read with the copy's money, by its cloid. Resting — or no answer,
   * so it may rest — it is a line the market waits on (`bookFirst`) until what it filled is known. Refused — by name
   * (Hyperliquid's error on the order, with its words in `error` too) or the whole action (a rate limit, an empty answer:
   * no order of its own, its words in `error`) — nothing rests, and no line.
   */
  if (send.why === 'book') {
    const refused = leg?.kind === 'error' || (leg === undefined && error !== null && error !== 'silent');
    const rests = !error && leg !== undefined && leg.kind !== 'error';
    return withLine(refused ? run : bookPlaced(run, send, now), now, rests ? 'book_rests' : refused ? 'book_refused' : 'book_failed', { coin: send.coin, size: first.size, price: first.price, detail });
  }
  const market = run.markets.find((m) => m.coin === send.coin);
  const why = send.why === 'close' && market ? (closeOutcome({ asked: Number(first.size), lot: lotOf(market), said: { legs, detail: error } }) ?? 'VENUE') : null;
  const next = why ? exitAnswered(run, send.coin, 0, why, now) : run;
  return withLine(next, now, 'not_filled', { coin: send.coin, why: send.why, detail });
}

/** What a close of the copy's left on the book is weighed against, read right after Hyperliquid's refusal: null — not read. */
export type FollowBookRead = Readonly<{ top: BookTop | null; mark: number | null; orders: readonly OpenOrderLite[] | null }>;

/**
 * A close of the copy's refused at the market for its oracle (`engine/book-close.ts`): the same close, by the
 * engine's own plan, as a reduce-only limit on its own side of the book — never larger than the copy's own count, within
 * 1 % of the mark, and **one a market**: a close of the copy's left there before comes off first (a cancel by its cloid,
 * sent before the limit). At «Stop all and close» the close at the market asked only the rest of the count that close
 * does not stand for, so the new limit stands for both — the one left before plus the rest, the copy's whole count and
 * never more (`adds`); after the leader, the larger of the two. A close after the leader, at its most loss, at «Stop all and close» — never an opening, a stop,
 * or a close already on the book. Nothing goes on a book too far from the mark, without the orders read, or with the
 * copy's sequence spent: a journal line says why, and the close owed goes again at the market later.
 */
export function followBook(run: FollowRun, send: FollowSend, legs: readonly FollowLegAnswer[], read: FollowBookRead, now: number): FollowStep & Readonly<{ none?: 'unread' | 'band' | 'held' | 'SEQ' }> {
  if (send.kind !== 'place' || send.opens || !(send.why === 'close' || send.why === 'loss' || send.why === 'stop_all')) return { run, sends: [] };
  const market = run.markets.find((m) => m.coin === send.coin);
  const first = send.place.orders[0];
  if (!market || !first) return { run, sends: [] };
  const refused: IntentOrder = { asset: market.asset, coin: market.coin, szDecimals: market.szDecimals, isBuy: first.isBuy, price: first.price, size: first.size, reduceOnly: first.reduceOnly, kind: first.kind };
  if (bookRetries([refused], legs as readonly LegOutcome[]).length === 0) return { run, sends: [] };
  const plan = bookClosePlan({
    refused,
    top: read.orders ? read.top : null,
    mark: read.mark,
    held: posOf(run, market.coin).coins,
    resting: (read.orders ?? []).filter((o) => o.coin === market.coin),
    own: (cloid) => isCopyCloid(cloid, run.runId),
    /* «Stop all and close» asked only the rest its close on the book does not stand for: the new one stands for both. */
    adds: send.why === 'stop_all',
  });
  if (plan.kind === 'none') return { run: withLine(run, now, 'book_none', { coin: market.coin, why: plan.why, price: plan.price, mark: plan.mark }), sends: [], none: plan.why };
  const out = placed(run, now, market.coin, { grouping: 'na', orders: [{ isBuy: plan.order.isBuy, price: plan.order.price, size: plan.order.size, reduceOnly: true, kind: { limit: { tif: 'Gtc' } } }] }, false, 'book');
  if (!out) return { run: withLine(run, now, 'book_none', { coin: market.coin, why: 'SEQ' }), sends: [], none: 'SEQ' };
  const off: FollowSend[] = plan.replaces.length > 0 ? [{ kind: 'cancel', coin: market.coin, cloids: plan.replaces.map((o) => o.cloid!), book: true }] : [];
  return { run: withLine(out.run, now, 'copy_book', { coin: market.coin, size: plan.order.size, price: plan.order.price, replaces: plan.replaces.length }), sends: [...off, out.send] };
}

/** The signer refused a send before it went: a skip with the check's code — and what a copy should never have asked ends it. A close owed goes again later. */
export function followRefused(run: FollowRun, refusal: PilotRefusal, send: FollowSend, now: number): FollowRun {
  const was = send.kind === 'place' && send.why === 'close' ? exitAnswered(run, send.coin, 0, 'SIGNER', now) : run;
  const next = skipped(was, now, send.coin, 'SIGNER', { layer: refusal.layer, check: refusal.code });
  return refusal.layer === 'NEVER' || refusal.layer === 'ACTION' ? endFollow(next, 'REFUSED', now, refusal.words) : next;
}

/* ------------------------------------------------------------ its money -- */

/** The account's fills and funding as the copy reads them from `userFillsByTime` and `userFunding`. */
export type FollowMoney = Readonly<{
  /** `oid` — the order the fill is of: a fill of the copy's own stop is known by it, its cloid kept or not. */
  fills: readonly Readonly<{ time: number; coin: string; side: 'B' | 'A'; price: number; size: number; fee: number; builderFee: number; cloid: string | null; oid?: number | null; key: string }>[];
  funding: readonly Readonly<{ time: number; coin: string; usdc: number; key: string }>[];
  /**
   * Hyperliquid's word on the copy's stops in doubt (`orderStatus`, asked by their oid — or by their cloid, no oid known):
   * the order it knows by that id, its status, what is left of it (`size`) and what was asked (`origSize`). A stop not
   * asked, or not answered — no word here: the account's word decides (`stopsTold`).
   */
  stops?: readonly StopTold[];
  /** Hyperliquid's word on the copy's closes gone from the book (`orderStatus`, by their cloid): what each filled (`booksTold`). */
  books?: readonly StopTold[];
}>;

/** Hyperliquid's word that it never heard of an order (`orderStatus`): as `status` of a close of the copy's on the book asked by its cloid. */
export const UNKNOWN_OID = 'unknownOid';

/** Hyperliquid's word on one of the copy's stops (or closes on the book), as `orderStatus` answers it — `UNKNOWN_OID`, with sizes 0, where it never heard of it. */
export type StopTold = Readonly<{ oid: number; cloid: string | null; status: string; size: number; origSize: number }>;

/**
 * Hyperliquid's word on a close of the copy's on the book, asked by its cloid (`orderStatus`, as `readOrderStatus` reads
 * it): the order as it stands — or `UNKNOWN_OID`, nothing filled, where Hyperliquid never heard of it (`null`); no answer
 * (`undefined`) — no word at all.
 */
export function bookTold(cloid: string, said: VenueOrder | null | undefined): StopTold | null {
  if (said === null) return { oid: -1, cloid: cloid.toLowerCase(), status: UNKNOWN_OID, size: 0, origSize: 0 };
  return said ? { oid: said.oid, cloid: said.cloid, status: said.status, size: said.size, origSize: said.originalSize } : null;
}

/** Whether the copy's money should be read now rather than at its interval: an answer or the account's word moved its count, and the fill behind it is not read — or a stop of its own left the list unexplained. */
export function moneyDue(run: FollowRun): boolean {
  return Object.keys(run.counted).length > 0 || Object.keys(run.outside).length > 0 || run.stopLines.some((l) => l.state === 'doubt') || (run.bookLines ?? []).some((l) => l.gone !== null);
}

/** The copy's closes gone from the book Hyperliquid should be asked about (`orderStatus`, by their cloid): what they filled. */
export function booksToAsk(run: FollowRun): readonly string[] {
  return (run.bookLines ?? []).filter((l) => l.gone !== null && l.said === null).map((l) => l.cloid);
}

/** The copy's stops in doubt Hyperliquid should be asked about (`orderStatus`): by their oid, or — no oid known — by their cloid. */
export function stopsToAsk(run: FollowRun): readonly (number | string)[] {
  return run.stopLines.flatMap((l): (number | string)[] => (l.state !== 'doubt' ? [] : l.oid !== null ? [l.oid] : l.cloid !== null ? [l.cloid] : []));
}

/**
 * The copy's money from what Hyperliquid wrote, each fill once, by its key — its result always from the copy's own entry
 * (`closedUsd`), never the account's `closedPnl`, which a trade by hand averages with the person's own:
 *
 * - **A fill carrying its cloid — or the oid of one of its stops** (`stopLines`). What its answer already counted
 *   (`counted`) brings only its fees; so do the coins of its stop that Hyperliquid's or the account's word already took
 *   off its count (`took`), with the price they sold at. The rest — a fill of its stop, or of an order whose answer never
 *   came — moves the count and books its result now: an opening adds; anything else only reduces, **never more than the
 *   copy holds** — what a stop sold beyond that was the person's, not the copy's. A stop's fill takes it out of doubt.
 * - **A stop of its own never seen on the list, in doubt** — Hyperliquid told no oid of it, and may not have kept its cloid:
 *   Hyperliquid's word on its cloid names it (`stopsNamedBy`); else the one order naming no cloid whose fills since it was
 *   placed reduce the copy's side by exactly its coins — its leg, never more than the copy holds there (`stopCoins`) — is
 *   that stop (`stopsNamed`); its oid is known from then on.
 * - **A fill with neither** — a sale by hand, a liquidation — is the copy's only for the coins the account's own word
 *   already took off its count (`outside`): it says what they sold at.
 * - **A stop in doubt with no fill of it — Hyperliquid's word on it** (`stopsTold`, `stopStatus`): filled — the copy lets
 *   what filled of it go at its trigger, on its side only; cancelled (by hand; by Hyperliquid, when another order closed
 *   the position it reduced; for margin) — it sold nothing, and goes back. **Only with no word from Hyperliquid**, the
 *   account's word `DOUBT_MS` after it left the list (`doubtsRead`, `stopSold`).
 * - **Its markets' funding** while it holds them, at its share of what the account holds there.
 *
 * A fill's fees are the copy's in the share of the fill that was. `now` — when the read was made: what the account's word
 * took off before it and no fill explained stays booked at the price it was seen at.
 */
export function followMoneyRead(run0: FollowRun, money: FollowMoney, positions: ReadonlyMap<string, number> | null, mark: (coin: string) => number | null, now: number): FollowRun {
  const known = new Set([...run0.fills.map((f) => f.key), ...run0.funding.map((f) => f.key)]);
  const told = money.stops ?? [];
  let run = stopsNamed(stopsNamedBy(run0, told, now), money.fills, known, now);
  let readFills = run.readTo.fills;
  let readFunding = run.readTo.funding;
  for (const f of [...money.fills].sort((a, b) => a.time - b.time)) {
    readFills = Math.max(readFills, f.time);
    const market = run.markets.find((m) => m.coin === f.coin);
    if (!market || f.time < run.startedAt || known.has(`fill:${f.key}`) || !(f.size > 0)) continue;
    const isBuy = f.side === 'B';
    const cloid = f.cloid?.toLowerCase() ?? null;
    const line = run.stopLines.find((l) => l.coin === f.coin && ((typeof f.oid === 'number' && l.oid === f.oid) || (cloid !== null && l.cloid === cloid)));
    /* A fill of a close of the copy's on the book: counted toward what it filled (`booksTold`). */
    if (cloid !== null && (run.bookLines ?? []).some((l) => l.cloid === cloid)) run = { ...run, bookLines: run.bookLines.map((l) => (l.cloid === cloid ? { ...l, read: Number((l.read + f.size).toFixed(12)) } : l)) };
    const mine = isCopyCloid(cloid, run.runId) || line !== undefined;
    const outside = run.outside[f.coin];
    /* The coins of this fill the account's word already took off the copy's count: it sold them, at this price. */
    const explains = (left: number) => (outside && isBuy === outside.coins < 0 ? Math.min(left, Math.abs(outside.coins)) : 0);
    let own = 0;
    let closed = 0;
    if (mine) {
      const already = cloid === null ? 0 : Math.min(run.counted[cloid] ?? 0, f.size);
      if (already > 0) {
        const left = (run.counted[cloid!] ?? 0) - already;
        run = { ...run, counted: left > 1e-12 ? { ...run.counted, [cloid!]: left } : without(run.counted, cloid!) };
      }
      own += already;
      let rest = f.size - already;
      /* Its stop's coins already off the count at its trigger, by Hyperliquid's or the account's word: this fill says what they sold at. */
      const tookBefore = line ? Math.min(line.took, rest) : 0;
      if (tookBefore > 0) {
        if (line!.price !== null) closed += (f.price - line!.price) * tookBefore * (line!.long ? 1 : -1);
        own += tookBefore;
        rest -= tookBefore;
      }
      if (line) run = { ...run, stopLines: run.stopLines.map((l) => (l === line ? { ...l, state: 'fired' as const, at: f.time, took: Math.max(0, l.took - tookBefore) } : l)) };
      if (rest > 1e-12 && cloid !== null && run.entries.includes(cloid)) {
        /* An opening whose answer never came: the copy's all the same. */
        const out = moved(run, f.coin, { isBuy, size: rest, price: f.price });
        run = out.run;
        closed += out.closedUsd;
        own += rest;
        rest = 0;
      }
      if (rest > 1e-12) {
        const told = explains(rest);
        if (told > 0) {
          closed += (f.price - outside!.price) * told * Math.sign(outside!.coins);
          own += told;
          rest -= told;
          const left = outside!.coins - Math.sign(outside!.coins) * told;
          run = { ...run, outside: Math.abs(left) > 1e-12 ? { ...run.outside, [f.coin]: { ...outside!, coins: left } } : without(run.outside, f.coin) };
        }
        /* Its stop, or a close whose answer never came: it reduces the copy by no more than the copy holds. */
        const took = reducedCoins(posOf(run, f.coin), { isBuy, size: rest });
        if (took > 0) {
          const out = moved(run, f.coin, { isBuy, size: took, price: f.price });
          run = out.run;
          closed += out.closedUsd;
          own += took;
        }
      }
    } else {
      const told = explains(f.size);
      if (!(told > 0)) continue;
      closed += (f.price - outside!.price) * told * Math.sign(outside!.coins);
      own += told;
      const left = outside!.coins - Math.sign(outside!.coins) * told;
      run = { ...run, outside: Math.abs(left) > 1e-12 ? { ...run.outside, [f.coin]: { ...outside!, coins: left } } : without(run.outside, f.coin) };
    }
    const share = Math.min(1, own / f.size);
    const row: CopyFill = { time: f.time, closedPnl: closed, fee: f.fee * share, builderFee: f.builderFee * share, key: `fill:${f.key}`, side: isBuy ? 'buy' : 'sell', size: own, coin: f.coin, price: f.price };
    known.add(row.key);
    run = booked({ ...run, fills: [...run.fills, row] }, f.time, mark, { closedUsd: closed, feeUsd: row.fee, rxnFeeUsd: row.builderFee });
  }
  for (const p of [...money.funding].sort((a, b) => a.time - b.time)) {
    readFunding = Math.max(readFunding, p.time);
    if (p.time < run.startedAt || known.has(`funding:${p.key}`) || !run.markets.some((m) => m.coin === p.coin)) continue;
    const own = Math.abs(posOf(run, p.coin).coins);
    const venue = Math.abs(positions?.get(p.coin) ?? own);
    if (!(own > 0) || !(venue > 0)) continue;
    const usdc = p.usdc * Math.min(1, own / venue);
    known.add(`funding:${p.key}`);
    run = booked({ ...run, funding: [...run.funding, { time: p.time, usdc, key: `funding:${p.key}` }] }, p.time, mark, { fundingUsd: usdc });
  }
  run = stopsTold(run, told, mark, now);
  run = doubtsRead(run, positions, money.fills, mark, now);
  run = booksTold(run, money.books ?? [], now, mark);
  /* What the account's word took off before this read and no fill explained stays at the price it was seen at. */
  const outside = Object.fromEntries(Object.entries(run.outside).filter(([, o]) => o.at > now));
  return { ...run, outside, readTo: { fills: readFills, funding: readFunding } };
}

/** Hyperliquid's word on a stop of the copy, by its oid — or, none known, by its cloid. */
const toldOf = (told: readonly StopTold[], line: StopLine) => told.find((o) => (line.oid !== null && o.oid === line.oid) || (line.oid === null && line.cloid !== null && o.cloid?.toLowerCase() === line.cloid));

/**
 * The copy's closes gone from the book, by Hyperliquid's word on each (`orderStatus` by its cloid): `open` — it still rests
 * (a list read behind), back to waiting there; filled, cancelled or dropped — what it filled is its original size less
 * what was left (`said`); `unknownOid` — Hyperliquid never heard of it: never placed, it filled nothing (`said` 0) — only
 * for one the list never showed, once `STOP_SEEN_MS` passed since it went (one the list showed is no order it forgot:
 * that word says nothing). **Done once the fills read of it reach that**: the copy's count already moved by them, and a
 * close at the market may go there again. **Hyperliquid's word, and its fills not read up to it for `BOOK_WORD_MS`** —
 * the line ends by the word (`bookSaid`): the copy's count moves by what was said and not read, at the limit's own price
 * (a reduce-only limit fills there or better), and a fill read later brings only its fee (`counted`). Left as it was, the
 * copy would go on counting coins it sold, and its next close would sell the person's. **No word at all for
 * `BOOK_WORD_MS`** — its line ends and no trade is written for it: a fill read later still moves the copy's count by its
 * cloid, and the account's own positions still cut that count where it holds less (`reconciled`). The copy never makes
 * up a trade it has no word for.
 */
function booksTold(run0: FollowRun, told: readonly StopTold[], now: number, mark: (coin: string) => number | null = () => null): FollowRun {
  let run = run0;
  for (const line of run0.bookLines ?? []) {
    if (line.gone === null) continue;
    const m = run.markets.find((x) => x.coin === line.coin);
    if (!m) {
      run = { ...run, bookLines: run.bookLines.filter((l) => l.cloid !== line.cloid) };
      continue;
    }
    const lot = lotOf(m);
    const o = told.find((t) => t.cloid?.toLowerCase() === line.cloid);
    let said = line.said;
    if (o && o.status === 'open') {
      run = { ...run, bookLines: run.bookLines.map((l) => (l.cloid === line.cloid ? { ...l, gone: null, listed: true } : l)) };
      continue;
    }
    if (o && o.status === UNKNOWN_OID) {
      if (said === null && !line.listed && now - line.at >= STOP_SEEN_MS) said = 0;
    } else if (o && said === null && Number.isFinite(o.origSize) && Number.isFinite(o.size)) said = Math.max(0, Number((o.origSize - o.size).toFixed(12)));
    const now0 = run.bookLines.find((l) => l.cloid === line.cloid) ?? line;
    if (said !== null && now0.read >= said - lot / 2) {
      run = withLine({ ...run, bookLines: run.bookLines.filter((l) => l.cloid !== line.cloid) }, now, 'book_done', { coin: line.coin, filled: said });
      continue;
    }
    if (now - line.gone < BOOK_WORD_MS) {
      if (said !== line.said) run = { ...run, bookLines: run.bookLines.map((l) => (l.cloid === line.cloid ? { ...l, said } : l)) };
      continue;
    }
    /* Hyperliquid said what it filled, and those fills were never read: the count moves by the word. */
    if (said !== null) {
      run = bookSaid(run, now0, said, now, mark);
      continue;
    }
    /* No word: the line ends — and no trade is made up for what nothing told. */
    run = withLine({ ...run, bookLines: run.bookLines.filter((l) => l.cloid !== line.cloid) }, now, 'book_unknown', { coin: line.coin, said, read: now0.read });
  }
  return run;
}

/**
 * A close of the copy's gone from the book, ended by Hyperliquid's word on what it filled (`said`) when its fills were not
 * read up to it in `BOOK_WORD_MS`: what was said and not read moves the copy's count — never more than the copy holds on
 * the side it closes — at the limit's own price, written as the copy's trade (`book:` its cloid), and kept in `counted`,
 * so the fill read later brings only its fee.
 */
function bookSaid(run0: FollowRun, line: BookLine, said: number, now: number, mark: (coin: string) => number | null): FollowRun {
  const run = { ...run0, bookLines: run0.bookLines.filter((l) => l.cloid !== line.cloid) };
  const left = Math.max(0, said - line.read);
  const took = reducedCoins(posOf(run, line.coin), { isBuy: line.isBuy, size: left });
  if (!(took > 0)) return withLine(run, now, 'book_said', { coin: line.coin, said, read: line.read, took: 0 });
  const out = moved(run, line.coin, { isBuy: line.isBuy, size: took, price: line.price });
  const row: CopyFill = { time: now, closedPnl: out.closedUsd, fee: 0, builderFee: 0, key: `book:${line.cloid}`, side: line.isBuy ? 'buy' : 'sell', size: took, coin: line.coin, price: line.price };
  const next: FollowRun = { ...out.run, counted: { ...out.run.counted, [line.cloid]: (out.run.counted[line.cloid] ?? 0) + took }, movedAt: { ...out.run.movedAt, [line.coin]: now }, fills: [...out.run.fills, row] };
  return withLine(booked(next, now, mark, { closedUsd: out.closedUsd }), now, 'book_said', { coin: line.coin, said, read: line.read, took, price: line.price });
}

/** Its stops in doubt that the list never showed, named by Hyperliquid's word on their cloid: their oid is known from then on, and so is their fill. */
function stopsNamedBy(run0: FollowRun, told: readonly StopTold[], now: number): FollowRun {
  let run = run0;
  const named = new Set(run.stopLines.flatMap((l) => (l.oid === null ? [] : [l.oid])));
  for (const line of run0.stopLines) {
    if (line.state !== 'doubt' || line.oid !== null) continue;
    const o = toldOf(told, line);
    if (!o || named.has(o.oid)) continue;
    named.add(o.oid);
    run = withLine({ ...run, stopLines: run.stopLines.map((l) => (l === line ? { ...l, oid: o.oid } : l)) }, now, 'stop_named', { coin: line.coin, oid: o.oid, by: 'cloid' });
  }
  return run;
}

/**
 * Its stops in doubt that the list never showed — no oid told — named by their fills: the one order with no cloid whose
 * fills, since the stop was placed and not read before, reduce **the stop's side** by exactly the stop's coins — its leg,
 * never more than the copy holds on that side (`stopCoins`): an opening filled in part leaves a leg larger than the coins
 * its stop sells. Two such orders, or none — not named: the account's word decides (`doubtsRead`). A sale by hand of
 * exactly those coins in that time takes the copy's own coins off the account all the same: either way they are gone.
 */
function stopsNamed(run0: FollowRun, fills: FollowMoney['fills'], known: ReadonlySet<string>, now: number): FollowRun {
  let run = run0;
  const named = new Set(run.stopLines.flatMap((l) => (l.oid === null ? [] : [l.oid])));
  for (const line of run0.stopLines) {
    const m = run.markets.find((x) => x.coin === line.coin);
    const own = posOf(run, line.coin).coins;
    /* What the copy holds on the stop's side: a long's stop sells only what is long. */
    const held = line.long ? own : -own;
    if (line.state !== 'doubt' || line.oid !== null || !m || held < lotOf(m) / 2) continue;
    const side = line.long ? 'A' : 'B';
    const byOrder = new Map<number, number>();
    for (const f of fills) {
      if (f.coin !== line.coin || f.cloid !== null || f.side !== side || typeof f.oid !== 'number' || named.has(f.oid) || f.time < Math.max(run.startedAt, line.seen - SETTLE_MS) || known.has(`fill:${f.key}`) || !(f.size > 0)) continue;
      byOrder.set(f.oid, (byOrder.get(f.oid) ?? 0) + f.size);
    }
    const coins = stopCoins(line.size, own, lotOf(m), line.long);
    const matches = [...byOrder].filter(([, size]) => Math.abs(size - coins) < lotOf(m) / 2);
    if (matches.length !== 1) continue;
    const oid = matches[0]![0];
    named.add(oid);
    run = withLine({ ...run, stopLines: run.stopLines.map((l) => (l === line ? { ...l, oid } : l)) }, now, 'stop_named', { coin: line.coin, oid });
  }
  return run;
}

/**
 * A stop of the copy that sold with no fill of it read — by Hyperliquid's word (`said`), or the account's: the copy lets
 * go what it sold **of the copy's own coins on the stop's side** (a long's stop sells, and never buys back a short), at
 * its trigger, and keeps what it took (`took`) — the fill, read later, brings only its fee and its price.
 */
function firedUnread(run0: FollowRun, line: StopLine, coins: number, mark: (coin: string) => number | null, now: number, detail: Readonly<Record<string, string | number | null>>): FollowRun {
  let run = run0;
  const own = posOf(run, line.coin);
  const isBuy = !line.long;
  const took = reducedCoins(own, { isBuy, size: coins });
  run = { ...run, stopLines: run.stopLines.map((l) => (l === line ? { ...l, state: 'fired' as const, at: now, took } : l)) };
  if (took > 0) {
    const price = line.price ?? mark(line.coin) ?? run.marks[line.coin] ?? own.entry;
    const out = moved(run, line.coin, { isBuy, size: took, price });
    const row: CopyFill = { time: now, closedPnl: out.closedUsd, fee: 0, builderFee: 0, key: `stop:${line.coin}:${line.oid ?? line.cloid ?? now}`, side: isBuy ? 'buy' : 'sell', size: took, coin: line.coin, price };
    run = booked({ ...out.run, fills: [...out.run.fills, row] }, now, mark, { closedUsd: out.closedUsd });
  }
  return withLine(run, now, 'stop_fired_unread', { coin: line.coin, oid: line.oid, took, ...detail });
}

/**
 * The copy's stops in doubt with no fill of theirs read, by **Hyperliquid's own word** on them (`orderStatus`,
 * `stopStatus`) — at once, whatever the account did meanwhile: `filled` — it sold what filled of it (`origSz − sz`),
 * the copy's own coins of that on its side go; cancelled or rejected — by the person, by the copy, **by Hyperliquid when
 * another order closed or turned the position it reduced** (`reduceOnlyCanceled`: every full close of the copy's, its
 * leader's flip) — it sold nothing: `off`, and it goes back if the copy still holds there; `open` — it rests, once the
 * doubt is `DOUBT_MS` old (a read right after a cancel may still say open). No word, or none that says — the account's
 * word decides (`doubtsRead`).
 */
function stopsTold(run0: FollowRun, told: readonly StopTold[], mark: (coin: string) => number | null, now: number): FollowRun {
  let run = run0;
  for (const line of run0.stopLines) {
    const m = run.markets.find((x) => x.coin === line.coin);
    const o = line.state === 'doubt' && m ? toldOf(told, line) : undefined;
    const said = o ? stopStatus({ status: o.status, origSize: o.origSize, size: o.size, lot: lotOf(m!) }) : null;
    if (!o || !said) continue;
    if ('fired' in said) {
      run = firedUnread(run, line, said.fired, mark, now, { said: o.status });
      continue;
    }
    if ('rests' in said && now - line.at < DOUBT_MS) continue;
    const state = 'off' in said ? ('off' as const) : ('rests' as const);
    run = withLine({ ...run, stopLines: run.stopLines.map((l) => (l === line ? { ...l, state, oid: o.oid, at: now } : l)) }, now, state === 'off' ? 'stop_gone' : 'stop_rests', { coin: line.coin, oid: o.oid, said: o.status });
  }
  return run;
}

/**
 * The copy's stops in doubt **that Hyperliquid said nothing of** — not answered, or no word that says — and a read made
 * `DOUBT_MS` after they left the list found no fill of, by the account's word (`stopSold`), **on the stop's side**:
 * **the account fell by the stop's coins** there since it was last seen resting (its own fills since — a close of the
 * copy's, its opening on the other side — moved what it was seen at: `venueMoved`) — it filled with no word of it read;
 * **nothing moved there**, no fall and no trade — taken off by hand or dropped by Hyperliquid, and it goes back; **the
 * market mixed meanwhile** — a fill there since the stop was last seen (from `SETTLE_MS` before) of none of the copy's own
 * orders, or the account moved and holds more than the copy — what it sold is not known, and it filled. Filled — the copy
 * lets its own coins of it on its side go, at its trigger: what is left there is the person's. The account not read — the
 * doubt stays.
 */
function doubtsRead(run0: FollowRun, positions: ReadonlyMap<string, number> | null, fills: FollowMoney['fills'], mark: (coin: string) => number | null, now: number): FollowRun {
  let run = run0;
  if (!positions) return run;
  for (const line of run0.stopLines) {
    const m = run.markets.find((x) => x.coin === line.coin);
    if (line.state !== 'doubt' || !m || now - line.at < DOUBT_MS) continue;
    const own = posOf(run, line.coin);
    /* A fill there since the stop was last seen that is none of the copy's own orders: a trade by hand — or the stop's own fill, not named. */
    const since = Math.max(run.startedAt, line.seen - SETTLE_MS);
    const traded = fills.some((f) => f.coin === line.coin && f.time >= since && f.size > 0 && !isCopyCloid(f.cloid, run.runId) && !(typeof f.oid === 'number' && run.stopLines.some((l) => l !== line && l.oid === f.oid)));
    const fired = stopSold({ size: line.size, long: line.long, own: own.coins, was: line.venue, venue: positions.get(line.coin) ?? 0, lot: lotOf(m), traded });
    if (!fired) {
      run = withLine({ ...run, stopLines: run.stopLines.map((l) => (l === line ? { ...l, state: 'off' as const, at: now } : l)) }, now, 'stop_gone', { coin: line.coin, oid: line.oid });
      continue;
    }
    run = firedUnread(run, line, line.size, mark, now, { traded: traded ? 1 : 0 });
  }
  return run;
}

/* ------------------------------------------------------------ the signer's gate -- */

export type FollowGateRead = Readonly<{
  now: number;
  host: PilotHost;
  network: MandateNetwork;
  agent: string | null;
  open: boolean;
  builder: string | null;
  markets: readonly Readonly<{ asset: number; coin: string; facts: MarketFacts | null; szDecimals?: number }>[];
  mark: (coin: string) => number | null;
  exitRate: number;
  /** What the account holds on each market and its open orders there, as last read. */
  held: ReadonlyMap<string, Readonly<{ coins: number; orders: readonly OpenOrderLite[] }>>;
  leverage: (coin: string) => number | null;
  revoked: ReadonlySet<string>;
}>;

/** The coin an action trades: its first order's market, or a leverage's. */
function actionCoin(run: FollowRun, action: unknown): string | null {
  const a = action as { orders?: readonly { a?: unknown }[]; asset?: unknown } | null;
  const asset = typeof a?.orders?.[0]?.a === 'number' ? a.orders[0].a : typeof a?.asset === 'number' ? a.asset : null;
  return run.markets.find((m) => m.asset === asset)?.coin ?? null;
}

/**
 * The gate for an action of a copy: its markets, its usage — every position to its stop, its fills less every fee — its
 * own rate (`rateTenths`, the one it was signed at), and whether it may open now. **What it holds and its stops are the
 * copy's own** (its count, the stops carrying its mark), never the account's: a stop of the copy goes when the copy holds
 * nothing, whatever the person holds there by hand — and stays while it covers the copy's own coins. Null — no key here:
 * nothing signs.
 */
export function followGate(run: FollowRun, read: FollowGateRead, action: unknown): PilotGate | null {
  if (!read.agent) return null;
  const markets: PilotGateMarket[] = read.markets.filter((m) => run.markets.some((x) => x.coin === m.coin)).map((m) => ({ ...m, mark: read.mark(m.coin) }));
  const open: OpenView[] = run.markets.map((m) => ({ coins: posOf(run, m.coin).coins, mark: read.mark(m.coin), stop: run.stops[m.coin] ?? null, resting: [], exitRate: read.exitRate }));
  const usage = copyUsage(run.mandate, { fills: run.fills, funding: run.funding, open, opens: run.opens, now: read.now });
  const revoked = new Set(read.revoked);
  if (run.status === 'stopped') revoked.add(revokedKey(run.mandate.account, run.runId));
  const coin = actionCoin(run, action);
  const opens = read.open && run.status === 'running' && !revoked.has(revokedKey(run.mandate.account, run.runId));
  const own = new Map(run.markets.map((m) => [m.coin, { coins: posOf(run, m.coin).coins, orders: ownStops(run, read.held.get(m.coin)?.orders ?? [], m.coin) }]));
  return {
    now: read.now,
    host: read.host,
    tags: [COPY_TAG],
    ownOids: new Set([...own.values()].flatMap((m) => m.orders.map((o) => o.oid))),
    builder: read.builder,
    held: heldOf(own),
    markets,
    run: { mandate: run.mandate, usage, revoked, venue: { network: read.network, agent: read.agent, chainId: run.mandate.chainId }, leverage: coin ? read.leverage(coin) : null, exitRate: read.exitRate, opens, rateTenths: run.params.rateTenths },
  };
}

/* ------------------------------------------------------------ a copy this page does not hold -- */

/**
 * Stops carrying a copy's mark whose run this page does not hold — the copy was removed here, or ran from another
 * computer — on markets where the account holds nothing: they guard nothing, and left there would sell what the person
 * opens by hand. On a market that holds a position they stay: it may be that copy's.
 */
export function orphanStops(orders: readonly OpenOrderLite[], positions: ReadonlyMap<string, number>, runIds: readonly string[]): readonly OpenOrderLite[] {
  return orders.filter((o) => isCopyCloid(o.cloid) && o.reduceOnly && o.trigger && !runIds.some((id) => isCopyCloid(o.cloid, id)) && !(Math.abs(positions.get(o.coin) ?? 0) > 0));
}

/**
 * The gate for an action carrying the mark of a copy this page does not hold: no run — a way out only (a cancel of a
 * copy's order, a reduce-only order), and a stop goes only while the account holds nothing on its market or the stops
 * left still cover it (`stopsKept`). Nothing opens under it. Null — no key here.
 */
export function orphanGate(read: Pick<FollowGateRead, 'now' | 'host' | 'agent' | 'builder' | 'held' | 'mark'> & Readonly<{ markets: readonly PilotGateMarket[] }>): PilotGate | null {
  if (!read.agent) return null;
  return { now: read.now, host: read.host, tags: [COPY_TAG], ownOids: new Set<number>(), builder: read.builder, held: heldOf(read.held), markets: read.markets.map((m) => ({ ...m, mark: read.mark(m.coin) })), run: null };
}

/**
 * The leader's «Copyable» as RXN's list answered an ask (`/api/follow?leader=`): listed only on the list's own word. A
 * 404 — the list is off, or never heard of them — is a no; no answer at all (429, 503, a failed fetch — `status` null) is
 * `null`: not read. **Neither opens anything**: an opening needs the list's yes, read now.
 */
export function listedAnswer(status: number | null, body: unknown): boolean | null {
  if (status === 200) return (body as { leader?: { listed?: unknown } | null } | null)?.leader?.listed === true;
  return status === 404 ? false : null;
}

/* ------------------------------------------------------------ the card -- */

export type FollowCard = Readonly<{
  runId: string;
  leader: string;
  agent: number;
  name: string | null;
  status: FollowStatus;
  end: FollowEnd | null;
  /** Ended at its most loss and still closing what it holds: the close goes again until it holds nothing. */
  closing: boolean;
  /** When that close goes again (`closeAgainMs` after the last); null — not closing, or at the next look. */
  closeNextAt: number | null;
  budgetUsd: number;
  /** After every fee and the funding, with what is open at the mark: from the start, the most it fell, and what is left of its most loss. */
  netUsd: number;
  lostUsd: number;
  leftUsd: number;
  maxLossUsd: number;
  rxnFeesUsd: number;
  authorUsd: number;
  copied: number;
  skippedTotal: number;
  /** The reasons it skipped most, most first. */
  topSkips: readonly Readonly<{ code: string; n: number }>[];
  /** What it holds now, by market. */
  holding: readonly Readonly<{ coin: string; coins: number }>[];
  mixed: readonly string[];
  /**
   * The closes it owes after the leader, by market: the coins left, how often they went, why the last did not fill, and
   * when it goes again (`closeAgainMs` after the last that did not; null — at the next look, or not by itself: under $10
   * beside the person's coins, or ended). Ended — what it left.
   */
  exits: readonly Readonly<{ coin: string; coins: number; tries: number; why: string | null; nextAt: number | null }>[];
  until: number;
}>;

export function followCardOf(run: FollowRun): FollowCard {
  const lostUsd = run.books.deepestMicro / 1e6;
  const skips = Object.entries(run.skipped).sort((a, b) => b[1] - a[1]);
  return {
    runId: run.runId,
    leader: run.leader,
    agent: run.agent,
    name: run.name,
    status: run.status,
    end: run.end,
    closing: closing(run),
    closeNextAt: closing(run) && run.closeAt !== null ? run.closeAt + closeAgainMs(run.closeFails ?? 1) : null,
    budgetUsd: run.params.budgetUsd,
    netUsd: run.books.netMicro / 1e6,
    lostUsd,
    leftUsd: Math.max(0, run.mandate.maxLossUsd - lostUsd),
    maxLossUsd: run.mandate.maxLossUsd,
    rxnFeesUsd: run.books.rxnFeeMicro / 1e6,
    authorUsd: run.books.authorMicro / 1e6,
    copied: run.copied,
    skippedTotal: skips.reduce((s, [, n]) => s + n, 0),
    topSkips: skips.slice(0, 3).map(([code, n]) => ({ code, n })),
    holding: run.markets.flatMap((m) => (posOf(run, m.coin).coins !== 0 ? [{ coin: m.coin, coins: posOf(run, m.coin).coins }] : [])),
    mixed: run.mixed,
    exits: Object.entries(run.exits).map(([coin, e]) => ({ coin, coins: e.coins, tries: e.tries, why: e.why, nextAt: run.status === 'running' && e.why !== 'DUST' && e.failedAt !== null ? exitNextAt(e) : null })),
    until: run.mandate.validUntil,
  };
}

/** Whether a copy still needs its looks: it runs, it holds something by its own count, or its stops still rest on Hyperliquid. */
export function followAlive(run: FollowRun, orders: readonly OpenOrderLite[] | null): boolean {
  return run.status === 'running' || holds(run) || (run.bookLines ?? []).length > 0 || (orders ?? []).some((o) => run.markets.some((m) => ownStops(run, [o], m.coin).length > 0));
}

/** A kept copy read back: what this version wrote, or nothing. */
export function parseFollow(raw: unknown): FollowRun | null {
  const r = raw as Partial<FollowRun> | null;
  if (!r || r.v !== 1 || typeof r.runId !== 'string' || typeof r.leader !== 'string' || !r.mandate || r.mandate.strategy?.id !== 'copy' || !r.params || !r.copyable || !Array.isArray(r.markets) || !r.books) return null;
  const record = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? v : null);
  if (!record(r.seen) || !record(r.pos) || !record(r.stops) || !record(r.counted) || !record(r.outside) || !record(r.marks) || !record(r.half) || !record(r.stopPrices) || !record(r.stopAt) || !record(r.movedAt) || !Array.isArray(r.entries)) return null;
  /* Kept before its stops and its closes owed were: none of either. Before its closes went ever slower: a close that did not fill — one try that did not. */
  const exits = record(r.exits) ? Object.fromEntries(Object.entries(r.exits as FollowRun['exits']).map(([coin, e]) => [coin, { ...e, fails: typeof e.fails === 'number' ? e.fails : e.failedAt !== null ? 1 : 0 }])) : {};
  /*
   * Its stops kept before they knew their side, when they were last seen and what of them the account's word took: the
   * side of what the copy holds there (a long's stop sells), last seen when last written, nothing taken.
   */
  const pos = r.pos as FollowRun['pos'];
  const stopLines = Array.isArray(r.stopLines)
    ? r.stopLines.map((l) => ({ ...l, long: typeof l.long === 'boolean' ? l.long : (pos[l.coin]?.coins ?? 0) >= 0, seen: typeof l.seen === 'number' ? l.seen : l.at, took: typeof l.took === 'number' ? l.took : 0 }))
    : [];
  /* Kept before its closes on the book were lines: none. */
  const bookLines = Array.isArray(r.bookLines) ? r.bookLines.filter((l) => l && typeof l.cloid === 'string' && typeof l.coin === 'string') : [];
  return { ...(r as FollowRun), stopLines, exits, bookLines, closeFails: typeof r.closeFails === 'number' ? r.closeFails : r.closeAt ? 1 : 0 };
}

export type { CopyOrder };
