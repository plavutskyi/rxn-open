import { serveScreenerCatalysts } from '@/lib/movers/catalysts';
import { screenerOn } from '@/lib/movers/flag';
import { todayOn } from '@/lib/today/flag';
import { depsOf } from '@/lib/news/serve';

/**
 * `GET /api/movers/news?lang=uk` — real market news (excluding tutorials) + upcoming macro/earnings catalysts: for the
 * screener (`RXN_SCREENER`) and for Today's line of the day's events (`RXN_TODAY`); off with both, a 404.
 */
export const dynamic = 'force-dynamic';

export function GET(request: Request) {
  return serveScreenerCatalysts(depsOf(), screenerOn() || todayOn(), new URL(request.url).searchParams.get('lang'));
}
