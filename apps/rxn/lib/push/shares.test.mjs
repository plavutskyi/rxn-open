import { test } from "node:test";
import assert from "node:assert/strict";
import { createECDH, randomBytes } from "node:crypto";

import { GUARD_TAG } from "../vendor/rxn-bot/src/rules.ts";
import { pushRoute } from "./http.ts";
import { PUSH_LIMITS, ROW_TTL_MS } from "./limits.ts";
import { LOAD_KEY, memoryPushStore, redisPushStore, roomFor, rowId } from "./store.ts";
import { isPushEndpoint } from "./subscription.ts";
import { PUSH_WEIGHT, runPushWatch } from "./watch.ts";
import { GONE, REFUSED, sendPush } from "./webpush.ts";
import { pushRedis } from "./fake-redis.mjs";

/**
 * Web Push: every share fair, on the real
 * `runPushWatch` — nobody's browsers, addresses or fills hold back another person's warning.
 *
 * - sending: the Guard and liquidation of every browser before anything else; a cap of price alerts a browser
 *   a run; a push service that refuses a subscription for good (400, 401, 403, 413 as 404, 410) removes it; messages at
 *   once, each given a short time; only Microsoft's real hosts.
 * - HIP-3: every account's own perps first, the venues in rounds from what is left; an account not looked
 *   over counted at the worst.
 * - an account whose last fills answer was heavy keeps its Guard: its turn comes, the admin keeps saying it.
 * - the smaller cases: no run past its weight; the fills take the looks' reserve when no look is due; a newcomer's first Guard
 *   never waits behind heavy accounts; an account's places by /64; a person's row lives while their position does; no
 *   write of push undoes a browser's word.
 *
 * Hyperliquid, the push services and Redis are this file's own functions: nothing leaves the process.
 */

const NOON = Date.UTC(2026, 10, 10, 12, 0);
const MINUTE = 60_000;
const DAY = 86_400_000;
const account = (i) => `0x${String(i).padStart(40, "0")}`;
const b64 = (bytes) => Buffer.from(bytes).toString("base64url");

/** A VAPID pair as the account holder's script makes one. */
function vapidPair() {
  const pair = createECDH("prime256v1");
  pair.generateKeys();
  const secret = pair.getPrivateKey();
  return { subject: "mailto:ops@rxn.gg", publicKey: b64(pair.getPublicKey()), privateKey: b64(Buffer.concat([Buffer.alloc(32 - secret.length), secret])) };
}
const VAPID = vapidPair();
const FOREIGN = vapidPair();

/** A browser's subscription — at Google's push service unless told otherwise. */
const subscription = (host = "fcm.googleapis.com") => ({ endpoint: `https://${host}/fcm/send/${randomBytes(12).toString("base64url")}`, keys: { p256dh: b64(createECDH("prime256v1").generateKeys()), auth: b64(randomBytes(16)) } });

/**
 * The push services: each subscription made with one server's key — a message signed with another is refused 403, as
 * RFC 8292 §4.2 says; a subscription marked `down` answers 503, one marked `hung` never answers. Every post is kept.
 */
function pushServices() {
  const madeWith = new Map();
  const down = new Set();
  const hung = new Set();
  const posts = [];
  const fetchImpl = async (url, init) => {
    posts.push({ url, urgency: init.headers.Urgency, topic: init.headers.Topic ?? null });
    if (hung.has(url)) return new Promise((_, reject) => init.signal.addEventListener("abort", () => reject(init.signal.reason)));
    if (down.has(url)) return new Response(null, { status: 503 });
    const key = /k=([\w-]+)$/.exec(init.headers.Authorization)?.[1];
    return new Response(null, { status: key === (madeWith.get(url) ?? VAPID.publicKey) ? 201 : 403 });
  };
  const send = (sub, payload, vapid, options) => sendPush(sub, payload, vapid, { ...options, fetchImpl });
  return { madeWith, down, hung, posts, send, to: (endpoint) => posts.filter((p) => p.url === endpoint) };
}

/**
 * Hyperliquid for the watch: venues `d1`…`dN` listed; positions by address and venue; fills by address; markets of every
 * venue; every read kept with the run's clock.
 */
