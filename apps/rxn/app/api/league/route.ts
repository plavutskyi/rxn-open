import { leagueRoute } from '@/lib/league/http';
import { depsOf } from '@/lib/league/wire';

/** Leagues: Practice and live places, the Demo sync, the Challenge, a wallet's signature (lib/league/http.ts). */

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  return leagueRoute(await depsOf(), request);
}
