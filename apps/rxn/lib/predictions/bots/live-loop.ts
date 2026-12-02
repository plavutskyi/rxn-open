/**
 * What moves a live run of the ladder bot while the page is open: a look at the market every five seconds and,
 * when the ask comes down to a rung, one buy — the ticket's own steps on RXN's AGG routes: a quote for the wallet signed
 * in, then the order on it, then how it fills, until it ends. Nothing here signs: the AGG session is the person's own
 * cookie, set when they signed in with their wallet, and every order is one the routes take from the ticket too — the
 * cap on one order (`RXN_AGG_MAX_USD`) is held by the routes as well as here.
 *
 * Before every look and again right before every order, three things are asked afresh: the deployment's switch
 * (`RXN_PREDICT_BOTS_LIVE`), the wallet signed in to AGG, and AGG's own mode. The switch off, another wallet or none, or AGG
 * in paper trading or not saying — the run stops there and says why; a switch that could not be asked is no order this
 * time. An order whose answer does not say it sent nothing — a server error, a timeout, an answer that cannot be read —
 * may have been taken: it is asked after by its quote's id, counted whole as spent until it is known, never said as not
 * bought; still unknown after a minute, it is asked after again, the pause growing, for a day.
 *
 * Two tabs never send one rung twice:
 *
 * - **the browser's lock** — the loop runs only under a Web Lock; another tab's loop waits for it, and shows what this
 *   one writes. Having just taken the lock, every rung out is left over from a page that is gone. A browser without
 *   locks cannot keep two tabs apart, so there the loop does not run at all (`ensure` answers `false`) and the page
 *   says so: a live run never moves on a guess.
 * - **the claim** — a rung is marked out in the record before its quote is asked for, and the quote's id kept before
 *   its order goes: a reload, a crash or the next page reads that, and asks after the order rather than send it again
 *   (`recoverLive`).
 *
 * Everything it touches is handed in, so it runs under `node --test` with a clock, a market, AGG's answers and a lock of
 * the test's own. Relative imports only.
 */

import { PREDICT_LADDER } from '../../../engine/predict-ladder.ts';
import { claimLive, droppedLive, liveChecking, liveChecksDue, lookLive, orderedLive, quotedLive, recoverLive, releasedLive, stopLive, unquotedLive, type LiveFill, type LiveLook, type LiveRecord, type LiveRun, type LiveStop } from './live.ts';
import type { LiveAccount, OrderAnswer, QuoteAnswer } from './wire.ts';

export const LIVE_LOCK = 'rxn-predict-bots-live';
/** How often an order out is asked after, and for how long before it is said «unknown». */
export const LIVE_STATUS_MS = 1_500;
export const LIVE_STATUS_TRIES = 40;

export type LiveLocks = Readonly<{ request(name: string, hold: () => Promise<void> | undefined): Promise<unknown> }>;

/**
 * How a fill stands; `shares` and `filledUsd` — what the venues say they filled, where they say it; `someFilled` — a venue
 * says it filled something; `partial` — one says it filled only in part.
 */
export type LiveExecution = Readonly<{ terminal: boolean; state: string; error: string | null; shares?: number | null; filledUsd?: number | null; someFilled?: boolean; partial?: boolean }>;

export type LiveLoopDeps = Readonly<{
  /** The record as the page holds it, and as this browser keeps it now (another tab may have written since). */
  get(): LiveRecord;
  stored(): LiveRecord;
  /** The record as the page holds it; `keep` — written to this browser too. */
  put(record: LiveRecord, keep: boolean): void;
  /** One look at the event: the outcome's ask, the market's state and when its price was read. */
  look(run: LiveRun): Promise<LiveLook>;
  quote(outcome: string, spendUsd: number, wallet: string): Promise<QuoteAnswer>;
  order(quoteId: string, wallet: string): Promise<OrderAnswer>;
  status(quoteId: string, wallet: string): Promise<LiveExecution | null>;
  /** What `status` says now: the wallet signed in to AGG while trading is open, and AGG's mode; null — not read. */
  account(): Promise<LiveAccount | null>;
  /** The deployment's switch now: on, off, or null — it could not be asked. */
  switchOn(): Promise<boolean | null>;
  now(): number;
  every(ms: number, fn: () => void): () => void;
  wait(ms: number): Promise<void>;
  locks(): LiveLocks | undefined;
  /** This page's own id. */
  tab: string;
}>;

/** The words AGG ends a run on when nothing filled. */
const NOT_FILLED: ReadonlySet<string> = new Set(['failed', 'cancelled', 'canceled', 'expired']);
/** How long an unread `status` or an unsaid mode is waited out, in looks in a row, before the run stops on it. */
export const LIVE_GATE_MISSES = 3;

