import { refTally, tallyRoute } from '@/lib/ref-tally';

/**
 * One counted step of a place: `POST {"ref":"tg-trade","step":"wallet"}` — and a partner's code with a
 * partner's tag (`"via":"<code>"`) — adds one to today's count of that place and step. Only from RXN's own pages, a tiny
 * body, the place, the step and the code and nothing else; cookies are never read, the agent only to leave robots out,
 * and the address only for the caller's limit of the day — as a hash with a secret and the day, never kept. While the
 * count is off (`NEXT_PUBLIC_RXN_REF_TALLY`, the project's Redis — `lib/ref-tally.ts`) it answers 404, as `/api/push` does.
 */

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  return tallyRoute(refTally(), request);
}
