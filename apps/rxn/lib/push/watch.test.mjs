import { test } from "node:test";
import assert from "node:assert/strict";
import { createDecipheriv, createECDH, createHmac, randomBytes } from "node:crypto";

import { GUARD_TAG } from "../vendor/rxn-bot/src/rules.ts";
import { flagsOf } from "../docs/facts.ts";
import { FEATURES, stateOf } from "../docs/features.ts";
import { saidOf } from "../pwa/push.ts";
import { memoryWindow } from "../v1/window.ts";
import { v1PrefixOf } from "../v1/server.ts";
import { pushCronRoute, pushRoute, API_LIMIT, sharedBudgetFrom, sharedPrefixOf } from "./http.ts";
import { HELD_WEIGHT, PUSH_LIMITS } from "./limits.ts";
import { probe } from "./probe.mjs";
import { pushRunOf, pushStore, vapidFrom } from "./server.ts";
import { LOAD_KEY, memoryPushStore, redisPushStore, roomFor, rowId } from "./store.ts";
import { eventNotes, PUSH_WEIGHT, runPushWatch } from "./watch.ts";
import { sendPush } from "./webpush.ts";
import { PUSH_LANGS } from "./words.ts";
import { pushRedis } from "./fake-redis.mjs";

/**
 * Web Push: the store of subscriptions, `/api/push`, and the watch that sends — every key made here, in
 * the test: the VAPID pair, each browser's own pair and secret, so each message is read back as the browser would read it.
 * Hyperliquid and the push service are this file's own functions: nothing leaves the process.
 */

const b64 = (bytes) => Buffer.from(bytes).toString("base64url");

/** A VAPID pair as the account holder's script makes one. */
function vapidPair() {
  const pair = createECDH("prime256v1");
  pair.generateKeys();
  const secret = pair.getPrivateKey();
  return { subject: "mailto:ops@rxn.gg", publicKey: b64(pair.getPublicKey()), privateKey: b64(Buffer.concat([Buffer.alloc(32 - secret.length), secret])) };
}
const VAPID = vapidPair();
const ENV = { RXN_PUSH: "on", NEXT_PUBLIC_RXN_VAPID_KEY: VAPID.publicKey, RXN_VAPID_PRIVATE_KEY: VAPID.privateKey, RXN_VAPID_SUBJECT: VAPID.subject, KV_REST_API_URL: "https://stand.upstash.io", KV_REST_API_TOKEN: "stand", CRON_SECRET: "cron-secret-for-push-0001" };

/** A browser: its push subscription, and what it alone can read. */
function browser(host = "fcm.googleapis.com") {
  const ecdh = createECDH("prime256v1");
  ecdh.generateKeys();
  const auth = randomBytes(16);
  return { subscription: { endpoint: `https://${host}/fcm/send/${b64(randomBytes(12))}`, keys: { p256dh: b64(ecdh.getPublicKey()), auth: b64(auth) } }, ecdh, auth };
}

/** The browser's side of RFC 8291: what a push message decrypts to. */
function decrypt(body, b) {
  const salt = body.subarray(0, 16);
  const idlen = body.readUInt8(20);
  const serverKey = body.subarray(21, 21 + idlen);
  const secret = b.ecdh.computeSecret(serverKey);
  const hkdf = (s, ikm, info, len) => createHmac("sha256", createHmac("sha256", s).update(ikm).digest()).update(Buffer.concat([info, Buffer.from([1])])).digest().subarray(0, len);
  const ikm = hkdf(b.auth, secret, Buffer.concat([Buffer.from("WebPush: info\0"), b.ecdh.getPublicKey(), serverKey]), 32);
  const cek = hkdf(salt, ikm, Buffer.from("Content-Encoding: aes128gcm\0"), 16);
  const nonce = hkdf(salt, ikm, Buffer.from("Content-Encoding: nonce\0"), 12);
  const sealed = body.subarray(21 + idlen);
  const decipher = createDecipheriv("aes-128-gcm", cek, nonce);
  decipher.setAuthTag(sealed.subarray(sealed.length - 16));
  const plain = Buffer.concat([decipher.update(sealed.subarray(0, sealed.length - 16)), decipher.final()]);
  return JSON.parse(plain.subarray(0, -1).toString("utf8"));
}

/** The push services: every message kept with its headers; an endpoint marked gone answers 410, one marked down 503. */
function pushService() {
  const messages = [];
  const gone = new Set();
  const down = new Set();
  const fetchImpl = async (url, init) => {
    if (down.has(url)) return new Response(null, { status: 503 });
    messages.push({ url, headers: init.headers, body: Buffer.from(init.body) });
    return new Response(null, { status: gone.has(url) ? 410 : 201 });
  };
  const send = (subscription, payload, vapid, options) => sendPush(subscription, payload, vapid, { ...options, fetchImpl });
  return { messages, gone, down, send, to: (b) => messages.filter((m) => m.url === b.subscription.endpoint).map((m) => ({ ...decrypt(m.body, b), urgency: m.headers.Urgency, topic: m.headers.Topic ?? null, ttl: Number(m.headers.TTL) })) };
}

