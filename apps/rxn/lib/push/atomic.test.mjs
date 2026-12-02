import { test } from "node:test";
import assert from "node:assert/strict";
import { createECDH, createPublicKey, randomBytes, verify } from "node:crypto";

import { GUARD_TAG } from "../vendor/rxn-bot/src/rules.ts";
import { chapterOf } from "../docs/content/index.ts";
import { pushRoute } from "./http.ts";
import { GUARD_MINUTES, PUSH_LIMITS } from "./limits.ts";
import { memoryPushStore, redisPushStore, rowId } from "./store.ts";
import { subscriptionOf } from "./subscription.ts";
import { PUSH_WEIGHT, runPushWatch } from "./watch.ts";
import { sendPush } from "./webpush.ts";
import { pushRedis } from "./fake-redis.mjs";

/**
 * Web Push: two attacks on one person's Guard by addresses of
 * a stranger's, and two smaller cases. Every probe runs the real `runPushWatch`, `pushRoute` and stores over a Hyperliquid, push
 * services and a Redis of this file's own; nothing leaves the process.
 *
 * - a Guard whose note did not go held the head of the fills' queue for an hour: 7–14 accounts of a stranger's,
 *   each with one Guard closing an hour and a browser that never takes a note — the victim's Guard said within
 *   `GUARD_MINUTES`, nothing dropped; a key that is no point of P-256 refused at `POST`, and a row kept with one before
 *   removed at its first note;
 * - the ceiling of accounts taken at once: 40 `POST`s at once from 8 networks at 25 accounts — 5 taken;
 * - the smaller case: 400, 401, 413 from most of a run's answers is RXN's fault only when most of the people asked say so, not
 *   most of the rows of one network or one account.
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
const ENV = { RXN_PUSH: "on", KV_REST_API_TOKEN: "stand", NEXT_PUBLIC_RXN_VAPID_KEY: VAPID.publicKey, RXN_VAPID_PRIVATE_KEY: VAPID.privateKey, RXN_VAPID_SUBJECT: VAPID.subject };

const subscription = () => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${b64(randomBytes(12))}`, keys: { p256dh: b64(createECDH("prime256v1").generateKeys()), auth: b64(randomBytes(16)) } });

/** 65 bytes, the first 0x04 — and no point of P-256: the x and y of a real key with y moved by one. */
function offCurve() {
  const point = createECDH("prime256v1").generateKeys();
  point[64] ^= 1;
  return b64(point);
}

/* ------------------------------------------------------------------ Hyperliquid -- */

/**
 * Hyperliquid's own perps by address, fills as Hyperliquid answers them (between `startTime` and `endTime`, oldest first,
 * 2 000 at most); a heavy address trades `rate` fills a minute, every minute, so each answer of its fills is at its heaviest.
 */
function hyperliquid(clock) {
  const sizes = new Map();
  const fills = new Map();
  const heavy = new Map();
  const asked = [];
  const info = async (body) => {
    asked.push({ ...body, at: clock() });
    if (body.type === "perpDexs") return [null];
    if (body.type === "metaAndAssetCtxs") return [{ universe: [{ name: "BTC", maxLeverage: 20, szDecimals: 4 }] }, [{ markPx: "100000", midPx: "100000", funding: "0.00001" }]];
    if (body.type === "clearinghouseState") {
      const size = sizes.get(body.user) ?? 0;
      return { marginSummary: { totalRawUsd: "1000" }, assetPositions: size ? [{ type: "oneWay", position: { coin: "BTC", szi: String(size), entryPx: "100000", positionValue: String(size * 100_000), liquidationPx: "50000", unrealizedPnl: "0", cumFunding: { sinceOpen: "0" } } }] : [] };
    }
    if (body.type === "userFillsByTime") {
      const out = (fills.get(body.user) ?? []).filter((f) => f.time >= body.startTime && f.time <= body.endTime);
      const rate = heavy.get(body.user);
      if (rate) {
        const step = MINUTE / rate;
        for (let t = Math.ceil(body.startTime / step) * step; t <= Math.min(body.endTime, clock()) && out.length < 4_000; t += step) out.push(trade(t, Math.round(t)));
      }
      return out.sort((a, b) => a.time - b.time).slice(0, 2_000);
    }
    throw new Error(`not a read of the test: ${body.type}`);
  };
  return {
    asked,
    info,
    hold: (address, size) => sizes.set(address, size),
    sizeOf: (address) => sizes.get(address) ?? 0,
    heavy: (address, rate = 2_000) => heavy.set(address, rate),
    fill: (address, f) => fills.set(address, [...(fills.get(address) ?? []), f]),
    fillsAsked: (from = 0) => asked.slice(from).filter((q) => q.type === "userFillsByTime"),
  };
}

