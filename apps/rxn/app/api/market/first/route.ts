import { NextResponse, type NextRequest } from 'next/server';
import { createFirstReader, FIRST_BUDGET, FIRST_CACHE, firstAskOf } from '@/lib/market/first';
import { HL } from '@/lib/network';
import { projectRedisOf } from '@/lib/redis/quiet';
import { sharedWeight } from '@/lib/v1/budget';
import { memoryWindow, redisWindow } from '@/lib/v1/window';

/**
 * A trading page's first screen (`lib/market/first.ts`): `GET ?p=trade&c=BTC&i=1h` — Hyperliquid's own answers for the
 * markets, the spot list and the charts' first pages of candles, kept two seconds on the CDN and shared by every visitor
 * of the moment; `?p=candles&c=BTC&i=5m` — one chart's page, for a chart the venue does not answer itself. The page asks
 * for it from its first inline script and reads the rest itself, as before.
 */

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 10;

/** The keys' prefix: production's own, a preview's or a machine's apart. */
const prefix = process.env.VERCEL_ENV === 'production' ? 'rxn:v1:' : `rxn:v1:${process.env.VERCEL_ENV?.trim() || 'local'}:`;

/**
 * One budget for every instance: they reach the venue from shared addresses, and the venue counts by address. In Redis
 * where the deployment has it; while it cannot be read, each instance keeps to half of it on its own.
 */
const redis = projectRedisOf(process.env, fetch, 1_000);
/* A machine's own stand may give itself more room (`RXN_FIRST_BUDGET`): it has no CDN in front, and every visit reaches it. */
const budget = Math.min(1_200, Number(process.env.RXN_FIRST_BUDGET) || FIRST_BUDGET);
const shared = redis ? sharedWeight(redisWindow(redis, prefix), Date.now, budget, { window: memoryWindow(), limit: budget / 2 }, 'first-weight') : null;

const reader = createFirstReader({ infoUrl: HL.info, shared, budget: shared ? budget : budget / 2 });

export async function GET(request: NextRequest) {
  const ask = firstAskOf(request.nextUrl.searchParams);
  if (!ask) return NextResponse.json({ error: 'p: trade, spot, desk, lists or candles; c: a market; i: an interval; k: charts as coin@interval' }, { status: 400, headers: { 'cache-control': 'no-store' } });
  const answer = await reader.answer(ask);
  // An empty answer is the venue busy or the budget spent: not kept, so the next visitor asks again.
  return NextResponse.json(answer, { headers: { 'cache-control': answer.reads.length ? FIRST_CACHE : 'no-store' } });
}
