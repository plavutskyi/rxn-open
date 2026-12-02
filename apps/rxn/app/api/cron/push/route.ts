import { pushCronRoute } from '@/lib/push/http';

/** Web Push's watch, once a minute from Vercel Cron (`vercel.json`): only with `CRON_SECRET`, only while push is live. */

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

export async function GET(request: Request) {
  return pushCronRoute(request);
}
