import { leagueRoute } from '@/lib/daily/league/http';
import { leagueDepsOf } from '@/lib/daily/league/wire';

/** The forecasters' league: a wallet's named chances, its score and the money league (lib/daily/league/http.ts). */

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  return leagueRoute(await leagueDepsOf(), request);
}
