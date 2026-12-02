import { test } from "node:test";
import assert from "node:assert/strict";
import { createECDH, createPublicKey, randomBytes, verify } from "node:crypto";

import { GUARD_TAG } from "../vendor/rxn-bot/src/rules.ts";
import { chapterOf } from "../docs/content/index.ts";
import { docFacts } from "../docs/facts.ts";
import { ownSubscription, tellBody } from "../pwa/push.ts";
import { pushCronRoute, pushRoute } from "./http.ts";
import { GUARD_MINUTES, HELD_WEIGHT, PUSH_LIMITS } from "./limits.ts";
import { pushStore, vapidFrom } from "./server.ts";
import { memoryPushStore, rowId } from "./store.ts";
import { FILLS_BACK_MS, PUSH_WEIGHT, runPushWatch } from "./watch.ts";
import { sendPush } from "./webpush.ts";

/**
 * Web Push, Web Push: the fault was capacity, not the queue — at
 * 50 accounts no minute had room to spare. Every probe here runs the real `runPushWatch` over a Hyperliquid and push
 * services of this file's own; nothing leaves the process.
 *
 * - the worst minute's arithmetic (`limits.ts`), held;
 * - 20–40 addresses whose position shrinks every minute and one or two heavy addresses — the victim's Guard said within
 *   `GUARD_MINUTES`, at the ceiling and in a store of 50 accounts from before it came down;
 * - an owner's position on a HIP-3 venue among the ceiling's accounts and a heavy address — liquidation risk said within
 *   a minute or two;
 * - 45 rows of another server's key, a VAPID pair of two keys, and answers about the request rather than the
 *   subscription;
 * - the smaller cases: addresses on all 13 venues close nothing; a subscription remade for this build's key hands its row over.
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
const FOREIGN = vapidPair();

const subscription = () => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${b64(randomBytes(12))}`, keys: { p256dh: b64(createECDH("prime256v1").generateKeys()), auth: b64(randomBytes(16)) } });

/* ------------------------------------------------------------------ Hyperliquid -- */

/**
 * Hyperliquid as the probes need it: positions by address and venue (the mark of each venue's market can move), fills
 * answered as Hyperliquid answers them — those between `startTime` and `endTime`, oldest first, 2 000 at most. A heavy
 * address trades `rate` fills a minute, every minute; a fill can be put at a time of its own (a Guard's). Every read is
 * kept with the run's clock.
 */
function hyperliquid(clock, listed = 13) {
  const venues = Array.from({ length: listed }, (_, i) => `d${i + 1}`);
  const sizes = new Map();
  const marks = new Map([["", 100_000]]);
  const entries = new Map();
  const heavy = new Map();
  const fills = new Map();
  const asked = [];
  const coinOf = (dex) => (dex ? `${dex}:TSLA` : "BTC");
  const markOf = (dex) => marks.get(dex) ?? 400;
  const info = async (body) => {
    asked.push({ ...body, at: clock() });
    if (body.type === "perpDexs") return [null, ...venues.map((name) => ({ name }))];
    if (body.type === "metaAndAssetCtxs") {
      const dex = body.dex ?? "";
      return [{ universe: [{ name: coinOf(dex), maxLeverage: 20, szDecimals: 4 }] }, [{ markPx: String(markOf(dex)), midPx: String(markOf(dex)), funding: "0.00001" }]];
    }
    if (body.type === "clearinghouseState") {
      const dex = body.dex ?? "";
      const size = sizes.get(`${body.user}|${dex}`) ?? 0;
      const entry = entries.get(`${body.user}|${dex}`) ?? (dex ? 400 : 100_000);
      return { marginSummary: { totalRawUsd: "1000" }, assetPositions: size ? [{ type: "oneWay", position: { coin: coinOf(dex), szi: String(size), entryPx: String(entry), positionValue: String(size * markOf(dex)), liquidationPx: String(entry * 0.8), unrealizedPnl: "0", cumFunding: { sinceOpen: "0" } } }] : [] };
    }
    if (body.type === "userFillsByTime") {
      const out = (fills.get(body.user) ?? []).filter((f) => f.time >= body.startTime && f.time <= body.endTime);
      const rate = heavy.get(body.user);
      if (rate) {
        const step = MINUTE / rate;
        for (let t = Math.ceil(body.startTime / step) * step; t <= Math.min(body.endTime, clock()) && out.length < 2_000; t += step) out.push(trade(t, Math.round(t)));
      }
      return out.sort((a, b) => a.time - b.time).slice(0, 2_000);
    }
    throw new Error(`not a read of the test: ${body.type}`);
  };
  return {
    venues,
    asked,
    info,
    hold: (address, dex, size, entry) => (sizes.set(`${address}|${dex}`, size), entry !== undefined && entries.set(`${address}|${dex}`, entry)),
    sizeOf: (address, dex = "") => sizes.get(`${address}|${dex}`) ?? 0,
    setMark: (dex, mark) => marks.set(dex, mark),
    heavy: (address, rate = 2_000) => heavy.set(address, rate),
    fill: (address, f) => fills.set(address, [...(fills.get(address) ?? []), f]),
    reads: (from = 0) => asked.slice(from).filter((q) => q.type === "clearinghouseState"),
    fillsAsked: (from = 0) => asked.slice(from).filter((q) => q.type === "userFillsByTime"),
  };
}

