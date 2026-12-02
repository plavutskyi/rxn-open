import { NextResponse, type NextRequest } from 'next/server';
import { capsOf, type CapsSet } from '@/lib/market/caps-read';
import { HL } from '@/lib/network';

/**
 * The market cap's sources, read on RXN's server (`lib/market/caps.ts`): `GET ?set=crypto` — the coins in
 * circulation of the crypto perps (CoinGecko, CoinPaprika where it has none); `GET ?set=stocks` — the shares outstanding
 * of the US companies listed as stocks (SEC EDGAR). Each answer is the supplies by market; the page multiplies them by
 * the live price. The page talks to this route only: its policy names no new site, and no key exists to keep.
 *
 * The answer is kept in this instance's memory and in Vercel's cache: half an hour for the coins, six hours for the
 * shares (a company reports once a quarter), served stale while the next is read.
 */

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

const CACHE: Readonly<Record<CapsSet, string>> = {
  crypto: 'public, max-age=300, s-maxage=1800, stale-while-revalidate=86400',
  stocks: 'public, max-age=1800, s-maxage=21600, stale-while-revalidate=172800',
};

const deps = { infoUrl: HL.info, fetch: (input: RequestInfo | URL, init?: RequestInit) => fetch(input, init), now: () => Date.now(), sleep: (ms: number) => new Promise<void>((r) => setTimeout(r, ms)) };

export async function GET(request: NextRequest) {
  const set = request.nextUrl.searchParams.get('set');
  if (set !== 'crypto' && set !== 'stocks') return NextResponse.json({ error: 'set: crypto or stocks' }, { status: 400, headers: { 'cache-control': 'no-store' } });
  const answer = await capsOf(set, deps);
  const empty = Object.keys(answer.supplies).length === 0;
  return NextResponse.json(answer, { headers: { 'cache-control': empty ? 'public, s-maxage=60' : CACHE[set] } });
}
