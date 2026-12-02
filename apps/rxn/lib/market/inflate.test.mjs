import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { deflateRawSync, constants } from "node:zlib";

import { fromBase64, inflateRaw, unpackText } from "./inflate.ts";

/**
 * The page's own reader of a raw DEFLATE stream, held to what Node's zlib packs — every kind of block the
 * format has — and to Hyperliquid's own example and messages of its `fastAssetCtxs` stream.
 */

const RECORDED = JSON.parse(readFileSync(new URL("./fixtures/streams-2026-11-13.json", import.meta.url), "utf8"));

/** A generator with a seed: the same bytes on every run. */
function seeded(seed) {
  let x = seed >>> 0;
  return () => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    return x / 2 ** 32;
  };
}

test("Hyperliquid's own example unpacks to the text its docs give", () => {
  /* Docs, «Subscriptions», `fastAssetCtxs`: «Example to test your implementation». */
  const { payload, decoded } = RECORDED.docsExample;
  assert.deepEqual(JSON.parse(unpackText(payload)), decoded);
});

test("the messages Hyperliquid's socket sent unpack to JSON: the first with every market, the next with those that moved", () => {
  const snapshot = JSON.parse(unpackText(RECORDED.fastAssetCtxs.snapshot));
  assert.equal(Object.keys(snapshot).length, RECORDED.fastAssetCtxs.snapshotCoins);
  assert.equal(typeof snapshot.BTC.markPx, "string");
  for (const delta of RECORDED.fastAssetCtxs.deltas) {
    const moved = JSON.parse(unpackText(delta));
    const coins = Object.keys(moved);
    assert.ok(coins.length > 0 && coins.length < RECORDED.fastAssetCtxs.snapshotCoins);
    for (const coin of coins) assert.ok(coin in snapshot, `${coin} was in the first message`);
  }
});

test("every kind of block reads back to the bytes zlib packed: stored, fixed codes, dynamic codes, several blocks in a stream", () => {
  const random = seeded(184);
  const text = (n) => Buffer.from(Array.from({ length: n }, () => '{"markPx":"0123456789.,: }'[Math.floor(random() * 27)]).join(""));
  const noise = (n) => Buffer.from(Array.from({ length: n }, () => Math.floor(random() * 256)));
  const cases = [];
  for (const size of [0, 1, 2, 3, 17, 255, 256, 257, 1_000, 32_768, 32_769, 70_000, 200_000]) {
    cases.push([`text of ${size}`, text(size)], [`noise of ${size}`, noise(size)], [`a run of ${size}`, Buffer.alloc(size, 0x61)]);
  }
  /* A copy from 32 768 bytes back — the format's furthest — and one that overlaps what it writes. */
  const far = Buffer.concat([noise(300), Buffer.alloc(32_768 - 300, 7), noise(300)]);
  cases.push(["a copy from the far end of the window", Buffer.concat([far, far.subarray(0, 300)])]);
  for (const [name, bytes] of cases) {
    for (const level of [0, 1, 6, 9]) {
      for (const strategy of [constants.Z_DEFAULT_STRATEGY, constants.Z_FIXED, constants.Z_HUFFMAN_ONLY, constants.Z_RLE]) {
        const packed = deflateRawSync(bytes, { level, strategy });
        assert.ok(Buffer.from(inflateRaw(new Uint8Array(packed))).equals(bytes), `${name}, level ${level}, strategy ${strategy}`);
      }
    }
  }
});

test("a thousand small messages, as the stream sends them, read back whole", () => {
  const random = seeded(1113);
  for (let i = 0; i < 1_000; i += 1) {
    const moved = {};
    const n = 1 + Math.floor(random() * 200);
    for (let k = 0; k < n; k += 1) moved[`C${Math.floor(random() * 2_000)}`] = random() < 0.5 ? { markPx: String(random() * 1e5) } : { markPx: String(random()), midPx: random() < 0.2 ? null : String(random() * 100) };
    const json = JSON.stringify(moved);
    const payload = deflateRawSync(Buffer.from(json), { level: 1 + (i % 9) }).toString("base64");
    assert.equal(unpackText(payload), json);
  }
});

test("anything that is not a stream is refused, never read as something else", () => {
  const packed = new Uint8Array(deflateRawSync(Buffer.from("x".repeat(5_000) + "abcdefgh".repeat(400))));
  assert.throws(() => inflateRaw(packed.subarray(0, packed.length - 3)), /ends early/, "a stream cut short");
  assert.throws(() => inflateRaw(new Uint8Array([0x07])), /block type/, "a block type the format has not");
  assert.throws(() => inflateRaw(new Uint8Array([])), /ends early/);
  assert.throws(() => inflateRaw(new Uint8Array([0x01, 0x05, 0x00, 0x00, 0x00, 0x61])), /does not check/, "a stored block whose length does not check");
  /* A copy from before the first byte: fixed codes, length 3 at distance 1 with nothing written yet. */
  assert.throws(() => inflateRaw(new Uint8Array([0x03, 0x02, 0x00])), /before the start|ends early|code/);
  assert.throws(() => inflateRaw(packed, 1_000), /too long/, "an answer past the limit");
  assert.throws(() => unpackText("not base64 !!"));
  assert.throws(() => unpackText(Buffer.from(deflateRawSync(Buffer.from([0xff, 0xfe, 0xfd]))).toString("base64")), "bytes that are not UTF-8");
  assert.deepEqual([...fromBase64("AQID")], [1, 2, 3]);
});
