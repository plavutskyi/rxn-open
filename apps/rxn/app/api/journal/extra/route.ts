import { journalDepsOf } from '@/lib/portfolio/journal-deps';
import { extraGetRoute, extraPutRoute } from '@/lib/portfolio/journal-serve';

/** `GET`/`PUT /api/journal/extra` — an account's synced diary, playbooks and trade review metadata, with its device key. */
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return extraGetRoute(journalDepsOf(request), request);
}

export async function PUT(request: Request) {
  return extraPutRoute(journalDepsOf(request), request);
}