/**
 * How an AGG execution ended, as the run counts it — as the ticket counts a fill: filled whole only when the run says
 * filled and no venue says it filled in part; any venue that filled something makes it a part fill, whatever word the
 * run ended on (a run that «failed» after one venue filled took that money); not filled only on AGG's own words for it
 * with nothing filled; any other word is not known — counted whole, as spent, and asked after again.
 */
export function fillOf(e: LiveExecution | null): LiveFill {
  if (!e || !e.terminal) return 'unknown';
  if (e.state === 'filled') return e.partial ? 'partly' : 'filled';
  if (e.state === 'partially_filled' || e.someFilled) return 'partly';
  if (NOT_FILLED.has(e.state)) return 'notFilled';
  return 'unknown';
}

/** One run's loop, under the lock: started at once, ended by the answer, or by itself once the run is stopped and nothing is out. */
function run(deps: LiveLoopDeps, onEnd: () => void): () => void {
  let over = false;
  let busy = false;
  let first = true;
  /* Reads of the session and AGG's mode that came back with nothing to go on, in a row. */
  let misses = 0;
  const mine = new Set<number>();
  let clear: () => void = () => undefined;
  const end = () => {
    if (over) return;
    over = true;
    clear();
    onEnd();
  };
  /* The run as kept now — another page may have stopped it — written back with what this look did. */
  const write = (next: LiveRun) => deps.put({ ...deps.stored(), run: next }, true);
  const current = (): LiveRun | null => {
    const r = deps.stored().run;
    return r ?? null;
  };
  /*
   * The switch, the session and AGG's mode, asked afresh: 'ok', a reason the run stops, or 'wait' — nothing is sent this
   * time. A `status` that did not answer, or AGG's mode not said (AGG slow to answer the server), is one miss: waited out
   * for a few looks in a row, never bought through, and only then the run stops on it.
   */
  const gate = async (r: LiveRun): Promise<LiveStop | 'ok' | 'wait'> => {
    const on = await deps.switchOn().catch(() => null);
    if (on === false) return 'switchOff';
    if (on !== true) return 'wait';
    const account = await deps.account().catch(() => null);
    const missed = (why: LiveStop): LiveStop | 'wait' => ((misses += 1) >= LIVE_GATE_MISSES ? why : 'wait');
    if (!account) return missed('unread');
    /* Signed out, another wallet signed in, or trading closed: the run buys for the wallet it started with, or not at all. */
    if (account.wallet !== r.wallet) return 'signedOut';
    if (account.mode === 'paper') return 'paper';
    if (account.mode !== 'live') return missed('modeUnknown');
    misses = 0;
    return 'ok';
  };
  /* A rung's order, asked after until it ends: what came of it goes into the run — unknown, if it has not ended. */
  const settle = async (i: number, quoteId: string, wallet: string) => {
    let e: LiveExecution | null = null;
    for (let n = 0; n < LIVE_STATUS_TRIES && !over; n += 1) {
      await deps.wait(LIVE_STATUS_MS);
      e = await deps.status(quoteId, wallet).catch(() => null);
      if (e?.terminal) break;
    }
    const r = current();
    if (r) write(orderedLive(r, i, fillOf(e), e, deps.now()));
  };
  const buy = async (base: LiveRun, i: number, spendUsd: number) => {
    const claimed = claimLive(base, i, deps.tab, deps.now(), spendUsd);
    if (!claimed) return;
    mine.add(i);
    write(claimed);
    try {
      const q = await deps.quote(base.outcome, spendUsd, base.wallet).catch((): QuoteAnswer => ({ kind: 'none', words: null, reason: 'busy' }));
      let r = current();
      if (!r || r.id !== base.id) return;
      /* Stopped while the quote was asked for: the order is never sent. */
      if (r.stopped) return write(droppedLive(r, i));
      /* No quote: short of balance, or the route's own words why not — the rung waits, and the pause grows. */
      if (q.kind !== 'quote') return write(unquotedLive(r, i, q.kind === 'short' ? 'short' : 'route', q.words, deps.now(), q.kind === 'none' ? q.reason : null));
      const quoted = quotedLive(r, i, q.quote, deps.now());
      write(quoted.run);
      if (!quoted.send) return;
      /* Right before the order: the switch, the session and AGG's mode once more. */
      const ready = await gate(quoted.run);
      r = current();
      if (!r || r.id !== base.id) return;
      if (r.stopped) return write(droppedLive(r, i));
      if (ready === 'wait') return write(releasedLive(r, i));
      if (ready !== 'ok') return write(stopLive(droppedLive(r, i), deps.now(), ready));
      const sent = await deps.order(q.quote.quoteId, base.wallet).catch((): OrderAnswer => ({ kind: 'unknown', words: null }));
      r = current();
      if (!r) return;
      if (sent.kind === 'notSent') {
        /*
         * Nothing reached a venue: nothing is counted spent, and the money is free for the next rung. The price ran on,
         * the route was busy, or the market would not take it this moment — the rung waits for a new quote, the pause
         * growing; the balance short — it waits for money, as a quote short of it does.
         */
        if (sent.next === 'again') return write(unquotedLive(r, i, 'route', sent.words, deps.now(), sent.reason));
        if (sent.next === 'short') return write(unquotedLive(r, i, 'short', sent.words, deps.now()));
        /* A refusal waiting will not mend — the session, the cap, trading closed: the run stops and says why. */
        return write(stopLive(orderedLive(r, i, 'refused'), deps.now(), sent.reason === 'session' ? 'signedOut' : 'refused', sent.words, sent.reason));
      }
      /* Taken, or no plain answer: the order may have gone. It is asked after, never sent again. */
      await settle(i, q.quote.quoteId, base.wallet);
    } finally {
      mine.delete(i);
    }
  };
  /* Orders whose result is unknown, due to be asked after: once each, what came of them into the run. */
  const recheck = async (run_: LiveRun) => {
    for (const { i, quoteId } of liveChecksDue(run_, deps.now())) {
      const e = await deps.status(quoteId, run_.wallet).catch(() => null);
      const r = current();
      if (!r || r.id !== run_.id) return;
      write(orderedLive(r, i, fillOf(e), e, deps.now()));
    }
  };
  const tick = async () => {
    if (over || busy) return;
    busy = true;
    try {
      const now = deps.now();
      let active = current();
      if (!active) return end();
      /* Left over from a page that is gone: asked after, or waiting again. */
      const left = recoverLive(active, now, mine, first);
      first = false;
      if (left.run !== active) write((active = left.run));
      for (const { i, quoteId } of left.ask) await settle(i, quoteId, active.wallet);
      active = current();
      if (!active) return end();
      await recheck(active);
      active = current();
      if (!active) return end();
      if (active.stopped) {
        if (!active.rungs.some((r) => r.state === 'sending' || liveChecking(r, deps.now()))) end();
        return;
      }
      /* Its time is up whatever the gate says: a run waiting out an unread status still ends at its end. */
      if (deps.now() >= active.limits.endsAt) return write(stopLive(active, deps.now(), 'deadline'));
      const ready = await gate(active);
      if (ready === 'wait') return;
      const fresh = current();
      if (!fresh || fresh.id !== active.id || fresh.stopped) return;
      if (ready !== 'ok') return write(stopLive(fresh, deps.now(), ready));
      const look = await deps.look(fresh).catch((): LiveLook => ({ kind: 'error' }));
      const latest = current();
      if (!latest || latest.id !== fresh.id || latest.stopped) return;
      const step = lookLive(latest, look, deps.now());
      write(step.run);
      if (step.next) await buy(step.run, step.next.i, step.next.spendUsd);
    } finally {
      busy = false;
    }
  };
  clear = deps.every(PREDICT_LADDER.everyMs, () => void tick());
  void tick();
  return end;
}

