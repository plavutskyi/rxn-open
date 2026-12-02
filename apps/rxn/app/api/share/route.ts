import { depsOf, makeRoute } from '@/lib/share/serve';

/** A card's link: the wide card and its facts in, rxn.gg/s/<id> and its delete key out (lib/share/serve.ts). */

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  return makeRoute(depsOf(request), request);
}
