/**
 * The way from a wallet to a first trade: four steps — connect, add money, turn trading on, trade — and where an
 * account stands on them by what the page read of it (`Access`, `store.ts`). The ticket draws them as a list while the
 * account has no money yet: the step behind it ticked, the money step with one plain line and its one button, the two
 * after it waiting. The list stays on through the next step for the account the page saw with no money, so a person who
 * has just added money sees where they are rather than a new screen; once trading is on, the ticket is the last step.
 *
 * Pure: tested by `start-steps.test.mjs`. Relative imports only.
 */

import type { DepositWay } from '../deposits.ts';
import type { Access } from './store.ts';

/** The four, in the order a person walks them. */
export const START_STEPS = ['connect', 'fund', 'enable', 'trade'] as const;
export type StartStep = (typeof START_STEPS)[number];

/** A step behind the person, the one they are on, or one still ahead. */
export type StartMark = 'done' | 'now' | 'later';

/** The steps the ticket draws as a list: the money step, and turning trading on right after it. */
export type ShownStep = Extract<StartStep, 'fund' | 'enable'>;

/**
 * The step an account stands on: no wallet connected (`null`) — connect; an account Hyperliquid does not know, which no
 * money ever reached — add money; the RXN key or RXN's fee not approved — turn trading on; ready — trade. Null where the
 * steps have nothing to say: while the account is read, for an address that cannot trade on RXN, while trading is paused.
 */
export function startStepOf(access: Access | null): StartStep | null {
  if (access === null) return 'connect';
  switch (access) {
    case 'unfunded':
      return 'fund';
    case 'off':
    case 'replaced':
    case 'fee':
      return 'enable';
    case 'ready':
      return 'trade';
    default:
      return null;
  }
}

/** Every step with its mark: those before `at` done, `at` now, the rest later. */
export function startMarks(at: StartStep): readonly (readonly [StartStep, StartMark])[] {
  const here = START_STEPS.indexOf(at);
  return START_STEPS.map((step, i) => [step, i < here ? 'done' : i === here ? 'now' : 'later'] as const);
}

/**
 * The step the ticket draws as the list, or null for none: the money step always; turning trading on only for the
 * account this page saw with no money (`sawEmpty`); never the wallet's step (the ticket's own button asks for it) nor
 * the trade (the ticket itself).
 */
export function startShown(at: StartStep | null, sawEmpty: boolean): ShownStep | null {
  if (at === 'fund') return 'fund';
  if (at === 'enable' && sawEmpty) return 'enable';
  return null;
}

/** Whether a way in takes money from any network — Relay's card or its route: only then does the money step say so. */
export function anyNetwork(ways: readonly DepositWay[]): boolean {
  return ways.includes('relay') || ways.includes('route');
}