/** Hyperliquid's `/info` for the test: markets by dex, accounts by address and dex, fills by address — and every read made. */
function venue() {
  const markets = { "": [["BTC", 100_000, 0.00001], ["ETH", 3_900, 0.00001]], xyz: [["xyz:TSLA", 400, 0.00001]] };
  const accounts = new Map();
  const fills = new Map();
  const asked = [];
  const info = async (body) => {
    asked.push(body);
    if (body.type === "perpDexs") return [null, { name: "xyz" }];
    if (body.type === "metaAndAssetCtxs") {
      const list = markets[body.dex ?? ""] ?? [];
      return [{ universe: list.map(([name]) => ({ name, maxLeverage: 20, szDecimals: 4 })) }, list.map(([, mark, funding]) => ({ markPx: String(mark), midPx: String(mark), funding: String(funding) }))];
    }
    if (body.type === "clearinghouseState") {
      const positions = accounts.get(`${body.user}:${body.dex ?? ""}`) ?? [];
      return { marginSummary: { totalRawUsd: "1000" }, assetPositions: positions.map((p) => ({ type: "oneWay", position: { coin: p.coin, szi: String(p.szi), entryPx: String(p.entry), positionValue: String(Math.abs(p.szi) * p.mark), liquidationPx: String(p.liq), unrealizedPnl: "0", cumFunding: { sinceOpen: "0" } } })) };
    }
    if (body.type === "userFillsByTime") return fills.get(body.user) ?? [];
    throw new Error(`not a read of the test: ${body.type}`);
  };
  return { markets, accounts, fills, asked, info, hold: (address, dex, list) => accounts.set(`${address}:${dex}`, list) };
}

const ADDRESS = "0x" + "ab".repeat(20);
const watchBody = (b, extra = {}) => ({ subscription: b.subscription, address: ADDRESS, prices: [], zone: "UTC", ...extra });
const NOON = Date.UTC(2026, 10, 10, 12, 0);

async function stand(extra = {}) {
  let clockNow = NOON;
  const store = memoryPushStore(() => clockNow);
  const service = pushService();
  const hl = venue();
  const run = (over = {}) => runPushWatch({ store, vapid: VAPID, info: hl.info, send: service.send, now: () => clockNow, monitor: false, ...extra, ...over });
  return { store, service, hl, run, at: (t) => (clockNow = t), later: (ms) => (clockNow += ms) };
}

/* ---------------------------------------------------------------- the switch -- */

test("push is off until it is switched on, the VAPID pair, the store and the cron's secret are all there", () => {
  assert.ok(pushStore(ENV), "all four: on");
  assert.equal(pushStore({ ...ENV, CRON_SECRET: "" }), null, "no CRON_SECRET: the watch never runs, so no browser is kept for it");
  assert.equal(pushStore({ ...ENV, RXN_PUSH: "" }), null, "no switch");
  assert.equal(pushStore({ ...ENV, RXN_PUSH: "true" }), null, "a typo");
  assert.equal(pushStore({ ...ENV, RXN_VAPID_PRIVATE_KEY: "" }), null, "no VAPID: silently off");
  assert.equal(pushStore({ ...ENV, NEXT_PUBLIC_RXN_VAPID_KEY: "short" }), null);
  assert.equal(pushStore({ ...ENV, KV_REST_API_URL: "" }), null, "no store");
  assert.ok(vapidFrom(ENV), "the test's own pair is a VAPID pair");
  // rxn.gg/docs: push is «early» only where it is live.
  const push = FEATURES.find((f) => f.id === "push");
  assert.equal(stateOf(push, flagsOf({})), "building");
  assert.equal(stateOf(push, flagsOf(ENV)), "early");
  assert.equal(stateOf(push, flagsOf({ ...ENV, RXN_PUSH: "" })), "building");
  assert.equal(stateOf(push, flagsOf({ ...ENV, RXN_VAPID_PRIVATE_KEY: "" })), "building", "no VAPID: never early");
  assert.equal(stateOf(push, flagsOf({ ...ENV, CRON_SECRET: "" })), "building", "no CRON_SECRET: never «Early access»");
});

/* ----------------------------------------------------------------- the store -- */

/** Redis as Upstash answers the commands the push store sends — and the rate limit's script. */
function fakeRedis() {
  return pushRedis().call;
}

for (const [name, make] of [["memory", () => memoryPushStore(() => NOON)], ["Redis", () => redisPushStore(fakeRedis(), "rxn:push:test:")]]) {
  test(`the store (${name}): a row a browser; an address left out kept; said alerts not taken back; a renewed subscription carries over`, async () => {
    const store = make();
    const a = browser();
    const alert = { id: "abcd1234", coin: "ETH", op: "above", level: 4000, at: NOON };
    assert.deepEqual(await store.save({ ...watchBody(a, { prices: [alert] }), previous: null }, NOON), { ok: true, said: [] });
    let [row] = await store.rows();
    assert.equal(row.id, rowId(a.subscription.endpoint));
    assert.equal(row.address, ADDRESS);
    // A page that knows no account does not make the server forget it.
    await store.save({ subscription: a.subscription, address: null, prices: [alert], zone: null, previous: null }, NOON + 1);
    [row] = await store.rows();
    assert.equal(row.address, ADDRESS);
    assert.equal(row.zone, "UTC");
    // Push said the alert: it leaves the row, and the browser telling it again does not bring it back.
    await store.said(row.id, ["abcd1234"], NOON + 1);
    assert.deepEqual(await store.save({ ...watchBody(a, { prices: [alert] }), previous: null }, NOON + 2), { ok: true, said: ["abcd1234"] });
    [row] = await store.rows();
    assert.deepEqual(row.prices, []);
    // The browser renewed its subscription: the worker sends only the two endpoints.
    const b = browser();
    await store.save({ subscription: b.subscription, address: null, prices: [], zone: null, previous: a.subscription.endpoint }, NOON + 3);
    const rows = await store.rows();
    assert.equal(rows.length, 1);
    assert.equal(rows[0].subscription.endpoint, b.subscription.endpoint);
    assert.equal(rows[0].address, ADDRESS);
    assert.equal(rows[0].zone, "UTC");
    // The page's language rides with the row, and with its renewal.
    await store.save({ subscription: b.subscription, address: null, prices: [], zone: null, lang: "uk", previous: null }, NOON + 4);
    assert.equal((await store.rows())[0].lang, "uk");
    // What the watch read, many accounts in a few requests, in the order asked.
    await store.putAccount({ address: ADDRESS, readAt: 1, sweptAt: null, dexes: [], positions: [], risk: {}, funding: {}, told: [] });
    assert.deepEqual((await store.accounts([`0x${"cd".repeat(20)}`, ADDRESS])).map((a) => a?.readAt ?? null), [null, 1]);
    await store.remove(b.subscription.endpoint);
    assert.deepEqual(await store.rows(), []);
    // The lock: one run at a time.
    const token = await store.lock(1000);
    assert.ok(token);
    assert.equal(await store.lock(1000), null);
    await store.unlock(token);
    assert.ok(await store.lock(1000));
  });
}

