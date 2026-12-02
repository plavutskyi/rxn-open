/**
 * The trail of an answer's reads, the receipt's digest, its Ed25519 signature and its check, alone. Outside a
 * trail nothing is written; inside, each read once with when it was answered and whether it was kept; nested trails
 * write into the one around them; the digest is SHA-256 of the answer's RFC 8785 JSON whatever its keys' order; the
 * signature holds over the receipt — whole or short — and breaks with any change; a key comes only from the environment
 * and the check knows the retired ones; a record that never changes is named for the check, a figure that moves is not
 * called fixed. Every key here is made by the test itself.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, createPublicKey, generateKeyPairSync, verify } from "node:crypto";

import { canonicalJson } from "../../engine/canonical-json.ts";
import { createHlReader } from "./hl.ts";
import { checkOf, digestOf, kindOf, MAX_RECEIPT_READS, readsDigestOf, receiptIdOf, receiptOf, requestOf, restamp, shortOf, signedBytesOf, signReceipt } from "./receipt.ts";
import { jwksOf, keyIdOf, receiptKeysOf, receiptsLive, signerOf } from "./receipt-key.ts";
import { noteRead, traced, tracing, untraced } from "./trail.ts";
import { figureIn, formed } from "./verify.ts";

const answer = (body) => new Response(JSON.stringify(body?.type === "l2Book" ? { coin: body.coin, time: 1, levels: [[{ px: "99", sz: "1", n: 1 }], [{ px: "101", sz: "1", n: 1 }]] } : body?.type === "fundingHistory" ? [{ coin: body.coin, fundingRate: "0.0000125", premium: "0", time: 7_200_005 }] : [{ universe: [] }, []]), { headers: { "content-type": "application/json" } });

/** A fresh key, as the deployment's environment would hold it: PKCS#8 DER in base64, or PEM. */
function keyEnv(form = "der") {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  const value = form === "pem" ? privateKey.export({ type: "pkcs8", format: "pem" }) : privateKey.export({ type: "pkcs8", format: "der" }).toString("base64");
  return { env: { RXN_RECEIPTS: "1", RXN_RECEIPT_KEY: value }, x: publicKey.export({ format: "jwk" }).x };
}

const DOOR = { network: "mainnet", api: "https://api.hyperliquid.xyz", verify: "verify_receipt" };

test("the trail: nothing outside one; inside, each read with its time and whether it was kept; nested trails write outward; untraced writes nothing", async () => {
  let t = 1_000;
  const hl = createHlReader({ network: "mainnet", fetch: async (_, init) => answer(JSON.parse(init.body)), now: () => t, budget: 1e9 });
  assert.equal(tracing(), false);
  await hl.info({ type: "metaAndAssetCtxs" });
  const outer = [];
  const inner = [];
  await traced(outer, async () => {
    assert.equal(tracing(), true);
    t = 2_000;
    await hl.info({ type: "metaAndAssetCtxs" });
    await traced(inner, () => hl.info({ type: "l2Book", coin: "BTC" }));
    await untraced(() => hl.info({ type: "l2Book", coin: "ETH" }));
    await hl.info({ type: "fundingHistory", coin: "BTC", startTime: 0, endTime: 2_000 });
  });
  assert.deepEqual(outer.slice(0, 2), [
    { request: { type: "metaAndAssetCtxs" }, readAt: 1_000, cached: true },
    { request: { type: "l2Book", coin: "BTC" }, readAt: 2_000, cached: false },
  ]);
  assert.deepEqual(inner, [{ request: { type: "l2Book", coin: "BTC" }, readAt: 2_000, cached: false }]);
  assert.deepEqual(outer[2].answer, [{ coin: "BTC", fundingRate: "0.0000125", premium: "0", time: 7_200_005 }], "a record that never changes is kept beside its read");
  assert.equal("answer" in outer[0] || "answer" in outer[1], false, "a list or a book is never kept");
  noteRead({ type: "x" }, 0, false);
});

