import { DISCIPLINE, DISCIPLINE_SAYS } from '@/engine/discipline';
import { MONTH_PARAM } from '@/lib/score/paths';
import { SCORE_CACHE, scoreFor } from '@/lib/score/serve';

/**
 * `GET /api/score/<address>` (`?month=2026-11`) — the trader score as JSON, for agents and anyone who recounts:
 * the same numbers as rxn.gg/score/<address>, the rule's own figures and what the reads could not see. While
 * `NEXT_PUBLIC_RXN_TRADER_SCORE` is not `on`, a 404. Nothing about the caller is kept.
 */
export const dynamic = 'force-dynamic';

const json = (body: unknown, status: number, cache: string) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': cache, 'X-Robots-Tag': 'noindex' } });

export async function GET(request: Request, { params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  const answer = await scoreFor(address, new URL(request.url).searchParams.get(MONTH_PARAM));
  if (!answer) return json({ error: 'not found' }, 404, 'no-store');
  if (!answer.ok) return json({ error: answer.why === 'busy' ? 'busy: try again in a minute' : 'Hyperliquid did not answer' }, 503, 'no-store');
  return json({ score: answer.value, rule: { minTrades: DISCIPLINE.minTrades, stopWithinMs: DISCIPLINE.stopWithinMs, stopGapMs: DISCIPLINE.stopGapMs, ordersKept: DISCIPLINE.ordersKept }, says: DISCIPLINE_SAYS }, 200, SCORE_CACHE);
}