test("room: only what the watch reads a minute — a new browser or account refused past it, never an old one dropped", async () => {
  let at = NOON;
  const store = memoryPushStore(() => at);
  const account = (i) => `0x${String(i).padStart(40, "0")}`;
  // Five browsers of one account at most.
  for (let i = 0; i < PUSH_LIMITS.rowsPerAccount; i++) assert.equal((await store.save({ ...watchBody(browser()), previous: null }, at)).ok, true);
  assert.deepEqual(await store.save({ ...watchBody(browser()), previous: null }, at), { ok: false, why: "account" });
  // The ceiling's accounts at most: one more is refused; a browser kept renews, a new one of a kept account comes in.
  const kept = [];
  for (let i = 1; i < PUSH_LIMITS.accounts; i++) {
    const b = browser();
    kept.push(b);
    assert.equal((await store.save({ ...watchBody(b, { address: account(i) }), previous: null }, at)).ok, true, String(i));
  }
  assert.deepEqual(await store.save({ ...watchBody(browser(), { address: account(999) }), previous: null }, at), { ok: false, why: "full" });
  assert.equal((await store.save({ ...watchBody(kept[0], { address: account(1) }), previous: null }, at)).ok, true, "a kept browser renews");
  assert.equal((await store.save({ ...watchBody(browser(), { address: account(2) }), previous: null }, at)).ok, true, "one more of a kept account");
  assert.equal((await store.save({ ...watchBody(browser(), { address: null, prices: [] }), previous: null }, at)).ok, true, "prices only: no account to read");
  // The last run could not read every account's own perps, or one venue of every account holding one: no new account until it can.
  const room = (rows, load, address = account(7)) => roomFor({ id: "new", address, prices: [], zone: null, said: [], at: NOON, seen: NOON, subscription: browser().subscription }, null, rows, load);
  assert.equal(room([], { at: NOON, held: 10, heldWaiting: 1 }), "full");
  assert.equal(room([], { at: NOON, held: 10, heldWaiting: 0, roundsWaiting: 1 }), "full", "an account had none of its venues read");
  assert.equal(room([], { at: NOON, held: 10, heldWaiting: 0, roundsWaiting: 0, venuesWaiting: 40 }), null, "venues read in turn close nothing");
  // What the accounts hold costs no room: the last account of the ceiling is taken whatever they hold.
  const others = Array.from({ length: PUSH_LIMITS.accounts - 1 }, (_, i) => ({ id: `r${i}`, address: account(100 + i), prices: [], zone: null, said: [], at: NOON + 1, seen: NOON + 1, subscription: browser().subscription }));
  assert.equal(room(others, { at: NOON, held: PUSH_LIMITS.accounts - 1, heldWaiting: 0, roundsWaiting: 0 }), null, "the last account that fits");
  assert.equal(room([...others, { ...others[0], id: "r-last", address: account(999) }], { at: NOON, held: PUSH_LIMITS.accounts, heldWaiting: 0 }), "full");
  // Rows nobody renewed for seven days go by themselves.
  at += PUSH_LIMITS.rowTtlDays * 86_400_000;
  assert.deepEqual(await store.rows(), []);
});

/* ----------------------------------------------------------------- /api/push -- */

const request = (method, body, headers = {}) => {
  const text = JSON.stringify(body);
  return new Request("https://rxn.gg/api/push", { method, headers: { "content-type": "application/json", "content-length": String(text.length), "sec-fetch-site": "same-origin", "x-real-ip": "203.0.113.5", ...headers }, body: text });
};

