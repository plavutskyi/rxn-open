import { test } from "node:test";
import assert from "node:assert/strict";
import { createECDH, randomBytes } from "node:crypto";

import { GUARD_TAG } from "../vendor/rxn-bot/src/rules.ts";
import { chapterOf } from "../docs/content/index.ts";
import { standing } from "../docs/text.ts";
import { keptState, pushStateOf } from "../pwa/push.ts";
import { callerOf, pushRoute, API_LIMIT } from "./http.ts";
import { PUSH_LIMITS, ROW_TTL_MS } from "./limits.ts";
import { LOAD_KEY, memoryPushStore, redisPushStore } from "./store.ts";
import { FILLS_BACK_MS, PUSH_WEIGHT, runPushWatch } from "./watch.ts";
import { pushRedis } from "./fake-redis.mjs";

/**
 * Web Push: nobody slows or locks out anybody else.
 *
 * - fills never cost an account's read: every account with a position is read, and warned, before any fills;
 *   the fills go in a pass of their own, their weight planned before they are read; a heavy answer waits on itself.
 * - a stranger's network cannot take a person's room for their own account.
 * - the smaller cases: a new account's first read is forced and counted when it waits; IPv6 by its block; the limit of asks is not
 *   «too many new devices»; push saying an alert does not lengthen a row's life, in Redis as in memory; rxn.gg/docs says
 *   push is off where it is off.
 *
 * Hyperliquid, the push services and Redis are this file's own functions: nothing leaves the process.
 */

const NOON = Date.UTC(2026, 10, 10, 12, 0);
const MINUTE = 60_000;
const VAPID = { publicKey: "k", privateKey: "k", subject: "mailto:ops@rxn.gg" };
const ENV = { RXN_PUSH: "on", KV_REST_API_TOKEN: "stand" };
const account = (i) => `0x${String(i).padStart(40, "0")}`;

