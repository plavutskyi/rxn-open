import { selfWithdrawal } from '@/lib/agents/demo';
import { readRoute, signRoute } from '@/lib/agents/http';
import { agentStoreOf, marketOpen } from '@/lib/agents/store';
import { CREATORS } from '@/lib/network';
import { checksum, recoverSigner } from '@/lib/partners/recover';
import { partnerStoreOf } from '@/lib/partners/store';

/**
 * The agent market: one agent for RXN's MCP to run, and a publish, a run, a creator's own page or their agent's
 * code signed by the wallet (lib/agents/http.ts). `GITHUB_TOKEN`, if the operator set one, lets the check of a
 * code ask GitHub's API with a key. One of RXN's own agents that withdrew itself in the Demo league
 * (its drawdown ceiling) starts no new run: any read of the league says so once (`selfWithdrawal`, the pages'
 * too), the market's store keeps it ever after, and while the league cannot tell and no word of it under three hours old
 * is kept — or the store cannot say and no board of this hour does — no run is taken.
 */

export const dynamic = 'force-dynamic';

const deps = () => ({ store: agentStoreOf(), partners: partnerStoreOf(), open: marketOpen(), recover: recoverSigner, checksum, now: Date.now(), onVercel: Boolean(process.env.VERCEL), creators: CREATORS, githubToken: process.env.GITHUB_TOKEN, selfWithdrawal: (id: string) => selfWithdrawal(id) });

export async function GET(request: Request) {
  return readRoute(deps(), request);
}

export async function POST(request: Request) {
  return signRoute(deps(), request);
}