test("/api/push: 404 until push is live; only RXN's own pages; a limit per caller; the answer names what push said", async () => {
  const a = browser();
  assert.equal((await pushRoute(request("POST", watchBody(a)), { env: { ...ENV, RXN_PUSH: "" } })).status, 404);
  assert.equal((await pushRoute(request("POST", watchBody(a)), { env: { ...ENV, RXN_VAPID_SUBJECT: "" }, store: memoryPushStore(() => NOON) })).status, 404, "a store but no VAPID: off");
  const store = memoryPushStore(() => NOON);
  const deps = { env: ENV, store, now: NOON };
  assert.equal((await pushRoute(request("POST", watchBody(a), { "sec-fetch-site": "cross-site" }), deps)).status, 403);
  assert.equal((await pushRoute(request("POST", { subscription: { endpoint: "https://169.254.169.254/x", keys: a.subscription.keys } }), deps)).status, 400);
  const ok = await pushRoute(request("POST", watchBody(a, { zone: "Europe/Kyiv" })), deps);
  assert.equal(ok.status, 200);
  assert.deepEqual(await ok.json(), { said: [] });
  assert.equal((await store.rows())[0].zone, "Europe/Kyiv");
  assert.equal((await pushRoute(request("DELETE", { endpoint: a.subscription.endpoint }), deps)).status, 204);
  assert.deepEqual(await store.rows(), []);
  // One caller, too many asks: refused until the window passes.
  const busy = { env: ENV, store: memoryPushStore(() => NOON), now: NOON };
  let last = null;
  for (let i = 0; i <= API_LIMIT.limit; i++) last = await pushRoute(request("POST", watchBody(a)), busy);
  assert.equal(last.status, 429);
  // A few new browsers a day from one place; one kept already renews all the same.
  const day = { env: ENV, store: memoryPushStore(() => NOON), now: NOON };
  const mine = [];
  for (let i = 0; i < PUSH_LIMITS.newRowsPerCallerDay; i++) {
    const b = browser();
    mine.push(b);
    assert.equal((await pushRoute(request("POST", watchBody(b, { address: `0x${String(i + 1).padStart(40, "0")}` }), { "x-real-ip": "198.51.100.20" }), day)).status, 200, String(i));
  }
  const sixth = await pushRoute(request("POST", watchBody(browser()), { "x-real-ip": "198.51.100.20" }), day);
  assert.deepEqual([sixth.status, (await sixth.json()).why], [429, "busy"]);
  assert.equal((await pushRoute(request("POST", watchBody(mine[0], { address: `0x${"1".padStart(40, "0")}` }), { "x-real-ip": "198.51.100.20" }), day)).status, 200, "a kept browser renews");
  assert.equal((await pushRoute(request("POST", watchBody(browser()), { "x-real-ip": "198.51.100.21" }), day)).status, 200, "another place has its own day");
  // No room: 503 with why, so the page says it instead of «on» — and a refusal for room spends nothing of the caller's day.
  const full = memoryPushStore(() => NOON);
  await full.set(LOAD_KEY, JSON.stringify({ at: NOON, held: PUSH_LIMITS.accounts, heldWaiting: 3 }), 600_000);
  const waiting = browser();
  for (let i = 0; i < 10; i++) {
    const refused = await pushRoute(request("POST", watchBody(waiting), { "x-real-ip": "198.51.100.30" }), { env: ENV, store: full, now: NOON + i });
    assert.deepEqual([refused.status, (await refused.json()).why], [503, "full"], String(i));
  }
  await full.set(LOAD_KEY, JSON.stringify({ at: NOON, held: 1, heldWaiting: 0 }), 600_000);
  assert.equal((await pushRoute(request("POST", watchBody(waiting), { "x-real-ip": "198.51.100.30" }), { env: ENV, store: full, now: NOON + 20 })).status, 200, "room again: kept, the day not spent by the refusals");
  // The page's side reads the ids, and only ids.
  assert.deepEqual(saidOf({ said: ["abcd1234", 7, "<script>", "zz"] }), ["abcd1234"]);
  assert.deepEqual(saidOf(null), []);
});

test("an internet address is kept only as a salted hash: no key or value of the store carries it", async () => {
  const calls = [];
  const redis = fakeRedis();
  const store = redisPushStore(async (command) => {
    calls.push(command.map(String).join(" "));
    return redis(command);
  }, "rxn:push:test:");
  const ip = "203.0.113.77";
  for (const b of [browser(), browser()]) assert.equal((await pushRoute(request("POST", watchBody(b), { "x-real-ip": ip }), { env: ENV, store, now: NOON })).status, 200);
  assert.ok(calls.length > 0);
  assert.equal(calls.filter((c) => c.includes(ip)).length, 0, calls.find((c) => c.includes(ip)));
  assert.ok(calls.some((c) => /hit:api:[0-9a-f]{32}\b/.test(c)), "the limit counts by the hash");
  assert.ok(calls.some((c) => /hit:new:[0-9a-f]{32}\b/.test(c)), "and so does the day's new browsers");
  // Another deployment's salt: another hash for the same address.
  const other = [];
  const store2 = redisPushStore(async (command) => (other.push(command.map(String).join(" ")), redis(command)), "rxn:push:test2:");
  await pushRoute(request("POST", watchBody(browser()), { "x-real-ip": ip }), { env: { ...ENV, KV_REST_API_TOKEN: "another" }, store: store2, now: NOON });
  const hashOf = (list) => /hit:api:([0-9a-f]{32})/.exec(list.find((c) => c.includes("hit:api:")))[1];
  assert.notEqual(hashOf(other), hashOf(calls));
});

/* ------------------------------------------------------------------ the watch -- */

test("a price alert: pushed once with the tab closed, gone from the row, and named back to its browser", async () => {
  const s = await stand();
  const a = browser();
  const alert = { id: "ethup4000", coin: "ETH", op: "above", level: 4000, at: NOON };
  await s.store.save({ ...watchBody(a, { address: null, prices: [alert] }), previous: null }, NOON);
  let r = await s.run();
  assert.equal(r.sent, 0, "ETH at 3,900: not yet");
  s.hl.markets[""][1][1] = 4_100;
  s.later(60_000);
  r = await s.run();
  assert.equal(r.sent, 1, JSON.stringify(r));
  const [m] = s.service.to(a);
  assert.deepEqual({ title: m.title, body: m.body, tag: m.tag, url: m.url, urgent: m.urgent }, { title: "ETH above 4,000", body: "Now 4,100.", tag: "price:ethup4000", url: "/trade?market=ETH", urgent: false });
  assert.equal(m.urgency, "normal");
  assert.deepEqual((await s.store.rows())[0].prices, []);
  assert.deepEqual(await s.store.save({ ...watchBody(a, { address: null, prices: [alert] }), previous: null }, NOON + 120_000), { ok: true, said: ["ethup4000"] });
  s.later(60_000);
  assert.equal((await s.run()).sent, 0, "said once");
  assert.ok(s.hl.asked.every((b) => b.type === "metaAndAssetCtxs"), "prices alone: only the markets are read");
});

