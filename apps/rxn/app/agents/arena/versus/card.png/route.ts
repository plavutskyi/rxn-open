import { VERSUS_ON } from '@/lib/network';
import { versusCard } from '@/lib/versus/card';
import { versusBoard } from '@/lib/versus/http';
import { cardWeekOf } from '@/lib/versus/page';

// rxn.gg/agents/arena/versus/card.png?week=<Monday> — the week's card of Versus for X and Telegram, drawn from
// the week's board and kept on the CDN a few minutes: the table moves once an hour. A week a page may not show, or any
// other query, is a 404 — never this week's card at another address. Without RXN_VERSUS, a 404.
export const dynamic = 'force-dynamic';

const lost = (status = 404) => new Response(status === 404 ? 'Not found' : 'Unavailable', { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Security-Policy': "default-src 'none'" } });

export async function GET(request: Request) {
  if (!VERSUS_ON) return lost();
  const now = Date.now();
  const week = cardWeekOf(new URL(request.url).searchParams, now);
  if (!week) return lost();
  try {
    const board = await versusBoard(week, now);
    if (!board) return lost(503);
    return versusCard(board, now >= week.to ? 'public, max-age=3600, s-maxage=86400' : 'public, max-age=300, s-maxage=300');
  } catch {
    return lost(503);
  }
}