/** A subscription a browser would hand over: a real push service, keys of the right shape. */
const subscription = () => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${randomBytes(12).toString("base64url")}`, keys: { p256dh: createECDH("prime256v1").generateKeys().toString("base64url"), auth: randomBytes(16).toString("base64url") } });

/** Hyperliquid for the watch: positions and fills by address, every read kept with the run it was made in. */
function venue() {
  const positions = new Map();
  /** TSLA held on the HIP-3 venue xyz, by address. */
  const hip3 = new Map();
  const fills = new Map();
  const asked = [];
  let mark = 100_000;
  const info = async (body) => {
    asked.push(body);
    if (body.type === "perpDexs") return [null];
    if (body.type === "metaAndAssetCtxs") return [{ universe: [{ name: "BTC", maxLeverage: 40, szDecimals: 5 }] }, [{ markPx: String(mark), midPx: String(mark), funding: "0.00001" }]];
    if (body.type === "clearinghouseState") {
      if (body.dex) {
        const size = body.dex === "xyz" ? (hip3.get(body.user) ?? 0) : 0;
        return { marginSummary: { totalRawUsd: "1000" }, assetPositions: size ? [{ type: "oneWay", position: { coin: "xyz:TSLA", szi: String(size), entryPx: "400", positionValue: String(size * 400), liquidationPx: "200", unrealizedPnl: "0", cumFunding: { sinceOpen: "0" } } }] : [] };
      }
      const size = positions.get(body.user) ?? 0;
      return { marginSummary: { totalRawUsd: "1000" }, assetPositions: size ? [{ type: "oneWay", position: { coin: "BTC", szi: String(size), entryPx: "100000", positionValue: String(size * mark), liquidationPx: "80000", unrealizedPnl: "0", cumFunding: { sinceOpen: "0" } } }] : [] };
    }
    if (body.type === "userFillsByTime") return fills.get(body.user) ?? [];
    throw new Error(`not a read of the test: ${body.type}`);
  };
  return { positions, hip3, fills, asked, info, setMark: (m) => (mark = m) };
}

/** A Guard's fill that closed a long. */
const guardFill = (oid, time) => ({ coin: "BTC", time, px: "87600", sz: "0.01", dir: "Close Long", side: "A", closedPnl: "-124", oid, tid: oid, cloid: `0x${GUARD_TAG.slice(2)}${String(oid).padStart(16, "0")}` });
/** What a public address of an active trader answers: 2 000 fills, the most Hyperliquid answers at once. */
const thousands = (time) => Array.from({ length: 2_000 }, (_, i) => ({ coin: "BTC", time: time - i, px: "100000", sz: "0.001", dir: i % 2 ? "Open Long" : "Close Long", side: i % 2 ? "B" : "A", closedPnl: "0", oid: 50_000 + i, tid: 50_000 + i, cloid: null }));

/** Accounts holding BTC long, each already read a minute ago, each with a browser kept. */
async function watched(n, at = NOON) {
  let clockNow = at;
  const store = memoryPushStore(() => clockNow);
  const hl = venue();
  const sent = [];
  const send = async (sub, payload) => {
    sent.push({ endpoint: sub.endpoint, ...JSON.parse(payload) });
    return { ok: true, gone: false, status: 201 };
  };
  const accounts = Array.from({ length: n }, (_, i) => account(i + 1));
  const device = new Map();
  for (const a of accounts) {
    const sub = subscription();
    device.set(a, sub.endpoint);
    assert.equal((await store.save({ subscription: sub, address: a, prices: [], zone: null, previous: null }, at)).ok, true);
    await store.putAccount({ address: a, readAt: at - MINUTE, sweptAt: at, dexes: [], positions: [{ coin: "BTC", side: "long", size: 0.01 }], risk: {}, funding: {}, told: [] });
    hl.positions.set(a, 0.01);
  }
  const run = async () => {
    const from = hl.asked.length;
    const r = await runPushWatch({ store, vapid: VAPID, info: hl.info, send, now: () => clockNow, monitor: false });
    const readers = new Set(hl.asked.slice(from).filter((q) => q.type === "clearinghouseState" && !q.dex).map((q) => q.user));
    return { ...r, readers, fillsAsked: hl.asked.slice(from).filter((q) => q.type === "userFillsByTime") };
  };
  return { store, hl, sent, accounts, device, run, later: (ms) => (clockNow += ms), now: () => clockNow, tagsOf: (a) => sent.filter((m) => m.endpoint === device.get(a)).map((m) => m.tag) };
}

/* ------------------------------------------------------------ the fills -- */

test("a crash: eight Guards fire among the ceiling's accounts and three of them answer 2,000 fills — every account is read and warned that minute, the Guards follow", async () => {
  const w = await watched(PUSH_LIMITS.accounts);
  const guards = w.accounts.slice(0, 8);
  const heavy = w.accounts.slice(8, 11);
  // BTC falls 62.5 % of the way to liquidation; eight Guards close their longs; three addresses trade on, every minute.
  w.hl.setMark(87_500);
  guards.forEach((a, i) => {
    w.hl.positions.set(a, 0);
    w.hl.fills.set(a, [guardFill(700 + i, NOON - 30_000)]);
  });
  const shrinkHeavy = (minute) => heavy.forEach((a) => (w.hl.positions.set(a, 0.01 - 0.0005 * (minute + 1)), w.hl.fills.set(a, thousands(w.now()))));
  shrinkHeavy(0);
  const first = await w.run();
  assert.equal(first.readers.size, PUSH_LIMITS.accounts, "every account read that minute, Guards and heavy fills or not");
  assert.equal(first.heldWaiting, 0);
  const holding = w.accounts.filter((a) => !guards.includes(a));
  for (const a of holding) assert.ok(w.tagsOf(a).includes("liquidation:BTC"), `${a}: warned that very minute`);
  assert.equal(holding.length, PUSH_LIMITS.accounts - 8, "every warning of the probe — none of them moved to the next minute");
  assert.ok(first.weight <= PUSH_WEIGHT, `weight ${first.weight}: never past the run's own`);
  // The Guards: three a minute from the fills' reserve and what step 1 left; every account still read every minute.
  const untold = () => guards.filter((a, i) => !w.tagsOf(a).includes(`guard:${700 + i}`));
  let minutes = 1;
  while (untold().length && minutes < 6) {
    w.later(MINUTE);
    shrinkHeavy(minutes);
    const owing = untold();
    const r = await w.run();
    for (const a of holding) assert.ok(r.readers.has(a), `minute ${minutes}: ${a} read`);
    for (const a of owing) assert.ok(r.readers.has(a), `minute ${minutes}: ${a}, owing its Guard's fills, read though it holds nothing`);
    assert.equal(r.heldWaiting, 0);
    assert.ok(r.weight <= PUSH_WEIGHT, `minute ${minutes}: weight ${r.weight}`);
    minutes += 1;
  }
  guards.forEach((a, i) => assert.deepEqual(w.tagsOf(a).filter((t) => t.startsWith("guard:")), [`guard:${700 + i}`], `${a}: its Guard, once`));
  assert.ok(minutes <= 3, `every Guard said within ${minutes} minutes`);
  // The fills were asked with the parts of an order as one, never up to now; a Guard's for the minute between two reads.
  const asked = w.hl.asked.filter((q) => q.type === "userFillsByTime");
  assert.ok(asked.every((q) => q.aggregateByTime === true && Number.isFinite(q.endTime)), JSON.stringify(asked[0]));
  for (const q of asked.filter((x) => guards.includes(x.user))) assert.equal(q.endTime - q.startTime, MINUTE + 20_000, JSON.stringify(q));
});