test("liquidation risk and funding against a position: once per crossing, urgent for the liquidation, again after it eased", async () => {
  const s = await stand();
  const a = browser();
  await s.store.save({ ...watchBody(a), previous: null }, NOON);
  s.hl.hold(ADDRESS, "", [{ coin: "BTC", szi: 0.01, entry: 100_000, mark: 100_000, liq: 80_000 }]);
  s.hl.markets[""][0] = ["BTC", 100_000, 0.0002];
  await s.run();
  let msgs = s.service.to(a);
  assert.deepEqual(msgs.map((m) => m.tag), ["funding:BTC"], "funding against the long at 0.02 % an hour");
  assert.match(msgs[0].body, /^Your long pays 0\.0200% an hour, 175\.2% a year\.$/);
  // The mark falls 60 % of the way to liquidation: once.
  s.hl.markets[""][0] = ["BTC", 87_500, 0.0002];
  s.later(60_000);
  await s.run();
  s.later(60_000);
  await s.run();
  msgs = s.service.to(a);
  assert.deepEqual(msgs.map((m) => m.tag), ["funding:BTC", "liquidation:BTC"]);
  assert.equal(msgs[1].urgency, "high", "the liquidation wakes a phone at once");
  assert.equal(msgs[1].topic, "liquidation-BTC");
  assert.equal(msgs[1].urgent, true);
  // Back under the line that rearms it, then over again: said again.
  s.hl.markets[""][0] = ["BTC", 92_000, 0.00001];
  s.later(60_000);
  await s.run();
  s.hl.markets[""][0] = ["BTC", 87_000, 0.00001];
  s.later(60_000);
  await s.run();
  assert.deepEqual(s.service.to(a).map((m) => m.tag), ["funding:BTC", "liquidation:BTC", "liquidation:BTC"]);
});

test("the kinds a browser chose on the notifications screen: the rest never pushed to it, and never held waiting for it", async () => {
  const s = await stand();
  const a = browser();
  const b = browser();
  const alert = { id: "ethup4000", coin: "ETH", op: "above", level: 4000, at: NOON };
  // One browser takes only liquidation risk by push; the other, every kind (it names none).
  await s.store.save({ ...watchBody(a, { prices: [alert], kinds: ["liquidation"] }), previous: null }, NOON);
  await s.store.save({ ...watchBody(b), previous: null }, NOON);
  assert.deepEqual((await s.store.rows()).map((row) => row.kinds ?? null).sort(), [["liquidation"], null].sort());
  s.hl.hold(ADDRESS, "", [{ coin: "BTC", szi: 0.01, entry: 100_000, mark: 100_000, liq: 80_000 }]);
  s.hl.markets[""][0] = ["BTC", 100_000, 0.0002];
  s.hl.markets[""][1][1] = 4_100;
  await s.run();
  assert.deepEqual(s.service.to(a).map((m) => m.tag), [], "no funding, no price by push to the browser that chose neither");
  assert.deepEqual(s.service.to(b).map((m) => m.tag), ["funding:BTC"]);
  assert.equal((await s.store.rows()).find((row) => row.kinds)?.prices.length, 1, "its price alert waits for the open tab");
  // Funding counted as had by both: not sent to the other again, nor kept owed for the browser that declined it.
  s.later(60_000);
  await s.run();
  assert.deepEqual(s.service.to(b).map((m) => m.tag), ["funding:BTC"]);
  s.hl.markets[""][0] = ["BTC", 87_500, 0.0002];
  s.later(60_000);
  await s.run();
  assert.deepEqual(s.service.to(a).map((m) => m.tag), ["liquidation:BTC"]);
  // A renewal of the subscription (the worker's) names nothing else: the kinds stay.
  const renewed = browser();
  await s.store.save({ subscription: renewed.subscription, address: null, prices: [], zone: null, previous: a.subscription.endpoint }, NOON + 200_000);
  assert.deepEqual((await s.store.rows()).find((row) => row.subscription.endpoint === renewed.subscription.endpoint)?.kinds, ["liquidation"]);
});

test("the Guard fired: a position gone, its Guard's fills — one note per order, with the result, never twice", async () => {
  const s = await stand();
  const a = browser();
  const b = browser("updates.push.services.mozilla.com");
  await s.store.save({ ...watchBody(a), previous: null }, NOON);
  await s.store.save({ ...watchBody(b), previous: null }, NOON);
  s.hl.hold(ADDRESS, "xyz", [{ coin: "xyz:TSLA", szi: -2, entry: 400, mark: 400, liq: 480 }]);
  await s.run();
  s.hl.hold(ADDRESS, "xyz", []);
  const guard = `${GUARD_TAG}0000000000000001`;
  s.hl.fills.set(ADDRESS, [
    { coin: "xyz:TSLA", time: NOON + 30_000, px: "430", sz: "1.5", dir: "Close Short", side: "B", closedPnl: "-45", oid: 77, tid: 1, cloid: guard },
    { coin: "xyz:TSLA", time: NOON + 31_000, px: "432", sz: "0.5", dir: "Close Short", side: "B", closedPnl: "-16", oid: 77, tid: 2, cloid: guard },
    { coin: "BTC", time: NOON + 32_000, px: "1", sz: "1", dir: "Close Long", side: "A", closedPnl: "1", oid: 78, tid: 3, cloid: null },
  ]);
  s.later(60_000);
  await s.run();
  for (const device of [a, b]) {
    const [m] = s.service.to(device);
    assert.equal(m.title, "Guard fired · TSLA", "every browser of the account");
    assert.equal(m.tag, "guard:77", "the tab's own tag: a device with the tab open shows it once");
    assert.match(m.body, /^Your short closed at 430\.5 — 2 TSLA, −\$61\.00, before liquidation\.$/);
    assert.equal(m.urgency, "high");
  }
  s.later(60_000);
  await s.run();
  assert.equal(s.service.to(a).length, 1, "told once");
  assert.ok(s.hl.asked.some((q) => q.type === "clearinghouseState" && q.dex === "xyz"), "the dex it held is read every time");
});