function venue(clock, listedVenues = 13) {
  const listed = Array.from({ length: listedVenues }, (_, i) => `d${i + 1}`);
  const holding = new Map();
  const fills = new Map();
  const asked = [];
  let mark = 100_000;
  const coinOf = (dex) => (dex ? `${dex}:TSLA` : "BTC");
  const info = async (body) => {
    asked.push({ ...body, at: clock() });
    if (body.type === "perpDexs") return [null, ...listed.map((name) => ({ name }))];
    if (body.type === "metaAndAssetCtxs") {
      const coin = coinOf(body.dex ?? "");
      const px = body.dex ? 400 : mark;
      return [{ universe: [{ name: coin, maxLeverage: 20, szDecimals: 4 }] }, [{ markPx: String(px), midPx: String(px), funding: "0.00001" }]];
    }
    if (body.type === "clearinghouseState") {
      const size = holding.get(`${body.user}|${body.dex ?? ""}`) ?? 0;
      const dex = body.dex ?? "";
      const entry = dex ? 400 : 100_000;
      return { marginSummary: { totalRawUsd: "1000" }, assetPositions: size ? [{ type: "oneWay", position: { coin: coinOf(dex), szi: String(size), entryPx: String(entry), positionValue: String(size * (dex ? 400 : mark)), liquidationPx: String(entry * 0.8), unrealizedPnl: "0", cumFunding: { sinceOpen: "0" } } }] : [] };
    }
    if (body.type === "userFillsByTime") return fills.get(body.user) ?? [];
    throw new Error(`not a read of the test: ${body.type}`);
  };
  const hold = (address, dex, size) => holding.set(`${address}|${dex}`, size);
  return { listed, holding, fills, asked, info, hold, setMark: (m) => (mark = m), reads: (from = 0) => asked.slice(from).filter((q) => q.type === "clearinghouseState") };
}

/** A stand: the store, Hyperliquid and the push services on one clock. */
function stand({ venues = 13 } = {}) {
  let clockNow = NOON;
  const clock = () => clockNow;
  const store = memoryPushStore(clock);
  const hl = venue(clock, venues);
  const services = pushServices();
  const run = (over = {}) => runPushWatch({ store, vapid: VAPID, info: hl.info, send: services.send, now: clock, monitor: false, ...over });
  return { store, hl, services, run, clock, later: (ms) => (clockNow += ms), at: (t) => (clockNow = t) };
}

/** An account the watch read a minute ago: these positions (venue → size), each venue read then, every venue looked over. */
async function known(s, address, venues, extra = {}) {
  const positions = Object.entries(venues).map(([dex, size]) => ({ coin: dex ? `${dex}:TSLA` : "BTC", side: "long", size }));
  for (const [dex, size] of Object.entries(venues)) s.hl.hold(address, dex, size);
  const dexes = Object.keys(venues).filter(Boolean);
  await s.store.putAccount({ address, readAt: s.clock() - MINUTE, sweptAt: s.clock(), dexes, venues: Object.fromEntries(dexes.map((d) => [d, s.clock() - MINUTE])), positions, risk: {}, funding: {}, told: [], ...extra });
}

/** A browser kept for an account, past the room check: rows written as the store keeps them. */
async function kept(s, address, extra = {}) {
  const sub = extra.subscription ?? subscription();
  const saved = await s.store.save({ subscription: sub, address, prices: extra.prices ?? [], zone: null, previous: null }, s.clock());
  assert.equal(saved.ok, true, JSON.stringify(saved));
  return sub;
}

/** Put rows in without the room check — what a store already holding them looks like (`memoryPushStore` keeps rows in a map). */
async function forced(s, n, make) {
  for (let i = 0; i < n; i++) {
    const { address = null, prices = [], sub = subscription() } = make(i);
    // Saved one by one before any run: the store has no load yet, so room is counted by rows and accounts alone.
    await s.store.save({ subscription: sub, address, prices, zone: null, previous: null }, s.clock());
  }
}

/* ============================================================ sending -- */

test("a probe: 45 browsers subscribed with another server's key, 20 alerts «BTC above 1» each — the account holder's warning goes that same run, first, and the 45 are gone", async () => {
  const s = stand();
  const junk = [];
  for (let i = 0; i < 45; i++) {
    const sub = subscription();
    s.services.madeWith.set(sub.endpoint, FOREIGN.publicKey);
    junk.push(sub.endpoint);
    const prices = Array.from({ length: 20 }, (_, j) => ({ id: `junk${String(i).padStart(2, "0")}${String(j).padStart(2, "0")}`, coin: "BTC", op: "above", level: 1, at: NOON }));
    await s.store.save({ subscription: sub, address: null, prices, zone: null, previous: null }, NOON);
  }
  // The account holder's browser comes last — the order the store keeps rows in.
  const owner = account(7);
  await known(s, owner, { "": 0.01 });
  const mine = await kept(s, owner);
  // BTC falls 62.5 % of the way to liquidation.
  s.hl.setMark(87_500);
  const r = await s.run();
  const said = s.services.to(mine.endpoint);
  assert.deepEqual(said.map((p) => p.topic), ["liquidation-BTC"], "the warning reached the account holder's push service that very run");
  assert.ok(s.services.posts.indexOf(said[0]) < PUSH_LIMITS.sendAtOnce, "among the first messages sent: the Guard and liquidation go first");
  assert.equal(r.gone, 45, "a push service refusing another server's key for good removes the subscription");
  assert.equal((await s.store.rows()).length, 1);
  const toJunk = s.services.posts.filter((p) => junk.includes(p.url)).length;
  assert.ok(toJunk <= 45 * PUSH_LIMITS.pricesPerRun, `${toJunk} messages to the 45 — at most ${PUSH_LIMITS.pricesPerRun} each, not 900`);
  // The next minute: nothing to them at all.
  const before = s.services.posts.length;
  s.later(MINUTE);
  await s.run();
  assert.equal(s.services.posts.slice(before).filter((p) => junk.includes(p.url)).length, 0);
});