test("public addresses of active traders answering 2,000 fills slow no one: every other account read every minute, and no run passes its weight — a first answer included", async () => {
  for (const heavyCount of [3, 10]) {
    const w = await watched(PUSH_LIMITS.accounts);
    const real = w.accounts.slice(0, PUSH_LIMITS.accounts - heavyCount);
    const heavy = w.accounts.slice(PUSH_LIMITS.accounts - heavyCount);
    const weights = [];
    for (let minute = 0; minute < 15; minute++) {
      heavy.forEach((a) => (w.hl.positions.set(a, 0.01 - 0.0002 * (minute + 1)), w.hl.fills.set(a, thousands(w.now()))));
      const r = await w.run();
      for (const a of real) assert.ok(r.readers.has(a), `${heavyCount} heavy, minute ${minute}: ${a} read`);
      assert.equal(r.heldWaiting, 0);
      weights.push(r.weight);
      w.later(MINUTE);
    }
    assert.ok(Math.max(...weights) <= PUSH_WEIGHT, `${heavyCount}: ${weights} — never past ${PUSH_WEIGHT}, in the minutes of first answers too`);
    // What each heavy answer weighed is kept: the next is planned at it.
    const records = await w.store.accounts(heavy);
    assert.ok(records.some((r) => r.fillsCost === PUSH_LIMITS.fillsMost), "a heavy account planned at its weight");
  }
});

test("an account owed longer is never held back by heavy strangers owed since: one queue, the longest waiting first", async () => {
  const w = await watched(12);
  const [mine, ...strangers] = w.accounts;
  // Mine has owed its fills a minute longer — its Guard's; the strangers never answered, and owe from this minute.
  const [kept] = await w.store.accounts([mine]);
  await w.store.putAccount({ ...kept, fillsCost: PUSH_LIMITS.fillsMost, fillsAt: NOON - 30 * MINUTE, owed: { held: [{ coin: "BTC", side: "long", size: 0.01 }], from: NOON - 2 * MINUTE, to: NOON - MINUTE }, positions: [] });
  w.hl.positions.set(mine, 0);
  w.hl.fills.set(mine, [guardFill(901, NOON - 90_000)]);
  for (const a of strangers) {
    w.hl.positions.set(a, 0.005);
    w.hl.fills.set(a, thousands(NOON));
  }
  const r = await w.run();
  assert.deepEqual(w.tagsOf(mine), ["guard:901"], "said that minute");
  assert.equal(r.fillsAsked[0].user, mine, "asked first, though its last answer was the heaviest there is");
  // Twelve accounts' perps, one market, mine's light answer; then a heavy stranger while its heaviest still fits.
  let planned = 12 * PUSH_LIMITS.accountRead + 20;
  let asked = 1;
  while (planned + PUSH_LIMITS.fillsMost <= PUSH_WEIGHT - 20) (planned += PUSH_LIMITS.fillsMost), (asked += 1);
  assert.equal(r.fillsAsked.length, asked, "then the strangers, each while its heaviest answer fits");
  assert.equal(r.fillsWaiting, 12 - r.fillsAsked.length, "the others wait their turn");
  assert.ok(r.weight <= PUSH_WEIGHT, `weight ${r.weight}`);
});

