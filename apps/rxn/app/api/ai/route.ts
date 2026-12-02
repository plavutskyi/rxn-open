import { aiOffered, closedRoute, wrongMethod } from '@/lib/ai/config';
import { askRoute } from '@/lib/ai/http';
import { aiDeps } from '@/lib/ai/server';

/** RXN Assistant: one answer, line by line (lib/ai/http.ts). Without `RXN_AI` the address is a 404. */

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/* Every method goes to the one handler — none is left for the framework to answer by itself: off, each is the 404; on,
   anything but POST is refused there. */
const serve = (request: Request) => {
  if (!aiOffered(process.env.NEXT_PUBLIC_RXN_AI, process.env.RXN_AI)) return closedRoute();
  return request.method === 'POST' ? askRoute(aiDeps(), request) : wrongMethod('POST');
};

export const GET = serve;
export const HEAD = serve;
export const POST = serve;
export const PUT = serve;
export const PATCH = serve;
export const DELETE = serve;
export const OPTIONS = serve;