test("the digest: SHA-256 of the answer's RFC 8785 JSON, keys in any order, the receipt left out; a different answer, another digest", () => {
  const a = digestOf({ b: 1, a: [1, { y: 2, x: null }], 10: "ten", 2: "two" });
  assert.match(a, /^sha256:[0-9a-f]{64}$/);
  assert.equal(a, `sha256:${createHash("sha256").update('{"10":"ten","2":"two","a":[1,{"x":null,"y":2}],"b":1}').digest("hex")}`, "integer keys sort as text");
  assert.equal(digestOf({ a: [1, { x: null, y: 2 }], 2: "two", b: 1, 10: "ten", receipt: { any: "thing" } }), a);
  assert.notEqual(digestOf({ a: [1, { x: null, y: 2 }], b: 2 }), a);
  assert.equal(digestOf({ a: undefined, b: Number.NaN }), digestOf({ b: null }), "as the caller receives it");
});

test("the receipt: one line a question, the oldest answer of it, at most so many listed and held by their digest; its age from the oldest; stale past the tool's keeping", () => {
  const notes = Array.from({ length: MAX_RECEIPT_READS + 3 }, (_, i) => ({ request: { type: "l2Book", coin: `C${i}` }, readAt: 10_000 + i, cached: false }));
  notes.push({ request: { coin: "C0", type: "l2Book" }, readAt: 5_000, cached: true });
  const r = receiptOf({ tool: "get_order_book", door: DOOR, args: {}, data: { coin: "C0", mid: 100, time: new Date(4_000).toISOString() }, notes, now: 135_000 });
  assert.equal(r.format, "rxn-receipt/2");
  assert.equal(r.reads.length, MAX_RECEIPT_READS);
  assert.equal(r.readsMore, 3);
  assert.equal(r.readsDigest, `sha256:${createHash("sha256").update(canonicalJson(r.reads)).digest("hex")}`);
  assert.deepEqual(r.reads[0], { request: { type: "l2Book", coin: "C0" }, readAt: new Date(5_000).toISOString(), cached: false });
  assert.equal(r.readAt, new Date(5_000).toISOString());
  assert.deepEqual(r.fresh, { ageSeconds: 130, cached: false, staleAfterSeconds: 120, stale: true });
  assert.equal(r.venueTime, new Date(4_000).toISOString());
  assert.deepEqual(r.check, { pick: "book", coin: "C0", kind: "moving", path: "mid", value: 100, form: "sig8", request: { type: "l2Book", coin: "C0" } });
  assert.equal(receiptOf({ tool: "elysium_network", door: DOOR, args: {}, data: { block: { height: 4_242, at: null } }, notes: [], now: 1 }).block, 4_242, "Elysium's height");
});

test("the key: only from the environment, Ed25519 only, DER or PEM; its id is anyone's to recount; the retired ones published beside it", () => {
  for (const form of ["der", "pem"]) {
    const { env, x } = keyEnv(form);
    const signer = signerOf(env);
    assert.equal(signer.keyId, keyIdOf(Buffer.from(x, "base64url")));
    assert.match(signer.keyId, /^ed25519-[0-9a-f]{16}$/);
    assert.equal(signer.jwk.x, x);
    assert.equal(receiptsLive(env), true, form);
  }
  const warn = console.warn;
  console.warn = () => {};
  try {
    assert.equal(signerOf({ RXN_RECEIPT_KEY: generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey.export({ type: "pkcs8", format: "der" }).toString("base64") }), null, "another curve is no key");
    assert.equal(signerOf({ RXN_RECEIPT_KEY: "not a key" }), null);
  } finally {
    console.warn = warn;
  }
  assert.equal(signerOf({}), null);
  assert.equal(receiptsLive({ RXN_RECEIPTS: "1" }), false, "the switch on and no key: no receipts");
  assert.equal(receiptsLive({ ...keyEnv().env, RXN_RECEIPTS: "0" }), false, "a key and the switch off: no receipts");
  const old = keyEnv();
  const now = keyEnv();
  const keys = receiptKeysOf({ ...now.env, RXN_RECEIPT_RETIRED_KEYS: ` ${old.x},nonsense,${now.x}` });
  assert.deepEqual(jwksOf(keys).keys.map((k) => [k.x, k.status]), [[now.x, "active"], [old.x, "retired"]], "the active key once, the retired after it, nonsense dropped");
  for (const jwk of jwksOf(keys).keys) assert.equal(createPublicKey({ key: jwk, format: "jwk" }).asymmetricKeyType, "ed25519", "each loads as it is published");
});

