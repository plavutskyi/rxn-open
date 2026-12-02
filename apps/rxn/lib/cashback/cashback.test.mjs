import assert from "node:assert/strict";
import test from "node:test";

import { fillKey } from "../../engine/cashback.ts";
import { xxh32 } from "../vendor/rxn-report/src/lz4.ts";
import { memoryRedis } from "../memory-redis.ts";
import { countNow, fileKeysOf, RECOUNT_MS } from "./count.ts";
import { cashbackModeOf, cashbackSetupOf, fromOf, RXN_BUILDER_DEFAULT } from "./flag.ts";
import { BUILDER } from "../vendor/rxn-report/src/config.ts";
import { fixtureFills } from "./fixtures.ts";
import { cashbackRoute } from "./http.ts";
import { redisCashbackStore } from "./store.ts";
import { countReadersOf } from "./wire.ts";

const DAY = 86_400_000;
const RXN = "0x4480dcf81d177a4295b4ff32393ebeda35bb02e2";
const OTHER = "0x9999999999999999999999999999999999999999";
const T = "0x5555555555555555555555555555555555555555";
const FROM = Date.parse("2026-11-01T00:00:00Z");
const NOW = Date.parse("2026-11-26T08:00:00Z");

/** A taker fill of $40,000: 18 USDC to Hyperliquid, 8 to the builder — 3.60 back (20 %, under the cap of 6). */
const fill = (at, tid, over = {}) => ({ coin: "BTC", px: "80000.0", sz: "0.5", side: "B", time: at, crossed: true, fee: "26.0", builderFee: "8.0", tid, oid: tid, feeToken: "USDC", ...over });

/** Hyperliquid as the counter reads it: the approved builders, the fills (oldest first, a page at most), RXN's files. */
function hyperliquid({ builders = [RXN], fills = [], files = {}, page = 2_000 } = {}) {
  const asked = [];
  const fetch = async (url, init) => {
    if (url.includes("/builder_fills/")) {
      const day = url.slice(-16, -8);
      asked.push(`file ${day}`);
      if (!(day in files)) return new Response("", { status: 403 });
      return new Response(files[day], { status: 200 });
    }
    const body = JSON.parse(init.body);
    asked.push(body.type);
    if (body.type === "approvedBuilders") return Response.json(builders);
    if (body.type === "userFillsByTime") return Response.json(fills.filter((f) => f.time >= body.startTime && f.time <= body.endTime).slice(0, page));
    return Response.json(null);
  };
  return { fetch, asked };
}

/** An LZ4 frame of stored blocks with both checksums — a builder file as the venue serves it (as `reward-crons.test.mjs` writes it). */
function lz4Encode(text) {
  const bytes = Buffer.from(text);
  const header = Buffer.from([0x04, 0x22, 0x4d, 0x18, 0x40 | 0x20 | 0x04, 0x40]);
  const size = Buffer.alloc(4);
  size.writeUInt32LE((bytes.length | 0x80000000) >>> 0);
  const sum = Buffer.alloc(4);
  sum.writeUInt32LE(xxh32(bytes));
  return Buffer.concat([header, Buffer.from([(xxh32(header, 0, 4, 6) >>> 8) & 0xff]), size, bytes, Buffer.alloc(4), sum]);
}

const deps = (hl, store, over = {}) => ({ store, infoUrl: "https://api.hyperliquid.xyz/info", filesUrl: "https://stats-data.hyperliquid.xyz/Mainnet/builder_fills", builder: RXN, from: FROM, now: NOW, fetch: hl.fetch, ...over });

test("the switch: on only with its first day; fixtures only off a deployment; RXN's builder by default", () => {
  assert.equal(cashbackModeOf({}), "off");
  assert.equal(cashbackModeOf({ RXN_CASHBACK: "on" }), "off", "no first day");
  assert.equal(cashbackModeOf({ RXN_CASHBACK: "on", RXN_CASHBACK_FROM: "2026-12-01" }), "on");
  assert.equal(cashbackModeOf({ RXN_CASHBACK: "on", RXN_CASHBACK_FROM: "2026-02-30" }), "off", "not a day");
  assert.equal(cashbackModeOf({ RXN_CASHBACK: "fixtures" }), "fixtures");
  assert.equal(cashbackModeOf({ RXN_CASHBACK: "fixtures", VERCEL_ENV: "production" }), "off");
  assert.equal(cashbackModeOf({ RXN_CASHBACK: "fixtures", VERCEL_ENV: "preview" }), "off");
  assert.equal(fromOf("2026-12-01"), Date.parse("2026-12-01T00:00:00Z"));
  assert.deepEqual(cashbackSetupOf({ RXN_CASHBACK: "on", RXN_CASHBACK_FROM: "2026-12-01" }), { mode: "on", from: Date.parse("2026-12-01T00:00:00Z"), builder: RXN });
  assert.equal(cashbackSetupOf({ RXN_CASHBACK: "on", RXN_CASHBACK_FROM: "2026-12-01", RXN_BUILDER: OTHER.toUpperCase().replace("0X", "0x") }).builder, OTHER);
  assert.equal(countReadersOf({}), null);
  assert.equal(RXN_BUILDER_DEFAULT, BUILDER, "the weekly report's builder, said again");
});

