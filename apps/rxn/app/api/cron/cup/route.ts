import { cupCronRoute } from '@/lib/cup/cron';
import { openCup } from '@/lib/cup/wire';

/** Every minute (vercel.json): one run of the Community Cup — its reading, the cup kept for the pages, the final table (`lib/cup/cron.ts`). */

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

export async function GET(request: Request) {
  return cupCronRoute(request, { open: () => openCup(), now: Date.now() });
}
