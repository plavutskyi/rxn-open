/**
 * What the algorithm journal writes down of each run, from what the algorithms themselves keep — the chases'
 * store, Hyperliquid's answer to a TWAP or a scale, the live grid's record, practice's bots and grids — without a word
 * back to them: read only, a step of the engine's (`engine/algo-journal.ts`) for each change.
 *
 * - **The plan** at the start: the middle then and the ticket's own full price for the run, counted by the trading code
 *   (`lib/trading/algo-plan.ts`) and handed in.
 * - **The children**: each order's id as the algorithm wrote it down before it went.
 * - **Interrupted**: a chase found again after the page closed (its store brings it back paused, or ended) while its run
 *   still read «running».
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { endRun, interruptRun, resumeRun, RUN_ALIVE_MS, withChild, type AlgoRun, type RunEstimate, type RunKind, type RunPlan } from '../../engine/algo-journal.ts';
import { twapKey } from '../../engine/receipt.ts';
import { twapHeld, twapPhase } from '../../engine/twap-state.ts';
import { CHASE_TAG } from '../algo-tags.ts';
import { GRID_TAG } from '../trading/algo/grid.ts';

const noPlan: RunPlan = { coins: null, usd: null, worst: null, mid: null, minutes: null, takeAfterMs: null, rungs: null, estimate: null };

/** A new run's record, as every watcher starts one. */
export function newRun(args: Readonly<{ id: string; kind: RunKind; place: 'live' | 'practice'; account: string | null; coin: string; side: 'long' | 'short' | null; at: number; plan: Partial<RunPlan>; tag: string | null; page: boolean; now: number }>): AlgoRun {
  return {
    v: 1,
    id: args.id,
    kind: args.kind,
    place: args.place,
    account: args.account?.toLowerCase() ?? null,
    coin: args.coin,
    side: args.side,
    at: args.at,
    plan: { ...noPlan, ...args.plan },
    children: [],
    tag: args.tag,
    page: args.page,
    state: 'running',
    endedAt: null,
    alive: Math.max(args.at, args.now),
    interruptions: 0,
    end: null,
    words: null,
    own: null,
  };
}

/** The algorithm's own line, one line and not long, as the journal keeps it. */
export const lineOf = (words: string | null | undefined): string | null => {
  const one = typeof words === 'string' ? words.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim() : '';
  return one ? one.slice(0, 400) : null;
};

/* -------------------------------------------------------------- a chase -- */

/** A chase as its store keeps it (`lib/trading/algo/store.ts` `Chase`): what the journal reads of it. */
export type ChaseSeen = Readonly<{
  id: string;
  owner: string;
  plan: Readonly<{ coin: string; side: 'long' | 'short'; total: number; cap: number; takeAt: number | null }>;
  filled: number;
  resting: number;
  cloid: string | null;
  price: number | null;
  sending: string | null;
  startedAt: number;
  state: 'running' | 'paused' | 'done' | 'stopped';
  opening?: boolean;
  /** The order on its way is the take of the rest. */
  taking?: boolean;
  away?: boolean;
  words: string | null;
}>;

export const chaseRunId = (chaseId: string): string => `chase-${chaseId}`;
/** Every chase's orders carry «rxnchase»: on its market, between its start and the next chase there, they are its. */
export const CHASE_MARK = `cloid:0x${CHASE_TAG}`;

/**
 * A chase's run after a change of its store: a new run for a chase not seen before, its size once its first order is
 * answered (and its plan with it), each order it wrote down, its state, alive while it runs. `first` — this page sees
 * the chase for the first time: a run kept as «running» that comes back paused or ended was cut off by the page closing.
 * `plan` — the middle and the ticket's full price now, asked only when needed. Null — nothing to write.
 */
export function chaseRun(args: Readonly<{ run: AlgoRun | null; chase: ChaseSeen; first: boolean; now: number; plan: (coins: number | null) => Readonly<{ mid: number | null; estimate: RunEstimate | null }> }>): AlgoRun | null {
  const { chase: c, now } = args;
  if (c.away) return null;
  let r = args.run;
  if (!r) {
    /* A chase that ended before this page saw it, with no run kept: nothing to start one from. */
    if (c.state === 'done' || c.state === 'stopped') return null;
    const total = c.plan.total > 0 ? c.plan.total : null;
    const plan = args.plan(total);
    r = newRun({ id: chaseRunId(c.id), kind: 'chase', place: 'live', account: c.owner, coin: c.plan.coin, side: c.plan.side, at: c.startedAt, plan: { coins: total, worst: c.plan.cap, mid: plan.mid, takeAfterMs: c.plan.takeAt === null ? null : Math.max(1, c.plan.takeAt - c.startedAt), estimate: total ? plan.estimate : null }, tag: CHASE_MARK, page: true, now });
  }
  const before = r;
  if (args.first && r.state === 'running' && !c.opening && c.state !== 'running') r = interruptRun(r, now);
  if (r.plan.coins === null && c.plan.total > 0) r = { ...r, plan: { ...r.plan, coins: c.plan.total, estimate: r.plan.estimate ?? args.plan(c.plan.total).estimate } };
  if (c.sending) r = withChild(r, { id: c.sending.toLowerCase(), at: now, price: null, coins: null, how: c.taking ? 'take' : 'rest' });
  if (c.cloid) r = withChild(r, { id: c.cloid.toLowerCase(), at: now, price: c.price, coins: null, how: 'rest' });
  const filled = c.filled + c.resting;
  if (!r.own || r.own.coins !== filled) r = { ...r, own: { coins: filled, fills: null, fees: null } };
  if (c.state === 'running' && r.state !== 'running' && r.endedAt === null) r = resumeRun(r, now);
  else if (c.state === 'paused' && r.state === 'running') r = { ...r, state: 'paused' };
  else if (c.state === 'done' || c.state === 'stopped') r = endRun(r, c.state, c.state === 'done' ? 'DONE' : 'STOPPED', now);
  if ((c.state === 'done' || c.state === 'stopped') && r.words === null && lineOf(c.words)) r = { ...r, words: lineOf(c.words) };
  if (c.state === 'running' && now - r.alive >= RUN_ALIVE_MS) r = { ...r, alive: now };
  return r === before && args.run ? null : r;
}