test("fills that do not fit stay owed: the account's other rules are said, its fills read in its turn — owed for an hour at most", async () => {
  // The ceiling's accounts take 60 of step 1's weight. Three heavy strangers owed longer take the answers at their heaviest that fit.
  const w = await watched(PUSH_LIMITS.accounts);
  const [a, ...others] = w.accounts;
  const strangers = others.slice(0, 3);
  w.hl.positions.set(a, 0);
  w.hl.fills.set(a, [guardFill(77, NOON - 10_000)]);
  let [kept] = await w.store.accounts([a]);
  await w.store.putAccount({ ...kept, fillsCost: PUSH_LIMITS.fillsMost });
  for (const stranger of strangers) {
    [kept] = await w.store.accounts([stranger]);
    await w.store.putAccount({ ...kept, fillsCost: PUSH_LIMITS.fillsMost, owed: { held: [{ coin: "BTC", side: "long", size: 0.02 }], from: NOON - 2 * MINUTE, to: NOON - MINUTE } });
    w.hl.fills.set(stranger, thousands(NOON));
  }
  const r1 = await w.run();
  assert.equal(r1.fillsWaiting, 1, JSON.stringify(r1));
  assert.deepEqual(r1.fillsAsked.map((q) => q.user), strangers, "the longest owed first, whatever they weigh");
  assert.ok(r1.weight <= PUSH_WEIGHT, `weight ${r1.weight}`);
  // Every reason at once: push is full, and a Guard waits — the admin loses neither.
  assert.equal(r1.behind.full.accounts, PUSH_LIMITS.accounts);
  assert.equal(r1.behind.fillsWaiting, 1);
  let [after] = await w.store.accounts([a]);
  assert.deepEqual(after.positions, [], "the read itself is kept");
  assert.equal(after.owed.from, NOON - MINUTE, "from the last read before the shrink");
  assert.deepEqual(after.owed.held, [{ coin: "BTC", side: "long", size: 0.01 }]);
  // The next minute it is owed longest: its turn, though its last answer was the heaviest there is.
  w.later(MINUTE);
  const r2 = await w.run();
  assert.ok(r2.readers.has(a), "read the next minute though it holds nothing now");
  assert.deepEqual(w.tagsOf(a), ["guard:77"]);
  assert.equal(r2.fillsAsked[0].user, a);
  assert.equal(r2.fillsAsked[0].startTime, NOON - MINUTE - 10_000, "the minute between the two reads, not up to now");
  [after] = await w.store.accounts([a]);
  assert.equal(after.owed, null);
  // Owed longer than an hour: dropped — and said, in the log and in the admin.
  await w.store.putAccount({ ...after, owed: { held: [{ coin: "BTC", side: "long", size: 0.01 }], from: w.now() - FILLS_BACK_MS - MINUTE, to: w.now() - FILLS_BACK_MS }, positions: [] });
  w.later(MINUTE);
  const logged = [];
  const r3 = await runPushWatch({ store: w.store, vapid: VAPID, info: w.hl.info, send: async () => ({ ok: true, gone: false, status: 201 }), now: w.now, monitor: false, log: (event, detail) => logged.push({ event, ...detail }) });
  assert.equal(r3.dropped, 1);
  assert.equal(r3.behind.dropped, 1);
  assert.deepEqual(logged.filter((l) => l.event === "fills-dropped"), [{ event: "fills-dropped", accounts: 1, afterMinutes: 60 }]);
  [after] = await w.store.accounts([a]);
  assert.equal(after.owed, null);
});

/* ------------------------------------------------- a new account's first read -- */

