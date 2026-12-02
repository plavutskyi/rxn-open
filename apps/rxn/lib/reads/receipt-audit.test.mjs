/**
 * The receipts' daily check. Receipts with a fixed record are set aside at most one a minute; a run checks at
 * most `AUDIT.perRun` of them the way anyone can — the signature, then the record read again — and writes one line in
 * the log and one day of the history, newest first; a record Hyperliquid now gives otherwise is counted as differing, a
 * receipt whose signature does not hold as such, nothing read for it; the run sets aside answers of its own for the next
 * day. The log names each receipt that diverged by its id and check; a day whose checks all failed says so; a second run
 * the same day adds to its row. The Redis store says the same through its commands. No network; the key is made by the test.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";

import { createHlReader } from "./hl.ts";
import { AUDIT, auditRun, memoryAuditStore, offerOf, redisAuditStore } from "./receipt-audit.ts";
import { receiptIdOf, receiptOf, signReceipt } from "./receipt.ts";
import { receiptKeysOf, receiptsOf } from "./receipt-key.ts";
import { VERIFY_LIMITS } from "./receipts.ts";

const H = 3_600_000;
const T0 = 1_762_000_000_000 - (1_762_000_000_000 % H);

/** A venue whose candles close at `close(time)`: what Hyperliquid answers to a `candleSnapshot`. */
function venue(close) {
  const asked = [];
  const fetch = async (_url, init) => {
    const body = JSON.parse(init.body);
    asked.push(body);
    const rows = [];
    for (let t = body.req.startTime - (body.req.startTime % H); t <= body.req.endTime; t += H) rows.push({ t, T: t + H - 1, s: body.req.coin, i: "1h", o: "1", c: String(close(t)), h: "1", l: "1", v: "1", n: 1 });
    return new Response(JSON.stringify(rows), { headers: { "content-type": "application/json" } });
  };
  return { fetch, asked };
}

const own = receiptsOf({ RXN_RECEIPTS: "on", RXN_RECEIPT_KEY: generateKeyPairSync("ed25519").privateKey.export({ type: "pkcs8", format: "der" }).toString("base64") });
const DOOR = { network: "mainnet", api: "https://api.hyperliquid.xyz", verify: "verify_receipt" };

/** A signed receipt of get_candles whose last closed candle closes at `value`. */
function candleReceipt(hour, value, signer = own.signer) {
  const time = T0 + hour * H;
  const candles = [{ time: new Date(time).toISOString(), close: value }, { time: new Date(time + H).toISOString(), close: 1 }];
  const notes = [{ request: { type: "candleSnapshot", req: { coin: "BTC", interval: "1h", startTime: time, endTime: time + 1.5 * H } }, readAt: time + 1.5 * H, cached: false }];
  return signReceipt(receiptOf({ tool: "get_candles", door: DOOR, args: { interval: "1h" }, data: { coin: "BTC", candles }, notes, now: time + 1.5 * H }), signer);
}

test("set aside: one receipt with a fixed record a minute on an instance; a moving one never", async () => {
  const store = memoryAuditStore();
  let t = 0;
  const offer = offerOf(store, () => t);
  const fixed = candleReceipt(0, 100);
  assert.equal(fixed.check.kind, "fixed");
  offer({ ...fixed, check: { ...fixed.check, kind: "moving" } });
  offer(fixed);
  offer(fixed);
  t += AUDIT.offerEveryMs;
  offer(fixed);
  await new Promise((r) => setImmediate(r));
  assert.equal((await store.take(10)).length, 2);
});