/** A fill of an ordinary trade that closed part of a long. */
const trade = (time, oid) => ({ coin: "BTC", time, px: "100000", sz: "0.0001", dir: "Close Long", side: "A", closedPnl: "0", oid, tid: oid, cloid: null });
/** A Guard's fill that closed a long. */
const guardFill = (oid, time, coin = "BTC") => ({ coin, time, px: "87600", sz: "0.01", dir: "Close Long", side: "A", closedPnl: "-124", oid, tid: oid, cloid: `0x${GUARD_TAG.slice(2)}${String(oid).padStart(16, "0")}` });

/* ---------------------------------------------------------------- push services -- */

/**
 * Push services as RFC 8292 has them: a message whose VAPID signature the key it names does not verify — 401; one
 * signed with a key other than the subscription's — 403; otherwise 201. `status` overrides a subscription's answer.
 */
function pushServices() {
  const madeWith = new Map();
  const status = new Map();
  const posts = [];
  const verifies = (authorization) => {
    const [, jwt, k] = /^vapid t=([\w-]+\.[\w-]+\.[\w-]+), k=([\w-]+)$/.exec(authorization) ?? [];
    if (!jwt) return false;
    const [header, claims, signature] = jwt.split(".");
    const point = Buffer.from(k, "base64url");
    const key = createPublicKey({ key: { kty: "EC", crv: "P-256", x: b64(point.subarray(1, 33)), y: b64(point.subarray(33, 65)) }, format: "jwk" });
    return verify("sha256", Buffer.from(`${header}.${claims}`), { key, dsaEncoding: "ieee-p1363" }, Buffer.from(signature, "base64url")) ? k : false;
  };
  const fetchImpl = async (url, init) => {
    posts.push({ url, topic: init.headers.Topic ?? null });
    if (status.has(url)) return new Response(null, { status: status.get(url) });
    const k = verifies(init.headers.Authorization);
    if (!k) return new Response(null, { status: 401 });
    return new Response(null, { status: k === (madeWith.get(url) ?? VAPID.publicKey) ? 201 : 403 });
  };
  const send = (sub, payload, vapid, options) => sendPush(sub, payload, vapid, { ...options, fetchImpl });
  return { madeWith, status, posts, send, to: (endpoint) => posts.filter((p) => p.url === endpoint) };
}

/* ------------------------------------------------------------------------ stand -- */

/**
 * The store, Hyperliquid and the push services on one clock. `stores` > 1 — a store from before the ceiling came down:
 * rows kept in several stores, read as one (each keeps its own ceiling; together they hold more than it).
 */
