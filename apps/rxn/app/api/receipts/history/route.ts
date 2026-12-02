import { historyAnswer, historyOf } from '@/lib/reads/receipt-audit';
import { receiptsServer } from '@/lib/v1/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * The daily check's history for rxn.gg/status (`lib/reads/receipt-audit.ts`): the last days' runs — receipts
 * checked, the same, differing, gone, checks that failed, receipts that did not hold. Only while receipts are made: else
 * 404. Its store not answering — 503, never kept by a cache (`historyAnswer`).
 */
export async function GET() {
  const own = receiptsServer();
  if (!own) return new Response('Not Found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
  const answer = historyAnswer(await own.audit.days(historyOf.days).catch(() => null), own.signer.keyId);
  return new Response(JSON.stringify(answer.body), {
    status: answer.status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': answer.cacheControl, 'X-Robots-Tag': 'noindex' },
  });
}
