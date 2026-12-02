/**
 * The key that signs RXN's receipts: Ed25519, its private half only in the server's environment, its public
 * half published at `/.well-known/rxn-receipt-keys.json` (a JWK set) and named on rxn.gg/docs, each receipt naming the
 * key it was signed with (`key`), so a key can be changed and the receipts signed before stay checkable.
 *
 * - `RXN_RECEIPT_KEY` — the private key: PKCS#8, as base64 of its DER on one line (or the PEM text). One command makes
 *   it: `openssl genpkey -algorithm ed25519 -outform DER | base64 | tr -d '\n'`. Anything else — another curve, a
 *   public key, words — is no key, said once in the log, never its value.
 * - `RXN_RECEIPT_RETIRED_KEYS` — the public keys of keys used before (each the JWK `x`: base64url of the 32 raw bytes),
 *   comma-separated: published as retired, and the check still accepts receipts they signed.
 * - `RXN_RECEIPT_REVOKED_KEYS` — the public keys of keys that must no longer be believed (a key that leaked), the same
 *   form: published as revoked, and the check names a receipt they signed `revoked-key` — never accepts it, whatever its
 *   signature. A key both retired and revoked is revoked; the deployment's own key named revoked makes no receipts.
 *
 * With `RXN_RECEIPTS` on and no key, no receipt is made: every answer is the one the switch off gives (`receiptsLive`).
 *
 * Server only (`node:crypto`). Relative imports only: `node --test` imports this module directly.
 */

import { createHash, createPrivateKey, createPublicKey, sign as edSign, verify as edVerify, type KeyObject } from 'node:crypto';
import { RECEIPT_KEYS_PATH, receiptsOn } from './receipts.ts';

export { RECEIPT_KEYS_PATH };

type Env = Readonly<Record<string, string | undefined>>;

export const RECEIPT_KEY_ENV = 'RXN_RECEIPT_KEY';
export const RECEIPT_RETIRED_ENV = 'RXN_RECEIPT_RETIRED_KEYS';
export const RECEIPT_REVOKED_ENV = 'RXN_RECEIPT_REVOKED_KEYS';

/** A public key as a JWK of the set: `x` is base64url of its 32 raw bytes, `kid` the id receipts name. */
export type ReceiptJwk = Readonly<{ kty: 'OKP'; crv: 'Ed25519'; alg: 'EdDSA'; use: 'sig'; kid: string; x: string; status: 'active' | 'retired' | 'revoked' }>;

export type ReceiptSigner = Readonly<{
  keyId: string;
  /** base64url of the Ed25519 signature over `bytes` (UTF-8). */
  sign: (bytes: string) => string;
  jwk: ReceiptJwk;
}>;

export type ReceiptKeys = Readonly<{
  /** The key receipts are signed with now, or null — no receipts are made. */
  active: ReceiptJwk | null;
  /** Every key published: the active one first, then the retired a check accepts, then the revoked it names and refuses. */
  all: readonly ReceiptJwk[];
  /**
   * A signature over `bytes`: `valid`, `invalid`, `unknown` — a key this server does not hold — or `revoked`: a true
   * signature by a key this server revoked, never accepted.
   */
  verify: (keyId: string, bytes: string, signature: string) => 'valid' | 'invalid' | 'unknown' | 'revoked';
}>;

/** A key's id: `ed25519-` and the first 16 hex digits of SHA-256 over its 32 raw public bytes — anyone recounts it. */
export const keyIdOf = (raw: Uint8Array): string => `ed25519-${createHash('sha256').update(raw).digest('hex').slice(0, 16)}`;

const B64URL = /^[A-Za-z0-9_-]{43}$/;

function jwkOf(key: KeyObject, status: ReceiptJwk['status']): ReceiptJwk {
  const x = String(key.export({ format: 'jwk' }).x);
  return { kty: 'OKP', crv: 'Ed25519', alg: 'EdDSA', use: 'sig', kid: keyIdOf(Buffer.from(x, 'base64url')), x, status };
}

const warned = new Set<string>();
/** Said once per instance, never with the value. */
function warnOnce(words: string): void {
  if (warned.has(words)) return;
  warned.add(words);
  console.warn(JSON.stringify({ receipts: words }));
}

/** The private key in `RXN_RECEIPT_KEY`, or null — none, or not an Ed25519 private key. */
function privateOf(env: Env): KeyObject | null {
  const raw = env[RECEIPT_KEY_ENV]?.trim();
  if (!raw) return null;
  try {
    const key = raw.includes('-----BEGIN') ? createPrivateKey({ key: raw.replace(/\\n/g, '\n'), format: 'pem' }) : createPrivateKey({ key: Buffer.from(raw, 'base64'), format: 'der', type: 'pkcs8' });
    if (key.asymmetricKeyType !== 'ed25519') {
      warnOnce(`${RECEIPT_KEY_ENV} is not an Ed25519 key: no receipts are made.`);
      return null;
    }
    return key;
  } catch {
    warnOnce(`${RECEIPT_KEY_ENV} is not a PKCS#8 private key (base64 of its DER, or PEM): no receipts are made.`);
    return null;
  }
}

