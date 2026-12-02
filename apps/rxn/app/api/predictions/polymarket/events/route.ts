import { NextResponse } from 'next/server';
import { fetchPolymarketEvents } from '@/lib/predictions/polymarket/gamma';
import { polymarketServerMode } from '@/lib/predictions/polymarket/switch';

export const dynamic = 'force-dynamic';
export const maxDuration = 15;

/**
 * GET /api/predictions/polymarket/events
 * Serves active live Polymarket markets (Politics, Geopolitics, Macro, Sports, Crypto, Culture)
 * normalized into RXN's `PredictionEvent` format. Returns 404 when `RXN_PREDICT_POLYMARKET=off`.
 */
export async function GET() {
  const mode = polymarketServerMode(process.env);
  if (mode === 'off') {
    return NextResponse.json({ ok: false, error: 'disabled' }, { status: 404 });
  }
  const events = await fetchPolymarketEvents(process.env);
  return NextResponse.json(
    { ok: true, mode, count: events.length, events, at: Date.now() },
    {
      headers: {
        'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=120',
      },
    },
  );
}