/** A fill of an ordinary trade that closed part of a long. */
const trade = (time, oid) => ({ coin: "BTC", time, px: "100000", sz: "0.0001", dir: "Close Long", side: "A", closedPnl: "0", oid, tid: oid, cloid: null });
/** A Guard's fill that closed a long. */
const guardFill = (oid, time) => ({ coin: "BTC", time, px: "87600", sz: "0.01", dir: "Close Long", side: "A", closedPnl: "-124", oid, tid: oid, cloid: `0x${GUARD_TAG.slice(2)}${String(oid).padStart(16, "0")}` });

/* ---------------------------------------------------------------- push services -- */

/** Push services that check the VAPID signature (401 when it does not verify); `status` — a subscription's own answer. */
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
    posts.push({ url, topic: init.headers.Topic ?? null });
    if (status.has(url)) return new Response(null, { status: status.get(url) });
    return new Response(null, { status: verifies(init.headers.Authorization) ? 201 : 401 });
  };
  const send = (sub, payload, vapid, options) => sendPush(sub, payload, vapid, { ...options, fetchImpl });
  return { status, posts, send, to: (endpoint) => posts.filter((p) => p.url === endpoint) };
}

/* ------------------------------------------------------------------------ stand -- */

function stand() {
  let clockNow = NOON;
  const clock = () => clockNow;
  const store = memoryPushStore(clock);
  const hl = hyperliquid(clock);
  const services = pushServices();
  const logged = [];
  const run = () => runPushWatch({ store, vapid: VAPID, info: hl.info, send: services.send, now: clock, monitor: false, log: (event, detail) => logged.push({ event, ...detail }) });
  /** An account read a minute ago holding a long on Hyperliquid's own perps, and a browser kept for it. */
  const watched = async (address, sub = subscription()) => {
    hl.hold(address, 1);
    await store.putAccount({ address, readAt: clockNow - MINUTE, sweptAt: clockNow, dexes: [], venues: {}, positions: [{ coin: "BTC", side: "long", size: 1 }], risk: {}, funding: {}, told: [] });
    const saved = await store.save({ subscription: sub, address, prices: [], zone: null, previous: null }, clockNow);
    assert.equal(saved.ok, true, `${address}: ${JSON.stringify(saved)}`);
    return sub;
  };
  return { store, hl, services, logged, run, watched, clock, later: (ms) => (clockNow += ms) };
}

/* ============================================== the Guard that did not go -- */

/**
 * A probe: `attackers` accounts of a stranger's at the ceiling, each trading 2 000 fills a minute (every answer
 * of its fills at its heaviest), with one Guard closing an hour (in turn, one every `60 / attackers` minutes, the position
 * opened again after) and a browser that never takes a note — `how`:
 * `'off-curve'` a row kept before the check with a key that is no point of P-256 (no note can be encrypted for it),
 * `'refusing'` a push service that answers 500 to every note; with `churn`, its position falls every other minute too.
 * The other accounts quiet but for `shrinking` of them, whose position falls every minute. Half an hour in the victim's Guard fires: minutes from its fill to its note.
 */
