/**
 * RXN's own TWAP and trailing stop as a tab keeps them (`store.ts`), and the one door they reach the venue through
 * (`AlgoPort`): Hyperliquid through the trade tools for real money (`live-port.ts`), the paper account for Demo
 * (`practice-port.ts`), a made-up venue under `node --test`. The arithmetic of both is the engine's (`engine/slices.ts`,
 * `engine/trail.ts`); a run only keeps what it sent and what came of it.
 *
 * Pure types. Relative imports only.
 */

import type { RunFills } from '../../engine/run-fills.ts';
import type { SlicePlan, SliceSide } from '../../engine/slices.ts';
import type { TrailSide } from '../../engine/trail.ts';

/** Where a run trades: real money on Hyperliquid, or the paper account of Demo. */
export type AlgoPlace = 'live' | 'practice';

/** Running; over with what it did; stopped before its end — by the person, its loss limit, or a reason it says. */
export type OwnState = 'running' | 'done' | 'stopped';

/**
 * Why a run ended, in its own code — its words are the page's (`algos.own.end`): filled; every child went with part of
 * it left; the rest under $10; the loss limit; stopped by hand; the tab was away too long; an order refused before it
 * went; no price for too long; the trading key gone; «Panic»; the position gone (a trailing run); the request budget
 * down to the reserve; the run's stop taken off elsewhere; the reset of the demo account; RXN paused trading; what an
 * order filled could not be read, so nothing more went; Hyperliquid did not answer the reads an order needs before it
 * goes (its clock for the order's expiry), so nothing went; the position gone and the run's stop could not be taken off
 * — it still stands, said with its price.
 */
export type OwnEnd = 'FILLED' | 'PART' | 'SHORT' | 'LOSS' | 'HAND' | 'AWAY' | 'REFUSED' | 'NO_PRICE' | 'KEY' | 'PANIC' | 'FLAT' | 'BUDGET' | 'STOP_GONE' | 'RESET' | 'PAUSED' | 'UNSURE' | 'NO_VENUE' | 'STOP_LEFT' | 'UNREAD';

/** What became of one child order. */
export type ChildState = 'sending' | 'filled' | 'missed' | 'skipped' | 'unknown';

export type OwnChild = Readonly<{
  index: number;
  /** The order's id: a `cloid` on Hyperliquid, the paper order's key in Demo. Written before the order goes. */
  key: string | null;
  at: number;
  size: number;
  limit: number | null;
  filled: number;
  /** Its average fill price; null — nothing filled. */
  price: number | null;
  state: ChildState;
  /** The expiry its action was signed with, on Hyperliquid's clock, once said (its answer lost); null — it went without one. */
  expiresAfter?: number | null;
}>;

type RunBase = Readonly<{
  id: string;
  place: AlgoPlace;
  /** The account it trades for; null in Demo. */
  owner: string | null;
  coin: string;
  szDecimals: number;
  startedAt: number;
  /** The last moment this tab drove it: after a reload, how long it was away. */
  aliveAt: number;
  state: OwnState;
  end: OwnEnd | null;
  /** The venue's own words when an order was refused, kept to say beside the end. */
  detail: string | null;
  /** Driven by another tab of this browser: shown here, never driven from here. */
  away?: boolean;
  /**
   * Since when this tab has asked what became of an order of the run whose answer it lacks — a TWAP's child, a trailing
   * run's stop on its way — and how many times: its patience (`UNSURE_MS`, `UNSURE_READS`) is counted from its own asking,
   * never from when the order went, and starts again after a reload.
   */
  askFrom?: number | null;
  asks?: number;
  /** When the venue was last asked about that order. */
  askedAt?: number | null;
}>;

