import { journalDepsOf } from '@/lib/portfolio/journal-deps';
import { tradesGetRoute, tradesPutRoute } from '@/lib/portfolio/journal-serve';

/** `GET`/`PUT /api/journal/trades` — an account's kept trades, with its device's key (lib/portfolio/journal-serve.ts). */
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return tradesGetRoute(journalDepsOf(request), request);
}

export async function PUT(request: Request) {
  return tradesPutRoute(journalDepsOf(request), request);
}
