import { aiOffered, closedRoute, wrongMethod } from '@/lib/ai/config';
import { meRoute, signOutRoute, signRoute } from '@/lib/ai/http';
import { aiDeps } from '@/lib/ai/server';

/**
 * RXN Assistant: who is signed in, the balance and the journal; the wallet's sign-in (lib/ai/http.ts). Without
 * `RXN_AI` the address is a 404.
 */

export const dynamic = 'force-dynamic';

/* Every method goes to the one handler: off, each is the 404; on, GET reads, POST signs in, DELETE signs out. */
const serve = (request: Request) => {
  if (!aiOffered(process.env.NEXT_PUBLIC_RXN_AI, process.env.RXN_AI)) return closedRoute();
  if (request.method === 'GET') return meRoute(aiDeps(), request);
  if (request.method === 'POST') return signRoute(aiDeps(), request);
  if (request.method === 'DELETE') return signOutRoute(request);
  return wrongMethod('GET, POST, DELETE');
};

export const GET = serve;
export const HEAD = serve;
export const POST = serve;
export const PUT = serve;
export const PATCH = serve;
export const DELETE = serve;
export const OPTIONS = serve;
