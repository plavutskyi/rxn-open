import { EMBED } from '@/lib/network';
import { predictEmbedOn } from '@/lib/predict-embed/switch';

/**
 * Whether this deployment serves a prediction event's widget (`RXN_PREDICT_EMBED` with the partners' widgets):
 * an event's page offers its «Embed» line only then. A server's word, kept five minutes on the CDN.
 */
export const dynamic = 'force-dynamic';

export function GET() {
  return Response.json({ on: predictEmbedOn(process.env, EMBED) }, { headers: { 'Cache-Control': 'public, max-age=60, s-maxage=300' } });
}
