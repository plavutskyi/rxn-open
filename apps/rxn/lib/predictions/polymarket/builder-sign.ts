/**
 * Official Polymarket Remote Builder HMAC-SHA256 Signer (`@polymarket/builder-signing-sdk` protocol).
 *
 * Keeps `POLY_BUILDER_API_KEY`, `POLY_BUILDER_SECRET`, and `POLY_BUILDER_PASSPHRASE` strictly on the
 * server while allowing the browser to submit user-signed orders & gasless relayer batches directly
 * to Polymarket (non-custodial, zero geo-bypass).
 *
 * Security guardrail: ONLY signs a strict allowlist of Polymarket CLOB & Relayer paths.
 * Pure Node `crypto` — zero external dependencies.
 */

import { createHmac } from 'node:crypto';
import type { PolymarketBuilderCreds } from './switch.ts';

const ALLOWED_METHODS = new Set(['GET', 'POST', 'DELETE']);

/** Strict allowlist of Polymarket CLOB + Relayer paths that RXN will sign builder headers for. */
const ALLOWED_PATH_PATTERNS: readonly RegExp[] = [
  /^\/order$/,
  /^\/orders$/,
  /^\/cancel$/,
  /^\/cancel-orders$/,
  /^\/cancel-all$/,
  /^\/cancel-market-orders$/,
  /^\/submit$/,
  /^\/nonce(\?.*)?$/,
  /^\/deployed(\?.*)?$/,
  /^\/relay-payload(\?.*)?$/,
  /^\/transaction(\?.*)?$/,
  /^\/transactions(\?.*)?$/,
  /^\/v1\/account\/transactions\/params(\?.*)?$/,
  /^\/v1\/account\/transactions\/submit$/,
];

export type BuilderSignRequest = Readonly<{
  method: string;
  path: string;
  body?: string;
}>;

export type PolymarketBuilderHeaders = Readonly<{
  POLY_BUILDER_API_KEY: string;
  POLY_BUILDER_TIMESTAMP: string;
  POLY_BUILDER_PASSPHRASE: string;
  POLY_BUILDER_SIGNATURE: string;
}>;

export function isAllowedBuilderSignRequest(req: BuilderSignRequest): boolean {
  const method = req.method.trim().toUpperCase();
  if (!ALLOWED_METHODS.has(method)) return false;
  const path = req.path.trim();
  if (!path.startsWith('/') || path.length > 512 || path.includes('..') || path.includes('://')) return false;
  return ALLOWED_PATH_PATTERNS.some((re) => re.test(path));
}

/**
 * Compute official Polymarket URL-safe base64 HMAC-SHA256 builder signature:
 *   message = `${timestamp}${METHOD}${path}${body}`
 *   key     = Buffer.from(secret, 'base64')
 */
export function signPolymarketBuilderHeaders(
  creds: PolymarketBuilderCreds,
  req: BuilderSignRequest,
  timestampSec: number = Math.floor(Date.now() / 1000),
): PolymarketBuilderHeaders {
  if (!isAllowedBuilderSignRequest(req)) {
    throw new Error('Disallowed builder signing request');
  }
  const method = req.method.trim().toUpperCase();
  const path = req.path.trim();
  const body = typeof req.body === 'string' ? req.body : '';
  const ts = String(timestampSec);
  const payload = `${ts}${method}${path}${body}`;
  const key = Buffer.from(creds.secret.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
  const sig = createHmac('sha256', key)
    .update(payload)
    .digest('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  return {
    POLY_BUILDER_API_KEY: creds.apiKey,
    POLY_BUILDER_TIMESTAMP: ts,
    POLY_BUILDER_PASSPHRASE: creds.passphrase,
    POLY_BUILDER_SIGNATURE: sig,
  };
}
