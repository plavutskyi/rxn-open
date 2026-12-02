import { competitionRoute } from '@/lib/competitions/http';
import { openCompetitionStore } from '@/lib/competitions/store';
import { readersOf } from '@/lib/competitions/wire';
import { cupGate, cupHold, cupLeave } from '@/lib/cup/gate';
import { openCup, plannedTeamsOf } from '@/lib/cup/wire';
import { checksum, recoverSigner } from '@/lib/partners/recover';
import { partnerStoreOf } from '@/lib/partners/store';

/**
 * A community's competition: a join or a leave signed by the wallet (lib/competitions/http.ts). A team of the
 * Community Cup passes the cup's own door too (lib/cup/gate.ts), whichever page the join comes from, and its team is held
 * at the join itself: one wallet, one team, even for two joins at once. A leave from a team after the cup's start is
 * written down by the cup first: leaving never undoes a fair-play check.
 */

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const store = openCompetitionStore();
  const readers = store ? readersOf(store) : null;
  const live = readers ? readers.live : async () => 'spent' as const;
  const idle = readers ? readers.idle : async () => 'spent' as const;
  // One look at the cup for the whole request: its door and its hold read the same plan. A cup whose store did not answer
  // (the days moved on the desk are read there) refuses a join to one of its teams — never passing it without its door —
  // and lets a join to any other competition through: the plan names the teams without the store.
  const cup = openCup();
  cup.catch(() => undefined);
  const planned = () => plannedTeamsOf();
  const gate = cupGate(() => cup, Date.now, planned);
  const hold = cupHold(() => cup, planned);
  const leave = cupLeave(() => cup, planned);
  return competitionRoute({ store, partners: partnerStoreOf(), live, idle, recover: recoverSigner, checksum, now: Date.now(), onVercel: Boolean(process.env.VERCEL), gate, hold, leave }, request);
}