function stand({ stores = 1 } = {}) {
  let clockNow = NOON;
  const clock = () => clockNow;
  const parts = Array.from({ length: stores }, () => memoryPushStore(clock));
  const store = stores === 1 ? parts[0] : { ...parts[0], rows: async () => (await Promise.all(parts.map((p) => p.rows()))).flat(), hold: async (ids, now) => Promise.all(parts.map((p) => p.hold(ids, now))).then(() => undefined) };
  const hl = hyperliquid(clock);
  const services = pushServices();
  const logged = [];
  const run = (over = {}) => runPushWatch({ store, vapid: VAPID, info: hl.info, send: services.send, now: clock, monitor: false, log: (event, detail) => logged.push({ event, ...detail }), ...over });
  /** An account already read a minute ago, these venues held, looked over at `sweptAt`, a browser kept for it — in store `part`. */
  const watched = async (address, venues = { "": 0.01 }, part = 0, sweptAt = clockNow) => {
    for (const [dex, size] of Object.entries(venues)) hl.hold(address, dex, size);
    const dexes = Object.keys(venues).filter(Boolean);
    const positions = Object.entries(venues).map(([dex, size]) => ({ coin: dex ? `${dex}:TSLA` : "BTC", side: "long", size }));
    // What the watch read is kept in the first store, as the watch reads it; the rows in theirs.
    await parts[0].putAccount({ address, readAt: clockNow - MINUTE, sweptAt, dexes, venues: Object.fromEntries(dexes.map((d) => [d, clockNow - MINUTE])), positions, risk: {}, funding: {}, told: [] });
    const sub = subscription();
    const saved = await parts[part].save({ subscription: sub, address, prices: [], zone: null, previous: null }, clockNow);
    assert.equal(saved.ok, true, `${address}: ${JSON.stringify(saved)}`);
    return sub;
  };
  return { store, parts, hl, services, logged, run, watched, clock, later: (ms) => (clockNow += ms) };
}

/* ======================================================= the worst minute, held -- */

test("the ceiling is what is left of the worst minute: every account's perps and one venue, two heaviest fills answers, the markets and a look", () => {
  const L = PUSH_LIMITS;
  assert.equal(L.accounts * L.accountShare + L.fillsReserve + L.marketsReserve + L.sweepReserve, L.weightPerMinute, "the sum, with nothing over");
  assert.equal(L.accountShare, 2 * L.accountRead, "its own perps and one HIP-3 venue");
  assert.ok(L.fillsReserve >= 2 * L.fillsMost, "at least two answers at their heaviest");
  assert.equal(L.fillsReserve, L.fillsAtOnce * L.fillsMost);
  assert.ok(L.sweepReserve >= L.accountRead * 13, "a look over the 13 venues listed on 8.11 a minute");
  assert.ok(L.marketsReserve >= 3 * 20, "three dexes' markets a minute");
  assert.equal(HELD_WEIGHT, L.accounts * L.accountShare);
  assert.equal(PUSH_WEIGHT, L.weightPerMinute);
  assert.ok(L.weightPerMinute <= 600, "no job of RXN's passes 600 alone");
  assert.equal(GUARD_MINUTES, Math.ceil(L.accounts / L.fillsAtOnce));
  assert.deepEqual([L.weightPerMinute, L.accounts, GUARD_MINUTES], [450, 30, 15], "the numbers the texts say");
});

/* ================================================ probe 1: the victim's Guard -- */

/**
 * A first probe at the ceiling or past it: `shrinking` addresses whose position falls every minute (a light
 * answer each), `heavy` addresses trading `rate` fills a minute and shrinking every minute too, quiet accounts to
 * `accounts`, and a victim whose Guard fires `warm` minutes in. Minutes from the Guard's fill to its note, and what
 * each run did.
 */