test("a run: the signature and the record of each receipt set aside, the day in the log and the history, its own answers for the next run", async () => {
  const store = memoryAuditStore();
  /* Hyperliquid gives hour 0 and 1 as they were; hour 2 it now gives otherwise. */
  const v = venue((t) => (t === T0 + 2 * H ? 999 : 100 + (t - T0) / H));
  const verify = { hl: createHlReader({ network: "mainnet", fetch: v.fetch, now: () => T0 + 30 * H, budget: 1e9, keep: false }), now: () => T0 + 30 * H, keys: own.keys };
  const forged = { ...candleReceipt(1, 101), digest: "sha256:" + "0".repeat(64) };
  for (const r of [candleReceipt(0, 100), candleReceipt(1, 101), candleReceipt(2, 102), forged]) await store.push(r);
  const lines = [];
  const seeded = candleReceipt(5, 105);
  const day = await auditRun({ store, verify, now: () => T0 + 30 * H, log: (line) => lines.push(line), seed: async () => [seeded, { ...seeded, check: { ...seeded.check, kind: "moving" } }] });
  assert.deepEqual({ ...day, at: undefined }, { day: new Date(T0 + 30 * H).toISOString().slice(0, 10), at: undefined, runs: 1, taken: 4, checked: 3, same: 2, differs: 1, gone: 0, mismatch: 0, badSignature: 1, failed: 0, key: own.signer.keyId });
  assert.equal(v.asked.length, 3, "one read a receipt; none for the forged one");
  /* The log names what diverged: each receipt's id and check — the one Hyperliquid now gives otherwise, the forged one. */
  const differing = candleReceipt(2, 102);
  assert.deepEqual(JSON.parse(lines[0]), {
    route: "cron/receipts",
    ...day,
    dayTotal: day,
    diverged: [
      { id: receiptIdOf(differing), check: differing.check, verdict: "differs" },
      { id: receiptIdOf(forged), check: forged.check, verdict: "bad-signature" },
    ],
    unchecked: [],
  });
  assert.deepEqual(await store.days(7), [day]);
  assert.deepEqual(await store.take(10), [seeded], "the next run's own: the fixed one only");
  /* At most so many a run, the oldest first; the history newest first, kept so many days. */
  for (let i = 0; i < AUDIT.perRun + 3; i += 1) await store.push(candleReceipt(0, 100));
  const next = await auditRun({ store, verify, now: () => T0 + 54 * H, log: () => {} });
  assert.equal(next.checked, AUDIT.perRun);
  assert.equal((await store.take(100)).length, 3);
  assert.deepEqual((await store.days(7)).map((d) => d.at), [next.at, day.at]);
  assert.equal((await store.take(100)).length, 0);
  /* A full run fits the checks' own budget of weight: no receipt is left unchecked for want of it. */
  const budgeted = { ...verify, hl: createHlReader({ network: "mainnet", fetch: v.fetch, now: () => T0 + 60 * H, budget: VERIFY_LIMITS.weightPerMinute, reserve: 0, keep: false }) };
  for (let i = 0; i < AUDIT.perRun; i += 1) await store.push(candleReceipt(i, 100 + i));
  const full = await auditRun({ store, verify: budgeted, now: () => T0 + 60 * H, log: () => {} });
  assert.deepEqual([full.checked, full.failed], [AUDIT.perRun, 0]);
  /* Hyperliquid silent: not checked, not counted as differing. */
  await store.push(candleReceipt(0, 100));
  const silent = await auditRun({ store, verify: { ...verify, hl: { ...verify.hl, info: async () => Promise.reject(new Error("down")) } }, now: () => T0 + 78 * H, log: () => {} });
  assert.deepEqual([silent.checked, silent.failed, silent.differs], [0, 1, 0]);
});

test("a day whose every check failed says so — taken, failed, each named with why in the log — not «0 checked» alone", async () => {
  const store = memoryAuditStore();
  const lines = [];
  const receipts = [candleReceipt(0, 100), candleReceipt(1, 101)];
  for (const r of receipts) await store.push(r);
  const down = { hl: { network: "mainnet", api: "https://api.hyperliquid.xyz", info: async () => Promise.reject(new Error("Hyperliquid did not answer")) }, now: () => T0 + 30 * H, keys: own.keys };
  const day = await auditRun({ store, verify: down, now: () => T0 + 30 * H, log: (line) => lines.push(line) });
  assert.deepEqual([day.taken, day.checked, day.failed, day.badSignature, day.mismatch], [2, 0, 2, 0, 0]);
  const line = JSON.parse(lines[0]);
  assert.deepEqual(line.diverged, []);
  assert.deepEqual(line.unchecked.map((u) => [u.id, u.check.pick, u.why]), receipts.map((r) => [receiptIdOf(r), "candle", "Hyperliquid did not answer"]));
  assert.deepEqual(await store.days(7), [day], "the row is there, its failures in it");
});

test("a receipt that does not hold its own reads or times: «mismatch», counted and named, nothing read; a revoked key's: a bad receipt", async () => {
  const store = memoryAuditStore();
  const v = venue(() => 100);
  const verify = { hl: createHlReader({ network: "mainnet", fetch: v.fetch, now: () => T0 + 30 * H, budget: 1e9, keep: false }), now: () => T0 + 30 * H, keys: own.keys };
  const good = candleReceipt(0, 100);
  /* Signed as it is — the signature holds — but its reads are not the ones its digest names, or its age is not its times'. */
  const otherReads = signReceipt({ ...good, reads: [] }, own.signer);
  const otherAge = signReceipt({ ...good, fresh: { ...good.fresh, ageSeconds: good.fresh.ageSeconds + 3_600 } }, own.signer);
  /* A key this server revoked: its true signature is not accepted. */
  const leaked = receiptsOf({ RXN_RECEIPTS: "on", RXN_RECEIPT_KEY: generateKeyPairSync("ed25519").privateKey.export({ type: "pkcs8", format: "der" }).toString("base64") });
  const revoked = candleReceipt(0, 100, leaked.signer);
  const keys = receiptKeysOf({ RXN_RECEIPT_REVOKED_KEYS: leaked.signer.jwk.x }, own.signer);
  for (const r of [otherReads, otherAge, revoked]) await store.push(r);
  const lines = [];
  const day = await auditRun({ store, verify: { ...verify, keys }, now: () => T0 + 30 * H, log: (line) => lines.push(line) });
  assert.deepEqual([day.taken, day.checked, day.mismatch, day.badSignature, day.failed], [3, 0, 2, 1, 0]);
  assert.equal(v.asked.length, 0, "nothing read");
  assert.deepEqual(JSON.parse(lines[0]).diverged.map((d) => [d.id, d.verdict, d.mismatches]), [[receiptIdOf(otherReads), "mismatch", ["reads"]], [receiptIdOf(otherAge), "mismatch", ["time"]], [receiptIdOf(revoked), "revoked-key", undefined]]);
});

