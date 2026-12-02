import { NETWORK, PREDICTIONS } from '@/lib/network';
import { predictScreenerOn } from '@/lib/predict-screener/flag';
import { screenSnapshotOf } from '@/lib/predict-screener/serve';

/**
 * The prediction screener's snapshot (`RXN_PREDICT_SCREENER`): 404 `{ on: false }` where the switch is off or the
 * deployment has no Predictions tab — nothing read from the venue — else every outcome market's row
 * (`lib/predict-screener/read.ts`). One read for every visitor: the instance keeps it ten seconds, the edge five more and
 * serves it stale while it asks again, so Hyperliquid sees the same few reads however many people watch; the weight comes
 * out of the server's one budget (`lib/predict-screener/serve.ts`). Not read yet and not answered: 503, never kept.
 */

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
/** A cold read ends within twelve seconds; this leaves it room. */
export const maxDuration = 20;

export async function GET() {
  if (PREDICTIONS === 'off' || !predictScreenerOn(process.env)) return Response.json({ on: false }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  const wire = await screenSnapshotOf(NETWORK).get();
  if (!wire) return Response.json({ on: true, rows: null }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  return Response.json(wire, { headers: { 'Cache-Control': 'public, max-age=0, s-maxage=5, stale-while-revalidate=20' } });
}