test("the Monitor: quiet at night in the device's zone, the Guard and liquidation still ring; the calendar on HIP-3 markets held", async () => {
  const night = Date.UTC(2026, 10, 10, 2, 0);
  const s = await stand({ monitor: true });
  s.at(night);
  const a = browser();
  await s.store.save({ ...watchBody(a, { address: null, zone: "UTC", prices: [{ id: "btcdown95", coin: "BTC", op: "below", level: 101_000, at: night }] }), previous: null }, night);
  await s.run();
  assert.equal(s.service.to(a)[0].silent, true, "a price at 02:00: shown without a sound");
  const kyiv = browser();
  await s.store.save({ ...watchBody(kyiv, { address: null, zone: "Asia/Tokyo", prices: [{ id: "btcdown96", coin: "BTC", op: "below", level: 101_000, at: night }] }), previous: null }, night);
  s.later(60_000);
  await s.run();
  assert.equal(s.service.to(kyiv)[0].silent, undefined, "11:00 in Tokyo: with a sound");
  // Without the Monitor: as the tab says it, never quiet.
  const plain = await stand();
  plain.at(night);
  const c = browser();
  await plain.store.save({ ...watchBody(c, { address: null, prices: [{ id: "btcdown97", coin: "BTC", op: "below", level: 101_000, at: night }] }), previous: null }, night);
  await plain.run();
  assert.equal(plain.service.to(c)[0].silent, undefined);
  // A Saturday: the US market is shut over the weekend; a TSLA short hears it once, a BTC long nothing.
  const saturday = Date.UTC(2026, 10, 14, 15, 0);
  const notes = eventNotes([{ coin: "xyz:TSLA", side: "short", size: 1, entry: 400, mark: 400, liquidation: 480, distance: 0.2, pnl: 0 }], [], saturday);
  assert.equal(notes.length, 1, JSON.stringify(notes));
  assert.equal(notes[0].kind, "event");
  assert.match(notes[0].title, /^US market/);
  assert.equal(notes[0].body, "You hold TSLA short · prices can jump.");
  assert.equal(notes[0].url, "/trade?market=xyz%3ATSLA");
  assert.deepEqual(eventNotes([{ coin: "xyz:TSLA", side: "short", size: 1, entry: 400, mark: 400, liquidation: 480, distance: 0.2, pnl: 0 }], [notes[0].tag], saturday), [], "once");
  assert.deepEqual(eventNotes([{ coin: "BTC", side: "long", size: 1, entry: 1, mark: 1, liquidation: null, distance: null, pnl: 0 }], [], saturday), []);
});

test("a dead subscription goes at once; one run at a time", async () => {
  const s = await stand();
  const a = browser();
  await s.store.save({ ...watchBody(a, { address: null, prices: [{ id: "ethup3000", coin: "ETH", op: "above", level: 3_000, at: NOON }] }), previous: null }, NOON);
  s.service.gone.add(a.subscription.endpoint);
  const r = await s.run();
  assert.equal(r.gone, 1);
  assert.deepEqual(await s.store.rows(), [], "the row is gone");
  // Another run holds the lock.
  const token = await s.store.lock(55_000);
  assert.deepEqual((await s.run()).ran, false);
  await s.store.unlock(token);
});

/* ------------------------------------------------------------ the load -- */

test("the probe: 20, 50, 100 and 500 accounts with a position — each taken read every minute, the rest refused, the weight under its cap", async () => {
  for (const accounts of [20, 50, 100, 500]) {
    const r = await probe({ runPushWatch, memoryPushStore, accounts, settle: 30 });
    assert.equal(r.taken, Math.min(accounts, PUSH_LIMITS.accounts), `${accounts}: taken`);
    assert.equal(r.readAll, r.taken, `${accounts}: every account taken is read`);
    assert.ok(r.worstGapMin <= 1, `${accounts}: an account with a position waited ${r.worstGapMin} min`);
    assert.ok(r.maxWeight <= PUSH_WEIGHT, `${accounts}: weight ${r.maxWeight}`);
    assert.equal(r.heldWaiting, 0, `${accounts}: none waited`);
  }
});

test("an attack of 200 rows naming other people's addresses slows no account with a position, and takes no more than the room left", async () => {
  const r = await probe({ runPushWatch, memoryPushStore, accounts: 20, attack: 200, settle: 12 });
  assert.equal(r.taken, 20);
  assert.ok(r.worstGapMin <= 1, `waited ${r.worstGapMin} min`);
  assert.equal(r.strangers, PUSH_LIMITS.accounts - 20, "the rest of the room, and not a row more");
  // The attack first: the people after it are refused, and the page says so — never «on» for a device not read.
  const first = await probe({ runPushWatch, memoryPushStore, accounts: 0, attack: 60, settle: 2 });
  assert.equal(first.strangers, PUSH_LIMITS.accounts);
});

test("accounts on HIP-3 venues cost no more room: the ceiling's accounts are taken, and every one is still read every minute", async () => {
  const half = await probe({ runPushWatch, memoryPushStore, accounts: 100, hip3Every: 2, settle: 30 });
  const all = await probe({ runPushWatch, memoryPushStore, accounts: 100, hip3Every: 1, settle: 30 });
  for (const r of [half, all]) {
    assert.ok(r.worstGapMin <= 1, `waited ${r.worstGapMin} min`);
    assert.equal(r.hip3Known, r.hip3Held, "every HIP-3 position found");
    assert.equal(r.heldWaiting, 0);
    assert.equal(r.taken, PUSH_LIMITS.accounts, "each account has its share of a minute, whatever it holds");
    assert.ok(r.maxWeight <= PUSH_WEIGHT, `weight ${r.maxWeight}`);
  }
});

