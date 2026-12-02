/**
 * Whether a Community Cup is on here now, as the Rewards page reads it — kept apart from the switch itself
 * (`flag.ts`), which the build reads too, so the bar's code carries none of the rules — and whether a competition is a
 * team the cup reads (`cupHolds`).
 *
 * Reads the settings only: no store is asked. Relative imports only: `node --test` imports this module directly.
 */

import { CUP } from '../../engine/cup.ts';
import type { Competition } from '../competitions/model.ts';
import { competitionsOpen } from '../competitions/store.ts';
import { fixturePlan } from './fixtures.ts';
import { cupModeOf } from './flag.ts';
import { parsePlan } from './plan.ts';

type Env = Readonly<Record<string, string | undefined>>;

/**
 * Whether a cup is on here now, as the Rewards page reads it: the switch, the communities' competitions open with the
 * project's Redis (the cup's teams and its own records live there — `RXN_COMPETITIONS=open`, or the made-up ones), the
 * organizer's plan read whole (or the made-up one), and not past the days to claim — as the cup's own pages open.
 */
export function cupOnNow(env: Env = process.env, now = Date.now()): boolean {
  const mode = cupModeOf(env);
  if (mode === 'off' || !competitionsOpen(env)) return false;
  const plan = parsePlan(env.RXN_CUP_PLAN).plan;
  if (!plan) return mode === 'fixtures';
  return plan.final === null || now < plan.final + CUP.prize.claimDays * 86_400_000;
}

/**
 * Whether a competition is a team the cup reads here: the switch on, and the plan (or the made-up one) naming it —
 * whatever its days: the desk may have moved the cup's days and its teams' with them (`plan.ts` `withDates`), which only
 * the cup's store knows. Its wallets are then read by the cup's run only — its plain page draws its table as kept and
 * writes nothing (`lib/competitions/page.ts`), so no plain reading can drop or end what the cup reads.
 */
export function cupHolds(c: Pick<Competition, 'code'>, env: Env = process.env, now = Date.now()): boolean {
  const mode = cupModeOf(env);
  if (mode === 'off') return false;
  const plan = parsePlan(env.RXN_CUP_PLAN).plan ?? (mode === 'fixtures' ? fixturePlan(now) : null);
  return !!plan && plan.teams.includes(c.code);
}
