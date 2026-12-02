import { test } from "node:test";
import assert from "node:assert/strict";
import { createDecipheriv, createECDH, createHmac, createPublicKey, verify } from "node:crypto";

import { vapidFrom } from "./server.ts";
import { isPushEndpoint, subscriptionOf, watchOf } from "./subscription.ts";
import { b64url, encrypt, MAX_PAYLOAD, sendPush, topicOf, vapidAuthorization } from "./webpush.ts";

/** RFC 8291 §5 and Appendix A: the example message, keys, salt and the body the RFC gives for them. */
const RFC = {
  plaintext: "When I grow up, I want to be a watermelon",
  serverPrivate: "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw",
  browserPublic: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
  browserPrivate: "q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94",
  auth: "BTBZMqHH6r4Tts7J_aSIgg",
  salt: "DGv6ra1nlYgDCS1FRnbzlw",
  body: "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN",
};
const SUB = { endpoint: "https://fcm.googleapis.com/fcm/send/abc", keys: { p256dh: RFC.browserPublic, auth: RFC.auth } };

/** The browser's side of RFC 8291, written apart from the sender: what the push message decrypts to. */
function decrypt(body, browserPrivate, auth) {
  const salt = body.subarray(0, 16);
  const idlen = body.readUInt8(20);
  const serverKey = body.subarray(21, 21 + idlen);
  const ecdh = createECDH("prime256v1");
  ecdh.setPrivateKey(browserPrivate);
  const browserKey = ecdh.getPublicKey();
  const secret = ecdh.computeSecret(serverKey);
  const hkdf = (s, ikm, info, len) => createHmac("sha256", createHmac("sha256", s).update(ikm).digest()).update(Buffer.concat([info, Buffer.from([1])])).digest().subarray(0, len);
  const ikm = hkdf(auth, secret, Buffer.concat([Buffer.from("WebPush: info\0"), browserKey, serverKey]), 32);
  const cek = hkdf(salt, ikm, Buffer.from("Content-Encoding: aes128gcm\0"), 16);
  const nonce = hkdf(salt, ikm, Buffer.from("Content-Encoding: nonce\0"), 12);
  const sealed = body.subarray(21 + idlen);
  const decipher = createDecipheriv("aes-128-gcm", cek, nonce);
  decipher.setAuthTag(sealed.subarray(sealed.length - 16));
  const plain = Buffer.concat([decipher.update(sealed.subarray(0, sealed.length - 16)), decipher.final()]);
  assert.equal(plain.at(-1), 2, "the last record's delimiter");
  return plain.subarray(0, -1).toString("utf8");
}

test("encryption gives RFC 8291's own body for the RFC's own keys and salt", () => {
  const body = encrypt(Buffer.from(RFC.plaintext), SUB, { salt: b64url.decode(RFC.salt), serverPrivateKey: b64url.decode(RFC.serverPrivate) });
  assert.equal(b64url.encode(body), RFC.body);
});

test("a fresh message every time — new salt, new server key — that the browser alone reads back", () => {
  const a = encrypt(Buffer.from('{"title":"Guard fired · BTC"}'), SUB);
  const b = encrypt(Buffer.from('{"title":"Guard fired · BTC"}'), SUB);
  assert.notEqual(a.toString("hex"), b.toString("hex"));
  assert.equal(a.readUInt32BE(16), 4096, "one record of 4096");
  assert.equal(decrypt(a, b64url.decode(RFC.browserPrivate), b64url.decode(RFC.auth)), '{"title":"Guard fired · BTC"}');
  assert.throws(() => encrypt(Buffer.alloc(MAX_PAYLOAD + 1), SUB), /over/);
});

