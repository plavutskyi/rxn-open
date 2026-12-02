import { forecastCronRoute } from '@/lib/daily/league/cron';
import { leagueOf } from '@/lib/daily/league/wire';

/** Every minute (vercel.json): the forecasters' league's live list, and a turn of reading the venue's settles (`lib/daily/league/cron.ts`). */

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

export async function GET(request: Request) {
  return forecastCronRoute(request, { league: await leagueOf().catch(() => null), now: Date.now() });
}
