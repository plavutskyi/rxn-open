import { cupPoolCronRoute } from '@/lib/cup-pool/cron';
import { sealCups } from '@/lib/cup-pool/pause';
import { cupPoolWireOf, cupReadersOf } from '@/lib/cup-pool/wire';

/** Every minute (vercel.json): one turn of the RXN Cup's reading and its boards drawn and kept (lib/cup-pool/cron.ts). */

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

export async function GET(request: Request) {
  const now = Date.now();
  return cupPoolCronRoute(request, { open: () => cupPoolWireOf(), now, sweep: () => sealCups(process.env, now), readers: () => cupReadersOf(process.env, now) });
}