async function guardProbe({ shrinking, heavy, accounts, rate = 2_000, warm = 12, stores = 1, until = 60 }) {
  const s = stand({ stores });
  const perStore = Math.ceil(accounts / stores);
  const all = Array.from({ length: accounts }, (_, i) => account("a", i));
  const devices = new Map();
  for (const [i, a] of all.entries()) devices.set(a, await s.watched(a, { "": 1 }, Math.floor(i / perStore)));
  const victim = all[accounts - 1];
  const shrinkers = all.slice(0, shrinking);
  const heavies = all.slice(shrinking, shrinking + heavy);
  for (const a of heavies) s.hl.heavy(a, rate);
  const runs = [];
  let firedAt = null;
  let saidAt = null;
  for (let minute = 0; minute < warm + until && saidAt === null; minute++) {
    for (const a of [...shrinkers, ...heavies]) {
      s.hl.hold(a, "", s.hl.sizeOf(a) - 0.0001);
      if (shrinkers.includes(a)) s.hl.fill(a, trade(s.clock() - 15_000, minute * 1_000 + all.indexOf(a)));
    }
    if (minute === warm) {
      firedAt = s.clock() - 30_000;
      s.hl.hold(victim, "", 0);
      s.hl.fill(victim, guardFill(4242, firedAt));
    }
    const from = s.hl.asked.length;
    const r = await s.run();
    runs.push({ minute, weight: r.weight, heldWaiting: r.heldWaiting, read: new Set(s.hl.reads(from).filter((q) => !q.dex).map((q) => q.user)).size, fills: s.hl.fillsAsked(from).length, owing: s.hl.fillsAsked(from).length + r.fillsWaiting, dropped: r.dropped });
    if (firedAt !== null && s.services.to(devices.get(victim).endpoint).some((p) => p.topic === "guard-4242")) saidAt = s.clock();
    s.later(MINUTE);
  }
  const notes = s.services.to(devices.get(victim).endpoint).filter((p) => p.topic === "guard-4242").length;
  return { minutes: saidAt === null ? null : (saidAt - firedAt) / MINUTE, notes, runs, logged: s.logged };
}

test(`a probe at the ceiling: 20–27 addresses shrinking every minute and one or two heavy ones — the victim's Guard said within ${GUARD_MINUTES} minutes, every account read every minute`, async () => {
  const said = [];
  for (const [shrinking, heavy] of [[20, 1], [20, 2], [27, 1], [27, 2]]) {
    const p = await guardProbe({ shrinking, heavy, accounts: PUSH_LIMITS.accounts });
    const name = `${shrinking} shrinking + ${heavy} heavy`;
    assert.ok(p.minutes !== null && p.minutes <= GUARD_MINUTES, `${name}: said ${p.minutes} min after the fill`);
    assert.equal(p.notes, 1, `${name}: once`);
    for (const r of p.runs) {
      assert.equal(r.heldWaiting, 0, `${name}, minute ${r.minute}`);
      assert.equal(r.read, PUSH_LIMITS.accounts, `${name}, minute ${r.minute}: every account's own perps`);
      assert.ok(r.weight <= PUSH_WEIGHT, `${name}, minute ${r.minute}: weight ${r.weight}`);
      assert.ok(r.fills >= Math.min(PUSH_LIMITS.fillsAtOnce, r.owing), `${name}, minute ${r.minute}: ${r.fills} of ${r.owing} owing read`);
    }
    said.push(`${name}: ${p.minutes} min`);
  }
  // The figures, printed when asked (`RXN_PUSH_PROBE_OUT`).
  process.env.RXN_PUSH_PROBE_OUT && console.log(JSON.stringify({ probe: "guard-ceiling", said }));
});

test(`the worst the ceiling allows: every other account a heavy address shrinking every minute — the victim's Guard still within ${GUARD_MINUTES} minutes`, async () => {
  const p = await guardProbe({ shrinking: 0, heavy: PUSH_LIMITS.accounts - 1, accounts: PUSH_LIMITS.accounts, rate: 3_000 });
  assert.ok(p.minutes !== null && p.minutes <= GUARD_MINUTES, `said ${p.minutes} min after the fill`);
  for (const r of p.runs) assert.ok(r.weight <= PUSH_WEIGHT && r.heldWaiting === 0, JSON.stringify(r));
  // Addresses trading faster than their turn comes fall behind on their own fills, and only on their own: dropped after
  // an hour, logged and named.
  const long = await guardProbe({ shrinking: 0, heavy: PUSH_LIMITS.accounts - 1, accounts: PUSH_LIMITS.accounts, rate: 3_000, warm: 70, until: 20 });
  assert.ok(long.minutes !== null && long.minutes <= GUARD_MINUTES, `seventy minutes in: said ${long.minutes} min after the fill`);
  assert.ok(long.runs.some((r) => r.dropped > 0), "the heavy addresses' oldest fills dropped");
  assert.ok(long.logged.some((l) => l.event === "fills-dropped"), "and logged");
  process.env.RXN_PUSH_PROBE_OUT && console.log(JSON.stringify({ probe: "guard-worst", minutes: p.minutes, after70: long.minutes }));
});

