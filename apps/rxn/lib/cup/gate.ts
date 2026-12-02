/**
 * The Community Cup's own door on a team's join, passed besides the competition's
 * (`lib/competitions/http.ts` `gate`) — so the cup's rules hold on whichever page a join comes from:
 *
 * - **where from** — not from a place where RXN's derivatives are not offered (rxn.gg/restricted: `lib/legal/closed.ts`),
 *   by the place Vercel's edge gives the request; the rules say it, and the door holds it;
 * - **which day** — no join after the cup's last day to join (`plan.ts` `joinUntilOf`), and none once the cup did not
 *   start (held at its first day: too few captains or wallets — it waits for new dates);
 * - **one team a wallet, for good** — a wallet in a team of the cup, or one that left a team of it, joins no other: no
 *   moving between teams, and leaving is final for the cup. Before the start only the organiser can free a wallet joined
 *   by mistake (the desk's «Звільнити гаманець», each freeing written down); from the start the choice is final.
 * - **leaving after the start is written down** (`cupLeave`) — the team, when the wallet joined and when it left — before
 *   the leave goes through: the wallet stays an entrant for the links, so its links and the organiser's word on them hold
 *   its partners as before. A cup that does not answer keeps the wallet in («try again»): no leave without its record.
 *
 * The door looks before any words are signed (`cupGate`), and holds at the join itself (`cupHold`): the wallet's team is
 * taken in one step of the store, so two joins of one wallet to two teams at the same moment cannot both go through — the
 * second finds the first one's team. A join that does not go through lets go of a hold it took.
 *
 * A competition that is not a team of the cup passes untouched — even while the cup's store does not answer: the plan
 * names the teams without it (`planned`), so only a join to a team of the cup is refused then («try again»), never a join
 * to any other competition.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import type { GateRefusal, JoinGate, JoinHold, LeaveRecord } from '../competitions/http.ts';
import { periodOf } from '../competitions/model.ts';
import type { CompetitionStore } from '../competitions/store.ts';
import { closedPlace } from '../legal/closed.ts';
import { cupJoinable, type CupPlan } from './plan.ts';
import type { CupStore } from './store.ts';

export const CUP_REFUSALS = ['region', 'cupLate', 'held', 'team', 'left'] as const;
export type CupRefusal = (typeof CUP_REFUSALS)[number];

const WORDS: Readonly<Record<CupRefusal, string>> = {
  region: 'The Community Cup is not open where RXN does not offer derivatives (rxn.gg/restricted).',
  cupLate: 'Joining the Community Cup has closed for this cup.',
  held: 'This cup did not start: joining is closed until the organizer sets new dates.',
  team: 'This wallet is already in another team of the Community Cup: one wallet, one team. Before the start, the organizer can free a wallet joined by mistake.',
  left: 'This wallet left a team of the Community Cup: it cannot join the cup again.',
};

const refusal = (status: number, code: CupRefusal): GateRefusal => ({ status, code, error: WORDS[code] });
/** The cup did not answer (its store): a join to one of its teams waits — said as the competitions' «busy», in every language. */
const DOWN: GateRefusal = { status: 503, code: 'busy', error: 'The Community Cup did not answer: try again in a minute.' };

/** What the cup's door reads: the plan, the teams' competitions, and the cup's own store (the holds). */
export type CupDoor = Readonly<{ plan: CupPlan; competitions: CompetitionStore; store: CupStore }>;

/**
 * The cup as the door finds it for a competition: the cup, null — shut here or not a team of it, `down` — the cup did not
 * answer and the plan names this competition as a team (`planned`: the teams the plan names, read without the store).
 */
async function doorOf(open: () => Promise<CupDoor | null>, planned: () => readonly string[], code: string): Promise<CupDoor | null | 'down'> {
  let cup: CupDoor | null;
  try {
    cup = await open();
  } catch {
    return planned().includes(code) ? 'down' : null;
  }
  return cup && cup.plan.teams.includes(code) ? cup : null;
}

/**
 * The cup's door, before any words are signed: where from, which day, whether it started, and no other team now or before.
 * `planned` — the teams the plan names, read without the cup's store: a cup that did not answer refuses only those.
 */
export function cupGate(open: () => Promise<CupDoor | null>, now: () => number = Date.now, planned: () => readonly string[] = () => []): JoinGate {
  return async (c, wallet, request) => {
    const cup = await doorOf(open, planned, c.code);
    if (cup === 'down') return DOWN;
    if (!cup) return null;
    if (closedPlace(request.headers.get('x-vercel-ip-country'), request.headers.get('x-vercel-ip-country-region')) === true) return refusal(451, 'region');
    if (!cupJoinable(cup.plan, now())) return refusal(409, 'cupLate');
    // Held at its first day (too few captains or wallets): no join until new dates.
    const started = await cup.store.started(cup.plan.id, cup.plan.from);
    if (started && !started.ok) return refusal(409, 'held');
    const held = await cup.store.teamOf(cup.plan.id, wallet);
    if (held && held !== c.code) return refusal(409, (await cup.competitions.isMember(held, wallet)) ? 'team' : 'left');
    for (const other of cup.plan.teams) {
      if (other === c.code) continue;
      if (await cup.competitions.isMember(other, wallet)) return refusal(409, 'team');
      if (await cup.competitions.hasLeft(other, wallet)) return refusal(409, 'left');
    }
    return null;
  };
}

/**
 * The cup's hold at the join itself: the wallet's team taken all at once — this team, or a refusal naming the one that
 * holds it. `undo` — lets go of a hold taken by this join, when the join does not go through; a hold kept from before
 * stays.
 */
export function cupHold(open: () => Promise<CupDoor | null>, planned: () => readonly string[] = () => []): JoinHold {
  return async (c, wallet) => {
    const cup = await doorOf(open, planned, c.code);
    if (cup === 'down') return { refusal: DOWN, undo: null };
    if (!cup) return { refusal: null, undo: null };
    const held = await cup.store.holdTeam(cup.plan.id, wallet, c.code);
    // Held by another team: it left that one, or it is in it — or its join there is going through at this very moment.
    if (held.team !== c.code) return { refusal: refusal(409, (await cup.competitions.hasLeft(held.team, wallet)) ? 'left' : 'team'), undo: null };
    return { refusal: null, undo: held.fresh ? () => cup.store.dropTeam(cup.plan.id, wallet, c.code) : null };
  };
}

/**
 * The cup's record of a leave after its start, written before the leave goes through: the wallet's team, when it joined and
 * when it left (`store.ts` `putLeft`) — it stays an entrant for the links, so leaving undoes no review. Before the start a
 * leave changes nothing the cup counts: no record, and the cup is not even asked. A cup that does not answer — or a record
 * that is not written — keeps the wallet in, and says «try again».
 */
export function cupLeave(open: () => Promise<CupDoor | null>, planned: () => readonly string[] = () => []): LeaveRecord {
  return async (c, wallet, at) => {
    if (at < periodOf(c).start) return null;
    const cup = await doorOf(open, planned, c.code);
    if (cup === 'down') return DOWN;
    if (!cup) return null;
    try {
      const m = (await cup.competitions.members(c.code)).find((x) => x.address === wallet.toLowerCase());
      if (!m) return null;
      await cup.store.putLeft(cup.plan.id, wallet, { team: c.code, joinedAt: m.at, leftAt: at });
      return null;
    } catch {
      return DOWN;
    }
  };
}
