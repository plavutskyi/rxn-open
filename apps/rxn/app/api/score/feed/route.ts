import { depsOf, statusRoute, wordRoute } from '@/lib/score/feed-http';

/**
 * The honest feed: `POST` — a wallet's signed `show` or `hide`; `GET ?address=` — whether it is in the feed
 * (lib/score/feed-http.ts). While RXN_HONEST_FEED is off, a 404.
 */
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  return wordRoute(await depsOf(), request);
}

export async function GET(request: Request) {
  return statusRoute(await depsOf(), request);
}