test("a push service that is down or never answers holds nobody: one try a browser a run, the warning first, each try given its time", async () => {
  for (const trouble of ["down", "hung"]) {
    const s = stand();
    const junk = [];
    for (let i = 0; i < 45; i++) {
      const sub = subscription();
      s.services[trouble].add(sub.endpoint);
      junk.push(sub.endpoint);
      await s.store.save({ subscription: sub, address: null, prices: Array.from({ length: 20 }, (_, j) => ({ id: `t${trouble}${i}x${j}`, coin: "BTC", op: "above", level: 1, at: NOON })), zone: null, previous: null }, NOON);
    }
    const owner = account(8);
    await known(s, owner, { "": 0.01 });
    const mine = await kept(s, owner);
    s.hl.setMark(87_500);
    const started = Date.now();
    const r = await s.run({ sendTimeoutMs: 50 });
    assert.deepEqual(s.services.to(mine.endpoint).map((p) => p.topic), ["liquidation-BTC"], trouble);
    assert.ok(Date.now() - started < 5_000, `${trouble}: the run did not wait on them — ${Date.now() - started} ms`);
    for (const endpoint of junk) assert.ok(s.services.to(endpoint).length <= 1, `${trouble}: one try a browser a run — ${s.services.to(endpoint).length} ${JSON.stringify(r)}`);
    assert.equal(r.failed, 45, trouble);
    assert.equal(r.gone, 0, `${trouble}: a service's own trouble is never the subscription's end`);
    assert.equal((await s.store.rows()).length, 46, `${trouble}: kept, tried again the next minute`);
  }
});

test("a browser with many alerts reached: at most three a run, the rest the next minutes; another browser's warning never waits for them", async () => {
  const s = stand();
  const many = subscription();
  const prices = Array.from({ length: 8 }, (_, j) => ({ id: `many${j}`, coin: "BTC", op: "above", level: 1 + j, at: NOON }));
  await s.store.save({ subscription: many, address: null, prices, zone: null, previous: null }, NOON);
  const r1 = await s.run();
  assert.equal(s.services.to(many.endpoint).length, PUSH_LIMITS.pricesPerRun);
  assert.equal(r1.deferred, 8 - PUSH_LIMITS.pricesPerRun);
  for (let minute = 1; minute < 4; minute++) {
    s.later(MINUTE);
    await s.run();
  }
  assert.equal(s.services.to(many.endpoint).length, 8, "each said once, over three minutes");
  assert.deepEqual((await s.store.rows())[0].prices, []);
});

test("only real push services: Microsoft's own region hosts, never a name of anyone's choosing; a subscription refused for good is dead", async () => {
  for (const url of ["https://wns2-par02p.notify.windows.com/w/?token=abc", "https://wns2-bl2p.notify.windows.com/w/?token=abc", "https://db5p.notify.windows.com/w/?token=abc", "https://hk2.notify.windows.com/w/?token=abc"]) assert.equal(isPushEndpoint(url), true, url);
  for (const url of ["https://evil.notify.windows.com/w/", "https://a.b.notify.windows.com/w/", "https://notify.windows.com/w/", "https://wns2-par02p.notify.windows.com.evil.example/w/", "https://xx-wns2-par02p.notify.windows.com/w/", "https://wns2-.notify.windows.com/w/"]) assert.equal(isPushEndpoint(url), false, url);
  const sub = subscription();
  for (const status of [400, 401, 403, 404, 410, 413, 429, 500, 503]) {
    const r = await sendPush(sub, "{}", VAPID, { fetchImpl: async () => new Response(null, { status }) });
    assert.equal(r.gone, GONE.has(status), String(status));
    assert.equal(r.gone, [403, 404, 410].includes(status), `${status}: ${r.gone ? "dead" : "tried again"}`);
    assert.equal(REFUSED.has(status), [400, 401, 413].includes(status), `${status}: the request's, unless only a few answer it`);
  }
  // A message is given its time: past it, not delivered.
  // (Node's own timeout keeps no process alive: this test holds it open while it waits.)
  const open = setTimeout(() => {}, 1_000);
  const hung = sendPush(sub, "{}", VAPID, { timeoutMs: 30, fetchImpl: (url, init) => new Promise((_, reject) => init.signal.addEventListener("abort", () => reject(init.signal.reason))) });
  await assert.rejects(hung);
  clearTimeout(open);
});

