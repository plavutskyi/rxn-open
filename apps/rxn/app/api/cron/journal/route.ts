import { JOURNAL_PAGE } from '@/lib/network';
import { cronAllowed } from '@/lib/share/serve';
import { journalKeepingOf } from '@/lib/portfolio/journal-deps';
import { keepRun } from '@/lib/portfolio/journal-serve';
import { journalStoreOf } from '@/lib/portfolio/journal-store';

/**
 * The trader journal's keeping (vercel.json, every ten minutes): the accounts with a journal in turn, the trades
 * closed in the last days that no device kept whole get their minute candles, funding, stop and take-profit read and kept
 * before the venue stops serving them, and the kept trades whose funding no one read get it, within a small weight a run
 * (`lib/portfolio/journal-serve.ts` `keepRun`) — what the server's address has left this minute, in the keeping's own
 * window (`lib/portfolio/journal-weight.ts`). Vercel Cron only (`CRON_SECRET`). The page's flag off, or no store — 404.
 */
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });

export async function GET(request: Request) {
  const store = JOURNAL_PAGE ? journalStoreOf(process.env) : null;
  if (!store) return new Response('Not Found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
  const allowed = cronAllowed(request);
  if (allowed === null) return json(503, { ran: false, why: 'closed — CRON_SECRET is not set' });
  if (!allowed) return json(401, { ran: false, why: 'not the cron' });
  const keeping = journalKeepingOf(process.env);
  const now = Date.now();
  return json(200, await keepRun(store, keeping.info, now, await keeping.room(now)));
}
