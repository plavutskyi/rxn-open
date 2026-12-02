import { jwksOf, RECEIPT_KEYS_MAX_AGE_S, receiptKeysOf, receiptsLive } from '@/lib/reads/receipt-key';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * The public keys of RXN's receipts (`lib/reads/receipt-key.ts`): a JWK set — the key receipts are signed with
 * now (`status: "active"`), those used before (`"retired"`) and those no longer to be believed (`"revoked"`), each by
 * the id a receipt names in `key`. Only while receipts are made (`RXN_RECEIPTS` on and the deployment's key): else 404.
 * Kept a minute (`RECEIPT_KEYS_MAX_AGE_S`): a key changed or revoked is the published one within it.
 */
export function GET() {
  if (!receiptsLive()) return new Response('Not Found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
  return new Response(JSON.stringify(jwksOf(receiptKeysOf())), {
    headers: { 'Content-Type': 'application/jwk-set+json; charset=utf-8', 'Access-Control-Allow-Origin': '*', 'Cache-Control': `public, max-age=${RECEIPT_KEYS_MAX_AGE_S}`, 'X-Robots-Tag': 'noindex' },
  });
}
