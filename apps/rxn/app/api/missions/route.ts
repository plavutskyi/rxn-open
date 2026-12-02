import { missionsRoute } from '@/lib/missions/http';
import { depsOf } from '@/lib/missions/wire';

/** Missions: a wallet's XP and level, its signature once, Verify, invitations (lib/missions/http.ts). */

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  return missionsRoute(depsOf(), request);
}
