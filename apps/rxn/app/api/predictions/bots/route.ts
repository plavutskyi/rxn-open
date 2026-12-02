import { predictBotsHlOn, predictBotsLiveOn } from '@/lib/predictions/bots/switch';

/**
 * Whether this deployment offers live bots on predictions, read on every request: `live` — the ladder bot's run on an AGG
 * event (`RXN_PREDICT_BOTS_LIVE`); `hl` — its run on Hyperliquid's own outcome markets (`RXN_PREDICT_BOTS_HL`). The bot's board asks when it opens and every minute after; a live run asks at every look. Both
 * off, the board is Demo only, as before.
 */

export const dynamic = 'force-dynamic';

export function GET(): Response {
  return new Response(JSON.stringify({ live: predictBotsLiveOn(process.env), hl: predictBotsHlOn(process.env) }), { status: 200, headers: { 'cache-control': 'no-store', 'content-type': 'application/json; charset=utf-8' } });
}
