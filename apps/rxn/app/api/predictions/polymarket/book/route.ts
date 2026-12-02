import { NextResponse, type NextRequest } from 'next/server';
import { fetchPolymarketBook, fetchPolymarketHistory } from '@/lib/predictions/polymarket/clob';
import { polymarketServerMode } from '@/lib/predictions/polymarket/switch';

export const dynamic = 'force-dynamic';
export const maxDuration = 15;

const ALLOWED_INTERVALS = new Set(['6h', '1d', '1w', 'max']);

/**
 * GET /api/predictions/polymarket/book?tokenId=...&interval=1w
 * Returns live CLOB L2 orderbook + optional price history for any Polymarket outcome token.
 */
export async function GET(req: NextRequest) {
  const mode = polymarketServerMode(process.env);
  if (mode === 'off') {
    return NextResponse.json({ ok: false, error: 'disabled' }, { status: 404 });
  }
  const tokenId = req.nextUrl.searchParams.get('tokenId')?.trim() ?? '';
  if (!/^[0-9a-zA-Z]{1,100}$/.test(tokenId)) {
    return NextResponse.json({ ok: false, error: 'invalid_token' }, { status: 400 });
  }
  const rawInterval = req.nextUrl.searchParams.get('interval')?.trim() ?? '';
  const wantHistory = ALLOWED_INTERVALS.has(rawInterval);
  const clobBase = process.env.POLYMARKET_CLOB_URL?.trim() || undefined;

  const [book, history] = await Promise.all([
    fetchPolymarketBook(tokenId, clobBase),
    wantHistory ? fetchPolymarketHistory(tokenId, rawInterval as '6h' | '1d' | '1w' | 'max', clobBase) : Promise.resolve(null),
  ]);

  if (!book) {
    return NextResponse.json({ ok: false, error: 'unavailable' }, { status: 502 });
  }
  return NextResponse.json(
    { ok: true, book, ...(history !== null ? { history } : {}), at: Date.now() },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