test("VAPID: an ES256 JWT for the endpoint's origin, at most a day, that the public key verifies", () => {
  const pair = createECDH("prime256v1");
  pair.generateKeys();
  const secret = pair.getPrivateKey();
  const vapid = { subject: "mailto:ops@rxn.gg", publicKey: pair.getPublicKey().toString("base64url"), privateKey: Buffer.concat([Buffer.alloc(32 - secret.length), secret]).toString("base64url") };
  const now = Date.UTC(2026, 10, 1);
  const header = vapidAuthorization("https://fcm.googleapis.com/fcm/send/abc", vapid, now, 48 * 3600);
  const [, jwt, k] = header.match(/^vapid t=([^,]+), k=(.+)$/);
  assert.equal(k, vapid.publicKey);
  const [h, c, s] = jwt.split(".");
  assert.deepEqual(JSON.parse(b64url.decode(h).toString()), { typ: "JWT", alg: "ES256" });
  const claims = JSON.parse(b64url.decode(c).toString());
  assert.equal(claims.aud, "https://fcm.googleapis.com");
  assert.equal(claims.sub, "mailto:ops@rxn.gg");
  assert.equal(claims.exp, now / 1000 + 24 * 3600, "never more than a day");
  const raw = pair.getPublicKey();
  const key = createPublicKey({ key: { kty: "EC", crv: "P-256", x: raw.subarray(1, 33).toString("base64url"), y: raw.subarray(33).toString("base64url") }, format: "jwk" });
  assert.ok(verify("sha256", Buffer.from(`${h}.${c}`), { key, dsaEncoding: "ieee-p1363" }, b64url.decode(s)));
});

test("VAPID of a pair whose halves are not one key: signed by the private half on every Node, so the public half named does not verify it (401), never a throw", () => {
  const half = () => {
    const pair = createECDH("prime256v1");
    pair.generateKeys();
    const secret = pair.getPrivateKey();
    return { pair, d: Buffer.concat([Buffer.alloc(32 - secret.length), secret]).toString("base64url") };
  };
  const [named, signer] = [half(), half()];
  const vapid = { subject: "mailto:ops@rxn.gg", publicKey: named.pair.getPublicKey().toString("base64url"), privateKey: signer.d };
  // Node 24 refuses a JWK whose point is not its `d`'s; Node 22 took it. Neither may decide what the push service sees.
  const header = vapidAuthorization("https://fcm.googleapis.com/fcm/send/abc", vapid, Date.UTC(2026, 10, 1));
  const [, jwt, k] = header.match(/^vapid t=([^,]+), k=(.+)$/);
  assert.equal(k, vapid.publicKey, "the public half as configured");
  const [h, c, s] = jwt.split(".");
  const keyOf = (raw) => createPublicKey({ key: { kty: "EC", crv: "P-256", x: raw.subarray(1, 33).toString("base64url"), y: raw.subarray(33).toString("base64url") }, format: "jwk" });
  const verifies = (raw) => verify("sha256", Buffer.from(`${h}.${c}`), { key: keyOf(raw), dsaEncoding: "ieee-p1363" }, b64url.decode(s));
  assert.equal(verifies(named.pair.getPublicKey()), false, "the key named does not verify it: the push service's 401");
  assert.equal(verifies(signer.pair.getPublicKey()), true, "the private half signed it");
  assert.throws(() => vapidAuthorization("https://fcm.googleapis.com/fcm/send/abc", { ...vapid, privateKey: Buffer.alloc(32, 0xff).toString("base64url") }), "a private key off the curve is still thrown");
});

test("sending: one POST to the push service with the encrypted body and its headers; a dropped subscription is «gone»", async () => {
  const pair = createECDH("prime256v1");
  pair.generateKeys();
  const secret = pair.getPrivateKey();
  const vapid = { subject: "mailto:ops@rxn.gg", publicKey: pair.getPublicKey().toString("base64url"), privateKey: Buffer.concat([Buffer.alloc(32 - secret.length), secret]).toString("base64url") };
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    return new Response(null, { status: calls.length === 1 ? 201 : 410 });
  };
  const first = await sendPush(SUB, '{"title":"x"}', vapid, { fetchImpl, urgency: "high", topic: "liquidation:xyz:TSLA", ttl: 600 });
  assert.deepEqual(first, { ok: true, status: 201, gone: false });
  const { url, init } = calls[0];
  assert.equal(url, SUB.endpoint);
  assert.equal(init.method, "POST");
  assert.equal(init.redirect, "error", "a push service never sends the server elsewhere");
  assert.equal(init.headers["Content-Encoding"], "aes128gcm");
  assert.equal(init.headers.TTL, "600");
  assert.equal(init.headers.Urgency, "high");
  assert.equal(init.headers.Topic, "liquidation-xyz-TSLA");
  assert.match(init.headers.Authorization, /^vapid t=[\w-]+\.[\w-]+\.[\w-]+, k=/);
  assert.equal(decrypt(Buffer.from(init.body), b64url.decode(RFC.browserPrivate), b64url.decode(RFC.auth)), '{"title":"x"}');
  assert.deepEqual(await sendPush(SUB, "{}", vapid, { fetchImpl }), { ok: false, status: 410, gone: true });
  await assert.rejects(sendPush({ ...SUB, endpoint: "https://169.254.169.254/latest" }, "{}", vapid, { fetchImpl }), /not a push service/);
  assert.equal(topicOf("price:abcd/ef+gh=="), "price-abcd-ef-gh--");
  assert.equal(topicOf("x".repeat(50)).length, 32);
});

