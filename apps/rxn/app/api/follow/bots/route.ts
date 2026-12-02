import { LIVE_LOCALES, type Locale } from '@/i18n/config';
import { messagesOf } from '@/i18n/messages';
import { arenaBotsOn, arenaOf } from '@/lib/follow/arena';
import { fixturesOn } from '@/lib/follow/bots';

/**
 * The shelf of top bots (`GET /api/follow/bots?locale=<lang>` → `{ bots, words, sample }`): public pages only, each bot's
 * whole record of a running grid, best first by the result after fees less the deepest drop, from ten fills of its own
 * grid on (`engine/bot-record.ts` `shelfOf`), the shelf's words in the page's language — the browser carries no
 * dictionary of them — and whether these are this machine's made-up bots. Public data only, the same for
 * everyone: kept half a minute by the CDN — a page its author took down leaves it within a minute — each bot's read kept a minute on the server. Behind `RXN_ARENA_BOTS`; a 404 without it.
 */

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  if (!arenaBotsOn()) return Response.json({ error: 'not-found' }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  const asked = new URL(request.url).searchParams.get('locale');
  const locale: Locale = LIVE_LOCALES.find((l) => l === asked) ?? 'en';
  const bots = await arenaOf().shelf();
  return Response.json({ bots, words: messagesOf(locale).arenaBots, sample: fixturesOn(process.env) }, { headers: { 'Cache-Control': 'public, max-age=30, s-maxage=30' } });
}