export type OwnTwap = RunBase &
  Readonly<{
    kind: 'twap';
    side: SliceSide;
    reduceOnly: boolean;
    plan: SlicePlan;
    /** Children sent or passed over. */
    made: number;
    children: readonly OwnChild[];
    /** What its children filled, their average and the fees paid on them — as the venue's fills say once read. */
    filled: number;
    averagePrice: number | null;
    feesUsd: number;
    /** RXN's builder fee on its fills, where the venue says it (Hyperliquid's fills do). */
    builderUsd: number;
    /** The child on its way: no step runs until it is answered or found — nor, once the run is stopped, is it forgotten. */
    sending: string | null;
    /** Since when it has had no price to send a due child at, or no word from RXN whether it may open. */
    blindSince: number | null;
    /**
     * A child out the day held a moment (orders standing on its side, the account not read): not before this does the
     * next go, each wait twice the last (`waits` in a row) — a run out waits, never ends for it.
     */
    waitUntil?: number | null;
    waits?: number;
    /**
     * Since when its children have waited so (null — not waiting), and how long they waited in all: the run's pace is its
     * plan's from the start less the time it waited — after a long wait one child goes, the next at their own pace, never
     * one child for every part the wait let pass.
     */
    waitSince?: number | null;
    pausedMs?: number;
    /** When the venue's fills were last read. */
    fillsAt: number | null;
    /** When they were last asked for, read or not: a read that fails is tried again at its pace, not every step. */
    fillsTriedAt?: number | null;
    /** Since when a child's answer is lost: the venue's fills are read, once its fate is known, before anything more goes. */
    check?: number | null;
  }>;

export type OwnTrail = RunBase &
  Readonly<{
    kind: 'trail';
    /** The side of the position it protects. */
    side: TrailSide;
    pct: number;
    activation: number | null;
    best: number | null;
    /** Its stop on the venue now: id, trigger and size; null before the first. */
    stop: Readonly<{ key: string; trigger: number; size: number }> | null;
    /**
     * A stop on its way: written before it goes, so a reload finds it by its id; `at` — when it went; `expiresAfter` — its
     * action's expiry once said (its answer lost); `landsBy` — the moment past which it can no longer land (`OwnChild`).
     */
    placing: Readonly<{ key: string; trigger: number; size: number; at?: number; expiresAfter?: number | null; landsBy?: number | null }> | null;
    /** A stop placed anew whose old one is not yet taken off: tried again, at a pace, until it is. */
    old: Readonly<{ key: string; trigger: number }> | null;
    /**
     * Stops on their way settled «never placed» by a cancel: each cancelled once more by its id at `at` (this tab's clock),
     * so a request that still landed after the first cancel — the venue's chain behind its clock — never stays as a second
     * stop. Every one is kept until its second cancel is answered.
     */
    rechecks?: readonly Readonly<{ key: string; at: number }>[];
    /** When taking the old stop off was last tried. */
    oldTriedAt?: number | null;
    /** Since when the position has read as gone: it is gone once read so twice, apart. */
    flatAt?: number | null;
    /** Why it waits now, said on its line: the price too near, the activation, the minute's weight, no price. */
    wait?: TrailWait | null;
    /**
     * Ending: no move and no new stop from now on — its own stops tidied first, then over with `end`. The old stop of a move
     * is taken off and one on its way found, so it never leaves two; the position gone, its stop is taken off too — never
     * «the position is closed» while a stop of its own still stands. `at` — since when.
     */
    finish?: Readonly<{ end: OwnEnd; state: 'done' | 'stopped'; at: number; detail?: string | null }> | null;
    /** When the venue was last asked whether its stop still stands. */
    checkedAt: number | null;
    moves: number;
    lastMoveAt: number | null;
    /** When it sent each request in the last minute. */
    sent: readonly number[];
    blindSince: number | null;
  }>;

export type OwnRun = OwnTwap | OwnTrail;

/** The waits of a trailing run a person is told of. */
export type TrailWait = 'ACTIVATION' | 'NEAR' | 'WEIGHT' | 'NO_PRICE' | 'BUDGET_UNREAD' | 'NO_VENUE' | 'TIDY';

/** A stop as the venue has it: waiting for its trigger; fired (triggered or filled); gone (cancelled, rejected); never heard of. */
export type StopStatus = 'open' | 'fired' | 'gone' | 'unheard';