test("a probe in a store of 50 accounts from before the ceiling came down: 40 shrinking, 2 heavy — the victim's Guard within half of 50 minutes", async () => {
  const p = await guardProbe({ shrinking: 40, heavy: 2, accounts: 50, stores: 2 });
  assert.ok(p.minutes !== null && p.minutes <= Math.ceil(50 / PUSH_LIMITS.fillsAtOnce), `said ${p.minutes} min after the fill`);
  for (const r of p.runs) {
    assert.equal(r.read, 50, `minute ${r.minute}: every account's own perps, past the ceiling too`);
    assert.ok(r.weight <= PUSH_WEIGHT, `minute ${r.minute}: weight ${r.weight}`);
    assert.ok(r.fills >= Math.min(PUSH_LIMITS.fillsAtOnce, r.owing), `minute ${r.minute}`);
  }
  process.env.RXN_PUSH_PROBE_OUT && console.log(JSON.stringify({ probe: "guard-50", minutes: p.minutes }));
});

/* ================================================== probe 2: HIP-3 at the ceiling -- */

async function hip3Probe({ accounts, stores = 1, strangers = 2 }) {
  const s = stand({ stores });
  const perStore = Math.ceil(accounts / stores);
  const owner = account("0", 7);
  const heavy = account("b", 1);
  const fullVenues = Array.from({ length: strangers }, (_, i) => account("c", i));
  const rest = Array.from({ length: accounts - 2 - strangers }, (_, i) => account("a", i));
  const all = [owner, heavy, ...fullVenues, ...rest];
  const devices = new Map();
  for (const [i, a] of all.entries()) {
    const venues = a === owner ? { "": 0.01, d1: 1 } : fullVenues.includes(a) ? Object.fromEntries([["", 0.01], ...s.hl.venues.map((d) => [d, 1])]) : { "": 1 };
    // At the ceiling a look over every venue is always due somewhere: each account last looked over 20 minutes ago.
    devices.set(a, await s.watched(a, venues, Math.floor(i / perStore), s.clock() - 20 * MINUTE));
  }
  await s.store.set("dexes", JSON.stringify(s.hl.venues), 3_600_000);
  s.hl.heavy(heavy, 2_000);
  let riskAt = null;
  let saidAt = null;
  const runs = [];
  for (let minute = 0; minute < 20 && saidAt === null; minute++) {
    s.hl.hold(heavy, "", s.hl.sizeOf(heavy) - 0.0001);
    // Five minutes in, d1 falls: the account holder's position there is 62.5 % of the way from its entry to its liquidation.
    if (minute === 5) {
      s.hl.setMark("d1", 350);
      riskAt = s.clock();
    }
    const from = s.hl.asked.length;
    const r = await s.run();
    runs.push({ minute, weight: r.weight, heldWaiting: r.heldWaiting, roundsWaiting: r.roundsWaiting, ownerVenue: s.hl.reads(from).some((q) => q.user === owner && q.dex === "d1") });
    if (riskAt !== null && s.services.to(devices.get(owner).endpoint).some((p) => p.topic === "liquidation-d1-TSLA")) saidAt = s.clock();
    s.later(MINUTE);
  }
  return { minutes: saidAt === null ? null : (saidAt - riskAt) / MINUTE, runs };
}

test("a second probe: the ceiling's accounts, the account holder's position on a HIP-3 venue, a heavy address and two on every venue — liquidation risk said that minute, the venue read every minute", async () => {
  const p = await hip3Probe({ accounts: PUSH_LIMITS.accounts });
  assert.equal(p.minutes, 0, `said ${p.minutes} min after the risk`);
  for (const r of p.runs) {
    assert.ok(r.ownerVenue, `minute ${r.minute}: the account holder's venue read`);
    assert.equal(r.heldWaiting, 0);
    assert.equal(r.roundsWaiting, 0, `minute ${r.minute}: every account had a venue read`);
    assert.ok(r.weight <= PUSH_WEIGHT, `minute ${r.minute}: ${r.weight}`);
  }
  // And in a store of 50 accounts from before the ceiling came down (once: «said at the 46th minute»).
  const fifty = await hip3Probe({ accounts: 50, stores: 2 });
  assert.ok(fifty.minutes !== null && fifty.minutes <= 2, `50 accounts: said ${fifty.minutes} min after the risk`);
  assert.ok(fifty.runs.every((r) => r.ownerVenue), "the account holder's venue read every minute");
  process.env.RXN_PUSH_PROBE_OUT && console.log(JSON.stringify({ probe: "hip3", ceiling: p.minutes, fifty: fifty.minutes }));
});