async function guardProbe({ attackers, how, shrinking = 0, churn = false, warm = 30, until = 60 }) {
  const s = stand();
  const all = Array.from({ length: PUSH_LIMITS.accounts }, (_, i) => account("a", i));
  const victim = all[all.length - 1];
  const strangers = all.slice(0, attackers);
  const shrinkers = all.slice(attackers, attackers + shrinking);
  const devices = new Map();
  for (const a of all) {
    const sub = subscription();
    if (strangers.includes(a) && how === "off-curve") sub.keys.p256dh = offCurve();
    devices.set(a, await s.watched(a, sub));
    if (strangers.includes(a) && how === "refusing") s.services.status.set(sub.endpoint, 500);
  }
  for (const a of strangers) s.hl.heavy(a);
  const every = Math.max(1, Math.floor(60 / attackers));
  let firedAt = null;
  let saidAt = null;
  const runs = [];
  for (let minute = 0; minute < warm + until && saidAt === null; minute++) {
    for (const [i, a] of strangers.entries()) {
      // One Guard closing an hour per account, in turn: closed this minute, opened again the next.
      if (minute % 60 === (i * every) % 60) {
        s.hl.hold(a, 0);
        s.hl.fill(a, guardFill(100_000 + minute * 100 + i, s.clock() - 20_000));
      } else if (s.hl.sizeOf(a) === 0) s.hl.hold(a, 1);
      // `churn`: its position falls every other minute too, so its fills are owed every minute.
      else if (churn) s.hl.hold(a, s.hl.sizeOf(a) - 0.0001);
    }
    for (const a of shrinkers) {
      s.hl.hold(a, s.hl.sizeOf(a) - 0.0001);
      s.hl.fill(a, trade(s.clock() - 15_000, minute * 1_000 + all.indexOf(a)));
    }
    if (minute === warm) {
      firedAt = s.clock() - 30_000;
      s.hl.hold(victim, 0);
      s.hl.fill(victim, guardFill(4242, firedAt));
    }
    const from = s.hl.asked.length;
    const r = await s.run();
    runs.push({ minute, weight: r.weight, heldWaiting: r.heldWaiting, dropped: r.dropped, fills: s.hl.fillsAsked(from).length, owing: s.hl.fillsAsked(from).length + r.fillsWaiting });
    if (firedAt !== null && s.services.to(devices.get(victim).endpoint).some((p) => p.topic === "guard-4242")) saidAt = s.clock();
    s.later(MINUTE);
  }
  const notes = s.services.to(devices.get(victim).endpoint).filter((p) => p.topic === "guard-4242").length;
  return { minutes: saidAt === null ? null : (saidAt - firedAt) / MINUTE, notes, runs, rows: (await s.store.rows()).length, logged: s.logged, s, devices, strangers };
}

test(`a probe: 7–14 accounts of a stranger's, a Guard closing an hour each and a browser that never takes a note — the victim's Guard said within ${GUARD_MINUTES} minutes, nothing dropped`, async () => {
  const said = [];
  for (const how of ["refusing", "off-curve"]) {
    for (const attackers of [7, 10, 14]) {
      for (const shrinking of [0, PUSH_LIMITS.accounts - attackers - 1]) {
        const p = await guardProbe({ attackers, how, shrinking });
        const name = `${attackers} ${how}${shrinking ? ` + ${shrinking} shrinking` : ""}`;
        assert.ok(p.minutes !== null && p.minutes <= GUARD_MINUTES, `${name}: said ${p.minutes} min after the fill`);
        assert.equal(p.notes, 1, `${name}: once`);
        for (const r of p.runs) {
          assert.equal(r.dropped, 0, `${name}, minute ${r.minute}: nothing dropped`);
          assert.ok(r.weight <= PUSH_WEIGHT, `${name}, minute ${r.minute}: weight ${r.weight}`);
          assert.equal(r.heldWaiting, 0, `${name}, minute ${r.minute}`);
          assert.ok(r.fills >= Math.min(PUSH_LIMITS.fillsAtOnce, r.owing), `${name}, minute ${r.minute}: ${r.fills} of ${r.owing} owing read`);
        }
        assert.ok(!p.logged.some((l) => l.event === "fills-dropped"), `${name}: no debt dropped`);
        said.push(`${name}: ${p.minutes} min`);
      }
    }
  }
  process.env.RXN_PUSH_PROBE_OUT && console.log(JSON.stringify({ probe: "guard-attack", said }));
});