test("two runs on one UTC day: one row, their counts added; the next day a row of its own", async () => {
  for (const make of [() => memoryAuditStore(), () => redisAuditStore(fakeRedis().call, "rxn:v1:")]) {
    const store = make();
    const v = venue((t) => (t === T0 + 2 * H ? 999 : 100 + (t - T0) / H));
    const verify = { hl: createHlReader({ network: "mainnet", fetch: v.fetch, now: () => T0 + 30 * H, budget: 1e9, keep: false }), now: () => T0 + 30 * H, keys: own.keys };
    const morning = T0 + 30 * H - ((T0 + 30 * H) % (24 * H)) + H;
    await store.push(candleReceipt(0, 100));
    const first = await auditRun({ store, verify, now: () => morning, log: () => {} });
    await store.push(candleReceipt(2, 102));
    const lines = [];
    const second = await auditRun({ store, verify, now: () => morning + 5 * H, log: (line) => lines.push(line) });
    const days = await store.days(7);
    assert.equal(days.length, 1, "one row for the day");
    assert.deepEqual([days[0].runs, days[0].taken, days[0].checked, days[0].same, days[0].differs, days[0].at], [2, 2, 2, 1, 1, second.at]);
    assert.deepEqual([first.checked, second.checked], [1, 1], "each run returns its own tally");
    assert.deepEqual(JSON.parse(lines[0]).dayTotal, days[0]);
    await store.push(candleReceipt(0, 100));
    await auditRun({ store, verify, now: () => morning + 24 * H, log: () => {} });
    assert.deepEqual((await store.days(7)).map((d) => d.runs), [1, 2]);
  }
});

/** Upstash's lists as the store uses them. */
function fakeRedis() {
  const lists = new Map();
  const commands = [];
  const call = async ([name, key, ...rest]) => {
    commands.push(name);
    const list = lists.get(key) ?? [];
    lists.set(key, list);
    if (name === "LPUSH") return list.unshift(rest[0]);
    if (name === "LTRIM") return void list.splice(rest[1] + 1);
    if (name === "RPOP") return list.splice(Math.max(0, list.length - rest[0])).reverse();
    if (name === "LRANGE") return list.slice(rest[0], rest[1] + 1);
    if (name === "LINDEX") return list[rest[0]] ?? null;
    if (name === "LSET") return void (list[rest[0]] = rest[1]);
    throw new Error(name);
  };
  return { call, lists, commands };
}

test("the Redis store: the sample a capped list, taken from its oldest end; the days a capped list, newest first", async () => {
  const { call, lists, commands } = fakeRedis();
  const store = redisAuditStore(call, "rxn:v1:");
  const [a, b] = [candleReceipt(0, 100), candleReceipt(1, 101)];
  await store.push(a);
  await store.push(b);
  assert.deepEqual(await store.take(1), [a], "the oldest first");
  for (let i = 0; i < AUDIT.days + 2; i += 1) await store.record({ day: String(i), at: "", runs: 1, taken: 0, checked: 0, same: 0, differs: 0, gone: 0, mismatch: 0, badSignature: 0, failed: 0, key: null });
  assert.deepEqual((await store.days(3)).map((d) => d.day), [String(AUDIT.days + 1), String(AUDIT.days), String(AUDIT.days - 1)]);
  assert.equal(lists.get("rxn:v1:receipts:days").length, AUDIT.days);
  assert.ok(lists.has("rxn:v1:receipts:sample"));
  assert.deepEqual([...new Set(commands)].sort(), ["LINDEX", "LPUSH", "LRANGE", "LTRIM", "RPOP"]);
  /* A row of an earlier version — without the counts added since — reads with them at 0. */
  lists.get("rxn:v1:receipts:days")[0] = JSON.stringify({ day: "2026-11-01", at: "2026-11-01T03:00:00.000Z", checked: 5, same: 5, differs: 0, gone: 0, badSignature: 0, failed: 0, key: null });
  assert.deepEqual((await store.days(1))[0], { day: "2026-11-01", at: "2026-11-01T03:00:00.000Z", runs: 1, taken: 5, checked: 5, same: 5, differs: 0, gone: 0, mismatch: 0, badSignature: 0, failed: 0, key: null });
});

test("the history's answer: the days kept five minutes; its store silent — 503, never kept by a cache", async () => {
  const { historyAnswer } = await import("./receipt-audit.ts");
  assert.deepEqual(historyAnswer([], "ed25519-0000000000000000"), { status: 200, body: { days: [], key: "ed25519-0000000000000000" }, cacheControl: "public, max-age=300" });
  const down = historyAnswer(null, "ed25519-0000000000000000");
  assert.deepEqual([down.status, down.cacheControl], [503, "no-store"]);
});
