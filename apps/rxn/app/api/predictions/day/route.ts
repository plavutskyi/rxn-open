import { PREDICT_DAY } from '@/lib/network';
import { dataBase, dayCache, getWithin, READ_MS, readDay } from '@/lib/predictions/day/read';
import { predictDayOn } from '@/lib/predictions/day/switch';

/**
 * The day's board of the Predictions tab (`RXN_PREDICT_DAY`): `{ on: false }` where the deployment has no
 * Predictions tab (`RXN_PREDICTIONS`) or the switch is off — nothing read from any venue — else `{ on: true, day }`, the
 * biggest win of the last 24 hours and the biggest loss in the same markets, from Polymarket's public data
 * (`lib/predictions/day/read.ts`), `day: null` when there is none to show. The board is kept by the instance and at the
 * edge: five minutes when every question was answered, one when some were not.
 */

export const dynamic = 'force-dynamic';
/** A cold read ends by `READ_MS`; this leaves it room. */
export const maxDuration = 30;

const day = dayCache((now) => readDay(getWithin(Date.now() + READ_MS), dataBase(process.env), now));

export async function GET() {
  if (!PREDICT_DAY || !predictDayOn(process.env)) return Response.json({ on: false }, { headers: { 'Cache-Control': 'no-store' } });
  const read = await day.get();
  // A whole day is kept at the edge for five minutes; one short of an answer, or of its loss, for one — asked again soon.
  const cache = read.whole && read.day?.win && read.day.loss ? 'public, max-age=0, s-maxage=300, stale-while-revalidate=600' : 'public, max-age=0, s-maxage=60';
  return Response.json({ on: true, day: read.day }, { headers: { 'Cache-Control': cache } });
}
