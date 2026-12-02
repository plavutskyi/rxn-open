import { test } from "node:test";
import assert from "node:assert/strict";
import { createECDH, createPublicKey, randomBytes, verify } from "node:crypto";

import { GUARD_TAG } from "../vendor/rxn-bot/src/rules.ts";
import { memoryPushStore } from "./store.ts";
import { runPushWatch } from "./watch.ts";
import { sendPush } from "./webpush.ts";

/**
 * Web Push — the last check before push goes on. Every probe runs the
 * real `runPushWatch` and store over a Hyperliquid and push services of this file's own; nothing leaves the process.
 *
 * - **A stranger's browser «eats» the Guard.** Anyone can keep a working browser for a person's public address. When the
 *   person's push service once answered 503, the note counted as said through the stranger's browser — delivery was
 *   counted per account, not per browser — and the person never got their Guard. Now each browser gets its own Guard
 *   and its own liquidation warning: a note goes to every browser of the account until that browser's push service took
 *   it, and only then is it spent.
 * - **`REFUSED` by «most».** A stranger could still make it: twelve rows of prices only from twelve networks, or a
 *   «bridge» — one network keeping a browser on every person's account, which joined them all into one person. Then the
 *   admin said «check the VAPID pair», and a new pair cuts every subscription. Now only rows of an account vote, an account
 *   a push service took a message for is one person never joined with another, and the hint never asks for new keys.
 */

const NOON = Date.UTC(2026, 10, 10, 12, 0);
const MINUTE = 60_000;
const b64 = (bytes) => Buffer.from(bytes).toString("base64url");
const account = (tag, i) => `0x${tag}${String(i).padStart(40 - tag.length, "0")}`;

function vapidPair() {
  const pair = createECDH("prime256v1");
  pair.generateKeys();
  const secret = pair.getPrivateKey();
  return { subject: "mailto:ops@rxn.gg", publicKey: b64(pair.getPublicKey()), privateKey: b64(Buffer.concat([Buffer.alloc(32 - secret.length), secret])) };
}
const VAPID = vapidPair();