test(`the worst the ceiling allows: every other account a stranger's heavy address, its fills owed every minute and its Guards reaching nobody — the victim's Guard still within ${GUARD_MINUTES} minutes`, async () => {
  for (const how of ["refusing", "off-curve"]) {
    const p = await guardProbe({ attackers: PUSH_LIMITS.accounts - 1, how, churn: true });
    assert.ok(p.minutes !== null && p.minutes <= GUARD_MINUTES, `${how}: said ${p.minutes} min after the fill`);
    for (const r of p.runs) assert.ok(r.weight <= PUSH_WEIGHT && r.heldWaiting === 0, JSON.stringify(r));
    process.env.RXN_PUSH_PROBE_OUT && console.log(JSON.stringify({ probe: "guard-attack-worst", how, minutes: p.minutes }));
  }
});

test("a Guard read but not delivered: tried again every minute from what was read — no second read of its fills, no place at the head of the queue", async () => {
  const p = await guardProbe({ attackers: 7, how: "refusing", warm: 2, until: 10 });
  const stranger = p.strangers[0];
  // The stranger's first Guard closed at minute 0, 20 s before the run: the fills of that moment read once (a heavy
  // address's full answer leaves the rest owed from its last fill, never from before), its note tried every minute after.
  const closedAt = NOON - 20_000;
  const reads = p.s.hl.asked.filter((q) => q.type === "userFillsByTime" && q.user === stranger);
  assert.equal(reads.filter((q) => q.startTime <= closedAt && closedAt <= q.endTime).length, 1, "the Guard's fill read once");
  for (let i = 1; i < reads.length; i++) assert.ok(reads[i].startTime > reads[i - 1].startTime, "never a stretch read again");
  const tries = p.s.services.to(p.devices.get(stranger).endpoint).filter((q) => q.topic?.startsWith("guard-")).length;
  assert.ok(tries >= 3, `tried ${tries} times`);
  // Its push service takes notes again: the Guard said once, then never again.
  p.s.services.status.delete(p.devices.get(stranger).endpoint);
  await p.s.run();
  p.s.later(MINUTE);
  await p.s.run();
  const taken = p.s.services.to(p.devices.get(stranger).endpoint).filter((q) => q.topic === "guard-100000");
  assert.equal(taken.length, tries + 1, "said once it went");
  const [watch] = await p.s.store.accounts([stranger]);
  assert.ok(watch.told.includes("guard:100000"));
  assert.deepEqual(watch.guards ?? [], []);
});

test("a Guard read but not delivered for an hour goes, logged: never a note an hour late", async () => {
  const s = stand();
  const a = account("b", 1);
  const sub = await s.watched(a);
  s.services.status.set(sub.endpoint, 503);
  s.hl.hold(a, 0);
  s.hl.fill(a, guardFill(77, s.clock() - 20_000));
  for (let minute = 0; minute < 63; minute++) {
    await s.run();
    s.later(MINUTE);
  }
  const [watch] = await s.store.accounts([a]);
  assert.deepEqual(watch.guards ?? [], [], "gone after the hour");
  assert.ok(s.logged.some((l) => l.event === "guard-dropped"), "logged");
  const tries = s.services.to(sub.endpoint).length;
  s.services.status.delete(sub.endpoint);
  await s.run();
  assert.equal(s.services.to(sub.endpoint).length, tries, "not sent once the hour is over");
});

test("a key that is no point of P-256: refused at POST; a row kept with one before is removed at its first note — no push service asked", async () => {
  const bad = subscription();
  bad.keys.p256dh = offCurve();
  assert.equal(subscriptionOf(bad), null, "65 bytes, the first 0x04, no point of the curve");
  assert.ok(subscriptionOf(subscription()), "a browser's real key");
  const store = memoryPushStore(() => NOON);
  const post = (body) => pushRoute(new Request("https://rxn.gg/api/push", { method: "POST", headers: { "content-type": "application/json", "sec-fetch-site": "same-origin", "x-real-ip": "203.0.113.5" }, body: JSON.stringify(body) }), { env: ENV, store, now: NOON });
  const refused = await post({ subscription: bad, address: account("a", 1), prices: [] });
  assert.equal(refused.status, 400);
  assert.deepEqual(await store.rows(), []);
  // A row kept before the check: its first note goes nowhere, and the row with it.
  const s = stand();
  const a = account("c", 1);
  await s.watched(a, bad);
  s.hl.hold(a, 0);
  s.hl.fill(a, guardFill(9, s.clock() - 20_000));
  const r = await s.run();
  assert.equal(r.gone, 1, "removed");
  assert.equal(r.failed, 0);
  assert.equal(s.services.posts.length, 0, "no push service asked");
  assert.deepEqual(await s.store.rows(), []);
});

