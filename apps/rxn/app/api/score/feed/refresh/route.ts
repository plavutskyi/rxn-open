import { depsOf, refreshRoute } from '@/lib/score/feed-http';

/** Every two minutes (vercel.json): the honest feed's background read of the people in it (`lib/score/feed.ts`). */
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

export async function GET(request: Request) {
  return refreshRoute(await depsOf(), request);
}
