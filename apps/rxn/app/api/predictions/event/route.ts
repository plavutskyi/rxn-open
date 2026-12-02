import { predictEventOn } from '@/lib/predictions/event/switch';

/**
 * Whether this deployment draws the event page's new parts (`RXN_PREDICT_EVENT`): `{ on }`, read on each
 * request, so switching the flag on Vercel needs no new build. Nothing else is said here: no event, no account.
 */

export const dynamic = 'force-dynamic';

export function GET() {
  return Response.json({ on: predictEventOn(process.env) }, { headers: { 'Cache-Control': 'no-store' } });
}
