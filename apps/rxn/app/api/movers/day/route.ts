import { NextResponse, type NextRequest } from 'next/server';
import { dayCacheOf, dayCoinOf, dayRefusalText, dayTextOf } from '@/lib/movers/day';
import { dayReaderOf } from '@/lib/movers/day-serve';
import { screenerOn } from '@/lib/movers/flag';
import { todayOn } from '@/lib/today/flag';
import { HL } from '@/lib/network';

/**
 * The screener's day of 5-minute candles for one market on screen (`lib/movers/day.ts`): `GET ?c=BTC` — read on RXN's
 * server within its one budget of the venue's weight, kept a few seconds on the CDN and never past the candle it was read
 * in, so the visitor's own weight at the venue stays for trading. Busy (with when to ask again), the venue failing, a name
 * the venue does not list — said in a body that is never kept (`dayRefusalText`), not as an error: the page then reads
 * from the venue itself. Read for the screener (`RXN_SCREENER`) and for Today's charts (`RXN_TODAY`); off with both: a 404.
 */

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 10;

const NO_STORE = { 'cache-control': 'no-store' };

export async function GET(request: NextRequest) {
  if (!screenerOn() && !todayOn()) return new NextResponse(null, { status: 404, headers: NO_STORE });
  const coin = dayCoinOf(request.nextUrl.searchParams);
  if (!coin) return NextResponse.json({ error: 'c: a market, as the venue names it' }, { status: 400, headers: NO_STORE });
  const got = await dayReaderOf(HL.info).read(coin);
  if (got.kind !== 'read') return new NextResponse(dayRefusalText(got), { headers: { 'content-type': 'application/json', ...NO_STORE } });
  return new NextResponse(dayTextOf(got.read), { headers: { 'content-type': 'application/json', 'cache-control': dayCacheOf(got.read.at, Date.now()) } });
}
