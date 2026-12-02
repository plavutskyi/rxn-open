import { receiptCard } from '@/lib/score/card';
import { receiptFor, SCORE_CACHE } from '@/lib/score/serve';

// rxn.gg/score/<address>/t/<trade>/og.png — a closed trade's receipt card for X and Telegram: the result after
// fees and funding in one size, gain or loss, with its stop and its deepest point against the entry. Without
// RXN_TRADER_SCORE, a 404.
export const dynamic = 'force-dynamic';

const plain = (status: number) => new Response(null, { status, headers: { 'Cache-Control': status === 404 ? 'public, max-age=0, s-maxage=60' : 'private, no-store', ...(status === 503 ? { 'Retry-After': '60' } : {}) } });

export async function GET(_request: Request, { params }: { params: Promise<{ address: string; trade: string }> }) {
  const { address, trade } = await params;
  const answer = await receiptFor(address, trade);
  if (!answer) return plain(404);
  if (!answer.ok) return plain(503);
  if (!answer.value) return plain(404);
  return receiptCard(answer.value, SCORE_CACHE);
}
