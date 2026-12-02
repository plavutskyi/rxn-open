/**
 * Web Push from RXN's server, on Node's own crypto — no package: a message encrypted for one browser
 * (RFC 8291, `aes128gcm` of RFC 8188) and signed for the push service with the server's VAPID key (RFC 8292).
 *
 * Nothing here holds a key: the caller passes the VAPID pair from the server's environment (`RXN_VAPID_PRIVATE_KEY`,
 * `NEXT_PUBLIC_RXN_VAPID_KEY`, `RXN_VAPID_SUBJECT` — an owner's step), and the subscription from the store. Server
 * only. Relative imports only: `node --test` imports this module directly.
 */

import { createCipheriv, createECDH, createHmac, createPrivateKey, randomBytes, sign } from 'node:crypto';
import { isPushEndpoint, sealable, type PushSubscriptionData } from './subscription.ts';

export type Vapid = Readonly<{
  /** `mailto:` or `https:` — whom the push service may reach about this sender. */
  subject: string;
  /** The uncompressed P-256 public key, base64url (65 bytes) — the same the browser subscribed with. */
  publicKey: string;
  /** The P-256 private key, base64url (32 bytes). */
  privateKey: string;
}>;

/** The largest message RXN sends: push services take 4096 bytes of body, the header and the tag included. */
export const MAX_PAYLOAD = 3_000;
/** One record holds the whole message (RFC 8188 §2): its size as written in the header. */
const RECORD_SIZE = 4_096;

export const b64url = {
  encode: (bytes: Uint8Array): string => Buffer.from(bytes).toString('base64url'),
  decode: (text: string): Buffer => Buffer.from(text, 'base64url'),
};

const utf8 = (text: string) => Buffer.from(text, 'utf8');

/** HKDF with SHA-256 (RFC 5869), as RFC 8291 uses it: one block is enough for every length it asks for. */
function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, length: number): Buffer {
  const prk = createHmac('sha256', salt).update(ikm).digest();
  return createHmac('sha256', prk).update(info).update(Buffer.from([1])).digest().subarray(0, length);
}

export type EncryptOptions = Readonly<{
  /** For tests only: the RFC's own values. A message always gets a fresh salt and a fresh server key otherwise. */
  salt?: Uint8Array;
  serverPrivateKey?: Uint8Array;
}>;

/**
 * The message as the browser alone can read it (RFC 8291 §3–4): a fresh key pair and salt, the shared secret with the
 * browser's key mixed with its auth secret, then one `aes128gcm` record with the last-record delimiter and no padding.
 */
export function encrypt(payload: Uint8Array, subscription: PushSubscriptionData, options: EncryptOptions = {}): Buffer {
  if (payload.length > MAX_PAYLOAD) throw new Error(`push payload of ${payload.length} bytes is over ${MAX_PAYLOAD}`);
  const browserKey = b64url.decode(subscription.keys.p256dh);
  const auth = b64url.decode(subscription.keys.auth);
  const salt = Buffer.from(options.salt ?? randomBytes(16));
  const server = createECDH('prime256v1');
  if (options.serverPrivateKey) server.setPrivateKey(Buffer.from(options.serverPrivateKey));
  else server.generateKeys();
  const serverKey = server.getPublicKey();
  const secret = server.computeSecret(browserKey);
  const ikm = hkdf(auth, secret, Buffer.concat([utf8('WebPush: info\0'), browserKey, serverKey]), 32);
  const cek = hkdf(salt, ikm, utf8('Content-Encoding: aes128gcm\0'), 16);
  const nonce = hkdf(salt, ikm, utf8('Content-Encoding: nonce\0'), 12);
  const cipher = createCipheriv('aes-128-gcm', cek, nonce);
  const sealed = Buffer.concat([cipher.update(Buffer.concat([Buffer.from(payload), Buffer.from([2])])), cipher.final(), cipher.getAuthTag()]);
  const header = Buffer.alloc(16 + 4 + 1);
  salt.copy(header, 0);
  header.writeUInt32BE(RECORD_SIZE, 16);
  header.writeUInt8(serverKey.length, 20);
  return Buffer.concat([header, serverKey, sealed]);
}

/**
 * The push service's proof of who sends (RFC 8292): a JWT for the endpoint's origin, signed ES256 with the VAPID key,
 * good for at most a day (`ttlSeconds`, 12 hours by default).
 *
 * Signed with the private half alone; `k` names the public half as configured. The point the key is imported with is
 * the one `d` makes, never the configured one: Node 24 refuses a JWK whose `x`, `y` are not `d`'s
 * (`ERR_CRYPTO_INVALID_JWK`) where Node 22 signed with it. So a pair whose halves are not one key (`vapidFrom` keeps push
 * off for it; a build from before that check) signs on every Node, and every push service answers 401 — the refusal
 * `watch.ts` keeps the rows for and says to the admin — instead of a throw on each message that says nothing.
 */
