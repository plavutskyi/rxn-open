import type { NextRequest } from 'next/server';
import { depsOf, serveDelisted } from '@/lib/markets/serve';

/**
 * Which markets of a dex Hyperliquid delisted (`?dex=xyz`; empty for its own perps): what an open market's page asks
 * once a minute, kept a minute on the CDN (`lib/markets/serve.ts` `serveDelisted`).
 */
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  return serveDelisted(request.nextUrl.searchParams.get('dex'), depsOf());
}