test("a Guard on a HIP-3 venue: seen at its venue's read, said within the Guard's minutes", async () => {
  const s = stand();
  const owner = account("0", 9);
  const others = Array.from({ length: PUSH_LIMITS.accounts - 1 }, (_, i) => account("a", i));
  const mine = await s.watched(owner, { "": 0.01, d1: 1, d2: 1, d3: 1 });
  for (const a of others) await s.watched(a, { "": 1 });
  for (const a of others.slice(0, 5)) s.hl.heavy(a, 2_000);
  let firedAt = null;
  let minutes = null;
  for (let minute = 0; minute < 30 && minutes === null; minute++) {
    for (const a of others.slice(0, 5)) s.hl.hold(a, "", s.hl.sizeOf(a) - 0.0001);
    if (minute === 3) {
      firedAt = s.clock() - 20_000;
      s.hl.hold(owner, "d2", 0);
      s.hl.fill(owner, guardFill(777, firedAt, "d2:TSLA"));
    }
    await s.run();
    if (s.services.to(mine.endpoint).some((p) => p.topic === "guard-777")) minutes = (s.clock() - firedAt) / MINUTE;
    s.later(MINUTE);
  }
  // Three venues, one a minute at the worst: seen within three minutes, said within the Guard's minutes after.
  assert.ok(minutes !== null && minutes <= GUARD_MINUTES + 3, `said ${minutes} min after the fill`);
});

/* ======================================================== probe 3: VAPID -- */

test("45 rows made with another server's key: the account holder warned that very run, first; the 45 gone — refused 403, the subscription's own end", async () => {
  const s = stand();
  const junk = [];
  for (let i = 0; i < 45; i++) {
    const sub = subscription();
    s.services.madeWith.set(sub.endpoint, FOREIGN.publicKey);
    junk.push(sub.endpoint);
    await s.store.save({ subscription: sub, address: null, prices: Array.from({ length: 5 }, (_, j) => ({ id: `junk${i}x${j}`, coin: "BTC", op: "above", level: 1, at: NOON })), zone: null, previous: null }, NOON);
  }
  const owner = account("0", 7);
  const mine = await s.watched(owner);
  s.hl.setMark("", 87_500);
  const r = await s.run();
  assert.deepEqual(s.services.to(mine.endpoint).map((p) => p.topic), ["liquidation-BTC"]);
  assert.ok(s.services.posts.findIndex((p) => p.url === mine.endpoint) < PUSH_LIMITS.sendAtOnce, "among the first sent");
  assert.equal(r.gone, 45);
  assert.equal((await s.store.rows()).length, 1);
});