const subscription = () => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${b64(randomBytes(12))}`, keys: { p256dh: b64(createECDH("prime256v1").generateKeys()), auth: b64(randomBytes(16)) } });

/** Hyperliquid's own perps by address — a long of `size` BTC, entry 100 000, liquidation 50 000, at a mark of the test's — and fills. */
function hyperliquid(clock) {
  const sizes = new Map();
  const fills = new Map();
  let mark = 100_000;
  const asked = [];
  const info = async (body) => {
    asked.push({ ...body, at: clock() });
    if (body.type === "perpDexs") return [null];
    if (body.type === "metaAndAssetCtxs") return [{ universe: [{ name: "BTC", maxLeverage: 20, szDecimals: 4 }] }, [{ markPx: String(mark), midPx: String(mark), funding: "0.00001" }]];
    if (body.type === "clearinghouseState") {
      const size = sizes.get(body.user) ?? 0;
      return { marginSummary: { totalRawUsd: "1000" }, assetPositions: size ? [{ type: "oneWay", position: { coin: "BTC", szi: String(size), entryPx: "100000", positionValue: String(size * mark), liquidationPx: "50000", unrealizedPnl: "0", cumFunding: { sinceOpen: "0" } } }] : [] };
    }
    if (body.type === "userFillsByTime") return (fills.get(body.user) ?? []).filter((f) => f.time >= body.startTime && f.time <= body.endTime);
    throw new Error(`not a read of the test: ${body.type}`);
  };
  return {
    info,
    hold: (address, size) => sizes.set(address, size),
    fill: (address, f) => fills.set(address, [...(fills.get(address) ?? []), f]),
    setMark: (price) => (mark = price),
    fillsAsked: () => asked.filter((q) => q.type === "userFillsByTime").length,
  };
}

/** A Guard's fill that closed part of a long. */
const guardFill = (oid, time) => ({ coin: "BTC", time, px: "87600", sz: "0.01", dir: "Close Long", side: "A", closedPnl: "-124", oid, tid: oid, cloid: `0x${GUARD_TAG.slice(2)}${String(oid).padStart(16, "0")}` });

/** Push services that check the VAPID signature; `status` — a subscription's own answer. Every post kept, with its answer. */
function pushServices() {
  const status = new Map();
  const posts = [];
  const verifies = (authorization) => {
    const [, jwt, k] = /^vapid t=([\w-]+\.[\w-]+\.[\w-]+), k=([\w-]+)$/.exec(authorization) ?? [];
    if (!jwt) return false;
    const [header, claims, signature] = jwt.split(".");
    const point = Buffer.from(k, "base64url");
    const key = createPublicKey({ key: { kty: "EC", crv: "P-256", x: b64(point.subarray(1, 33)), y: b64(point.subarray(33, 65)) }, format: "jwk" });
    return verify("sha256", Buffer.from(`${header}.${claims}`), { key, dsaEncoding: "ieee-p1363" }, Buffer.from(signature, "base64url"));
  };
  const fetchImpl = async (url, init) => {
    const answer = status.get(url) ?? (verifies(init.headers.Authorization) ? 201 : 401);
    posts.push({ url, topic: init.headers.Topic ?? null, status: answer });
    return new Response(null, { status: answer });
  };
  const send = (sub, payload, vapid, options) => sendPush(sub, payload, vapid, { ...options, fetchImpl });
  /** The posts of one browser under one topic: `took` — those its push service took. */
  const of = (sub, topic) => {
    const list = posts.filter((p) => p.url === sub.endpoint && p.topic === topic);
    return { tried: list.length, took: list.filter((p) => p.status === 201).length };
  };
  return { status, posts, send, of };
}

function stand() {
  let clockNow = NOON;
  const clock = () => clockNow;
  const store = memoryPushStore(clock);
  const hl = hyperliquid(clock);
  const services = pushServices();
  const logged = [];
  const run = () => runPushWatch({ store, vapid: VAPID, info: hl.info, send: services.send, now: clock, monitor: false, log: (event, detail) => logged.push({ event, ...detail }) });
  /** An account read a minute ago holding a long of 1 BTC on Hyperliquid's own perps. */
  const holding = async (address) => {
    hl.hold(address, 1);
    await store.putAccount({ address, readAt: clockNow - MINUTE, sweptAt: clockNow, dexes: [], venues: {}, positions: [{ coin: "BTC", side: "long", size: 1 }], risk: {}, funding: {}, told: [] });
  };
  /** A browser kept for an address (or prices only), from a network. */
  const browser = async (address, network, prices = []) => {
    const sub = subscription();
    const saved = await store.save({ subscription: sub, address, prices, zone: null, previous: null }, clockNow, { caller: network });
    assert.equal(saved.ok, true, `${address} from ${network}: ${JSON.stringify(saved)}`);
    return sub;
  };
  return { store, hl, services, logged, run, holding, browser, clock, later: (ms) => (clockNow += ms) };
}

/* ============================================ a stranger's browser «eats» the Guard -- */

test("an attack: a stranger's working browser on the victim's public address, the victim's push service answers 503 once — the victim still gets the Guard the next minute, and the stranger's browser never twice", async () => {
  const s = stand();
  const victim = account("a", 1);
  await s.holding(victim);
  const mine = await s.browser(victim, "net-victim");
  const theirs = await s.browser(victim, "net-stranger");
  // The Guard closes part of the long between two reads; the victim's push service is down for that minute.
  s.hl.hold(victim, 0.99);
  s.hl.fill(victim, guardFill(4242, NOON - 30_000));
  s.services.status.set(mine.endpoint, 503);
  await s.run();
  assert.deepEqual(s.services.of(theirs, "guard-4242"), { tried: 1, took: 1 }, "the stranger's browser took it");
  assert.deepEqual(s.services.of(mine, "guard-4242"), { tried: 1, took: 0 }, "the victim's did not");
  let [watch] = await s.store.accounts([victim]);
  assert.ok(!watch.told.includes("guard:4242"), "not said: the victim's browser has not got it");
  assert.deepEqual(watch.reached["guard:4242"], [(await s.store.rows()).find((r) => r.subscription.endpoint === theirs.endpoint).id]);
  // The victim's push service is back: the Guard comes, to the victim's browser only — its fills not read again.
  s.services.status.delete(mine.endpoint);
  const fills = s.hl.fillsAsked();
  s.later(MINUTE);
  await s.run();
  assert.deepEqual(s.services.of(mine, "guard-4242"), { tried: 2, took: 1 }, "the victim got their Guard");
  assert.deepEqual(s.services.of(theirs, "guard-4242"), { tried: 1, took: 1 }, "never twice to the stranger's");
  assert.equal(s.hl.fillsAsked(), fills, "sent from what was read");
  [watch] = await s.store.accounts([victim]);
  assert.ok(watch.told.includes("guard:4242"), "said once every browser has it");
  assert.deepEqual([watch.guards, watch.reached], [[], {}]);
  // And never again.
  s.later(MINUTE);
  await s.run();
  assert.equal(s.services.posts.filter((p) => p.topic === "guard-4242").length, 3);
});

test("the same for the liquidation warning: each browser its own — the victim's comes the minute its push service is back, nobody's twice in one crossing, and both again after the price is back", async () => {
  const s = stand();
  const victim = account("a", 2);
  await s.holding(victim);
  const mine = await s.browser(victim, "net-victim");
  const theirs = await s.browser(victim, "net-stranger");
  // 70 % of the way to the liquidation price: past the warning line.
  s.hl.setMark(65_000);
  s.services.status.set(mine.endpoint, 503);
  await s.run();
  assert.deepEqual([s.services.of(mine, "liquidation-BTC").took, s.services.of(theirs, "liquidation-BTC").took], [0, 1]);
  s.services.status.delete(mine.endpoint);
  s.later(MINUTE);
  await s.run();
  assert.deepEqual(s.services.of(mine, "liquidation-BTC"), { tried: 2, took: 1 }, "the victim's warning came");
  assert.deepEqual(s.services.of(theirs, "liquidation-BTC"), { tried: 1, took: 1 }, "not twice to the stranger's");
  // Still past the line: said to both, so nobody again.
  s.later(MINUTE);
  await s.run();
  assert.equal(s.services.posts.filter((p) => p.topic === "liquidation-BTC").length, 3);
  // Back under the rearm line, then past the warning again: a new crossing, both told.
  s.hl.setMark(95_000);
  s.later(MINUTE);
  await s.run();
  s.hl.setMark(65_000);
  s.later(MINUTE);
  await s.run();
  assert.deepEqual([s.services.of(mine, "liquidation-BTC").took, s.services.of(theirs, "liquidation-BTC").took], [2, 2]);
});

test("a stranger's browser that never takes a note keeps nobody's Guard from them: the victim's comes once, the stranger's is tried for the hour, then the note goes — logged", async () => {
  const s = stand();
  const victim = account("a", 3);
  await s.holding(victim);
  const mine = await s.browser(victim, "net-victim");
  const theirs = await s.browser(victim, "net-stranger");
  s.services.status.set(theirs.endpoint, 500);
  s.hl.hold(victim, 0.99);
  s.hl.fill(victim, guardFill(77, NOON - 30_000));
  for (let minute = 0; minute <= 61; minute++) {
    await s.run();
    s.later(MINUTE);
  }
  assert.deepEqual(s.services.of(mine, "guard-77"), { tried: 1, took: 1 }, "the victim's Guard came once, the first minute");
  assert.equal(s.services.of(theirs, "guard-77").took, 0);
  assert.ok(s.services.of(theirs, "guard-77").tried >= 59, "the stranger's tried every minute of the hour");
  const [watch] = await s.store.accounts([victim]);
  assert.deepEqual([watch.guards, watch.reached], [[], {}], "dropped after the hour");
  assert.ok(s.logged.some((l) => l.event === "guard-dropped"));
});

/* ======================================================== REFUSED by «most» -- */

test("the first way to «most»: twelve rows of prices only from twelve networks, refused 401 — they do not vote, they go, and the admin says nothing of VAPID", async () => {
  const alert = (i) => [{ id: `btc${String(i).padStart(5, "0")}`, coin: "BTC", op: "above", level: 1, at: NOON }];
  for (const people of [5, 0]) {
    const s = stand();
    // People, each with their own account and network, an alert reached this minute.
    const own = [];
    for (let i = 0; i < people; i++) own.push(await s.browser(account("a", i), `net-${i}`, alert(i)));
    // A stranger's twelve rows of prices only, from twelve networks, each refused 401.
    const strangers = [];
    for (let i = 0; i < 12; i++) {
      const sub = await s.browser(null, `net-s${i}`, alert(100 + i));
      s.services.status.set(sub.endpoint, 401);
      strangers.push(sub);
    }
    const r = await s.run();
    assert.equal(r.gone, 12, `${people} people: the stranger's rows go — ${JSON.stringify(r.behind)}`);
    assert.deepEqual(r.behind?.refused ?? [], [], `${people} people`);
    assert.deepEqual((await s.store.rows()).map((row) => row.subscription.endpoint).sort(), own.map((sub) => sub.endpoint).sort());
    assert.equal(s.logged.filter((l) => l.event === "push-refused").length, 0);
  }
});