/* ============================================================ HIP-3 -- */

/** Reads of each account's own perps and of each of its venues, by minute. */
const readsBy = (s, from) => {
  const out = new Map();
  for (const q of s.hl.reads(from)) {
    const key = `${q.user}|${q.dex ?? ""}`;
    out.set(key, [...(out.get(key) ?? []), Math.round((q.at - NOON) / MINUTE)]);
  }
  return out;
};

test("a probe: 10 strangers' addresses on all 13 HIP-3 venues — every account with a position read every minute, a person's own HIP-3 venue too, no run past its weight, and no account refused for them", async () => {
  const s = stand();
  const strangers = Array.from({ length: 10 }, (_, i) => account(100 + i));
  const people = Array.from({ length: PUSH_LIMITS.accounts - strangers.length - 2 }, (_, i) => account(200 + i));
  const owner = account(7);
  // The strangers opened positions on every venue after they were taken: what the room cannot see coming.
  for (const a of strangers) await known(s, a, Object.fromEntries([["", 0.01], ...s.hl.listed.map((d) => [d, 1])]));
  for (const a of people) await known(s, a, { "": 0.01 });
  await known(s, owner, { "": 0.01, d1: 1 });
  await s.store.set("dexes", JSON.stringify(s.hl.listed), 3_600_000);
  for (const a of [...strangers, ...people, owner]) await kept(s, a);
  const from = s.hl.asked.length;
  const weights = [];
  let venuesWaiting = 0;
  for (let minute = 0; minute < 20; minute++) {
    const r = await s.run();
    weights.push(r.weight);
    venuesWaiting = Math.max(venuesWaiting, r.venuesWaiting);
    assert.equal(r.heldWaiting, 0, `minute ${minute}`);
    s.later(MINUTE);
  }
  const reads = readsBy(s, from);
  for (const a of [...strangers, ...people, owner]) assert.equal(reads.get(`${a}|`)?.length, 20, `${a}: its own perps read every minute`);
  assert.equal(reads.get(`${owner}|d1`)?.length, 20, "the account holder's HIP-3 venue every minute: each account one venue a round");
  for (const a of strangers) for (const d of s.hl.listed) assert.ok((reads.get(`${a}|${d}`)?.length ?? 0) >= 1, `${a} ${d}: in its turn`);
  assert.ok(Math.max(...weights) <= PUSH_WEIGHT, `weights ${weights}`);
  // With no fills owed, what the fills' reserve leaves reads the venues still waiting: every venue every minute.
  assert.equal(venuesWaiting, 0);
  for (const a of strangers) for (const d of s.hl.listed) assert.equal(reads.get(`${a}|${d}`)?.length, 20, `${a} ${d}`);
  // Venues read in turn close nothing: the last place of the ceiling is taken; past it, the page says «full», never «on».
  assert.equal((await s.store.save({ subscription: subscription(), address: account(998), prices: [], zone: null, previous: null }, s.clock())).ok, true);
  assert.deepEqual(await s.store.save({ subscription: subscription(), address: account(999), prices: [], zone: null, previous: null }, s.clock()), { ok: false, why: "full" });
});

test("a probe: the ceiling's accounts on two HIP-3 venues each — every one read every minute, each venue at least every two, a warning on a venue said in its turn", async () => {
  const s = stand();
  const people = Array.from({ length: PUSH_LIMITS.accounts }, (_, i) => account(300 + i));
  for (const a of people) await known(s, a, { "": 0.01, d1: 1, d2: 1 });
  await s.store.set("dexes", JSON.stringify(s.hl.listed), 3_600_000);
  const devices = new Map();
  for (const a of people) devices.set(a, await kept(s, a));
  const from = s.hl.asked.length;
  for (let minute = 0; minute < 20; minute++) {
    const r = await s.run();
    assert.equal(r.heldWaiting, 0);
    assert.ok(r.weight <= PUSH_WEIGHT, `minute ${minute}: ${r.weight}`);
    s.later(MINUTE);
  }
  const reads = readsBy(s, from);
  for (const a of people) {
    assert.equal(reads.get(`${a}|`)?.length, 20, `${a}: own perps every minute`);
    for (const d of ["d1", "d2"]) {
      const minutes = reads.get(`${a}|${d}`) ?? [];
      const gaps = minutes.slice(1).map((m, i) => m - minutes[i]);
      assert.ok(minutes[0] <= 1 && Math.max(0, ...gaps) <= 2, `${a} ${d}: read in turn — ${minutes}`);
    }
  }
  // A position on a venue near liquidation: said within its venue's turn, once.
  const victim = people[0];
  s.hl.hold(victim, "d2", 1);
  const [record] = await s.store.accounts([victim]);
  await s.store.putAccount({ ...record, positions: record.positions.map((p) => (p.coin === "d2:TSLA" ? { ...p } : p)) });
  // d2's mark is 400, its liquidation 320: a position entered higher is near it.
  s.hl.holding.set(`${victim}|d2`, 1);
  const info = s.hl.info;
  const near = async (body) => {
    const answer = await info(body);
    if (body.type === "clearinghouseState" && body.user === victim && body.dex === "d2") answer.assetPositions[0].position.entryPx = "450";
    if (body.type === "clearinghouseState" && body.user === victim && body.dex === "d2") answer.assetPositions[0].position.liquidationPx = "380";
    return answer;
  };
  let minutes = 0;
  while (!s.services.to(devices.get(victim).endpoint).some((p) => p.topic === "liquidation-d2-TSLA") && minutes < 6) {
    await s.run({ info: near });
    s.later(MINUTE);
    minutes += 1;
  }
  assert.ok(minutes <= 2, `said within its venue's turn: ${minutes} min`);
});