/* ======================================= the ceiling of accounts, taken at once -- */

/**
 * A Redis of this file's own with the commands the store gives — each answered after a turn of the event loop and a
 * moment of its own, so asks made at once interleave as they do over the network.
 */
function slowRedis(clock) {
  return pushRedis({ clock, delayMs: () => Math.random() * 3 });
}

const post = (store, body, ip) =>
  pushRoute(new Request("https://rxn.gg/api/push", { method: "POST", headers: { "content-type": "application/json", "sec-fetch-site": "same-origin", "x-real-ip": ip }, body: JSON.stringify(body) }), { env: ENV, store, now: NOON });

for (const kind of ["memory", "Redis"]) {
  test(`a probe (${kind}): 40 POSTs at once from 8 networks at 25 accounts — 5 taken, the rest refused «full»; never past the ceiling`, async () => {
    const store = kind === "memory" ? memoryPushStore(() => NOON) : redisPushStore(slowRedis(() => NOON).call, "rxn:push:test:");
    const kept = PUSH_LIMITS.accounts - 5;
    for (let i = 0; i < kept; i++) assert.equal((await store.save({ subscription: subscription(), address: account("a", i), prices: [], zone: null, previous: null }, NOON)).ok, true);
    const asks = Array.from({ length: 40 }, (_, i) => post(store, { subscription: subscription(), address: account("e", i), prices: [], zone: "UTC" }, `198.51.100.${1 + (i % 8)}`));
    const answers = await Promise.all(asks.map(async (a) => {
      const response = await a;
      return [response.status, (await response.json()).why ?? null];
    }));
    const taken = answers.filter(([status]) => status === 200).length;
    assert.equal(taken, 5, `${kind}: ${JSON.stringify(answers)}`);
    assert.ok(answers.every(([status, why]) => status === 200 || (status === 503 && why === "full")), JSON.stringify(answers));
    const rows = await store.rows();
    assert.equal(new Set(rows.map((r) => r.address)).size, PUSH_LIMITS.accounts, `${kind}: the ceiling, not past it`);
    process.env.RXN_PUSH_PROBE_OUT && console.log(JSON.stringify({ probe: "ceiling-at-once", kind, taken, accounts: new Set(rows.map((r) => r.address)).size }));
  });

  test(`a subscription renewed (${kind}): ten new ones at once naming the same old one — one takes its row, the rest are new devices, counted`, async () => {
    const store = kind === "memory" ? memoryPushStore(() => NOON) : redisPushStore(slowRedis(() => NOON).call, "rxn:push:test:");
    const owner = account("f", 1);
    const old = subscription();
    assert.equal((await post(store, { subscription: old, address: owner, prices: [], zone: "UTC" }, "203.0.113.20")).status, 200);
    const answers = await Promise.all(Array.from({ length: 10 }, () => post(store, { subscription: subscription(), address: owner, prices: [], zone: "UTC", previous: old.endpoint }, "203.0.113.20").then((r) => r.status)));
    const rows = (await store.rows()).filter((r) => r.address === owner);
    assert.ok(rows.length <= PUSH_LIMITS.rowsPerAccount, `${kind}: ${rows.length} rows of one account from one network (${answers})`);
    assert.ok(!rows.some((r) => r.id === rowId(old.endpoint)), "the old one gone");
  });
}

/* =================== the smaller case: «most» of the people asked, not of the rows -- */