test("a new account is read the first minute, before any HIP-3 venue; every account's venue read in step 1; one not read keeps its positions", async () => {
  // The ceiling's accounts but one, on Hyperliquid's own perps and xyz, and a newcomer: each its own perps and one venue.
  const w = await watched(PUSH_LIMITS.accounts - 1);
  for (const a of w.accounts) {
    const [kept] = await w.store.accounts([a]);
    await w.store.putAccount({ ...kept, dexes: ["xyz"], venues: { xyz: NOON - MINUTE }, positions: [...kept.positions, { coin: "xyz:TSLA", side: "long", size: 1 }] });
    w.hl.hip3.set(a, 1);
  }
  const newcomer = account(999);
  await w.store.save({ subscription: subscription(), address: newcomer, prices: [], zone: null, previous: null }, NOON);
  // One account's venue does not answer this minute.
  const silent = w.accounts[7];
  const info = w.hl.info;
  const r = await runPushWatch({ store: w.store, vapid: VAPID, info: (body) => (body.dex === "xyz" && body.user === silent ? (w.hl.asked.push(body), Promise.reject(new Error("hyperliquid info 500"))) : info(body)), send: async () => ({ ok: true, gone: false, status: 201 }), now: w.now, monitor: false });
  assert.equal(r.heldWaiting, 0);
  assert.equal(r.firstWaiting, 0, JSON.stringify(r));
  assert.ok(w.hl.asked.some((q) => q.type === "clearinghouseState" && !q.dex && q.user === newcomer), "its own perps before anyone's HIP-3 venue");
  const xyz = w.hl.asked.filter((q) => q.type === "clearinghouseState" && q.dex === "xyz").map((q) => q.user);
  assert.equal(new Set(xyz).size, PUSH_LIMITS.accounts - 1, "every venue asked");
  assert.equal(r.venuesWaiting, 0);
  assert.ok(r.weight <= PUSH_WEIGHT);
  const [kept] = await w.store.accounts([silent]);
  assert.deepEqual(kept.positions.map((p) => p.coin), ["BTC", "xyz:TSLA"], "a venue not read keeps its positions — never taken for closed");
  assert.equal(kept.owed, null);
  assert.equal(kept.venues.xyz, NOON - MINUTE, "and is read first the next minute");
  const from = w.hl.asked.length;
  w.later(MINUTE);
  await w.run();
  assert.equal(w.hl.asked.slice(from).find((q) => q.type === "clearinghouseState" && q.dex === "xyz").user, silent);
});

/* --------------------------------------- one network cannot take another's room -- */

const post = (body, ip) => {
  const text = JSON.stringify(body);
  return new Request("https://rxn.gg/api/push", { method: "POST", headers: { "content-type": "application/json", "content-length": String(text.length), "sec-fetch-site": "same-origin", "x-real-ip": ip }, body: text });
};
const OWNER = account(4242);
const withVapid = (store, now = NOON) => ({ env: { ...ENV, ...VAPID_ENV }, store, now });

/** The server's own VAPID pair is not what these tests are about: a real one, its two halves one key. */
const VAPID_ENV = (() => {
  const pair = createECDH("prime256v1");
  pair.generateKeys();
  const secret = pair.getPrivateKey();
  return { NEXT_PUBLIC_RXN_VAPID_KEY: pair.getPublicKey().toString("base64url"), RXN_VAPID_PRIVATE_KEY: Buffer.concat([Buffer.alloc(32 - secret.length), secret]).toString("base64url"), RXN_VAPID_SUBJECT: "mailto:ops@rxn.gg" };
})();

test("a stranger's network fills every place of someone's account: the account holder still subscribes from their own", async () => {
  for (const [stranger, owner] of [["203.0.113.66", "198.51.100.7"], ["2001:db8:aaaa:1::1", "2001:db8:bbbb:1::1"]]) {
    const store = memoryPushStore(() => NOON);
    for (let i = 0; i < PUSH_LIMITS.rowsPerAccount; i++) assert.equal((await pushRoute(post({ subscription: subscription(), address: OWNER, prices: [] }, stranger), withVapid(store))).status, 200, `${stranger}: ${i}`);
    const sixth = await pushRoute(post({ subscription: subscription(), address: OWNER, prices: [] }, stranger), withVapid(store));
    assert.deepEqual([sixth.status, (await sixth.json()).why], [503, "account"], "the stranger's own room for it is full");
    const mine = await pushRoute(post({ subscription: subscription(), address: OWNER, prices: [] }, owner), withVapid(store));
    assert.equal(mine.status, 200, `${owner}: the account holder's own device is kept`);
    assert.equal((await store.rows()).filter((r) => r.address === OWNER).length, PUSH_LIMITS.rowsPerAccount + 1);
  }
  // The rows keep only the network's salted hash, never the address.
  const store = memoryPushStore(() => NOON);
  await pushRoute(post({ subscription: subscription(), address: OWNER, prices: [] }, "203.0.113.66"), withVapid(store));
  const [row] = await store.rows();
  assert.match(row.by, /^[0-9a-f]{32}$/);
  assert.ok(!JSON.stringify(row).includes("203.0.113.66"));
});