test("a builder file as keys: by column name, sides and numbers as the fills write them", () => {
  const text = "time,user,coin,side,px,sz,crossed,special_trade_type,tif,is_trigger,counterparty,closed_pnl,twap_id,builder_fee\n2026-11-24T11:56:51Z,0x5555555555555555555555555555555555555555,BTC,Bid,60392,0.0003,true,Na,,false,0x6666666666666666666666666666666666666666,0,0,0.003623\nbad line\n";
  assert.deepEqual(fileKeysOf(text), [fillKey(T, "BTC", "B", Date.parse("2026-11-24T11:56:51.700Z"), "60392.0", "0.0003")]);
  assert.throws(() => fileKeysOf("time,user\n"), /columns missing/);
});

test("RXN the only builder: every settled fill with a builder fee counts — no file read; fills of the last two days wait", async () => {
  const store = redisCashbackStore(memoryRedis().call);
  const fills = [fill(Date.parse("2026-11-20T15:00:00Z"), 1), fill(Date.parse("2026-11-24T23:59:00Z"), 2), fill(Date.parse("2026-11-25T01:00:00Z"), 3), fill(Date.parse("2026-11-21T10:00:00Z"), 4, { builderFee: "0.0", fee: "18.0" })];
  const hl = hyperliquid({ fills });
  const tally = await countNow(T, deps(hl, store));
  assert.equal(tally.creditedMicro, 7_200_000, "two settled fills of RXN's: $3.60 each");
  assert.equal(tally.fills, 2);
  assert.equal(tally.through, Date.parse("2026-11-25T00:00:00Z") - 1);
  assert.ok(!hl.asked.some((a) => a.startsWith("file")), "no file needed");
  // Kept: read again only after ten minutes, or for a claim.
  const again = hyperliquid({ fills });
  assert.equal((await countNow(T, deps(again, store, { now: NOW + 60_000 }))).creditedMicro, 7_200_000);
  assert.deepEqual(again.asked, []);
  // A day later the fill of the 25th has settled.
  const next = hyperliquid({ fills });
  const later = await countNow(T, deps(next, store, { now: NOW + DAY }));
  assert.equal(later.creditedMicro, 10_800_000);
  assert.equal(later.fills, 3);
});

test("a trader's time in the RXN Cup earns no cashback on its perp fills — the cup's pool takes that share; before and after it, and its spot fills, cashback as ever", async () => {
  const store = redisCashbackStore(memoryRedis().call);
  const spot = fill(Date.parse("2026-11-22T16:00:00Z"), 4, { coin: "@107", px: "40000.0", sz: "1" });
  const fills = [fill(Date.parse("2026-11-20T15:00:00Z"), 1), fill(Date.parse("2026-11-22T15:00:00Z"), 2), spot, fill(Date.parse("2026-11-24T15:00:00Z"), 3)];
  // In the cup from the 22nd to the 24th, as its join says (`lib/cup-pool/pause.ts`).
  const paused = async () => [[Date.parse("2026-11-22T00:00:00Z"), Date.parse("2026-11-24T00:00:00Z")]];
  const tally = await countNow(T, deps(hyperliquid({ fills }), store, { paused }));
  assert.equal(tally.fills, 3, "the 20th, the spot sale of the 22nd and the 24th; the perp fill of the 22nd went to the cup");
});

test("another builder approved too: a fill counts only where RXN's own file lists it; the file is read once and kept", async () => {
  const store = redisCashbackStore(memoryRedis().call);
  const morning = fill(Date.parse("2026-11-24T11:56:51.300Z"), 1, { px: "60392.0", sz: "0.0003", fee: "0.011775", builderFee: "0.003623" });
  const evening = fill(Date.parse("2026-11-24T19:56:00Z"), 2);
  const file = `time,user,coin,side,px,sz,builder_fee\n2026-11-24T11:56:51Z,${T},BTC,Bid,60392,0.0003,0.003623\n`;
  const hl = hyperliquid({ builders: [RXN, OTHER], fills: [morning, evening], files: { "20261124": lz4Encode(file) } });
  const tally = await countNow(T, deps(hl, store));
  assert.equal(tally.creditedMicro, 1_630, "the morning fill alone: 20 % of 0.008152");
  assert.equal(tally.fileMicro, 1_630);
  assert.equal(tally.unprovenMicro, 3_600_000, "the evening fill: kept apart for the operator, not credited");
  assert.deepEqual(await store.file("20261124"), [fillKey(T, "BTC", "B", morning.time, "60392", "0.0003")]);
});

