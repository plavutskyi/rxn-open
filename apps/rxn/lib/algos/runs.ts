/**
 * A new run of RXN's own TWAP or trailing stop, and what a gap does to one — a reload of the page, Demo turned off and
 * on, a tab the browser put to sleep. The plan and the rule are the engine's (`engine/slices.ts`, `engine/trail.ts`);
 * here only the record a tab keeps.
 *
 * - **A short gap** (up to `RESUME_MS`): the run goes on. A TWAP's children whose time passed meanwhile go as one child
 *   of their worth, within its cap (`engine/slices.ts`, `sliceDue`) — never a burst; a trailing run reads its position
 *   and its stop again first.
 * - **A longer gap** — a reload, or the tab open and not driving it: a computer asleep, its lid closed, the browser
 *   freezing the tab: the run is over, said — «stopped while the tab was away». It never wakes to buy the rest at a price
 *   hours later. What its children filled stays, and a child on its way is still learned; a trailing stop stays on the
 *   venue where it stood — and one caught in a move (its old stop not yet taken off, or a new one on its way) tidies that
 *   first (`finish`): never two stops left.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import type { SlicePlan, SliceSide } from '../../engine/slices.ts';
import type { TrailSide } from '../../engine/trail.ts';
import type { AlgoPlace, OwnRun, OwnTrail, OwnTwap } from './types.ts';

/** How long a run may go undriven and still go on: a background tab's timer runs once a minute, a sleeping computer's never. */
export const RESUME_MS = 120_000;

type Common = Readonly<{ id: string; place: AlgoPlace; owner: string | null; coin: string; szDecimals: number; now: number }>;

export function twapRun(input: Common & Readonly<{ side: SliceSide; reduceOnly: boolean; plan: SlicePlan }>): OwnTwap {
  const { id, place, owner, coin, szDecimals, now, side, reduceOnly, plan } = input;
  return { kind: 'twap', id, place, owner, coin, szDecimals, startedAt: now, aliveAt: now, state: 'running', end: null, detail: null, side, reduceOnly, plan, made: 0, children: [], filled: 0, averagePrice: null, feesUsd: 0, builderUsd: 0, sending: null, blindSince: null, fillsAt: null };
}

export function trailRun(input: Common & Readonly<{ side: TrailSide; pct: number; activation: number | null; best: number | null }>): OwnTrail {
  const { id, place, owner, coin, szDecimals, now, side, pct, activation, best } = input;
  return { kind: 'trail', id, place, owner, coin, szDecimals, startedAt: now, aliveAt: now, state: 'running', end: null, detail: null, side, pct, activation, best, stop: null, placing: null, old: null, checkedAt: null, moves: 0, lastMoveAt: null, sent: [], blindSince: null };
}

/**
 * A run after the tab did not drive it from `aliveAt` to `now`: a running run past `RESUME_MS` is over, said; one within
 * it goes on as it stands. An ended run is as it was.
 */
export function afterGap<R extends OwnRun>(run: R, now: number): R {
  if (run.state !== 'running') return run;
  if (now - run.aliveAt <= RESUME_MS) return run;
  /* A trailing run caught in a move, or already ending with its stops not yet tidied: those tidied first — no move and no
     new stop — then over, said with the word it was ending with. */
  if (run.kind === 'trail' && (run.old !== null || run.placing !== null || Boolean(run.rechecks?.length) || run.finish)) return { ...run, aliveAt: now, wait: 'TIDY', finish: run.finish ?? { end: 'AWAY', state: 'stopped', at: now, detail: null } };
  /* A TWAP's child on its way when the tab went is still learned: the run says what it bought (`twap-run.ts`). */
  return { ...run, state: 'stopped', end: 'AWAY', aliveAt: now, ...(run.kind === 'twap' ? {} : { wait: null, finish: null }) };
}