test("room: what an account holds costs no room — each has its share of a minute; an account given none of its share closes the door", () => {
  const row = (id, address, at) => ({ id, address, prices: [], zone: null, said: [], at, seen: at, subscription: subscription() });
  const load = { at: NOON, held: 0, heldWaiting: 0, roundsWaiting: 0, venuesWaiting: 0 };
  const since = (n) => Array.from({ length: n }, (_, i) => row(`u${i}`, account(500 + i), NOON + 1));
  // Accounts taken since the last run, whatever they turn out to hold: the ceiling's last place is taken, one more is not.
  assert.equal(roomFor(row("new", account(1), NOON + 2), null, since(PUSH_LIMITS.accounts - 1), load), null);
  assert.equal(roomFor(row("new", account(1), NOON + 2), null, since(PUSH_LIMITS.accounts), load), "full");
  // Venues read in turn are a sign, not a refusal; an account whose own perps or every venue waited is.
  assert.equal(roomFor(row("new", account(1), NOON + 2), null, [], { ...load, venuesWaiting: 120 }), null);
  assert.equal(roomFor(row("new", account(1), NOON + 2), null, [], { ...load, roundsWaiting: 1 }), "full");
  assert.equal(roomFor(row("new", account(1), NOON + 2), null, [], { ...load, heldWaiting: 1 }), "full");
});

test("newcomers who turn out to hold on every venue are taken like anyone, up to the ceiling — and nobody taken before them waits a minute", async () => {
  const s = stand();
  const people = Array.from({ length: 20 }, (_, i) => account(600 + i));
  for (const a of people) await known(s, a, { "": 0.01 });
  for (const a of people) await kept(s, a);
  const from = s.hl.asked.length;
  await s.run();
  s.later(MINUTE);
  // Strangers arrive ten a minute, each holding on Hyperliquid's own perps and every venue listed.
  const strangers = Array.from({ length: 40 }, (_, i) => account(700 + i));
  for (const a of strangers) for (const d of ["", ...s.hl.listed]) s.hl.hold(a, d, d ? 1 : 0.01);
  let taken = 0;
  for (let minute = 0; minute < 15; minute++) {
    for (const a of strangers.slice(minute * 10, minute * 10 + 10)) if ((await s.store.save({ subscription: subscription(), address: a, prices: [], zone: null, previous: null }, s.clock())).ok) taken += 1;
    const r = await s.run();
    assert.equal(r.heldWaiting, 0, `minute ${minute}`);
    assert.ok(r.weight <= PUSH_WEIGHT);
    s.later(MINUTE);
  }
  const reads = readsBy(s, from);
  for (const a of people) assert.equal(reads.get(`${a}|`)?.length, 16, `${a}: every minute`);
  assert.equal(taken, PUSH_LIMITS.accounts - people.length, `${taken} strangers taken — what they hold costs no one's share`);
  // Each of them has one venue a minute: thirteen venues, each at least every thirteen minutes once found.
  const lastMinutes = (a, d) => (reads.get(`${a}|${d}`) ?? []).filter((m) => m >= 5);
  for (const a of strangers.filter((x) => reads.has(`${x}|`)).slice(0, 3)) for (const d of s.hl.listed) assert.ok(lastMinutes(a, d).length >= 1, `${a} ${d}: in its turn`);
});

/* ============================================================ heavy fills -- */

/** A Guard's fill that closed a long of BTC. */
const guardFill = (oid, time) => ({ coin: "BTC", time, px: "87600", sz: "0.01", dir: "Close Long", side: "A", closedPnl: "-124", oid, tid: oid, cloid: `0x${GUARD_TAG.slice(2)}${String(oid).padStart(16, "0")}` });
/** What a public address of an active trader answers: 2 000 fills, the most Hyperliquid answers at once. */
const thousands = (time) => Array.from({ length: 2_000 }, (_, i) => ({ coin: "BTC", time: time - i, px: "100000", sz: "0.001", dir: i % 2 ? "Open Long" : "Close Long", side: i % 2 ? "B" : "A", closedPnl: "0", oid: 50_000 + i, tid: 50_000 + i, cloid: null }));
/** A light page of fills, no Guard among them. */
const few = (time) => [{ coin: "BTC", time, px: "100000", sz: "0.001", dir: "Close Long", side: "A", closedPnl: "0", oid: 1, tid: 1, cloid: null }];