test("the shared budget: push's own reads are counted in the REST's window and go even when it is spent — an account with no position in its turn too", async () => {
  // The very window the REST takes from: the same prefix on every deployment.
  for (const env of [{}, { VERCEL_ENV: "production" }, { VERCEL_ENV: "preview" }, { VERCEL_ENV: " development " }]) assert.equal(sharedPrefixOf(env), v1PrefixOf(env), JSON.stringify(env));
  const s = await stand();
  const window = memoryWindow();
  // The REST spent the whole minute.
  await window.take("hl-weight", 600, 600, 60_000, NOON);
  const shared = sharedBudgetFrom(window, () => NOON);
  const holder = browser();
  const idle = browser();
  await s.store.save({ ...watchBody(holder), previous: null }, NOON);
  await s.store.save({ ...watchBody(idle, { address: `0x${"cd".repeat(20)}` }), previous: null }, NOON);
  s.hl.hold(ADDRESS, "", [{ coin: "BTC", szi: 0.01, entry: 100_000, mark: 100_000, liq: 80_000 }]);
  // A new account's first read is push's own: it goes whatever the REST spent — a device kept is a device read.
  const r1 = await s.run({ shared });
  assert.equal(r1.read, 2);
  assert.equal(r1.firstWaiting, 0);
  // Read once and holding nothing, an account is read every few minutes — its share of push's own minute, whatever the REST spent.
  await s.store.putAccount({ address: `0x${"cd".repeat(20)}`, readAt: NOON - 5 * 60_000, sweptAt: NOON, dexes: [], positions: [], risk: {}, funding: {}, told: [] });
  // Once known to hold a position, the account is read whatever the REST spent — and the window counts it.
  await s.store.putAccount({ address: ADDRESS, readAt: NOON - 60_000, sweptAt: NOON - 60_000, dexes: [], positions: [{ coin: "BTC", side: "long", size: 0.01 }], risk: {}, funding: {}, told: [] });
  s.later(60_000);
  await window.take("hl-weight", 600, 600, 60_000, NOON + 60_000);
  const before = (await window.take("hl-weight", 0, 600, 60_000, NOON + 60_000)).used;
  const r2 = await s.run({ shared: sharedBudgetFrom(window, () => NOON + 60_000) });
  assert.equal(r2.read, 2);
  assert.equal(r2.heldWaiting, 0);
  assert.equal(r2.waiting, 0, "the account with no position read in its turn");
  const after = (await window.take("hl-weight", 0, 600, 60_000, NOON + 60_000)).used;
  assert.equal(after - before, r2.weight, "every read push made is in the shared window");
});

test("a rule counts as said only once its note went: the liquidation and the Guard are tried again the next minute", async () => {
  const s = await stand();
  const a = browser();
  await s.store.save({ ...watchBody(a), previous: null }, NOON);
  s.hl.hold(ADDRESS, "", [{ coin: "BTC", szi: 0.01, entry: 100_000, mark: 100_000, liq: 80_000 }]);
  await s.run();
  // The mark falls toward liquidation while the push service is down: not said, still armed.
  s.hl.markets[""][0] = ["BTC", 87_500, 0.00001];
  s.service.down.add(a.subscription.endpoint);
  s.later(60_000);
  const failed = await s.run();
  assert.equal(failed.failed, 1);
  assert.deepEqual(s.service.to(a).map((m) => m.tag), []);
  s.service.down.delete(a.subscription.endpoint);
  s.later(60_000);
  await s.run();
  assert.deepEqual(s.service.to(a).map((m) => m.tag), ["liquidation:BTC"], "said once it could be");
  // The Guard closes it while the service is down again: the next run reads the fills again and says it.
  s.hl.hold(ADDRESS, "", []);
  s.hl.fills.set(ADDRESS, [{ coin: "BTC", time: NOON + 150_000, px: "86000", sz: "0.01", dir: "Close Long", side: "A", closedPnl: "-140", oid: 91, tid: 7, cloid: `${GUARD_TAG}0000000000000009` }]);
  s.service.down.add(a.subscription.endpoint);
  s.later(60_000);
  await s.run();
  assert.equal(s.service.to(a).length, 1);
  s.service.down.delete(a.subscription.endpoint);
  s.later(60_000);
  await s.run();
  const said = s.service.to(a);
  assert.deepEqual(said.map((m) => m.tag), ["liquidation:BTC", "guard:91"]);
  assert.equal(said[1].ttl, 86_400, "a result waits a day for a phone that is off");
  s.later(60_000);
  await s.run();
  assert.equal(s.service.to(a).length, 2, "and once");
});

test("each note in the device's language — twelve, the English the tab's own", async () => {
  const s = await stand();
  const devices = PUSH_LANGS.map((lang) => [lang, browser()]);
  for (const [lang, b] of devices) await s.store.save({ ...watchBody(b, { address: null, lang, prices: [{ id: `ethup${lang}`, coin: "ETH", op: "above", level: 4_000, at: NOON }] }), previous: null }, NOON);
  s.hl.markets[""][1][1] = 4_100.5;
  await s.run();
  const said = Object.fromEntries(devices.map(([lang, b]) => [lang, s.service.to(b)[0]]));
  assert.deepEqual([said.en.title, said.en.body], ["ETH above 4,000", "Now 4,100.5."]);
  const uk = (n) => n.toLocaleString("uk-UA", { maximumSignificantDigits: 6 });
  assert.deepEqual([said.uk.title, said.uk.body], [`ETH вище ${uk(4_000)}`, `Зараз ${uk(4_100.5)}.`]);
  assert.match(uk(4_000), /^4\s000$/u, "grouped as Ukrainian groups it");
  assert.deepEqual([said.ja.title, said.ja.body], ["ETH が 4,000 を上回りました", "現在 4,100.5。"]);
  assert.equal(new Set(Object.values(said).map((m) => m.title)).size, 12, "twelve different words");
  for (const [lang, m] of Object.entries(said)) assert.equal(m.tag, `price:ethup${lang}`, "the tab's own tag");
});

