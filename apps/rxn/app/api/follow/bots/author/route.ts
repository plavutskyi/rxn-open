import { arenaBotsOn, arenaOf, recoverWords } from '@/lib/follow/arena';
import { authorStoreOf } from '@/lib/follow/author-store';
import { authorWordRoute } from '@/lib/follow/author-http';

/**
 * `POST /api/follow/bots/author` — an author's signed word on their bot's page: publish it, or take it down
 * (`lib/follow/author-http.ts`). Behind `RXN_ARENA_BOTS`; a 404 without it.
 */
export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<Response> {
  const reader = arenaOf();
  return authorWordRoute({ on: arenaBotsOn(), bot: (id) => reader.bot(id), store: authorStoreOf(), recover: recoverWords, now: Date.now() }, request);
}
