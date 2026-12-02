import { copyableRevokeSigned, signedCopyableProblem } from '@/engine/copyable-sign';
import { houseOf } from '@/lib/agents/house';
import { agentStoreOf } from '@/lib/agents/store';
import { followRead, followSign } from '@/lib/follow/http';
import { leaderStoreOf } from '@/lib/follow/leaders';
import { AGENT_ARENA, FOLLOW, NETWORK } from '@/lib/network';

/**
 * «Follow»: the leaders who let others copy them — read by the follow window, signed by a leader on the portfolio
 * (`lib/follow/http.ts`). Behind `RXN_FOLLOW`; a 404 without it.
 */

export const dynamic = 'force-dynamic';

const deps = () => {
  const agents = agentStoreOf();
  return {
    on: FOLLOW,
    store: leaderStoreOf(),
    agents,
    listings: async () => [...houseOf(AGENT_ARENA, Date.now()), ...((await agents?.listings()) ?? [])],
    network: NETWORK === 'testnet' ? ('testnet' as const) : ('mainnet' as const),
    now: Date.now(),
    onVercel: Boolean(process.env.VERCEL),
    verify: signedCopyableProblem,
    verifyWithdraw: copyableRevokeSigned,
  };
};

export async function GET(request: Request) {
  return followRead(deps(), request);
}

export async function POST(request: Request) {
  return followSign(deps(), request);
}
