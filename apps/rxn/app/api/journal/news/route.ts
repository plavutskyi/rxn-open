import { JOURNAL } from '@/lib/network';
import { depsOf } from '@/lib/news/serve';
import { serveHeadlines } from '@/lib/portfolio/headlines';

/** `GET /api/journal/news` — the trader journal's headlines from RXN's news archive (lib/portfolio/headlines.ts). */
export const dynamic = 'force-dynamic';

export function GET(request: Request) {
  return serveHeadlines(depsOf(), JOURNAL, new URL(request.url).searchParams.get('lang'));
}