test("a probe, 70 minutes: an account whose last fills answer was the heaviest keeps its Guard — read in its turn, though light Guards and heavy addresses keep coming every minute", async () => {
  const s = stand();
  const all = Array.from({ length: PUSH_LIMITS.accounts }, (_, i) => account(800 + i));
  for (const a of all) await known(s, a, { "": 0.01 });
  const devices = new Map();
  for (const a of all) devices.set(a, await kept(s, a));
  const [victim, ...rest] = all;
  const light = rest.slice(0, 6);
  const heavy = rest.slice(6, 10);
  const [v] = await s.store.accounts([victim]);
  await s.store.putAccount({ ...v, fillsCost: PUSH_LIMITS.fillsMost });
  for (const a of [...light, ...heavy]) {
    const [r] = await s.store.accounts([a]);
    await s.store.putAccount({ ...r, fillsCost: light.includes(a) ? 20 : PUSH_LIMITS.fillsMost });
  }
  let said = null;
  const asked = () => s.hl.asked.filter((q) => q.type === "userFillsByTime" && q.user === victim).length;
  for (let minute = 0; minute < 70; minute++) {
    // Every minute the light accounts and the heavy addresses shrink their positions: their fills owed again and again.
    for (const a of light) (s.hl.hold(a, "", 0.01 - 0.0001 * (minute + 1)), s.hl.fills.set(a, few(s.clock())));
    for (const a of heavy) (s.hl.hold(a, "", 0.01 - 0.0001 * (minute + 1)), s.hl.fills.set(a, thousands(s.clock())));
    if (minute === 0) {
      s.hl.hold(victim, "", 0);
      s.hl.fills.set(victim, [...thousands(s.clock() - 30_000).slice(0, 1_990), guardFill(4242, s.clock() - 20_000)]);
    }
    const r = await s.run();
    assert.ok(r.weight <= PUSH_WEIGHT, `minute ${minute}: weight ${r.weight}`);
    assert.equal(r.heldWaiting, 0);
    if (said === null && s.services.to(devices.get(victim).endpoint).some((p) => p.topic === "guard-4242")) said = minute;
    if (said === null) assert.ok((r.behind?.fillsWaiting ?? 0) > 0, `minute ${minute}: the run says the Guard waits`);
    s.later(MINUTE);
  }
  assert.ok(asked() >= 1, "its fills were asked");
  assert.ok(said !== null && said <= 3, `the Guard said at minute ${said}`);
  assert.equal(s.services.to(devices.get(victim).endpoint).filter((p) => p.topic === "guard-4242").length, 1, "once");
});

test("no run passes its weight, in the minutes of first answers too: ten heavy newcomers' first fills answers", async () => {
  const s = stand();
  const all = Array.from({ length: PUSH_LIMITS.accounts }, (_, i) => account(900 + i));
  for (const a of all) await known(s, a, { "": 0.01 });
  for (const a of all) await kept(s, a);
  const heavy = all.slice(0, 10);
  const weights = [];
  for (let minute = 0; minute < 12; minute++) {
    for (const a of heavy) (s.hl.hold(a, "", 0.01 - 0.0001 * (minute + 1)), s.hl.fills.set(a, thousands(s.clock())));
    const r = await s.run();
    weights.push(r.weight);
    assert.equal(r.heldWaiting, 0);
    s.later(MINUTE);
  }
  assert.ok(Math.max(...weights) <= PUSH_WEIGHT, `${weights}`);
  const records = await s.store.accounts(heavy);
  assert.ok(records.filter((r) => r.fillsCost === PUSH_LIMITS.fillsMost).length >= 6, "each answered in its turn, planned at its heaviest");
});

test("the fills take the looks' reserve when no look is due", async () => {
  const fillsRead = async (lookDue) => {
    const s = stand();
    const all = Array.from({ length: PUSH_LIMITS.accounts }, (_, i) => account(1000 + i));
    for (const a of all) await known(s, a, { "": 0.01 }, { fillsCost: 20 });
    await s.store.set("dexes", JSON.stringify(s.hl.listed), 3_600_000);
    if (lookDue) {
      const [r] = await s.store.accounts([all[all.length - 1]]);
      await s.store.putAccount({ ...r, sweptAt: null });
    }
    for (const a of all) await kept(s, a);
    for (const a of all) (s.hl.hold(a, "", 0.005), s.hl.fills.set(a, few(s.clock())));
    const r = await s.run();
    assert.ok(r.weight <= PUSH_WEIGHT);
    return all.length - r.fillsWaiting;
  };
  const free = await fillsRead(false);
  const kept30 = await fillsRead(true);
  assert.ok(free > kept30, `no look due: ${free} fills read; a look due: ${kept30}`);
});