test("a VAPID pair of two keys: push stays off — no store, /api/push 404, the cron says why; a run signed so anyway removes no row", async () => {
  const mixed = { publicKey: VAPID.publicKey, privateKey: FOREIGN.privateKey, subject: VAPID.subject };
  const env = { RXN_PUSH: "on", NEXT_PUBLIC_RXN_VAPID_KEY: mixed.publicKey, RXN_VAPID_PRIVATE_KEY: mixed.privateKey, RXN_VAPID_SUBJECT: mixed.subject, KV_REST_API_URL: "https://stand.upstash.io", KV_REST_API_TOKEN: "stand", CRON_SECRET: "cron-secret-for-push-0001" };
  assert.equal(vapidFrom(env), null, "the halves are not one key");
  assert.ok(vapidFrom({ ...env, RXN_VAPID_PRIVATE_KEY: VAPID.privateKey }), "the halves of one key are");
  assert.equal(vapidFrom({ ...env, RXN_VAPID_PRIVATE_KEY: b64(Buffer.alloc(32, 0xff)) }), null, "not a key of the curve");
  assert.equal(pushStore(env), null);
  const post = new Request("https://rxn.gg/api/push", { method: "POST", headers: { "content-type": "application/json", "sec-fetch-site": "same-origin", "x-real-ip": "203.0.113.9" }, body: JSON.stringify({ subscription: subscription(), address: null, prices: [] }) });
  assert.equal((await pushRoute(post, { env, now: NOON })).status, 404);
  const cron = await pushCronRoute(new Request("https://rxn.gg/api/cron/push", { headers: { authorization: `Bearer ${env.CRON_SECRET}` } }), { env, store: memoryPushStore(() => NOON) });
  assert.deepEqual([cron.status, (await cron.json()).ran], [200, false]);
  // Signed with such a pair anyway (a build from before the check): every push service answers 401, and no row goes.
  const s = stand();
  const devices = [];
  for (let i = 0; i < 45; i++) devices.push(await s.watched(account("a", i % PUSH_LIMITS.accounts), { "": 0.01 }));
  s.hl.setMark("", 87_500);
  const r = await s.run({ vapid: mixed });
  assert.equal(r.sent, 0);
  assert.equal(r.gone, 0, "the request's fault, not the subscriptions'");
  assert.equal((await s.store.rows()).length, 45);
  // 45 rows of 30 accounts: 30 people, every one refused.
  assert.deepEqual(r.behind.refused, [{ status: 401, people: 30, of: 30 }], "every row stays, and the run says why");
  assert.deepEqual(s.logged.filter((l) => l.event === "push-refused"), [{ event: "push-refused", status: 401, rows: 45, took: 0, people: 30, of: 30 }]);
});

test("400, 401, 413 from a few of a run's answers: those subscriptions go; from most of them: none does", async () => {
  for (const status of [400, 401, 413]) {
    const s = stand();
    const devices = [];
    for (let i = 0; i < 20; i++) devices.push(await s.watched(account("a", i), { "": 0.01 }));
    s.hl.setMark("", 87_500);
    for (const d of devices.slice(0, 3)) s.services.status.set(d.endpoint, status);
    const few = await s.run();
    assert.equal(few.gone, 3, `${status}: three of twenty — theirs`);
    assert.equal((await s.store.rows()).length, 17);
    // Most of a run: RXN's own request at fault.
    const t = stand();
    const rows = [];
    for (let i = 0; i < 20; i++) rows.push(await t.watched(account("a", i), { "": 0.01 }));
    t.hl.setMark("", 87_500);
    for (const d of rows.slice(0, 11)) t.services.status.set(d.endpoint, status);
    const most = await t.run();
    assert.equal(most.gone, 0, `${status}: eleven of twenty — the request's`);
    assert.equal(most.sent, 9);
    assert.equal((await t.store.rows()).length, 20);
    assert.deepEqual(most.behind.refused, [{ status, people: 11, of: 20 }]);
  }
});

/* ============================================================== the smaller cases -- */

test("addresses on all 13 HIP-3 venues close nothing: new accounts taken to the ceiling, each account still one venue a minute, rows held or not", async () => {
  const s = stand();
  const strangers = Array.from({ length: 6 }, (_, i) => account("c", i));
  for (const a of strangers) await s.watched(a, Object.fromEntries([["", 0.01], ...s.hl.venues.map((d) => [d, 1])]));
  await s.store.set("dexes", JSON.stringify(s.hl.venues), 3_600_000);
  // Their positions keep their rows thirty days; a person arrives every minute.
  let taken = 0;
  for (let minute = 0; minute < 40; minute++) {
    const r = await s.run();
    assert.equal(r.roundsWaiting, 0, `minute ${minute}`);
    if ((await s.store.save({ subscription: subscription(), address: account("d", minute), prices: [], zone: null, previous: null }, s.clock())).ok) taken += 1;
    s.later(MINUTE);
  }
  assert.equal(taken, PUSH_LIMITS.accounts - strangers.length, "every place left taken");
});