test("the signature: Ed25519 over the format, a line feed and the RFC 8785 JSON without signature, reads and link — the whole receipt and its short form alike; any change breaks it", () => {
  const { env } = keyEnv();
  const signer = signerOf(env);
  const keys = receiptKeysOf(env, signer);
  const notes = [{ request: { type: "l2Book", coin: "BTC" }, readAt: 1_000, cached: false }];
  const receipt = signReceipt(receiptOf({ tool: "get_order_book", door: DOOR, args: {}, data: { coin: "BTC", mid: 100 }, notes, now: 2_000 }), signer);
  assert.equal(receipt.key, signer.keyId);
  const { signature, reads, ...signed } = receipt;
  assert.equal(reads.length, 1);
  const bytes = `rxn-receipt/2\n${canonicalJson(signed)}`;
  assert.equal(signedBytesOf(receipt), bytes);
  /* What anyone does with node:crypto alone and the published key. */
  assert.equal(verify(null, Buffer.from(bytes), createPublicKey({ key: signer.jwk, format: "jwk" }), Buffer.from(signature, "base64url")), true);
  assert.equal(keys.verify(receipt.key, signedBytesOf(receipt), signature), "valid");
  const short = shortOf(receipt, `https://rxn.gg/api/receipts/${receiptIdOf(receipt)}`);
  assert.equal("reads" in short, false);
  assert.equal(keys.verify(short.key, signedBytesOf(short), short.signature), "valid", "the short form, the same signature");
  assert.equal(readsDigestOf(reads), short.readsDigest, "its reads by their digest");
  assert.match(receiptIdOf(receipt), /^[0-9a-f]{32}$/);
  for (const changed of [{ ...receipt, digest: digestOf({ coin: "BTC", mid: 101 }) }, { ...receipt, readAt: new Date(0).toISOString() }, { ...receipt, check: { ...receipt.check, value: 101 } }, { ...receipt, extra: 1 }]) assert.equal(keys.verify(changed.key, signedBytesOf(changed), changed.signature), "invalid");
  assert.equal(keys.verify("ed25519-0000000000000000", bytes, signature), "unknown");
  assert.equal(keys.verify(receipt.key, bytes, "short"), "invalid");
  /* Served again later: its age and that it was kept — and signed again, the answer the same. */
  const later = restamp(receipt, 32_000, signer);
  assert.deepEqual([later.fresh.ageSeconds, later.fresh.cached, later.digest], [31, true, receipt.digest]);
  assert.equal(keys.verify(later.key, signedBytesOf(later), later.signature), "valid");
});