test("only real push services: the server never posts to an address a request named", () => {
  for (const url of [
    "https://fcm.googleapis.com/fcm/send/abc",
    "https://updates.push.services.mozilla.com/wpush/v2/abc",
    "https://web.push.apple.com/QGx",
    "https://wns2-par02p.notify.windows.com/w/?token=abc",
  ]) {
    assert.equal(isPushEndpoint(url), true, url);
  }
  for (const url of [
    "http://fcm.googleapis.com/fcm/send/abc",
    "https://fcm.googleapis.com.evil.example/x",
    "https://evil.example/fcm.googleapis.com",
    "https://user:pass@fcm.googleapis.com/x",
    "https://fcm.googleapis.com:8443/x",
    "https://localhost/x",
    "https://169.254.169.254/latest/meta-data",
    "https://notify.windows.com.evil.example/x",
    "javascript:alert(1)",
    "",
    42,
  ]) {
    assert.equal(isPushEndpoint(url), false, String(url));
  }
});

test("a subscription is checked: real keys of the right sizes; the body of /api/push with its watch", () => {
  assert.deepEqual(subscriptionOf(SUB), SUB);
  assert.equal(subscriptionOf({ ...SUB, keys: { ...SUB.keys, auth: "AAAA" } }), null, "auth must be 16 bytes");
  assert.equal(subscriptionOf({ ...SUB, keys: { ...SUB.keys, p256dh: Buffer.alloc(65, 3).toString("base64url") } }), null, "an uncompressed point");
  assert.equal(subscriptionOf({ ...SUB, endpoint: "https://evil.example/x" }), null);
  assert.equal(subscriptionOf(null), null);
  const watch = watchOf({ subscription: SUB, address: "0xABCDEF0123456789abcdef0123456789ABCDEF01", prices: [{ id: "abcd1234", coin: "BTC", op: "above", level: 1, at: 1 }, { bad: true }], previous: "https://evil.example/x" });
  assert.equal(watch.address, "0xabcdef0123456789abcdef0123456789abcdef01");
  assert.equal(watch.prices.length, 1);
  assert.equal(watch.previous, null, "a previous endpoint is a push service too, or nothing");
  assert.equal(watchOf({ subscription: SUB, address: "nope" }).address, null);
  assert.equal(watchOf({ address: "0x" }), null);
});

test("push is off until the account holder's three variables are there and well formed", () => {
  const pair = createECDH("prime256v1");
  pair.generateKeys();
  const env = {
    NEXT_PUBLIC_RXN_VAPID_KEY: pair.getPublicKey().toString("base64url"),
    RXN_VAPID_PRIVATE_KEY: Buffer.concat([Buffer.alloc(32 - pair.getPrivateKey().length), pair.getPrivateKey()]).toString("base64url"),
    RXN_VAPID_SUBJECT: "mailto:ops@rxn.gg",
  };
  assert.ok(vapidFrom(env));
  assert.equal(vapidFrom({}), null);
  assert.equal(vapidFrom({ ...env, RXN_VAPID_SUBJECT: "ops" }), null);
  assert.equal(vapidFrom({ ...env, RXN_VAPID_PRIVATE_KEY: "short" }), null);
  assert.equal(vapidFrom({ ...env, NEXT_PUBLIC_RXN_VAPID_KEY: env.RXN_VAPID_PRIVATE_KEY }), null);
});