test("a subscription made with another key is remade with this build's, and hands its row over — its place too, when push is full", async () => {
  // The page's side: the old subscription dropped, the new one names it.
  const old = { endpoint: "https://fcm.googleapis.com/fcm/send/old", options: { applicationServerKey: new Uint8Array(Buffer.from(FOREIGN.publicKey, "base64url")).buffer }, unsubscribe: async () => true };
  const made = { endpoint: "https://fcm.googleapis.com/fcm/send/new", toJSON: () => ({ endpoint: "https://fcm.googleapis.com/fcm/send/new", keys: {} }) };
  const reg = { pushManager: { getSubscription: async () => old, subscribe: async () => made } };
  const own = await ownSubscription(reg);
  assert.equal(own.subscription, made);
  assert.equal(own.previous, old.endpoint);
  assert.equal(JSON.parse(tellBody(own.subscription, { prices: [], address: account("0", 1) }, own.previous, "UTC", "en")).previous, old.endpoint);
  const same = await ownSubscription({ pushManager: { getSubscription: async () => ({ ...made, options: {} }), subscribe: async () => assert.fail("not remade") } });
  assert.equal(same.previous, null, "a subscription of this key is kept, and names nothing");
  // The server's side: a network that has spent its day of new devices — the remade subscription is no new device when
  // it names the old one: its row moves over, and the dead one goes.
  const env = { RXN_PUSH: "on", KV_REST_API_TOKEN: "stand", NEXT_PUBLIC_RXN_VAPID_KEY: VAPID.publicKey, RXN_VAPID_PRIVATE_KEY: VAPID.privateKey, RXN_VAPID_SUBJECT: VAPID.subject };
  const store = memoryPushStore(() => NOON);
  const ask = (body) => pushRoute(new Request("https://rxn.gg/api/push", { method: "POST", headers: { "content-type": "application/json", "sec-fetch-site": "same-origin", "x-real-ip": "198.51.100.77" }, body: JSON.stringify(body) }), { env, store, now: NOON });
  const subs = [];
  for (let i = 0; i < PUSH_LIMITS.newRowsPerCallerDay; i++) {
    subs.push(subscription());
    assert.equal((await ask({ subscription: subs[i], address: account("a", i), prices: [], zone: "UTC" })).status, 200);
  }
  const remade = subscription();
  const bare = await ask({ subscription: remade, address: account("a", 1), prices: [], zone: "UTC" });
  assert.deepEqual([bare.status, (await bare.json()).why], [429, "busy"], "without the old one named: a new device, past the network's day");
  const named = await ask({ subscription: remade, address: account("a", 1), prices: [], zone: "UTC", previous: subs[1].endpoint });
  assert.equal(named.status, 200, "named: the same device, its row moved over");
  const ids = (await store.rows()).map((r) => r.id);
  assert.ok(ids.includes(rowId(remade.endpoint)) && !ids.includes(rowId(subs[1].endpoint)), "the dead row gone");
  assert.equal(ids.length, PUSH_LIMITS.newRowsPerCallerDay);
});

/* ============================================================== the words -- */

test("the texts say the arithmetic: the Guard's minutes when push is full in all twelve languages, a venue costs no room, no «within the hour» for the Guard", () => {
  assert.equal(docFacts("en", {}).values.pushGuardMinutes, String(GUARD_MINUTES));
  for (const locale of ["en", "uk", "es", "tr", "ru", "zh", "ko", "pt", "vi", "ja", "id", "fr"]) {
    const { chapter, lang } = chapterOf(locale, "apps");
    assert.equal(lang, locale);
    const words = JSON.stringify(chapter.blocks);
    assert.ok(words.includes("{pushGuardMinutes}"), `${locale}: the Guard's minutes`);
    assert.ok(words.includes("{pushAccounts}"), locale);
  }
  const en = JSON.stringify(chapterOf("en", "apps").chapter.blocks);
  assert.ok(!/Guard’s result[^.]*within the hour/.test(en), "the Guard is not «within the hour»");
  assert.ok(!/takes more room/.test(en), "a venue takes no room");
  assert.match(en, /HIP-3 venues are read one a minute in turn, so a position on a single venue is still read every minute/);
  assert.ok(FILLS_BACK_MS === 60 * MINUTE, "owed fills dropped after an hour, as the admin says");
});