test("a newcomer's first Guard never waits behind heavy accounts: one queue, its turn by how long it waited", async () => {
  const s = stand();
  const all = Array.from({ length: PUSH_LIMITS.accounts - 1 }, (_, i) => account(1100 + i));
  for (const a of all) await known(s, a, { "": 0.01 });
  for (const a of all) await kept(s, a);
  const heavy = all.slice(0, 8);
  for (const a of heavy) {
    const [r] = await s.store.accounts([a]);
    await s.store.putAccount({ ...r, fillsCost: PUSH_LIMITS.fillsMost });
  }
  const newcomer = account(1199);
  const mine = await kept(s, newcomer);
  s.hl.hold(newcomer, "", 0.01);
  await s.run();
  s.later(MINUTE);
  // Its first Guard, while eight heavy addresses owe fills every minute.
  let said = null;
  for (let minute = 1; minute < 6 && said === null; minute++) {
    for (const a of heavy) (s.hl.hold(a, "", 0.01 - 0.0001 * minute), s.hl.fills.set(a, thousands(s.clock())));
    if (minute === 1) (s.hl.hold(newcomer, "", 0), s.hl.fills.set(newcomer, [guardFill(77, s.clock() - 20_000)]));
    await s.run();
    if (s.services.to(mine.endpoint).some((p) => p.topic === "guard-77")) said = minute;
    s.later(MINUTE);
  }
  assert.ok(said !== null && said <= 2, `said at minute ${said}`);
});

/* ================================================ the smaller cases: places, life, writes -- */

const post = (body, ip) => {
  const text = JSON.stringify(body);
  return new Request("https://rxn.gg/api/push", { method: "POST", headers: { "content-type": "application/json", "content-length": String(text.length), "sec-fetch-site": "same-origin", "x-real-ip": ip }, body: text });
};
const ENV = { RXN_PUSH: "on", KV_REST_API_TOKEN: "stand", NEXT_PUBLIC_RXN_VAPID_KEY: VAPID.publicKey, RXN_VAPID_PRIVATE_KEY: VAPID.privateKey, RXN_VAPID_SUBJECT: VAPID.subject };

test("an account's places by /64: a stranger on the same provider's /48 takes only its own line's", async () => {
  let at = NOON;
  const store = memoryPushStore(() => at);
  const owner = account(4242);
  for (let i = 0; i < PUSH_LIMITS.rowsPerAccount; i++) assert.equal((await pushRoute(post({ subscription: subscription(), address: owner, prices: [] }, `2001:db8:aaaa:1::${i + 1}`), { env: ENV, store, now: at })).status, 200);
  const sixth = await pushRoute(post({ subscription: subscription(), address: owner, prices: [] }, "2001:db8:aaaa:1::99"), { env: ENV, store, now: at });
  assert.deepEqual([sixth.status, (await sixth.json()).why], [503, "account"]);
  // The next day — the provider's /48 has its day's new devices again — the account holder's own line, in the same /48.
  at += DAY;
  const mine = await pushRoute(post({ subscription: subscription(), address: owner, prices: [] }, "2001:db8:aaaa:2::1"), { env: ENV, store, now: at });
  assert.equal(mine.status, 200, "another /64 has its own places");
});

/** Redis as Upstash answers the push store's commands, with lifetimes on the test's clock, and the store's swap script. */
function timedRedis(clock, hook = async () => {}) {
  return pushRedis({ clock, hook });
}

