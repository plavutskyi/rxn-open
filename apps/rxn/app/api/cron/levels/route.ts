import { screenerOn } from '@/lib/movers/flag';
import { levelsCollectOf, serveLevelsRun } from '@/lib/movers/levels-serve';
import { HL, LEVELS_SERVER } from '@/lib/network';
import { projectRedisDown } from '@/lib/redis/quiet';

/**
 * The levels of the screener's Near a level, every minute (vercel.json): a few markets' hours read within the
 * hours' share of the server's budget, their levels kept in the store (`lib/movers/levels-collect.ts`). Vercel Cron only
 * (`CRON_SECRET`). Off unless the screener (`RXN_SCREENER`) and the store (`RXN_LEVELS_SERVER`) are both on: it answers
 * at once and does nothing — no store, no read, no work.
 */

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 30;

export async function GET(request: Request) {
  const on = screenerOn() && LEVELS_SERVER;
  return serveLevelsRun(request, { on, secret: process.env.CRON_SECRET?.trim() || null, collect: on ? levelsCollectOf(HL.info) : null, storeDown: () => projectRedisDown(process.env) });
}