test("400 from a stranger's many rows — of one network, or of one account — is not «most»: theirs and the real dead rows go; from most people it still is RXN's", async () => {
  const alert = (i) => [{ id: `btc${String(i).padStart(5, "0")}`, coin: "BTC", op: "above", level: 1, at: NOON }];
  for (const [name, strangerOf] of [
    ["one network, many accounts", (i) => ({ caller: "net-stranger", address: account("d", i) })],
    ["one account, many networks", (i) => ({ caller: `net-s${i}`, address: account("d", 1) })],
    ["one network, prices only", () => ({ caller: "net-stranger", address: null })],
  ]) {
    const s = stand();
    // Ten people, each their own network and account; two of them with a subscription their push service refuses 400.
    const people = [];
    for (let i = 0; i < 10; i++) {
      const sub = subscription();
      assert.equal((await s.store.save({ subscription: sub, address: account("a", i), prices: alert(i), zone: null, previous: null }, NOON, { caller: `net-${i}` })).ok, true);
      people.push(sub);
    }
    for (const sub of people.slice(0, 2)) s.services.status.set(sub.endpoint, 400);
    // A stranger's twenty rows, each refused 400.
    const strangers = [];
    for (let i = 0; i < 20; i++) {
      const sub = subscription();
      const { caller, address } = strangerOf(i);
      assert.equal((await s.store.save({ subscription: sub, address, prices: alert(100 + i), zone: null, previous: null }, NOON, { caller })).ok, true, `${name}: ${i}`);
      s.services.status.set(sub.endpoint, 400);
      strangers.push(sub);
    }
    const r = await s.run();
    assert.equal(r.gone, 22, `${name}: the stranger's twenty and the two dead rows — ${r.behind}`);
    assert.deepEqual(r.behind?.refused ?? [], [], name);
    assert.deepEqual((await s.store.rows()).map((row) => row.subscription.endpoint).sort(), people.slice(2).map((sub) => sub.endpoint).sort(), name);
  }
  // Most people refused: RXN's request, and every row stays.
  const s = stand();
  for (let i = 0; i < 10; i++) {
    const sub = subscription();
    await s.store.save({ subscription: sub, address: account("a", i), prices: alert(i), zone: null, previous: null }, NOON, { caller: `net-${i}` });
    if (i < 6) s.services.status.set(sub.endpoint, 401);
  }
  const r = await s.run();
  assert.equal(r.gone, 0);
  assert.deepEqual(r.behind.refused, [{ status: 401, people: 6, of: 10 }]);
});

/* ================================================================== the words -- */

test(`rxn.gg/docs: the Guard's ${GUARD_MINUTES} minutes are the most however busy push is, not only when it is full — in all 12 languages`, () => {
  const en = JSON.stringify(chapterOf("en", "apps").chapter.blocks);
  assert.match(en, /the Guard’s result usually comes within a minute or two, and within \{pushGuardMinutes\} minutes at most, however busy push is/);
  assert.doesNotMatch(en, /\{pushGuardMinutes\} minutes when push is full/);
  // Each language says the bound once, with no «when push is full» before it.
  const full = { uk: "коли push заповнено — за {pushGuardMinutes}", ru: "когда push заполнен — за {pushGuardMinutes}", es: "en {pushGuardMinutes} minutos cuando push está lleno", pt: "em {pushGuardMinutes} minutos quando o push está cheio", fr: "en {pushGuardMinutes} minutes au plus quand push est plein", tr: "push doluyken {pushGuardMinutes}", vi: "{pushGuardMinutes} phút khi push đã đầy", id: "{pushGuardMinutes} menit saat push penuh", ja: "プッシュが満杯のときは{pushGuardMinutes}", ko: "푸시가 가득 찼을 때는 {pushGuardMinutes}", zh: "推送名额已满时在 {pushGuardMinutes}" };
  for (const [locale, old] of Object.entries(full)) {
    const words = JSON.stringify(chapterOf(locale, "apps").chapter.blocks);
    assert.equal(words.split("{pushGuardMinutes}").length, 2, `${locale}: the Guard's minutes once`);
    assert.ok(!words.includes(old), `${locale}: not only when push is full`);
  }
});