test("the run's state for rxn.gg/admin, as data: what it did, and why it is behind when it is", async () => {
  const s = await stand();
  await s.store.save({ ...watchBody(browser()), previous: null }, NOON);
  await s.run();
  const run = JSON.parse(await s.store.get("run"));
  assert.equal(run.ok, true);
  assert.deepEqual([run.counts.rows, run.counts.accounts], [1, 1]);
  assert.equal(run.behind, null);
  assert.equal(run.said, undefined, "no words: the admin has its own");
  // The ceiling's accounts: full — said in the admin, a new one refused.
  const full = await stand();
  for (let i = 0; i < PUSH_LIMITS.accounts; i++) await full.store.save({ ...watchBody(browser(), { address: `0x${String(i + 1).padStart(40, "0")}` }), previous: null }, NOON);
  const r = await full.run();
  assert.deepEqual(r.behind.full, { accounts: PUSH_LIMITS.accounts, of: PUSH_LIMITS.accounts });
  assert.equal(await pushRunOf({ ...ENV, RXN_PUSH: "" }), null, "push off: nothing to read");
});

test("/api/cron/push: only with CRON_SECRET; off while push is not live; a run's report otherwise", async () => {
  const cron = (secret) => new Request("https://rxn.gg/api/cron/push", { headers: secret ? { authorization: `Bearer ${secret}` } : {} });
  assert.equal((await pushCronRoute(cron(ENV.CRON_SECRET), { env: { ...ENV, CRON_SECRET: "" } })).status, 503);
  assert.equal((await pushCronRoute(cron("wrong"), { env: ENV })).status, 401);
  const off = await pushCronRoute(cron(ENV.CRON_SECRET), { env: { ...ENV, RXN_PUSH: "" } });
  assert.deepEqual(await off.json(), { job: "push", ran: false, why: "push is off — RXN_PUSH, the VAPID pair and the store" });
  const s = await stand();
  const a = browser();
  await s.store.save({ ...watchBody(a, { address: null, prices: [{ id: "ethup3000", coin: "ETH", op: "above", level: 3_000, at: NOON }] }), previous: null }, NOON);
  const r = await pushCronRoute(cron(ENV.CRON_SECRET), { env: ENV, store: s.store, info: s.hl.info, send: s.service.send, now: () => NOON, shared: null });
  const report = await r.json();
  assert.equal(report.ran, true);
  assert.equal(report.sent, 1);
});

test("Hyperliquid failing a read: the list of dexes not read still reads the account; an account not read keeps what it had", async () => {
  const s = await stand();
  const a = browser();
  await s.store.save({ ...watchBody(a), previous: null }, NOON);
  s.hl.hold(ADDRESS, "", [{ coin: "BTC", szi: 0.01, entry: 100_000, mark: 100_000, liq: 80_000 }]);
  const info = s.hl.info;
  const r = await s.run({ info: async (body) => (body.type === "perpDexs" ? Promise.reject(new Error("hyperliquid info 500")) : info(body)) });
  assert.equal(r.ran, true);
  assert.equal(r.read, 1);
  assert.deepEqual((await s.store.accounts([ADDRESS]))[0].positions, [{ coin: "BTC", side: "long", size: 0.01 }]);
  // Every account read fails: nothing is sent, nothing it held is forgotten.
  s.later(60_000);
  const down = await s.run({ info: async (body) => (body.type === "clearinghouseState" ? Promise.reject(Object.assign(new Error("hyperliquid info 429"), { status: 429 })) : info(body)) });
  assert.equal(down.read, 0);
  assert.deepEqual((await s.store.accounts([ADDRESS]))[0].positions, [{ coin: "BTC", side: "long", size: 0.01 }]);
});

test("the Guard's fills keep their own room even when the accounts took the markets' spare weight", async () => {
  // The ceiling's accounts, each on Hyperliquid's own perps and on xyz: step 1 spends their whole share and the markets'
  // spare — the markets want only two reads. A Guard that fires on one of them still has its fills read that same minute.
  const s = await stand();
  const accounts = Array.from({ length: PUSH_LIMITS.accounts }, (_, i) => `0x${String(i + 1).padStart(40, "0")}`);
  for (const a of accounts) {
    s.hl.hold(a, "", [{ coin: "BTC", szi: 0.01, entry: 100_000, mark: 100_000, liq: 50_000 }]);
    s.hl.hold(a, "xyz", [{ coin: "xyz:TSLA", szi: 1, entry: 400, mark: 400, liq: 200 }]);
    await s.store.save({ ...watchBody(browser(), { address: a }), previous: null }, NOON);
    await s.store.putAccount({ address: a, readAt: NOON - 60_000, sweptAt: NOON, dexes: ["xyz"], positions: [{ coin: "BTC", side: "long", size: 0.01 }, { coin: "xyz:TSLA", side: "long", size: 1 }], risk: {}, funding: {}, told: [] });
  }
  const victim = accounts[accounts.length - 1];
  s.hl.hold(victim, "", []);
  s.hl.fills.set(victim, [{ coin: "BTC", time: NOON - 30_000, px: "60000", sz: "0.01", dir: "Close Long", side: "A", closedPnl: "-400", oid: 501, tid: 1, cloid: `${GUARD_TAG}0000000000000501` }]);
  const r = await s.run();
  assert.equal(r.heldWaiting, 0, JSON.stringify(r));
  assert.ok(r.weight >= HELD_WEIGHT, `step 1 at its base: ${r.weight}`);
  assert.ok(s.hl.asked.some((q) => q.type === "userFillsByTime" && q.user === victim), "the fills were read");
});