/* ----------------------------------------------- an IPv6 address is its block -- */

test("IPv6: one /64 is one caller for the asks, one /48 one network for new devices — forty addresses of a block take five places, not forty", async () => {
  const store = memoryPushStore(() => NOON);
  let kept = 0;
  for (let i = 0; i < 40; i++) {
    // Forty addresses in one /64, then across the /48.
    const ip = i < 20 ? `2001:db8:1:1::${(i + 1).toString(16)}` : `2001:db8:1:${(i + 1).toString(16)}::1`;
    const r = await pushRoute(post({ subscription: subscription(), address: account(i + 1), prices: [] }, ip), withVapid(store));
    if (r.status === 200) kept += 1;
    else assert.deepEqual([r.status, (await r.json()).why], [429, "busy"], ip);
  }
  assert.equal(kept, PUSH_LIMITS.newRowsPerCallerDay);
  assert.equal((await pushRoute(post({ subscription: subscription(), address: account(77), prices: [] }, "2001:db8:2::1"), withVapid(store))).status, 200, "another /48 has its own day");
  // The asks: by /64 — written any way an address can be written.
  const ask = (ip) => callerOf(new Request("https://rxn.gg/api/push", { headers: { "x-real-ip": ip } }), ENV, "api");
  const net = (ip) => callerOf(new Request("https://rxn.gg/api/push", { headers: { "x-real-ip": ip } }), ENV, "new");
  assert.equal(ask("2001:db8:1:1::1"), ask("2001:0db8:0001:0001:ffff:ffff:ffff:ffff"));
  assert.notEqual(ask("2001:db8:1:1::1"), ask("2001:db8:1:2::1"));
  assert.equal(net("2001:db8:1:1::1"), net("2001:db8:1:2::1"));
  assert.notEqual(net("2001:db8:1::1"), net("2001:db8:2::1"));
  assert.equal(ask("::ffff:203.0.113.5"), ask("203.0.113.5"), "an IPv4 address written as IPv6 is itself");
  assert.notEqual(ask("203.0.113.5"), ask("203.0.113.6"));
  assert.notEqual(ask("2001:db8:1:1::1"), net("2001:db8:1:1::1"), "the two counts never share a key");
  // One /64, past its asks: refused for every address in it.
  const busy = memoryPushStore(() => NOON);
  for (let i = 0; i < API_LIMIT.limit; i++) await pushRoute(post({ subscription: subscription(), address: null, prices: [] }, `2001:db8:9:9::${(i + 1).toString(16)}`), withVapid(busy));
  const past = await pushRoute(post({ subscription: subscription(), address: null, prices: [] }, "2001:db8:9:9::ffff"), withVapid(busy));
  assert.deepEqual([past.status, (await past.json()).why], [429, "rate"]);
});

/* -------------------------------------- the limit of asks is not «too many new devices» -- */

test("too many asks: 429 «rate», nothing changed on the server, and the page keeps saying what it said of the device", async () => {
  const store = memoryPushStore(() => NOON);
  const sub = subscription();
  const ip = "198.51.100.44";
  assert.equal((await pushRoute(post({ subscription: sub, address: OWNER, prices: [] }, ip), withVapid(store))).status, 200);
  let last = null;
  for (let i = 0; i < API_LIMIT.limit; i++) last = await pushRoute(post({ subscription: sub, address: OWNER, prices: [{ id: `abcd${String(i).padStart(4, "0")}`, coin: "ETH", op: "above", level: 4_000 + i, at: NOON }] }, ip), withVapid(store));
  assert.deepEqual([last.status, (await last.clone().json()).why], [429, "rate"]);
  const [row] = await store.rows();
  assert.equal(row.address, OWNER, "the device is kept as it was");
  // The page: «later» says nothing new — a kept device stays «on», a refused one stays refused; only the day's limit is «busy».
  assert.equal(pushStateOf(429, { why: "rate" }), "later");
  assert.equal(pushStateOf(429, { why: "busy" }), "busy");
  assert.equal(pushStateOf(429, null), "later");
  assert.equal(keptState("on", "later"), "on");
  assert.equal(keptState("full", "later"), "full");
  assert.equal(keptState(null, "later"), null);
  assert.equal(keptState("on", null), "on");
  assert.equal(keptState("on", "busy"), "busy");
  assert.equal(keptState("busy", "on"), "on");
});