export function vapidAuthorization(endpoint: string, vapid: Vapid, now: number = Date.now(), ttlSeconds = 12 * 3_600): string {
  const publicKey = b64url.decode(vapid.publicKey);
  if (publicKey.length !== 65 || publicKey[0] !== 4) throw new Error('VAPID public key is not an uncompressed P-256 point');
  const own = createECDH('prime256v1');
  own.setPrivateKey(b64url.decode(vapid.privateKey));
  const point = own.getPublicKey();
  const key = createPrivateKey({
    key: { kty: 'EC', crv: 'P-256', d: vapid.privateKey, x: b64url.encode(point.subarray(1, 33)), y: b64url.encode(point.subarray(33, 65)) },
    format: 'jwk',
  });
  const header = b64url.encode(utf8(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = b64url.encode(utf8(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + Math.min(ttlSeconds, 24 * 3_600), sub: vapid.subject })));
  const signature = sign('sha256', utf8(`${header}.${claims}`), { key, dsaEncoding: 'ieee-p1363' });
  return `vapid t=${header}.${claims}.${b64url.encode(signature)}, k=${vapid.publicKey}`;
}

export type PushResult = Readonly<{
  ok: boolean;
  /** The push service's answer; `UNSEALABLE` (0) — none asked: no message can be encrypted for the subscription. */
  status: number;
  /**
   * The push service will never take a message for this subscription (`GONE`), or no message can ever be encrypted for
   * it (`UNSEALABLE`): the store forgets it.
   */
  gone: boolean;
}>;

/**
 * No push service asked: the subscription's keys are no key a message can be encrypted for (`sealable` of
 * `subscription.ts`) — a row kept before `/api/push` checked the browser's key was a point of P-256. Its end, never RXN's
 * fault: every row has the same check at `/api/push`.
 */
export const UNSEALABLE = 0;

/**
 * What a push service answers for a subscription that will never take a message from this server: 404, 410 — the
 * browser dropped it (RFC 8030 §7.3); 403 — it was made with another server's key (RFC 8292 §4.2).
 */
export const GONE = new Set([403, 404, 410]);

/**
 * What a push service answers about the request rather than the subscription: 400 — the request is malformed; 401 —
 * its VAPID signature does not verify (RFC 8292 §4.2: a pair whose halves are not one key); 413 — the message is too
 * large. The same answer from most of a run's browsers is RXN's own fault, and no row goes for it (`watch.ts`); from a
 * few, it is theirs. A 429 or a 5xx is the service's own trouble, never the subscription's: tried again the next minute.
 */
export const REFUSED = new Set([400, 401, 413]);

export type SendOptions = Readonly<{
  /** How long the push service keeps the message for a browser that is off, in seconds. */
  ttl?: number;
  /** `high` wakes a phone at once: the Guard and the liquidation. */
  urgency?: 'very-low' | 'low' | 'normal' | 'high';
  /** A newer message under the same topic replaces one not yet delivered. */
  topic?: string;
  /** How long the push service may take to answer: past it, not delivered (4 s by default). */
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
  now?: number;
}>;

/** A topic as push services take it: up to 32 characters of the base64url alphabet. */
export function topicOf(tag: string): string {
  return tag.replace(/[^A-Za-z0-9_-]/g, '-').slice(0, 32);
}

/**
 * Sends one message to one browser. Only to a known push service: a stored endpoint never sends the server elsewhere.
 * A subscription no message can be encrypted for is gone before any push service is asked (`UNSEALABLE`); a failure of
 * RXN's own — a VAPID key, a message too large — is thrown, and no row goes for it.
 */
export async function sendPush(subscription: PushSubscriptionData, payload: string, vapid: Vapid, options: SendOptions = {}): Promise<PushResult> {
  if (!isPushEndpoint(subscription.endpoint)) throw new Error('not a push service');
  if (!sealable(subscription.keys)) return { ok: false, status: UNSEALABLE, gone: true };
  const body = encrypt(utf8(payload), subscription);
  const headers: Record<string, string> = {
    Authorization: vapidAuthorization(subscription.endpoint, vapid, options.now),
    'Content-Encoding': 'aes128gcm',
    'Content-Type': 'application/octet-stream',
    TTL: String(Math.max(0, Math.floor(options.ttl ?? 3_600))),
    Urgency: options.urgency ?? 'normal',
  };
  if (options.topic) headers.Topic = topicOf(options.topic);
  const response = await (options.fetchImpl ?? fetch)(subscription.endpoint, { method: 'POST', headers, body: new Uint8Array(body), redirect: 'error', signal: AbortSignal.timeout(options.timeoutMs ?? 4_000) });
  return { ok: response.ok, status: response.status, gone: GONE.has(response.status) };
}
