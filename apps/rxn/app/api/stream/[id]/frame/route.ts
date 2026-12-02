import { depsOf, frameRoute } from '@/lib/stream/serve';

/**
 * An overlay's frame (lib/stream/serve.ts): the link's account read and counted on the server — the page that
 * asks is never told the account. With the switch on it is kept two seconds at the edge; with it off, by no cache. A
 * caller past its asks a minute is answered 429.
 */
export const dynamic = 'force-dynamic';

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return frameRoute(depsOf(request), request, id);
}
