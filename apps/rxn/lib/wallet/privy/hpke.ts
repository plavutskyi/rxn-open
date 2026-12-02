/**
 * Opening what Privy seals for the person alone: a wallet's key leaves Privy's enclave only encrypted to a key
 * the person's own page made a moment before — Hybrid Public Key Encryption (RFC 9180), base mode, one message:
 *
 * - KEM  — DHKEM(P-256, HKDF-SHA256) (`0x0010`);
 * - KDF  — HKDF-SHA256 (`0x0001`);
 * - AEAD — ChaCha20-Poly1305 (`0x0003`).
 *
 * Only the opening side is here, and only what one sealed message needs: the shared secret from the sender's one-time
 * key and the page's own (the curve's arithmetic is the browser's, WebCrypto), the key schedule, and the message opened
 * under its first nonce. A wrong key, a changed byte, a message for another suite — the cipher refuses, and nothing is
 * shown.
 *
 * The test opens a message sealed by `@hpke/core` — the library Privy's own guide decrypts with — and refuses each of
 * its bytes changed (`hpke.test.mjs`).
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { chacha20poly1305 } from '@noble/ciphers/chacha';
import { expand, extract } from '@noble/hashes/hkdf';
import { sha256 } from '@noble/hashes/sha2';

const KEM_ID = 0x0010;
const KDF_ID = 0x0001;
const AEAD_ID = 0x0003;
/** The lengths the suite fixes: a P-256 point as it travels, the shared secret, the cipher's key and nonce. */
const POINT = 65;
const SECRET = 32;
const KEY = 32;
const NONCE = 12;

const ASCII = (text: string): Uint8Array => Uint8Array.from(text, (c) => c.charCodeAt(0));
const i2osp = (value: number, length: number): Uint8Array => Uint8Array.from({ length }, (_, i) => (value >> (8 * (length - 1 - i))) & 0xff);
const concat = (...parts: readonly Uint8Array[]): Uint8Array => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
};

const VERSION = ASCII('HPKE-v1');
const KEM_SUITE = concat(ASCII('KEM'), i2osp(KEM_ID, 2));
const HPKE_SUITE = concat(ASCII('HPKE'), i2osp(KEM_ID, 2), i2osp(KDF_ID, 2), i2osp(AEAD_ID, 2));
const EMPTY = new Uint8Array(0);

const labeledExtract = (suite: Uint8Array, salt: Uint8Array, label: string, ikm: Uint8Array): Uint8Array => extract(sha256, concat(VERSION, suite, ASCII(label), ikm), salt);
const labeledExpand = (suite: Uint8Array, prk: Uint8Array, label: string, info: Uint8Array, length: number): Uint8Array => expand(sha256, prk, concat(i2osp(length, 2), VERSION, suite, ASCII(label), info), length);

/**
 * The cipher's key and first nonce, from what the two keys share (`dh`, the x-coordinate), the sender's one-time point
 * (`enc`) and the receiver's own (`pkR`), both uncompressed — RFC 9180 §4.1 (`Decap`) and §5.1 (`KeySchedule`, base mode).
 */
export function hpkeKeys(dh: Uint8Array, enc: Uint8Array, pkR: Uint8Array, info: Uint8Array = EMPTY): Readonly<{ key: Uint8Array; nonce: Uint8Array }> {
  if (dh.length !== SECRET || enc.length !== POINT || pkR.length !== POINT || enc[0] !== 4 || pkR[0] !== 4) throw new Error('Not a P-256 exchange.');
  const shared = labeledExpand(KEM_SUITE, labeledExtract(KEM_SUITE, EMPTY, 'eae_prk', dh), 'shared_secret', concat(enc, pkR), SECRET);
  const context = concat(Uint8Array.of(0), labeledExtract(HPKE_SUITE, EMPTY, 'psk_id_hash', EMPTY), labeledExtract(HPKE_SUITE, EMPTY, 'info_hash', info));
  const secret = labeledExtract(HPKE_SUITE, shared, 'secret', EMPTY);
  return { key: labeledExpand(HPKE_SUITE, secret, 'key', context, KEY), nonce: labeledExpand(HPKE_SUITE, secret, 'base_nonce', context, NONCE) };
}

/** A sealed message opened under the suite's cipher: its first nonce, no associated data. Throws when it does not open. */
export function hpkeOpenWith(keys: Readonly<{ key: Uint8Array; nonce: Uint8Array }>, ciphertext: Uint8Array, aad: Uint8Array = EMPTY): Uint8Array {
  return chacha20poly1305(keys.key, keys.nonce, aad).decrypt(ciphertext);
}

type Subtle = Pick<SubtleCrypto, 'importKey' | 'deriveBits' | 'exportKey'>;

/**
 * Open one message sealed to `pair` — the page's own P-256 key, made for this one message. `enc` is the sender's
 * one-time point as it came, `ciphertext` the message with its tag. Throws when it does not open.
 */
export async function hpkeOpen(pair: CryptoKeyPair, enc: Uint8Array, ciphertext: Uint8Array, subtle: Subtle = crypto.subtle): Promise<Uint8Array> {
  const sender = await subtle.importKey('raw', enc as BufferSource, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const dh = new Uint8Array(await subtle.deriveBits({ name: 'ECDH', public: sender }, pair.privateKey, 256));
  const pkR = new Uint8Array(await subtle.exportKey('raw', pair.publicKey));
  return hpkeOpenWith(hpkeKeys(dh, enc, pkR), ciphertext);
}
