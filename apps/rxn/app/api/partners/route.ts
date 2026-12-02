import { bountyOf, creatorStoreOf } from '@/lib/creator-program/wire';
import { deskWireOf } from '@/lib/partners/desk-wire';
import { readRoute, signRoute } from '@/lib/partners/http';
import { checksum, recoverSigner } from '@/lib/partners/recover';
import { partners2On } from '@/lib/partners/rules';
import { partnerStoreOf } from '@/lib/partners/store';
import { SITE } from '@/lib/site';

/**
 * The partner programme: a partner's own figures, and a claim or a join signed by the wallet (lib/partners/http.ts).
 * Where the partner's desk is switched on, a partner's page carries it, and a partner may ask for a community page — and,
 * with the creator programme on, apply to it.
 */

export const dynamic = 'force-dynamic';

const deps = () => {
  const desk = deskWireOf();
  return {
    store: desk?.store ?? partnerStoreOf(),
    recover: recoverSigner,
    checksum,
    site: SITE,
    now: Date.now(),
    onVercel: Boolean(process.env.VERCEL),
    second: partners2On(process.env),
    ...(desk ? { desk: desk.desk, clubs: desk.clubs, pageTaken: desk.pageTaken, creators: creatorStoreOf(), bounty: bountyOf() } : {}),
  };
};

export async function GET(request: Request) {
  return readRoute(deps(), request);
}

export async function POST(request: Request) {
  return signRoute(deps(), request);
}