test("the second way to «most»: a «bridge» — one network keeps a browser on every person's account, each refused 401 — the people stay ten, the bridge goes, and the admin says nothing of VAPID", async () => {
  const s = stand();
  const people = [];
  for (let i = 0; i < 10; i++) {
    await s.holding(account("a", i));
    people.push(await s.browser(account("a", i), `net-${i}`));
  }
  // The bridge: one network, a browser on each of the ten accounts, and a few accounts of its own — every one refused.
  const bridge = [];
  for (let i = 0; i < 10; i++) bridge.push(await s.browser(account("a", i), "net-bridge"));
  for (let i = 0; i < 3; i++) {
    await s.holding(account("b", i));
    bridge.push(await s.browser(account("b", i), "net-bridge"));
  }
  for (const sub of bridge) s.services.status.set(sub.endpoint, 401);
  // Every account past its warning line: one note for every browser.
  s.hl.setMark(65_000);
  const r = await s.run();
  assert.equal(r.gone, 13, JSON.stringify(r.behind));
  assert.deepEqual(r.behind?.refused ?? [], []);
  assert.deepEqual((await s.store.rows()).map((row) => row.subscription.endpoint).sort(), people.map((sub) => sub.endpoint).sort());
  for (const sub of people) assert.equal(s.services.of(sub, "liquidation-BTC").took, 1);
});

