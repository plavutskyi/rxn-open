import { MARKET_WIRE } from '@/lib/network';
import { v1Deps } from '@/lib/v1/server';
import { wireExtrasOf } from '@/lib/wire/server';
import { serveWire } from '@/lib/wire/serve';
import type { WireExtras } from '@/lib/reads/wire';

/**
 * The terminal's read of the market wire: `GET /api/wire?coin=…&lang=…` — `lib/wire/serve.ts` answers, on the
 * REST's own reads, kept answers and window, with this deployment's news and its editor's filings: each address within
 * its limit, and the wire within its own part of Hyperliquid's weight (`WIRE_LIMITS`).
 * Off unless the build says `RXN_WIRE=on` (`lib/network.ts`): then a 404, before anything is built or read.
 */

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 30;

let extras: WireExtras | null = null;

const answer = async (request: Request) => {
  if (!MARKET_WIRE) return new Response('Not Found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
  const v1 = v1Deps();
  extras ??= wireExtrasOf(process.env, '');
  /* The REST's window and its callers' keys: each address its limit and its share; the wire its own part of the budget — a third of this instance's own while Redis is down or absent. */
  return serveWire(request, { on: true, reads: { ...v1.reads, keep: v1.cache, extras }, now: v1.now, window: v1.window, budget: v1.parts!, callerOf: (r) => v1.callerOf(r) });
};

export const GET = answer;
export const HEAD = answer;