test("the check: a closed candle, a funding payment, a fill are fixed — named even when the answer prints none; a price, an open candle, a position move", () => {
  const H = 3_600_000;
  assert.equal(kindOf({ pick: "candle", coin: "BTC", interval: "1h", time: 0 }, H), "fixed");
  assert.equal(kindOf({ pick: "candle", coin: "BTC", interval: "1h", time: 0 }, H - 1), "moving", "still open when it was read");
  assert.equal(kindOf({ pick: "candle", coin: "BTC", interval: "1M", time: 0 }, 1e12), "moving", "a month is not of one length");
  for (const pick of [{ pick: "market", coin: "BTC", field: "price" }, { pick: "book", coin: "BTC" }, { pick: "position", user: "0xab", coin: "BTC" }]) assert.equal(kindOf(pick, 1e12), "moving", pick.pick);
  /* get_candles: the last candle closed when it was read, not the open one after it. */
  const candles = [0, 1, 2].map((i) => ({ time: new Date(i * H).toISOString(), close: 100 + i }));
  const notes = [{ request: { type: "candleSnapshot", req: { coin: "BTC", interval: "1h", startTime: 0, endTime: 2.5 * H } }, readAt: 2.5 * H, cached: false }];
  const c = checkOf("get_candles", { interval: "1h" }, { coin: "BTC", candles }, notes, 2.5 * H);
  assert.deepEqual([c.kind, c.path, c.value, c.time], ["fixed", "candles[1].close", 101, H]);
  /* get_funding prints only funding now: the latest payment of its reads is named instead, by Hyperliquid's own figure. */
  const funding = [{ request: { type: "fundingHistory", coin: "BTC", startTime: 0, endTime: 3 * H }, readAt: 3 * H, cached: false, answer: [{ coin: "BTC", fundingRate: "0.00001", premium: "0", time: H + 5 }, { coin: "BTC", fundingRate: "-0.000002", premium: "0", time: 2 * H + 7 }] }];
  const f = checkOf("get_funding", {}, { coin: "BTC", now: { hourlyPct: 0.001 } }, funding, 3 * H);
  assert.deepEqual(f, { pick: "funding", coin: "BTC", time: 2 * H + 7, kind: "fixed", path: null, value: -0.000002, form: "raw", request: { type: "fundingHistory", coin: "BTC", startTime: 2 * H + 7, endTime: 2 * H + 7 } });
  assert.equal(figureIn(f, funding[0].answer), -0.000002);
  /* A fill: an account's own, by its id and time. */
  const fills = [{ request: { type: "userFillsByTime", user: "0xAB", startTime: 0, endTime: 9 }, readAt: 9, cached: false, answer: [{ coin: "BTC", px: "100.5", sz: "1", time: 7, tid: 42 }, { coin: "BTC", px: "99", sz: "1", time: 3, tid: 41 }] }];
  const fill = checkOf("recall_trades", {}, { trades: [] }, fills, 10);
  assert.deepEqual([fill.pick, fill.user, fill.time, fill.tid, fill.value, fill.kind], ["fill", "0xab", 7, 42, 100.5, "fixed"]);
  assert.deepEqual(requestOf(fill), { type: "userFillsByTime", user: "0xab", startTime: 7, endTime: 7 });
  assert.equal(figureIn(fill, fills[0].answer), 100.5);
  /* A price stays what it is — moving — when nothing fixed was read. */
  assert.equal(checkOf("get_market", {}, { coin: "BTC", price: 100, bestBid: 99, bestAsk: 101 }, [], 0).kind, "moving");
});

test("a check's question is the pick's own: a HIP-3 market's list on its dex, a position on its coin's dex, one candle", () => {
  assert.deepEqual(requestOf({ pick: "market", coin: "xyz:TSLA", field: "mark" }), { type: "metaAndAssetCtxs", dex: "xyz" });
  assert.deepEqual(requestOf({ pick: "position", user: "0xab", coin: "xyz:TSLA" }), { type: "clearinghouseState", user: "0xab", dex: "xyz" });
  assert.deepEqual(requestOf({ pick: "candle", coin: "BTC", interval: "1h", time: 3_600_000 }), { type: "candleSnapshot", req: { coin: "BTC", interval: "1h", startTime: 3_600_000, endTime: 7_199_999 } });
  assert.equal(checkOf("size_for_risk", { entry: 100 }, { coin: "BTC", entry: 100 }), null, "the caller's own price is not Hyperliquid's");
  assert.equal(checkOf("get_events", {}, { events: [] }), null);
  assert.equal(checkOf("get_market", {}, { coin: "BTC", price: null, bestBid: null, bestAsk: null }), null, "no figure, no check");
  assert.equal(formed("pct5", 0.0000125), 0.00125);
  assert.equal(formed("sig8", 109251.123456789), 109251.12);
  assert.equal(figureIn({ pick: "position", user: "0x", coin: "ETH" }, { assetPositions: [], marginSummary: { accountValue: "1" }, withdrawable: "1" }), 0, "no position is a size of 0");
});
