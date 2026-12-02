/**
 * The webhooks' minute as Vercel Cron calls it (`vercel.json`: every minute) — `GET` with
 * `Authorization: Bearer <CRON_SECRET>`, the way the site's other crons are guarded (`lib/share/serve.ts`). Off with the
 * API (`RXN_API`): 404. Without `CRON_SECRET` the route is closed (503); a wrong one — 401. Without the project's Redis
 * nothing runs. A spent weight budget is said as it is (503); the next minute tries again, and the deliveries wait.
 * A store that does not answer (Redis down, its fuse open — `lib/redis/quiet.ts`) skips the minute quietly: 200
 * with why, one line in the log, nothing read from Hyperliquid for a run that could not keep what it found.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { createHash, timingSafeEqual } from 'node:crypto';
import { WeightSpentError } from '../../reads/hl.ts';
import { RedisDownError } from '../../redis/quiet.ts';
import type { ReadDeps } from '../../reads/read.ts';
import type { Deliver } from './deliver.ts';
import { runWebhooks, type RunDeps } from './run.ts';
import type { WebhookStore } from './store.ts';

export type CronDeps = Readonly<{
  on: boolean;
  secret: string | null;
  reads: ReadDeps;
  store: WebhookStore | null;
  deliver: Deliver;
  now: () => number;
  share?: RunDeps['share'];
  /** Why the store is down for this instance now (its fuse), or null: down, the minute is skipped before anything is read. */
  storeDown?: () => string | null;
  /** The one line a skipped minute says (`console.warn` unless said). */
  log?: (line: string) => void;
}>;

const sha = (text: string) => createHash('sha256').update(text, 'utf8').digest();
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });

export async function serveWebhookRun(request: Request, deps: CronDeps): Promise<Response> {
  if (!deps.on) return new Response('Not Found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
  if (!deps.secret) return json(503, { ran: false, why: 'closed — CRON_SECRET is not set' });
  const auth = request.headers.get('authorization') ?? '';
  if (!timingSafeEqual(sha(auth.startsWith('Bearer ') ? auth.slice(7) : ''), sha(deps.secret))) return json(401, { ran: false, why: 'not the cron' });
  if (!deps.store) return json(200, { ran: false, why: 'no store on this deployment: no webhooks' });
  const log = deps.log ?? ((line: string) => console.warn(line));
  const skipped = (why: string) => {
    log(JSON.stringify({ job: 'v1-webhooks', skipped: why }));
    return json(200, { ran: false, why: `the store does not answer (${why}): this minute is skipped` });
  };
  const down = deps.storeDown?.() ?? null;
  if (down) return skipped(down);
  try {
    return json(200, await runWebhooks({ reads: deps.reads, store: deps.store, deliver: deps.deliver, now: deps.now, share: deps.share }));
  } catch (error) {
    /* The store behind the fuse said it is down (`server.ts`): a bug's TypeError is no outage and stays a failure. */
    if (error instanceof RedisDownError) return skipped(error.message.replace(/^redis is down: /, '').slice(0, 200));
    if (error instanceof WeightSpentError) return json(503, { ran: false, why: error.message });
    return json(502, { ran: false, why: 'Hyperliquid did not answer; the next minute tries again.' });
  }
}