test("a person who keeps a position and RXN closed keeps their place: eight days without a visit, the warning still comes, and strangers cannot take it — in memory and in Redis", async () => {
  for (const kind of ["memory", "Redis"]) {
    let at = NOON;
    const clock = () => at;
    const store = kind === "memory" ? memoryPushStore(clock) : redisPushStore(timedRedis(clock).call, "rxn:push:test:");
    const hl = venue(clock);
    const services = pushServices();
    const owner = account(4242);
    hl.hold(owner, "", 0.01);
    const mine = subscription();
    await store.save({ subscription: mine, address: owner, prices: [], zone: null, previous: null }, at);
    // A browser with price alerts only, never back either: it goes after seven days, as before.
    const other = subscription();
    await store.save({ subscription: other, address: null, prices: [{ id: "far00001", coin: "BTC", op: "above", level: 1e9, at }], zone: null, previous: null }, at);
    const run = () => runPushWatch({ store, vapid: VAPID, info: hl.info, send: services.send, now: clock, monitor: false });
    // The watch runs every day; nobody visits.
    for (let day = 0; day < 9; day++) {
      await run();
      at += DAY;
    }
    const rows = await store.rows();
    assert.deepEqual(rows.map((r) => r.subscription.endpoint), [mine.endpoint], `${kind}: the account holder's row lives on, the idle one went at seven days`);
    assert.ok(at - rows[0].seen > ROW_TTL_MS, `${kind}: past seven days from the browser's last word`);
    // Strangers fill the room: the account holder's place stays theirs, and the warning comes.
    for (let i = 0; i < PUSH_LIMITS.accounts; i++) await store.save({ subscription: subscription(), address: account(5000 + i), prices: [], zone: null, previous: null }, at);
    assert.equal(new Set((await store.rows()).map((r) => r.address)).size, PUSH_LIMITS.accounts);
    assert.ok((await store.rows()).some((r) => r.subscription.endpoint === mine.endpoint), `${kind}: not taken`);
    hl.setMark(87_500);
    await run();
    assert.ok(services.to(mine.endpoint).some((p) => p.topic === "liquidation-BTC"), `${kind}: warned on day nine`);
    // The position closed and RXN still not visited: seven days on, the row goes by itself.
    hl.hold(owner, "", 0);
    hl.setMark(100_000);
    await run();
    at += ROW_TTL_MS + DAY;
    assert.ok(!(await store.rows()).some((r) => r.subscription.endpoint === mine.endpoint), `${kind}: gone seven days after the last position`);
  }
});

test("no write of push undoes a browser's word: push saying an alert while the browser tells new ones keeps both — and the other way round", async () => {
  let at = NOON;
  const clock = () => at;
  let during = null;
  const redis = timedRedis(clock, async (key) => {
    if (during && key.includes(":row:")) {
      const run = during;
      during = null;
      await run();
    }
  });
  const store = redisPushStore(redis.call, "rxn:push:test:");
  const sub = subscription();
  const alert = (id, level) => ({ id, coin: "ETH", op: "above", level, at: NOON });
  await store.save({ subscription: sub, address: null, prices: [alert("eth04000", 4_000)], zone: null, previous: null }, at);
  // Push says eth04000; between its read and its write the browser tells the server a new alert.
  at = NOON + 2_000;
  during = () => store.save({ subscription: sub, address: null, prices: [alert("eth04000", 4_000), alert("eth05000", 5_000)], zone: null, previous: null }, at);
  await store.said(rowId(sub.endpoint), ["eth04000"], at);
  let [row] = await store.rows();
  assert.deepEqual(row.prices.map((p) => p.id), ["eth05000"], "the browser's new alert kept");
  assert.deepEqual(row.said, ["eth04000"], "push's word kept");
  assert.equal(row.seen, at, "the browser's renewal kept");
  // The browser tells the server its alerts; between its read and its write push says one of them.
  at = NOON + 4_000;
  during = () => store.said(rowId(sub.endpoint), ["eth05000"], at);
  const saved = await store.save({ subscription: sub, address: null, prices: [alert("eth05000", 5_000)], zone: null, previous: null }, at);
  assert.deepEqual(saved.said, ["eth04000", "eth05000"], "the answer names what push said meanwhile");
  [row] = await store.rows();
  assert.deepEqual(row.prices, [], "an alert push said is never brought back");
  // The life a row keeps: as the browser last renewed it.
  at = NOON + 4_000 + ROW_TTL_MS - 1;
  assert.equal((await store.rows()).length, 1);
  at = NOON + 4_000 + ROW_TTL_MS;
  assert.deepEqual(await store.rows(), []);
});

test("the load names the accounts and the venues that waited — nothing of what the accounts hold", async () => {
  const s = stand();
  await s.store.set("dexes", JSON.stringify(s.hl.listed), 3_600_000);
  await kept(s, account(1));
  await s.run();
  const load = JSON.parse(await s.store.get(LOAD_KEY));
  assert.deepEqual(Object.keys(load).sort(), ["at", "heldWaiting", "held", "roundsWaiting", "venuesWaiting"].sort());
  assert.equal(load.roundsWaiting, 0);
  assert.equal(load.venuesWaiting, 0);
});

test("a browser whose subscription was made with another key is subscribed again with this build's — its push service would refuse every message", async () => {
  const { sameKey } = await import("../pwa/push.ts");
  const made = (key) => ({ options: { applicationServerKey: new Uint8Array(Buffer.from(key, "base64url")).buffer } });
  assert.equal(sameKey(made(VAPID.publicKey), VAPID.publicKey), true);
  assert.equal(sameKey(made(FOREIGN.publicKey), VAPID.publicKey), false);
  assert.equal(sameKey({ options: {} }, VAPID.publicKey), true, "a browser that does not say: kept");
  assert.equal(sameKey(null, VAPID.publicKey), true);
});
