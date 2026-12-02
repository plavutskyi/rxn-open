import { depsOf } from '@/lib/league/wire';
import { runRoute } from '@/lib/league/http';

/** Every minute (vercel.json): the leagues' background run — Demo prices, live reads, a week closed (lib/league/run.ts). */
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

export async function GET(request: Request) {
  return runRoute(await depsOf(), request);
}
