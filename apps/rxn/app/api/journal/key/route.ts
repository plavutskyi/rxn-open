import { journalDepsOf } from '@/lib/portfolio/journal-deps';
import { keyRoute } from '@/lib/portfolio/journal-serve';

/** `POST /api/journal/key` — a device's key opened by one signature of the account's wallet (lib/portfolio/journal-serve.ts). */
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  return keyRoute(journalDepsOf(request), request);
}
