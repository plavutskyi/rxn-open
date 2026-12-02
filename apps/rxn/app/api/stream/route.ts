import { depsOf, makeRoute } from '@/lib/stream/serve';

/** `POST /api/stream` — the account's own stream overlay link, signed by its wallet (lib/stream/serve.ts). */
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  return makeRoute(depsOf(request), request);
}
