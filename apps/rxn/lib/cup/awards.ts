/**
 * Who takes what of the Community Cup's prizes, once the organizer set them (`plan.ts` `prizes`): the division
 * itself is the engine's (`engine/cup.ts` `finalAwards`, `dayAwards`) — this only hands it the cup as read.
 *
 * - **The final table's prizes** — once it is kept (`read.ts`): the teams, the streak, the captains — each captain as the
 *   final table names them, never as the partners' store says later. The final table is kept only once every link of one
 *   team was reviewed, so its groups are the organiser's word.
 * - **Each day's prize** — by the day's standing as kept once the day was read whole (`read.ts` `DayKept`), in the amounts
 *   kept with it — the plan's `daily` at that moment, never a later one: it never moves.
 *   Whether it is paid is the engine's (`engine/cup.ts` `dayPrizeOf`; this only hands it the cup as read): once the
 *   wallet counts on its own figures — every gate held, not disqualified; a wallet that never counts never takes it. Its
 *   links are the ones kept with the day: a link found after the day was kept never reaches its prize. A link of one team
 *   kept with the day waits for the organiser's word — the prize stands meanwhile, never taken away by the link alone:
 *   «not one person» pays it, «one person» does not (such a group takes no prize of its own). A link with a wallet
 *   disqualified since holds nothing; a link once seen stays, whatever its share does later — and so does a link with a
 *   wallet that left its team after the start (`gone`): leaving lifts nothing. A wallet linked with an entrant of another
 *   team is paid only once the organiser reviewed the link (`reviewOf`).
 * - **A prize of the final table** — whether it is paid is the engine's too (`engine/cup.ts` `finalPrizeOf`, here
 *   `finalPrizeState`): a link of its team with no word holds it (`pendingOf`); «one person» said after the table on a link
 *   the table left queued (beyond the team's ceiling) takes the wallet's own prizes away — a team's or the streak's — and
 *   leaves the tables as kept.
 *
 * Nothing without a prize. Pure. Relative imports only: `node --test` imports this module directly.
 */

import { awardsFor, dayAwards, dayPrizeOf, finalAwards, finalPrizeOf, type Award, type AwardTrack, type DayPrizeState, type FinalPrizeState, type LinkVerdict } from '../../engine/cup.ts';
import type { CupPlan } from './plan.ts';
import type { CupWorld } from './read.ts';

export { awardsFor, type Award, type DayPrizeState, type FinalPrizeState };

/** Every prize of the final table, in order: teams, the streak, the captains. Nothing until the table is final. */
export function awardsOf(plan: Pick<CupPlan, 'prizes'>, world: Pick<CupWorld, 'table' | 'streak' | 'entrants' | 'captains'> & Partial<Pick<CupWorld, 'final'>>): Award[] {
  if (world.final === false) return [];
  return finalAwards(plan.prizes, world);
}

/**
 * Every day's prizes so far, the latest day first: each day by its standing as kept, in the amounts kept with it (the
 * plan's `daily` when the day was kept — a day kept with none has no prize), each wallet's team as kept with it.
 */
export function dailyAwardsOf(world: Pick<CupWorld, 'days'>): Award[] {
  return Object.keys(world.days)
    .sort((a, b) => (a < b ? 1 : -1))
    .flatMap((day) => dayAwards(world.days[day].daily ?? [], day, world.days[day].rows, (a) => world.days[day].teams[a] || null));
}

type LinkWorld = Pick<CupWorld, 'entrants' | 'days'> & Partial<Pick<CupWorld, 'verdicts' | 'gone'>>;

/** Each entrant's team — of the wallets that left their team after the start too: a link with one is a link of its team. */
const teamsOf = (world: Pick<CupWorld, 'entrants'> & Partial<Pick<CupWorld, 'gone'>>): Map<string, string> => new Map([...(world.gone ?? []), ...world.entrants].map((x) => [x.address, x.team]));

/**
 * The entrants a wallet is linked with for a prize: for a day's prize — the ones kept with the day that are still linked
 * now (a link found later never reaches it; a link with a wallet disqualified since holds nothing); for a prize of the
 * final table (`day` none) — as the table stands.
 */
function linksFor(world: LinkWorld, address: string, day: string | null): readonly string[] {
  const a = address.toLowerCase();
  const now = world.entrants.find((x) => x.address === a)?.linked ?? [];
  if (day === null) return now;
  const then = world.days[day]?.links?.[a] ?? [];
  return now.filter((p) => then.includes(p));
}

const wordsOf = (world: Partial<Pick<CupWorld, 'verdicts'>>): Record<string, LinkVerdict> => Object.fromEntries(Object.entries(world.verdicts ?? {}).map(([k, r]) => [k, r.verdict]));

/**
 * Whether a day's prize of a wallet can be paid now — the engine's rule (`engine/cup.ts` `dayPrizeOf`) on the cup as
 * read: the wallet as it stands, whom it was linked with when the day was kept, the organiser's words.
 */
export function dayPrizeState(world: LinkWorld & Pick<CupWorld, 'disqualified'>, address: string, day: string): DayPrizeState {
  const a = address.toLowerCase();
  const e = world.entrants.find((x) => x.address === a);
  const out = !!world.disqualified[a] || !!e?.disqualified;
  const w = e || out ? { team: e?.team ?? null, disqualified: out, linked: e?.linked ?? [], counts: !!(e?.alone ?? e?.passes) } : null;
  const teamOf = teamsOf(world);
  return dayPrizeOf(w, a, world.days[day]?.links?.[a] ?? [], (p) => teamOf.get(p), wordsOf(world));
}

/**
 * Whether a prize of the final table of a wallet can be paid now — the engine's rule (`engine/cup.ts` `finalPrizeOf`) on
 * the cup as read: the wallet as the table stands, the links still waiting, the organiser's words (those said since on a
 * link the table left queued included).
 */
export function finalPrizeState(world: Pick<CupWorld, 'entrants'> & Partial<Pick<CupWorld, 'verdicts' | 'gone'>>, address: string, track: AwardTrack): FinalPrizeState {
  const a = address.toLowerCase();
  const teamOf = teamsOf(world);
  return finalPrizeOf(world.entrants.find((x) => x.address === a) ?? null, a, track, (p) => teamOf.get(p), wordsOf(world));
}

/**
 * The entrants of another team a wallet is linked with — for the organiser to review by hand before paying it anything;
 * none — nothing to review. For a day's prize (`day`), only the links kept with the day.
 */
export function reviewOf(world: LinkWorld, address: string, day: string | null = null): readonly string[] {
  const e = world.entrants.find((x) => x.address === address.toLowerCase());
  if (!e?.crossTeam) return [];
  const teamOf = teamsOf(world);
  return linksFor(world, e.address, day).filter((a) => teamOf.has(a) && teamOf.get(a) !== e.team);
}

/** The entrants of its own team a wallet is linked with and the organiser has not reviewed yet: its prizes wait for the word. */
export const pendingOf = (world: Pick<CupWorld, 'entrants'>, address: string): readonly string[] => world.entrants.find((x) => x.address === address.toLowerCase())?.review ?? [];
