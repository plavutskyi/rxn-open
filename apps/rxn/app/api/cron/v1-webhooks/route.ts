import { PUBLIC_API } from '@/lib/network';
import { projectRedisDown } from '@/lib/redis/quiet';
import { shareOf, withShare } from '@/lib/v1/serve';
import { v1Deps } from '@/lib/v1/server';
import { serveWebhookRun } from '@/lib/v1/webhooks/cron';
import { deliverHttps } from '@/lib/v1/webhooks/deliver';
import { CRON_WEIGHT_PER_MINUTE } from '@/lib/v1/webhooks/run';

/**
 * The webhooks of RXN's public API, every minute (vercel.json): the market events of the minute and the
 * deliveries that are due — `lib/v1/webhooks/`. Vercel Cron only (`CRON_SECRET`). With `RXN_API` off it answers at once
 * and does nothing — no store, no read, no work.
 */

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

export async function GET(request: Request) {
  if (!PUBLIC_API) return new Response('Not Found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
  const deps = v1Deps();
  const now = () => Date.now();
  /* The cron's own share of Hyperliquid's weight: its reads never take what the REST's callers wait for. */
  const cron = shareOf(deps.window, 'share:cron', CRON_WEIGHT_PER_MINUTE, now);
  const share = { run: <T,>(work: () => Promise<T>) => withShare(cron, work) };
  return serveWebhookRun(request, { on: deps.on, secret: process.env.CRON_SECRET?.trim() || null, reads: deps.reads, store: deps.webhooks ?? null, deliver: deliverHttps, now, share, storeDown: () => projectRedisDown(process.env) });
}
