import { agentStoreOf } from '@/lib/agents/store';
import { booksRoute } from '@/lib/partners/http';
import { partners2On } from '@/lib/partners/rules';
import { partnerStoreOf } from '@/lib/partners/store';
import { githubKeys } from '@/lib/points/publish';

/** The partners' weekly job (lib/partners/http.ts booksRoute): the books to make a week from, and the week it made — GitHub's token, no secret. */

export const dynamic = 'force-dynamic';

const keys = githubKeys();

const deps = () => ({ store: partnerStoreOf(), keys, now: Date.now(), agents: agentStoreOf(), second: partners2On(process.env) });

export async function GET(request: Request) {
  return booksRoute(deps(), request);
}

export async function POST(request: Request) {
  return booksRoute(deps(), request);
}
