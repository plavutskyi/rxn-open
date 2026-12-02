import { cronAllowed } from '@/lib/share/serve';
import { auditRun } from '@/lib/reads/receipt-audit';
import { receiptsServer } from '@/lib/v1/server';

/**
 * The receipts' daily check (vercel.json): the receipts set aside since the last run, each checked the way
 * anyone can — the signature, then its fixed record read again from Hyperliquid — one line in the log and one row of
 * rxn.gg/status's history (`lib/reads/receipt-audit.ts`). Vercel Cron only (`CRON_SECRET`). Receipts off, or no key — 404.
 */

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });

export async function GET(request: Request) {
  const own = receiptsServer();
  if (!own) return new Response('Not Found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
  const allowed = cronAllowed(request);
  if (allowed === null) return json(503, { ran: false, why: 'closed — CRON_SECRET is not set' });
  if (!allowed) return json(401, { ran: false, why: 'not the cron' });
  return json(200, await auditRun({ store: own.audit, verify: own.verify, now: () => Date.now(), seed: own.seed }));
}
