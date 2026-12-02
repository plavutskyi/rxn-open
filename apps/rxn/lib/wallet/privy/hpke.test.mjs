import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { hpkeKeys, hpkeOpen } from "./hpke.ts";
import { keyOf, exportPayload } from "./export-shape.ts";

/**
 * One message sealed by `@hpke/core` — the library Privy's own guide decrypts an exported key with — to a made-up
 * recipient, with a made-up key of a made-up wallet as its text (`fixtures/hpke-sealed.json`): the page's own opening
 * reads the same text, and refuses the message once any part of it is changed.
 */
const sealed = JSON.parse(readFileSync(new URL("./fixtures/hpke-sealed.json", import.meta.url), "utf8"));
const bytes = (b64) => Uint8Array.from(Buffer.from(b64, "base64"));
const P256 = { name: "ECDH", namedCurve: "P-256" };

async function recipient() {
  return {
    privateKey: await crypto.subtle.importKey("pkcs8", bytes(sealed.recipient.pkcs8), P256, false, ["deriveBits"]),
    publicKey: await crypto.subtle.importKey("spki", bytes(sealed.recipient.spki), P256, true, []),
  };
}

test("a message sealed by another library opens to the same text — RFC 9180, P-256 · HKDF-SHA256 · ChaCha20-Poly1305", async () => {
  const opened = await hpkeOpen(await recipient(), bytes(sealed.encapsulated_key), bytes(sealed.ciphertext));
  assert.equal(new TextDecoder().decode(opened), sealed.plain);
});

test("a changed byte anywhere — the message, its tag, the sender's point — opens nothing", async () => {
  const pair = await recipient();
  const enc = bytes(sealed.encapsulated_key);
  const ct = bytes(sealed.ciphertext);
  for (const at of [0, 5, ct.length - 17, ct.length - 1]) {
    const bad = ct.slice();
    bad[at] ^= 1;
    await assert.rejects(hpkeOpen(pair, enc, bad), `the message's byte ${at}`);
  }
  await assert.rejects(hpkeOpen(pair, enc, ct.slice(0, ct.length - 1)), "a message cut short");
  // Another point of the curve in the sender's place: a key of our own making, so the exchange itself succeeds.
  const other = await crypto.subtle.generateKey(P256, true, ["deriveBits"]);
  const otherPoint = new Uint8Array(await crypto.subtle.exportKey("raw", other.publicKey));
  await assert.rejects(hpkeOpen(pair, otherPoint, ct), "another sender's point");
  await assert.rejects(hpkeOpen(other, enc, ct), "another receiver's key");
});

test("the key schedule takes only a P-256 exchange: thirty-two bytes shared, two uncompressed points", () => {
  const point = new Uint8Array(65);
  point[0] = 4;
  assert.throws(() => hpkeKeys(new Uint8Array(31), point, point));
  assert.throws(() => hpkeKeys(new Uint8Array(32), point.slice(0, 33), point));
  const compressed = point.slice();
  compressed[0] = 2;
  assert.throws(() => hpkeKeys(new Uint8Array(32), compressed, point));
  const keys = hpkeKeys(new Uint8Array(32), point, point);
  assert.equal(keys.key.length, 32);
  assert.equal(keys.nonce.length, 12);
  assert.notDeepEqual(hpkeKeys(new Uint8Array(32), point, point, Uint8Array.of(1)).key, keys.key, "another info, another key");
});

test("what was opened is a wallet's key only as 32 bytes of hex — with or without 0x — and nothing else", () => {
  assert.equal(keyOf(new TextEncoder().encode(sealed.plain)), sealed.plain);
  assert.equal(keyOf(new TextEncoder().encode(sealed.plain.slice(2))), sealed.plain, "written with 0x either way");
  assert.equal(keyOf(new TextEncoder().encode(` ${sealed.plain.toUpperCase().replace("0X", "0x")}\n`)), sealed.plain);
  for (const bad of ["", "0x12", "hello", `${sealed.plain}00`, "0x" + "g".repeat(64), "0x" + "0".repeat(64)]) assert.equal(keyOf(new TextEncoder().encode(bad)), null, bad);
});

test("the export is asked with the request's own bytes signed: the address, the method, the app, an expiry, the body — in canonical JSON", () => {
  const payload = exportPayload({ url: "https://auth.privy.io/api/v1/wallets/w1/export", appId: "cmwmk0gia001v0gjulymxp4lp", expiry: "1800000000000", recipient: "AAAA" });
  assert.equal(
    payload,
    '{"body":{"encryption_type":"HPKE","recipient_public_key":"AAAA"},"headers":{"privy-app-id":"cmwmk0gia001v0gjulymxp4lp","privy-request-expiry":"1800000000000"},"method":"POST","url":"https://auth.privy.io/api/v1/wallets/w1/export","version":1}',
  );
});