/* ---------------------------------------------------------------- a TWAP -- */

export const twapRunId = (coin: string, twapId: number): string => `twap-${coin.replace(/[^\w.-]/g, '_')}-${twapId}`;

/** Hyperliquid's TWAP as the journal starts it: its id, its size as sent, its minutes; its slices are one order by its key. */
export function twapRun(args: Readonly<{ owner: string; coin: string; side: 'long' | 'short'; twapId: number; coins: number; usd: number | null; minutes: number; at: number; mid: number | null; estimate: RunEstimate | null; now: number }>): AlgoRun {
  const key = twapKey(args.coin, args.twapId);
  const run = newRun({ id: twapRunId(args.coin, args.twapId), kind: 'twap', place: 'live', account: args.owner, coin: args.coin, side: args.side, at: args.at, plan: { coins: args.coins, usd: args.usd, mid: args.mid, minutes: args.minutes, estimate: args.estimate }, tag: `key:${key}`, page: false, now: args.now });
  return withChild(run, { id: key, at: args.at, price: null, coins: args.coins, how: 'take' });
}

/**
 * Hyperliquid's word on a TWAP: what it has sent, where it stands, and its end — only when the word is an end
 * (`engine/twap-state.ts`). A TWAP that waits for its trigger, or is held at its price bound (`held`: past the
 * bound its slices do not fill, and go again when the price comes back), has not ended: its run reads «paused», and
 * «running» again when it sends. A word Hyperliquid has not said before ends nothing either. While it lives, what it has
 * sent never goes down: the history's own entry of a running TWAP is written at its start and says nothing was sent,
 * whatever a fresher read said before it; the end's word is taken as it is.
 */
export function twapChange(run: AlgoRun, view: Readonly<{ status: string; executed: number; held?: boolean }>, now: number): AlgoRun | null {
  let r = run;
  const phase = twapPhase(view.status);
  /* Ended, only an end's word is heard: an older entry read late says nothing of it. */
  if (r.endedAt !== null && phase !== 'ended') return null;
  const sent = Number.isFinite(view.executed) && view.executed >= 0 ? view.executed : null;
  const counted = sent === null ? null : phase === 'ended' ? sent : Math.max(sent, r.own?.coins ?? 0);
  if (counted !== null && r.own?.coins !== counted) r = { ...r, own: { coins: counted, fills: null, fees: null } };
  if (r.endedAt !== null) return r === run ? null : r;
  if (phase === 'ended') {
    const code = view.status.toUpperCase().replace(/[^A-Z_]/g, '_').slice(0, 24) || 'ENDED';
    r = endRun(r, view.status === 'finished' ? 'done' : 'stopped', code, now);
  } else if (phase === 'waiting' || (phase === 'running' && view.held === true)) {
    if (r.state === 'running') r = { ...r, state: 'paused' };
  } else if (phase === 'running' && r.state === 'paused') {
    r = { ...r, state: 'running' };
  }
  return r === run ? null : r;
}

/**
 * A TWAP of the account as the journal hears it now: Hyperliquid's word and what it has sent, and whether it is held at
 * its price bound at this mark (`engine/twap-state.ts`, `twapHeld`). No bound or no mark — not held, as far as anyone
 * can say. `rules` false — the build does not say Hyperliquid's rules (`RXN_VENUE_RULES` off): never held, the journal as
 * it was.
 */
export function twapHeard(view: Readonly<{ side: 'long' | 'short'; status: string; executed: number; stopPx?: number }>, mark: number | null, rules = true): Readonly<{ status: string; executed: number; held: boolean }> {
  return { status: view.status, executed: view.executed, held: rules && twapHeld({ isBuy: view.side === 'long', stopPx: view.stopPx ?? null }, mark) };
}