test("a full page of fills reads on from where it ended — nothing twice, nothing lost; a millisecond fuller than a page is stepped past", async () => {
  const store = redisCashbackStore(memoryRedis().call);
  const at = Date.parse("2026-11-10T12:00:00Z");
  const fills = [fill(at, 1), fill(at, 2), fill(at + 1, 3), fill(at + 1, 4), fill(at + 2, 5)];
  const done = await countNow(T, deps(hyperliquid({ fills, page: 3 }), store, { page: 3 }));
  assert.equal(done.creditedMicro, 18_000_000, "all five, once each");
  assert.equal(done.fills, 5);
  // Three fills in one millisecond, pages of two: the third cannot be read — the count steps past, and goes on.
  const crowded = redisCashbackStore(memoryRedis().call);
  const many = [fill(at, 1), fill(at, 2), fill(at, 3), fill(at + 5, 4)];
  const t = await countNow(T, deps(hyperliquid({ fills: many, page: 2 }), crowded, { page: 2 }));
  assert.equal(t.creditedMicro, 10_800_000, "1, 2 and 4: the third of that millisecond is beyond reach");
  assert.equal(t.through, Date.parse("2026-11-25T00:00:00Z") - 1);
});

test("a read that fails keeps the count as it was", async () => {
  const store = redisCashbackStore(memoryRedis().call);
  const broken = { fetch: async () => new Response("", { status: 500 }), asked: [] };
  await assert.rejects(countNow(T, deps(broken, store)));
  assert.equal(await store.tally(T), null);
});

test("the API: figures for any address, a claim from $10 from this site's own page only, one open at a time, paid by the operator", async () => {
  const redis = memoryRedis();
  const store = redisCashbackStore(redis.call);
  const fills = fixtureFills(FROM);
  const hl = hyperliquid({ fills });
  const d = (now = NOW) => ({ store, count: { infoUrl: "https://api.hyperliquid.xyz/info", filesUrl: "https://f", builder: RXN, from: FROM, fetch: hl.fetch }, now, onVercel: false });
  const get = (user) => cashbackRoute(d(), new Request(`https://rxn.gg/api/cashback?user=${user}`));
  const post = (user, headers = { "sec-fetch-site": "same-origin" }) => cashbackRoute(d(), new Request("https://rxn.gg/api/cashback", { method: "POST", headers, body: JSON.stringify({ user }) }));

  const view = await (await get(T)).json();
  assert.equal(view.balance.availableMicro, 28_800_000, "eight fills, $3.60 each");
  assert.deepEqual(view.terms, { feeBps: 2_000, minClaimMicro: 10_000_000, settleDays: 2, from: FROM });
  assert.equal((await get("nope")).status, 400);
  assert.equal((await post(T, { "sec-fetch-site": "cross-site" })).status, 403, "another site cannot claim");

  const made = await post(T);
  assert.equal(made.status, 200);
  const claim = (await made.json()).claim;
  assert.equal(claim.micro, 28_800_000);
  const twice = await post(T);
  assert.equal(twice.status, 409);
  assert.equal((await twice.json()).error, "open");
  const after = await (await get(T)).json();
  assert.deepEqual([after.balance.askedMicro, after.balance.availableMicro], [28_800_000, 0]);

  // The operator pays it: the claim is closed; a transfer pays one claim only.
  assert.equal(await store.pay(claim.id, { at: NOW + 1, tx: "0xABC" }), "ok");
  assert.equal(await store.pay(claim.id, { at: NOW + 2, tx: "0xdef" }), "paid");
  const paid = await (await get(T)).json();
  assert.deepEqual([paid.balance.paidMicro, paid.balance.availableMicro, paid.claims[0].paid.tx], [28_800_000, 0, "0xabc"]);
  assert.equal((await (await post(T)).json()).error, "below-min", "nothing new earned");
  // Taken back by mistake: asked again.
  assert.equal(await store.unpay(claim.id), true);
  assert.equal((await (await get(T)).json()).balance.askedMicro, 28_800_000);
});

test("cashback off: the site's 404; no store: closed", async () => {
  assert.equal((await cashbackRoute({ store: null, count: null, now: NOW, onVercel: false }, new Request(`https://rxn.gg/api/cashback?user=${T}`))).status, 404);
  assert.equal((await cashbackRoute({ store: null, count: { infoUrl: "x", filesUrl: "y", builder: RXN, from: FROM }, now: NOW, onVercel: false }, new Request(`https://rxn.gg/api/cashback?user=${T}`))).status, 503);
});

test("Hyperliquid silent: the page shows what was counted before — a floor, never more; nothing counted yet — says so", async () => {
  const store = redisCashbackStore(memoryRedis().call);
  const up = hyperliquid({ fills: fixtureFills(FROM) });
  const down = { fetch: async () => new Response("", { status: 503 }) };
  const d = (hl, now) => ({ store, count: { infoUrl: "https://api.hyperliquid.xyz/info", filesUrl: "https://f", builder: RXN, from: FROM, fetch: hl.fetch }, now, onVercel: false });
  const get = (hl, now) => cashbackRoute(d(hl, now), new Request(`https://rxn.gg/api/cashback?user=${T}`));
  assert.equal((await get(down, NOW)).status, 502, "nothing counted yet");
  assert.equal((await (await get(up, NOW)).json()).balance.availableMicro, 28_800_000);
  const later = await get(down, NOW + DAY);
  assert.equal(later.status, 200);
  assert.equal((await later.json()).balance.availableMicro, 28_800_000);
});
