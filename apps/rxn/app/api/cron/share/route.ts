import { cronAllowed, depsOf, sweepRoute } from '@/lib/share/serve';

/** Once a day (vercel.json): the pictures of card links whose record is gone leave the Blob (lib/share/links.ts). */

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return sweepRoute(depsOf(request), request, cronAllowed(request));
}