/** The public keys listed in a variable — each the JWK `x` — in the state given; anything else dropped. */
function listedOf(env: Env, name: string, status: ReceiptJwk['status']): ReceiptJwk[] {
  const seen = new Set<string>();
  return (env[name] ?? '')
    .split(',')
    .map((x) => x.trim())
    .filter((x) => B64URL.test(x))
    .flatMap((x): ReceiptJwk[] => {
      try {
        return [jwkOf(createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x }, format: 'jwk' }), status)];
      } catch {
        return [];
      }
    })
    .filter((jwk) => !seen.has(jwk.kid) && Boolean(seen.add(jwk.kid)));
}

/** The signer of this deployment's receipts, or null — no key, or a key it revoked itself, and then no receipts. */
export function signerOf(env: Env = process.env): ReceiptSigner | null {
  const key = privateOf(env);
  if (!key) return null;
  const jwk = jwkOf(createPublicKey(key), 'active');
  if (listedOf(env, RECEIPT_REVOKED_ENV, 'revoked').some((r) => r.kid === jwk.kid)) {
    warnOnce(`${RECEIPT_KEY_ENV} is a key named in ${RECEIPT_REVOKED_ENV}: no receipts are made.`);
    return null;
  }
  return { keyId: jwk.kid, jwk, sign: (bytes) => edSign(null, Buffer.from(bytes, 'utf8'), key).toString('base64url') };
}

/** The keys a check knows: this deployment's own and those it retired, accepted; those it revoked, named and refused. */
export function receiptKeysOf(env: Env = process.env, signer: ReceiptSigner | null = signerOf(env)): ReceiptKeys {
  const revoked = listedOf(env, RECEIPT_REVOKED_ENV, 'revoked').filter((jwk) => jwk.kid !== signer?.keyId);
  const out = new Set([signer?.keyId, ...revoked.map((jwk) => jwk.kid)]);
  const retired = listedOf(env, RECEIPT_RETIRED_ENV, 'retired').filter((jwk) => !out.has(jwk.kid));
  return keysFrom(signer?.jwk ?? null, retired, revoked);
}

/** A set of public keys: the active one, if any, and the retired — accepted — and the revoked, refused. */
export function keysFrom(active: ReceiptJwk | null, retired: readonly ReceiptJwk[] = [], revoked: readonly ReceiptJwk[] = []): ReceiptKeys {
  const all = [...(active ? [active] : []), ...retired, ...revoked.map((jwk) => ({ ...jwk, status: 'revoked' as const }))];
  const objects = new Map(all.map((jwk) => [jwk.kid, { status: jwk.status, key: createPublicKey({ key: { kty: jwk.kty, crv: jwk.crv, x: jwk.x }, format: 'jwk' }) }]));
  return {
    active,
    all,
    verify(keyId, bytes, signature) {
      const known = objects.get(keyId);
      if (!known) return 'unknown';
      if (!/^[A-Za-z0-9_-]{86}$/.test(signature)) return 'invalid';
      try {
        if (!edVerify(null, Buffer.from(bytes, 'utf8'), known.key, Buffer.from(signature, 'base64url'))) return 'invalid';
        return known.status === 'revoked' ? 'revoked' : 'valid';
      } catch {
        return 'invalid';
      }
    },
  };
}

/** How long the published set may be kept by a cache, in seconds: a change of key reaches every reader within a minute. */
export const RECEIPT_KEYS_MAX_AGE_S = 60;

/** The published set: a JWK set (RFC 7517) with each key's state. */
export const jwksOf = (keys: ReceiptKeys) => ({ keys: keys.all });

/**
 * The receipts as the environment says — the switch on and a key to sign them with — or null: either missing, every
 * answer is the one the switch off gives. The one place a server decides it (the REST, the hosted MCP server, the package).
 */
export function receiptsOf(env: Env = process.env): Readonly<{ signer: ReceiptSigner; keys: ReceiptKeys }> | null {
  const signer = receiptsOn(env) ? signerOf(env) : null;
  return signer ? { signer, keys: receiptKeysOf(env, signer) } : null;
}

/** Whether receipts are made: the switch on and a key to sign them with. */
export const receiptsLive = (env: Env = process.env): boolean => receiptsOf(env) !== null;
