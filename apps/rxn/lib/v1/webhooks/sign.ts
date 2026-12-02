/**
 * A webhook delivery's signature: HMAC-SHA256 of `<timestamp>.<body>` with the subscription's secret, in hex,
 * sent as `RXN-Webhook-Signature: v1=<hex>` beside `RXN-Webhook-Timestamp` (seconds) and `RXN-Webhook-Id`. The receiver
 * computes the same over the raw body it got and the timestamp header, compares in constant time and refuses a timestamp
 * more than five minutes away — a delivery replayed later does not pass. `verifySignature` is that check, for the docs'
 * example and the tests.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export const SIGNATURE_HEADER = 'RXN-Webhook-Signature';
export const TIMESTAMP_HEADER = 'RXN-Webhook-Timestamp';
export const ID_HEADER = 'RXN-Webhook-Id';
/** How far a delivery's timestamp may be from the receiver's clock. */
export const TOLERANCE_S = 300;

/** A new subscription's secret: 32 random bytes, said once when it is made. */
export const newSecret = (): string => `whsec_${randomBytes(32).toString('base64url')}`;

export function signatureOf(secret: string, timestamp: number, body: string): string {
  return `v1=${createHmac('sha256', secret).update(`${timestamp}.${body}`, 'utf8').digest('hex')}`;
}

/** Whether a delivery is RXN's own: its signature over its timestamp and raw body, and the timestamp within five minutes. */
export function verifySignature(secret: string, header: string | null, timestamp: string | null, body: string, nowS = Math.floor(Date.now() / 1000)): boolean {
  if (!header || !timestamp || !/^\d{1,12}$/.test(timestamp)) return false;
  if (Math.abs(nowS - Number(timestamp)) > TOLERANCE_S) return false;
  const want = Buffer.from(signatureOf(secret, Number(timestamp), body));
  return header.split(',').some((part) => {
    const given = Buffer.from(part.trim());
    return given.length === want.length && timingSafeEqual(given, want);
  });
}
