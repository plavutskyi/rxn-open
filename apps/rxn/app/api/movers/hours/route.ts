import { NextResponse, type NextRequest } from 'next/server';
import { dayCoinOf, dayRefusalText, dayTextOf, hoursCacheOf } from '@/lib/movers/day';
import { dayReaderOf } from '@/lib/movers/day-serve';
import { screenerOn } from '@/lib/movers/flag';
import { todayOn } from '@/lib/today/flag';
import { CHART_LEVELS, HL } from '@/lib/network';

/**
 * The hourly candles of one market for the screener's Near a level (`lib/movers/day.ts`): `GET ?c=BTC` — the
 * read the terminal's chart makes for its hourly levels, read on RXN's server within its one budget of the venue's weight
 * and kept on the CDN till the hour it was read in closes, so every visitor of the hour shares one read. Refusals as the
 * day's (`dayRefusalText`): the page then reads from the venue itself. Off with both the screener (`RXN_SCREENER`) and
 * Today (`RXN_TODAY`), or with levels on the chart (`RXN_LEVELS`) off: a 404.
 */

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 10;

const NO_STORE = { 'cache-control': 'no-store' };

export async function GET(request: NextRequest) {
  if ((!screenerOn() && !todayOn()) || !CHART_LEVELS) return new NextResponse(null, { status: 404, headers: NO_STORE });
  const coin = dayCoinOf(request.nextUrl.searchParams);
  if (!coin) return NextResponse.json({ error: 'c: a market, as the venue names it' }, { status: 400, headers: NO_STORE });
  const got = await dayReaderOf(HL.info).read(coin, 'hours');
  if (got.kind !== 'read') return new NextResponse(dayRefusalText(got), { headers: { 'content-type': 'application/json', ...NO_STORE } });
  return new NextResponse(dayTextOf(got.read), { headers: { 'content-type': 'application/json', 'cache-control': hoursCacheOf(got.read.at, Date.now()) } });
}
