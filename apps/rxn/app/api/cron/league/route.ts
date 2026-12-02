import { leagueCronRoute } from '@/lib/agents/league-cron';
import { leagueStoreOf } from '@/lib/agents/league-store';
import { info } from '@/lib/markets/read';

/** Every hour at :07 (vercel.json): the Demo league's closed candles and funding into its own history (`lib/agents/league-cron.ts`). */

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

export async function GET(request: Request) {
  return leagueCronRoute(request, { store: leagueStoreOf(), read: info, now: Date.now() });
}
