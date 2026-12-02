import { NextResponse, type NextRequest } from 'next/server';
import { screenerOn } from '@/lib/movers/flag';
import { todayOn } from '@/lib/today/flag';
import { levelsAnswerOf } from '@/lib/movers/levels-serve';
import { LEVELS_SERVER } from '@/lib/network';

/**
 * Every market's levels for the screener's Near a level (`lib/movers/levels-serve.ts`): `GET` with nothing
 * asked — the store a job of the server keeps once an hour, in one answer the CDN keeps for every visitor
 * (`LEVELS_CACHE`). No store, or one that does not answer — a refusal nobody keeps, and the page reads each market itself.
 * Off unless the screener (`RXN_SCREENER`) or Today (`RXN_TODAY`), and the store (`RXN_LEVELS_SERVER`, only with
 * `RXN_LEVELS`) are on: a 404.
 */

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 10;

const NO_STORE = { 'cache-control': 'no-store' };

export async function GET(request: NextRequest) {
  if ((!screenerOn() && !todayOn()) || !LEVELS_SERVER) return new NextResponse(null, { status: 404, headers: NO_STORE });
  // Anything asked would be kept apart by the CDN, each a read of the store of its own.
  if ([...request.nextUrl.searchParams.keys()].length) return NextResponse.json({ error: 'nothing is asked: every market at once' }, { status: 400, headers: NO_STORE });
  const answer = await levelsAnswerOf()();
  return new NextResponse(answer.body, { status: answer.status, headers: { 'content-type': 'application/json', 'cache-control': answer.cache } });
}