/** What the venue said of a child order. */
export type ChildAnswer =
  /** It filled `filled` coins (zero — nothing within its limit) at `price`; `key` — the venue's own name for it, where it has one. */
  | Readonly<{ kind: 'settled'; filled: number; price: number | null; key?: string }>
  /** Sent, its fill not known yet (the paper's order on its way). */
  | Readonly<{ kind: 'pending'; key?: string }>
  /** Sent and not answered: what became of it is asked by its id. `expiresAfter` — its action's expiry; null — none. */
  | Readonly<{ kind: 'unknown'; expiresAfter?: number | null }>
  /** Nothing was signed (a read before it failed, Hyperliquid's clock not known): the child did not go. */
  | Readonly<{ kind: 'unsent'; detail?: string | null }>
  /** The venue never heard of it, by its id: gone only once its action can no longer land and its fills show none. */
  | Readonly<{ kind: 'unheard' }>
  /** Refused before anything was signed, or by the venue: nothing filled. */
  | Readonly<{ kind: 'refused'; problems: readonly string[]; detail: string | null }>;

/** What a run's fills add up to, as the venue keeps them — the engine's sum (`engine/run-fills.ts`). */
export type FillsRead = RunFills;

/** The one door a run reaches its venue through. */
export type AlgoPort = Readonly<{
  place: AlgoPlace;
  /** Whether this door can trade now (the key is there, Demo is on). */
  ready(): boolean;
  /** Whether an order that opens may go now — RXN's switch open: true, false (paused), null — not read. */
  mayOpen(): Promise<boolean | null>;
  /** A «Panic» under way on this page: nothing is sent while it runs. */
  halted?(): boolean;
  /** The account it trades for now; null in Demo. A run of another account is not driven through it. */
  owner(): string | null;
  /** The middle of the book, and the mark a trigger fires on. */
  mid(coin: string): number | null;
  mark(coin: string): number | null;
  /** `go` — the run's own word that it may still send, asked right before the order is signed. */
  sendChild(order: Readonly<{ coin: string; side: SliceSide; size: string; limit: string; reduceOnly: boolean; key: string; go?: () => boolean }>): Promise<ChildAnswer>;
  /** What became of a child sent before: null — not known yet. */
  childStatus(coin: string, key: string): Promise<ChildAnswer | null>;
  /** The run's fills by its children's ids, since it began; null — not read. */
  fills(coin: string, keys: readonly string[], since: number): Promise<FillsRead | null>;
  /** The position held on a market, signed coins (0 — none); null — not read. `fresh` — read now, never a read kept a moment. */
  position(coin: string, fresh?: boolean): Promise<number | null>;
  /**
   * A reduce-only stop at the market for `size` coins at `trigger`, under `key`. Sent and not answered — `unknown`, with
   * its action's expiry (null, or no answer at all — none known): asked by its id.
   */
  placeStop(order: Readonly<{ coin: string; side: TrailSide; size: number; trigger: number; key: string }>): Promise<Readonly<{ ok: boolean; problems: readonly string[]; detail: string | null; unknown?: boolean; expiresAfter?: number | null }> | null>;
  cancelStop(coin: string, key: string): Promise<boolean>;
  /**
   * Take a stop off by its id and say what the venue answered: `off` — it stood and is off now; `none` — the venue itself
   * answered that no such order stands (never placed, cancelled before, or filled); null — no answer, or another refusal.
   * Absent — a venue that cannot say (the paper account).
   */
  cancelStopSaid?(coin: string, key: string): Promise<'off' | 'none' | null>;
  /** What became of a stop: waiting, fired, gone, never heard of; null — not read. */
  stopStatus(coin: string, key: string): Promise<StopStatus | null>;
  /** The address's requests left above the reserve kept for the Guard and Panic; null — not read. */
  requestsLeft(): Promise<number | null>;
  /**
   * Hyperliquid's clock known for the expiry of the next order — read now where it is not, or not lately: false — not
   * read, and nothing is sent without one. Absent — orders that need none (the paper account).
   */
  clock?(): Promise<boolean>;
  /**
   * Hyperliquid's own clock read now — never a reading kept; null — not read. Absent — a venue whose orders never land
   * late. Only ever a bound on the moment past which an action can no longer land, never a proof of what a node has seen.
   */
  venueTime?(): Promise<number | null>;
}>;
