import { scoreCard } from '@/lib/score/card';
import { MONTH_PARAM } from '@/lib/score/paths';
import { SCORE_CACHE, scoreFor } from '@/lib/score/serve';

// rxn.gg/score/<address>/og.png (`?month=2026-11`) — the trader score's card for X and Telegram, drawn on
// request from the engine's numbers and kept on the CDN as long as the page. Without RXN_TRADER_SCORE, a 404.
export const dynamic = 'force-dynamic';

const plain = (status: number) => new Response(null, { status, headers: { 'Cache-Control': status === 404 ? 'public, max-age=0, s-maxage=60' : 'private, no-store', ...(status === 503 ? { 'Retry-After': '60' } : {}) } });

export async function GET(request: Request, { params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  const answer = await scoreFor(address, new URL(request.url).searchParams.get(MONTH_PARAM));
  if (!answer) return plain(404);
  if (!answer.ok) return plain(503);
  return scoreCard(answer.value, SCORE_CACHE);
}