/**
 * The page's loop for the live run: `ensure` starts it where a run is on and none moves it yet — under the browser's
 * lock, so two tabs never move one run — and answers whether this browser can run one at all; `stop` ends it here and
 * lets the lock go.
 */
export function liveLoop(deps: LiveLoopDeps): Readonly<{ ensure(): boolean; stop(): void }> {
  let loop: { stop: () => void } | null = null;
  function ensure(): boolean {
    const locks = deps.locks();
    if (!locks) return false;
    const active = deps.get().run;
    if (loop || !active || (active.stopped && !active.rungs.some((r) => r.state === 'sending' || liveChecking(r, deps.now())))) return true;
    let end: (() => void) | null = null;
    let over = false;
    const handle = {
      stop: () => {
        over = true;
        end?.();
      },
    };
    loop = handle;
    void locks
      .request(LIVE_LOCK, () => {
        if (over) return undefined;
        return new Promise<void>((free) => {
          end = run(deps, free);
        });
      })
      .then(() => {
        if (loop === handle) loop = null;
        if (!over) ensure();
      })
      .catch(() => {
        if (loop === handle) loop = null;
      });
    return true;
  }
  return {
    ensure,
    stop: () => {
      const handle = loop;
      loop = null;
      handle?.stop();
    },
  };
}
