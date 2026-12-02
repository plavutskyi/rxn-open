/**
 * The Community Cup on this deployment: its switch (`flag.ts`), the organizer's plan (`plan.ts`), the
 * competitions' store its teams live in, its own store, and the readers — Hyperliquid's public info on the competitions'
 * shared budget, and RXN's builder file of each day (the entrants' volume and the rules against farming) — or, with the
 * fixtures, a made-up cup that never reaches the network (`fixtures.ts`).
 *
 * The plan as the cup reads it: the organizer's (`RXN_CUP_PLAN`), with the days moved on the desk standing over its own
 * (`plan.ts` `withDates`) — a store that does not answer for them leaves the cup shut for that look, never on the old days.
 *
 * Shut — null — while the switch is off, the plan is not set or not read, the competitions are closed or there is no store.
 *
 * Server only. Relative imports only.
 */

import { infoFetch } from '../../engine/info.ts';
import { builderFileOf } from '../agents/arena-read.ts';
import { budgeted, WEIGHT_PER_MINUTE } from '../competitions/read.ts';
import { fixturesHere, openCompetitionStore, type CompetitionStore } from '../competitions/store.ts';
import { readersOf, readRoomOf } from '../competitions/wire.ts';
import { partnerStoreOf } from '../partners/store.ts';
import { BUILDER } from '../stats/stats.ts';
import { lz4Decode } from '../vendor/rxn-report/src/lz4.ts';
import { fixtureCaptain, fixturePlan, seedCupFixtures } from './fixtures.ts';
import { cupModeOf } from './flag.ts';
import { cupOnNow } from './on.ts';
import { planOf, withDates, type CupPlan } from './plan.ts';
import { hyperliquidFarm, type CupDeps } from './read.ts';
import { cupStoreOf, type CupStore } from './store.ts';

type Env = Readonly<Record<string, string | undefined>>;

export type OpenCup = Readonly<{ plan: CupPlan; competitions: CompetitionStore; store: CupStore; fixtures: boolean; deps: (now: number) => CupDeps }>;

const SEEDED = Symbol.for('rxn-cup-fixtures-seeded');

/** The cup here, or null while it is shut. */
export async function openCup(env: Env = process.env, now = Date.now()): Promise<OpenCup | null> {
  const mode = cupModeOf(env);
  if (mode === 'off') return null;
  const fixtures = mode === 'fixtures';
  if (fixtures && !fixturesHere(env)) return null;
  const planned = planOf(env).plan ?? (fixtures ? fixturePlan(now) : null);
  const competitions = openCompetitionStore(env);
  const store = cupStoreOf(env, fixtures);
  if (!planned || !competitions || !store) return null;
  const plan = withDates(planned, await store.dates(planned.id));
  if (fixtures) {
    const held = globalThis as unknown as Record<symbol, Set<string> | undefined>;
    const seeded = (held[SEEDED] ??= new Set());
    if (!seeded.has(plan.id)) {
      seeded.add(plan.id);
      await seedCupFixtures(competitions, store, plan, now);
    }
  }
  const readers = readersOf(competitions, env);
  // The rules against farming read from the same pool as the tables, yielding to the site's other pools as they do.
  const farm = fixtures ? null : hyperliquidFarm(budgeted(infoFetch(fetch, 8_000), competitions, Date.now, WEIGHT_PER_MINUTE, 'read', readRoomOf(env)), builderFileOf(BUILDER, fetch, lz4Decode));
  const partners = fixtures ? null : partnerStoreOf(env);
  // A partners' store that does not answer throws: the cup's read is then not whole, and decides nothing on it.
  const captainOf = fixtures ? fixtureCaptain : async (code: string) => (partners ? ((await partners.byCode(code))?.address ?? null) : null);
  return { plan, competitions, store, fixtures, deps: (at) => ({ plan, competitions, store, account: readers.account, farm, captainOf, now: at }) };
}

/**
 * The teams the cup's plan names here, read without its store (the days moved on the desk change no team): what the join's
 * door refuses while the cup does not answer — and only those. None while the switch is off or there is no plan.
 */
export function plannedTeamsOf(env: Env = process.env, now = Date.now()): readonly string[] {
  const mode = cupModeOf(env);
  if (mode === 'off') return [];
  return (planOf(env).plan ?? (mode === 'fixtures' ? fixturePlan(now) : null))?.teams ?? [];
}

/**
 * Whether the cup was held at its first day (decided and kept: too few captains or wallets) — it waits for new days, and
 * the bar's button and the Rewards card say nothing of it meanwhile. A store that does not answer — not held: the cup's
 * own pages say how it stands.
 */
export async function cupHeld(cup: Pick<OpenCup, 'plan' | 'store'>): Promise<boolean> {
  const started = await cup.store.started(cup.plan.id, cup.plan.from).catch(() => null);
  return !!started && !started.ok;
}

/**
 * Whether the Rewards page shows the cup's card now: a cup on here (`on.ts` `cupOnNow`: the switch, the plan, not past its
 * claims) that is not held at its first day.
 */
export async function cupShown(env: Env = process.env, now = Date.now()): Promise<boolean> {
  if (!cupOnNow(env, now)) return false;
  const cup = await openCup(env, now).catch(() => null);
  return cup !== null && !(await cupHeld(cup));
}

/** Whether a competition is a team of the cup here: then its page is the cup's landing. */
export async function cupTeamHere(code: string, env: Env = process.env, now = Date.now()): Promise<OpenCup | null> {
  const cup = await openCup(env, now);
  return cup && cup.plan.teams.includes(code) ? cup : null;
}