test("RXN's own fault is still seen: every person's push service refuses 401 — no row goes, the stranger's working rows of prices only dilute nothing, and the hint asks for a check, never for new keys", async () => {
  const alert = (i) => [{ id: `btc${String(i).padStart(5, "0")}`, coin: "BTC", op: "above", level: 1, at: NOON }];
  const s = stand();
  for (let i = 0; i < 6; i++) {
    await s.holding(account("a", i));
    const sub = await s.browser(account("a", i), `net-${i}`);
    s.services.status.set(sub.endpoint, 401);
  }
  // Twelve working rows of prices only, from twelve networks: they do not vote either way.
  for (let i = 0; i < 12; i++) await s.browser(null, `net-s${i}`, alert(i));
  s.hl.setMark(65_000);
  const r = await s.run();
  assert.equal(r.gone, 0, "the request's fault, not the subscriptions'");
  assert.equal((await s.store.rows()).length, 18);
  assert.deepEqual(r.behind.refused, [{ status: 401, people: 6, of: 6 }], "every row stays, and the run says why: the admin's words for it never ask for new keys");
  assert.deepEqual(s.logged.filter((l) => l.event === "push-refused"), [{ event: "push-refused", status: 401, rows: 6, took: 12, people: 6, of: 6 }]);
});