/* -------------------------------------------------------------- a grid -- */

/** A live grid as its store keeps it (`lib/trading/algo/grid-store.ts` `LiveGrid`): what the journal reads of it. */
export type GridSeen = Readonly<{
  id: string;
  key: string;
  owner: string;
  coin: string;
  plan: Readonly<{ side: 'long' | 'short'; lines: readonly number[]; size: number; cap: number }>;
  startedAt: number;
  state: 'running' | 'paused' | 'stopping' | 'stopped';
  end: string | null;
  endedAt: number | null;
  orders: Readonly<Record<string, Readonly<{ price: number; size: number; at: number }>>>;
  fills: number;
  fees: number;
  words: string | null;
  away?: boolean;
}>;

/** A live grid's run: its lines, every order it wrote down, its state; its orders carry «rxngrid» and its own key. */
export function gridRun(args: Readonly<{ run: AlgoRun | null; grid: GridSeen; now: number; mid: number | null }>): AlgoRun | null {
  const g = args.grid;
  if (g.away || !/^[0-9a-f]{6}$/.test(g.key)) return null;
  let r =
    args.run ??
    newRun({ id: `grid-${g.id}`.slice(0, 120), kind: 'grid', place: 'live', account: g.owner, coin: g.coin, side: g.plan.side, at: g.startedAt, plan: { coins: null, worst: (g.plan.side === 'long' ? g.plan.lines[g.plan.lines.length - 1] : g.plan.lines[0]) ?? null, mid: args.mid, rungs: g.plan.lines.length || null }, tag: `cloid:0x${GRID_TAG}${g.key}`, page: false, now: args.now });
  const before = args.run ? r : null;
  for (const [cloid, o] of Object.entries(g.orders)) r = withChild(r, { id: cloid.toLowerCase(), at: o.at, price: o.price, coins: o.size, how: 'rest' });
  /* Its own count of fills — what it is checked against once it has placed more orders than the journal keeps. */
  if (r.own?.fills !== g.fills) r = { ...r, own: { coins: null, fills: g.fills, fees: null } };
  if (g.state === 'stopped') r = endRun(r, 'stopped', g.end ?? 'STOPPED', g.endedAt ?? args.now);
  else if (g.state === 'paused' && r.state === 'running') r = { ...r, state: 'paused' };
  else if (g.state === 'running' && r.state === 'paused') r = { ...r, state: 'running' };
  if (g.state === 'stopped' && r.words === null && lineOf(g.words)) r = { ...r, words: lineOf(g.words) };
  if (g.state !== 'stopped' && args.now - r.alive >= RUN_ALIVE_MS) r = { ...r, alive: args.now };
  return r === before ? null : r;
}

/* ------------------------------------------------------ practice's bots -- */

/** A practice bot or grid as its store keeps it (`lib/practice/{bot,grid}-store.ts`): what the journal reads of it. */
export type PracticeRunSeen = Readonly<{
  kind: 'dca' | 'trend' | 'grid';
  id: string;
  coin: string;
  side: 'long' | 'short' | null;
  startedAt: number;
  status: 'running' | 'paused' | 'stopping' | 'stopped';
  end: string | null;
  endedAt: number | null;
  fills: number;
  fees: number;
  /** A DCA's budget, a grid's or a trend's limit of loss — what the run set out with, in dollars; null — none. */
  usd: number | null;
  worst: number | null;
  rungs: number | null;
  /** Its fees are counted apart from what its fills paid (a grid counts a close outside it too): only its fills are checked. */
  feesApart?: boolean;
}>;

/**
 * A practice bot's or grid's run: its market is its own while it runs, so every fill there is its — checked against its
 * own count. It does not stop when the page closes: back, it reads what filled meanwhile and goes on.
 */
export function practiceRun(args: Readonly<{ run: AlgoRun | null; seen: PracticeRunSeen; now: number; mid: number | null }>): AlgoRun | null {
  const s = args.seen;
  let r = args.run ?? newRun({ id: `${s.kind}-p-${s.id}`.slice(0, 120), kind: s.kind, place: 'practice', account: null, coin: s.coin, side: s.side, at: s.startedAt, plan: { usd: s.usd, worst: s.worst, rungs: s.rungs, mid: args.mid }, tag: `market:${s.coin}`, page: false, now: args.now });
  const before = args.run ? r : null;
  const own = { coins: null, fills: s.fills, fees: s.feesApart ? null : s.fees };
  if (!r.own || r.own.fills !== own.fills || r.own.fees !== own.fees) r = { ...r, own };
  if (s.status === 'stopped') r = endRun(r, 'stopped', s.end ?? 'STOPPED', s.endedAt ?? args.now);
  else if (s.status === 'paused' && r.state === 'running') r = { ...r, state: 'paused' };
  else if (s.status !== 'paused' && r.state === 'paused') r = { ...r, state: 'running' };
  if (s.status !== 'stopped' && args.now - r.alive >= RUN_ALIVE_MS) r = { ...r, alive: args.now };
  return r === before ? null : r;
}
