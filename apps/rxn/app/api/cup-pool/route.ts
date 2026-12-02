import { checksum, recoverSigner } from '@/lib/partners/recover';
import { partnerStoreOf } from '@/lib/partners/store';
import { cupPoolSetupOf } from '@/lib/cup-pool/flag';
import { cupPoolJoinRoute } from '@/lib/cup-pool/join';
import { overlapsOf, sealCups } from '@/lib/cup-pool/pause';
import { cupPoolStoreOf, cupSeasonsOf } from '@/lib/cup-pool/store';
import { communitiesOf } from '@/lib/cup-pool/wire';

/** The RXN Cup's door: whether a wallet is in, and a join signed by it (lib/cup-pool/join.ts). */

export const dynamic = 'force-dynamic';

const handle = async (request: Request) => {
  const now = Date.now();
  const setup = cupPoolSetupOf(process.env, now);
  const store = cupPoolStoreOf(process.env, now);
  // Every close due written first; closed for good before its season's end, the cup never opens again
  // (`lib/cup-pool/pause.ts`) — nor one whose days overlap another season anyone joined: a fill would count in both.
  const seasons = cupSeasonsOf(process.env);
  if (seasons) await sealCups(process.env, now).catch(() => []);
  const closed = store ? (await store.season.closed()) !== null || (seasons && setup ? await overlapsOf(seasons, setup.from) : false) : false;
  return cupPoolJoinRoute(request, { setup, store, partners: partnerStoreOf(), communities: communitiesOf(setup), closed, recover: recoverSigner, checksum, now, onVercel: Boolean(process.env.VERCEL) });
};

export const GET = handle;
export const POST = handle;
