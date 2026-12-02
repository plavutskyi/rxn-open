import { journalDepsOf } from '@/lib/portfolio/journal-deps';
import { notePutRoute } from '@/lib/portfolio/journal-serve';

/** `PUT /api/journal/note` — the person's note on a trade, with its device's key (lib/portfolio/journal-serve.ts). */
export const dynamic = 'force-dynamic';

export async function PUT(request: Request) {
  return notePutRoute(journalDepsOf(request), request);
}