/* ------------------------- a row lives from the browser's last word, in Redis as in memory -- */

/** Redis as Upstash answers the push store's commands, with lifetimes on a clock of the test's. */
function timedRedis(clock) {
  return pushRedis({ clock }).call;
}

test("push saying an alert does not lengthen a row's life: seven days from the browser's last word, in Redis and in memory alike", async () => {
  let at = NOON;
  const clock = () => at;
  for (const [name, store] of [["memory", memoryPushStore(clock)], ["Redis", redisPushStore(timedRedis(clock), "rxn:push:test:")]]) {
    at = NOON;
    const sub = subscription();
    const alert = { id: "ethup4000", coin: "ETH", op: "above", level: 4_000, at: NOON };
    assert.equal((await store.save({ subscription: sub, address: null, prices: [alert, { ...alert, id: "ethup4100", level: 4_100 }], zone: null, previous: null }, at)).ok, true);
    const [row] = await store.rows();
    // Six days on, push says one alert: the row is not renewed by it.
    at = NOON + 6 * 86_400_000;
    await store.said(row.id, ["ethup4000"], at);
    const [said] = await store.rows();
    assert.deepEqual(said.said, ["ethup4000"], name);
    assert.equal(said.seen, NOON, `${name}: seen is the browser's`);
    at = NOON + ROW_TTL_MS - 1;
    assert.equal((await store.rows()).length, 1, `${name}: alive to the last millisecond`);
    at = NOON + ROW_TTL_MS;
    assert.deepEqual(await store.rows(), [], `${name}: gone seven days after the browser's last word, not the alert's`);
    // Push saying an alert of a row gone writes nothing back.
    await store.said(row.id, ["ethup4100"], at);
    assert.deepEqual(await store.rows(), [], name);
    // What the watch read of an account: seven days after it was read, in memory as in Redis.
    at = NOON;
    await store.putAccount({ address: OWNER, readAt: NOON, sweptAt: NOON, dexes: [], positions: [], risk: {}, funding: {}, told: [] });
    at = NOON + ROW_TTL_MS - 1;
    assert.equal((await store.accounts([OWNER]))[0]?.readAt, NOON, name);
    at = NOON + ROW_TTL_MS;
    assert.deepEqual(await store.accounts([OWNER]), [null], name);
  }
});

/* ----------------------------------------- rxn.gg/docs says push is off where it is off -- */

test("rxn.gg/docs: where push is off, its part says so before «How it works» — in all 12 languages", () => {
  for (const locale of ["en", "uk", "es", "tr", "ru", "zh", "ko", "pt", "vi", "ja", "id", "fr"]) {
    const { chapter, lang } = chapterOf(locale, "apps");
    assert.equal(lang, locale, `${locale}: its own words`);
    const blocks = chapter.blocks;
    const at = blocks.findIndex((b) => b.id === "push");
    assert.ok(at >= 0, locale);
    const next = blocks.findIndex((b, i) => i > at && "h2" in b);
    const part = blocks.slice(at, next < 0 ? undefined : next);
    const note = part.findIndex((b) => b.when === "!push");
    const more = part.findIndex((b) => "more" in b);
    assert.ok(note > 0 && note < more, `${locale}: the note stands before «How it works»`);
    assert.equal(part[note].tone, "off", locale);
    const off = standing(part, { push: false });
    const on = standing(part, { push: true });
    assert.ok(off.some((b) => b.when === "!push"), `${locale}: shown with push off`);
    assert.ok(!on.some((b) => b.when === "!push"), `${locale}: gone with push on`);
  }
});
