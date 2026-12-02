/**
 * RXN's webhooks on recorded Hyperliquid answers (`../recorded.mjs`) and a store in memory: a subscription made
 * pending, switched on only by its address answering the challenge, read, tested, renewed and deleted only with its
 * secret; held to its limits, its days and its share of the deliveries; only public HTTPS addresses, checked again when
 * a delivery connects; every delivery signed; the events of a minute queued before they are remembered; funding records
 * spread over the hour under the cron's own share; retries with a growing pause, leased so a dying run loses nothing.
 * No network: deliveries go to a fake.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { createHlReader } from "../../reads/hl.ts";
import { createMarketData } from "../../reads/market.ts";
import { memoryCache } from "../cache.ts";
import { sharedReader } from "../fixed.ts";
import { reserve, serveV1, shareOf, withShare } from "../serve.ts";
import { callerKeyOf } from "../server.ts";
import { memoryWindow, WINDOW_SCRIPT } from "../window.ts";
import { NOW, recordedHyperliquid } from "../recorded.mjs";
import { crossingsOf, fundingRecordOf, listingsOf, parseEvents } from "./events.ts";
import { deliverHttps, errorClassOf, publicLookup } from "./deliver.ts";
import { PINGS_PER_HOUR, WEBHOOK_LIMITS } from "./http.ts";
import { BACKOFF_MS, bucketOf, FUNDING_PER_RUN, LEASE_MS, LIFE_MS, MAX_ATTEMPTS, PAUSE_AFTER, PAUSED_KEPT_MS, QUEUE_CAP, runWebhooks, SEND_UNTIL_MS, UNVERIFIED_KEPT_MS } from "./run.ts";
import { SIGNATURE_HEADER, signatureOf, TIMESTAMP_HEADER, verifySignature } from "./sign.ts";
import * as STORE from "./store.ts";
import { memoryWebhookStore } from "./store.ts";
import { publicAddress, targetProblem } from "./target.ts";
import { serveWebhookRun } from "./cron.ts";

/** A subscriber's endpoint that answers the challenge, as a real one would. */
const echo = (url, body) => ({ ok: true, status: 200, body: JSON.parse(body).data?.challenge ?? "" });

function world({ answer = echo, onSend = null } = {}) {
  const venue = recordedHyperliquid();
  const clock = { now: NOW };
  const now = () => clock.now;
  const base = createHlReader({ network: "mainnet", fetch: venue.fetch, now, budget: 1e9, reserve: 0 });
  const hl = sharedReader({ base, cache: memoryCache(300), now, reserve });
  const reads = { hl, markets: createMarketData(hl, now), now };
  const store = memoryWebhookStore(now);
  const window = memoryWindow();
  const sent = [];
  const deliver = async (url, body, headers) => {
    sent.push({ url, body, headers, at: clock.now, type: JSON.parse(body).type });
    onSend?.(clock);
    return answer(url, body, headers);
  };
  const deps = { on: true, reads, window, cache: memoryCache(), now, callerOf: (r, scope) => `${scope ?? "rest"}:${r.headers.get("x-test-caller") ?? "one"}`, origin: "https://rxn.gg", webhooks: store };
  const call = async (path, { method = "GET", body, secret, caller, headers = {} } = {}) => {
    const url = new URL(path, "https://rxn.gg");
    const h = { ...(body !== undefined ? { "content-type": "application/json" } : {}), ...(secret ? { authorization: `Bearer ${secret}` } : {}), ...(caller ? { "x-test-caller": caller } : {}), ...headers };
    const response = await serveV1(new Request(url, { method, headers: h, body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body) }), url.pathname.split("/").slice(2).filter(Boolean), deps);
    const text = await response.text();
    return { status: response.status, headers: response.headers, body: text ? JSON.parse(text) : null };
  };
  const share = { run: (work) => withShare(shareOf(window, "share:cron", 150, () => clock.now), work) };
  const minute = async (store_ = store) => {
    const report = await runWebhooks({ reads, store: store_, deliver, now, share });
    clock.now += 60_000;
    return report;
  };
  /** Makes a subscription and lets its address answer the verify delivery: an active subscription and its secret. */
  const subscribe = async (events = [{ type: "listing" }], caller = "one", url = HOOK) => {
    const made = await call("/v1/webhooks", { method: "POST", body: { url, events }, caller });
    assert.equal(made.status, 201, JSON.stringify(made.body));
    await minute();
    return made.body;
  };
  return { call, minute, subscribe, store, sent, clock, venue, reads, window, deps };
}

const HOOK = "https://hooks.example.org/rxn";

test("a subscription: made pending, its secret once; switched on only when its address answers the challenge; read, renewed, deleted with the secret", async () => {
  const w = world();
  const made = await w.call("/v1/webhooks", { method: "POST", body: { url: HOOK, events: [{ type: "listing" }, { type: "price", coin: "BTC", above: 200000 }] } });
  assert.equal(made.status, 201);
  assert.equal(made.body.status, "pending");
  assert.match(made.body.secret, /^whsec_[A-Za-z0-9_-]{43}$/);
  assert.equal(made.body.expiresAt, new Date(NOW + LIFE_MS).toISOString());
  assert.equal(made.headers.get("access-control-allow-origin"), null, "server to server: no CORS");
  const { id, secret } = made.body;
  assert.equal((await w.call(`/v1/webhooks/${id}/ping`, { method: "POST", secret })).status, 409, "not verified yet");
  const run = await w.minute();
  assert.equal(run.verified, 1);
  const verify = w.sent[0];
  assert.equal(verify.type, "verify");
  assert.match(JSON.parse(verify.body).data.challenge, /^rxn_challenge_[0-9a-f]{32}$/);
  assert.equal(verifySignature(secret, verify.headers[SIGNATURE_HEADER], verify.headers[TIMESTAMP_HEADER], verify.body, Math.floor(verify.at / 1000)), true);
  const read = await w.call(`/v1/webhooks/${id}`, { secret });
  assert.equal(read.body.status, "active");
  for (const field of ["secret", "caller", "challenge"]) assert.equal(read.body[field], undefined, `${field} is never said`);
  for (const [path, s] of [[`/v1/webhooks/${id}`, "whsec_wrong"], [`/v1/webhooks/${id}`, undefined], ["/v1/webhooks/wh_00000000000000000000", secret], ["/v1/webhooks/nope", secret]]) assert.equal((await w.call(path, { secret: s })).status, 404, `${path} ${s}`);
  w.clock.now += 10 * 86_400_000;
  const renewed = await w.call(`/v1/webhooks/${id}/renew`, { method: "POST", secret });
  assert.equal(renewed.status, 200);
  assert.equal(renewed.body.expiresAt, new Date(w.clock.now + LIFE_MS).toISOString());
  assert.equal((await w.call(`/v1/webhooks/${id}`, { method: "DELETE", secret })).status, 204);
  assert.equal(await w.store.get(id), null);
});

test("an address that does not answer the challenge is never switched on, and is gone once its tries run out", async () => {
  const w = world({ answer: () => ({ ok: true, status: 200, body: "ok" }) });
  const { id, secret } = (await w.call("/v1/webhooks", { method: "POST", body: { url: HOOK, events: [{ type: "listing" }] } })).body;
  for (let i = 0; i < 300 && (await w.store.get(id)); i++) await w.minute();
  assert.equal(await w.store.get(id), null, "removed after its tries");
  assert.equal(w.sent.filter((s) => s.type === "verify").length, MAX_ATTEMPTS);
  assert.ok(w.sent.every((s) => s.type === "verify"), "no event to an address never verified");
  assert.equal((await w.call(`/v1/webhooks/${id}`, { secret })).status, 404);
});

test("what a subscription may be: a public HTTPS address — no trailing dot, no echo-DNS name — and events it can read; the request read no further than its limit", async () => {
  const { call } = world();
  const bad = [
    [{ url: "http://hooks.example.org/x", events: [{ type: "listing" }] }, /url must be https/],
    [{ url: "https://localhost/x", events: [{ type: "listing" }] }, /public host/],
    [{ url: "https://localhost./x", events: [{ type: "listing" }] }, /trailing dot/],
    [{ url: "https://hooks.example.org./x", events: [{ type: "listing" }] }, /trailing dot/],
    [{ url: "https://10.0.0.1.nip.io/x", events: [{ type: "listing" }] }, /public host/],
    [{ url: "https://127-0-0-1.sslip.io/x", events: [{ type: "listing" }] }, /public host/],
    [{ url: "https://169.254.169.254/latest", events: [{ type: "listing" }] }, /public internet/],
    [{ url: "https://[::1]/", events: [{ type: "listing" }] }, /public internet/],
    [{ url: "https://user:pw@hooks.example.org/", events: [{ type: "listing" }] }, /user or a password/],
    [{ url: "https://hooks.example.org:8443/", events: [{ type: "listing" }] }, /port/],
    [{ url: HOOK, events: [] }, /at least one event/],
    [{ url: HOOK, events: [{ type: "price", coin: "BTC" }] }, /exactly one of "above" and "below"/],
    [{ url: HOOK, events: [{ type: "price", coin: "BTC", above: -5 }] }, /above 0/],
    [{ url: HOOK, events: [{ type: "funding-record" }] }, /coin is required/],
    [{ url: HOOK, events: [{ type: "orders" }] }, /type must be one of/],
    [{ url: HOOK, events: Array.from({ length: 11 }, () => ({ type: "listing" })) }, /at most 10/],
    [{ url: HOOK, events: [{ type: "listing" }], secret: "mine" }, /secret is not a field/],
  ];
  for (const [body, words] of bad) {
    const r = await call("/v1/webhooks", { method: "POST", body });
    assert.equal(r.status, 400, JSON.stringify(body));
    assert.match(r.body.error, words);
  }
  assert.equal((await call("/v1/webhooks", { method: "POST", body: "{not json" })).status, 400);
  // Refused by its stated length before a byte is read; without one, read no further than the limit.
  assert.equal((await call("/v1/webhooks", { method: "POST", body: "{}", headers: { "content-length": "999999" } })).status, 413);
  const stream = new ReadableStream({ start(c) { for (let i = 0; i < 100; i++) c.enqueue(new TextEncoder().encode("x".repeat(1000))); c.close(); } });
  const deps = world().deps;
  const big = await serveV1(new Request("https://rxn.gg/v1/webhooks", { method: "POST", headers: { "content-type": "application/json" }, body: stream, duplex: "half" }), ["webhooks"], deps);
  assert.equal(big.status, 413);
  const form = await serveV1(new Request("https://rxn.gg/v1/webhooks", { method: "POST", body: "url=x" }), ["webhooks"], deps);
  assert.equal(form.status, 415);
  // The read routes still only read; the webhooks' addresses take only their own methods; no CORS on them at all.
  assert.equal((await call("/v1/markets", { method: "POST", body: {} })).status, 405);
  assert.equal((await call("/v1/webhooks", { method: "GET" })).status, 405);
  const preflight = await call("/v1/webhooks", { method: "OPTIONS" });
  assert.equal(preflight.headers.get("access-control-allow-origin"), null);
  assert.equal(preflight.headers.get("access-control-allow-methods"), null);
  assert.equal((await call("/v1/markets", { method: "OPTIONS" })).headers.get("access-control-allow-origin"), "*", "the reads keep theirs");
});

test("limits: per caller — IPv4 by its /24, IPv6 by its /48 — made an hour, in all; and none without a store", async () => {
  const { call, store } = world();
  for (let i = 0; i < WEBHOOK_LIMITS.perCaller; i++) assert.equal((await call("/v1/webhooks", { method: "POST", body: { url: `${HOOK}/${i}`, events: [{ type: "listing" }] } })).status, 201);
  const full = await call("/v1/webhooks", { method: "POST", body: { url: HOOK, events: [{ type: "listing" }] } });
  assert.equal(full.status, 429);
  assert.match(full.body.error, /already has 5 subscriptions/);
  for (let i = 0; i < WEBHOOK_LIMITS.createdPerHour; i++) {
    const r = await call("/v1/webhooks", { method: "POST", body: { url: HOOK, events: [{ type: "listing" }] }, caller: "three" });
    if (r.status === 201) await call(`/v1/webhooks/${r.body.id}`, { method: "DELETE", secret: r.body.secret, caller: "three" });
  }
  const pace = await call("/v1/webhooks", { method: "POST", body: { url: HOOK, events: [{ type: "listing" }] }, caller: "three" });
  assert.equal(pace.status, 429);
  assert.match(pace.body.error, /made 10 subscriptions in the last hour/);
  assert.equal(await store.add({ id: "x", caller: "z" }, 5, (await store.all()).length), "full");
  // Callers: an IPv6 /48 is one caller for the webhooks; the reads count by /64.
  const req = (ip) => new Request("https://rxn.gg/v1/webhooks", { headers: { "x-real-ip": ip } });
  assert.equal(callerKeyOf(req("2001:db8:1:aaaa::1"), true, "s", "webhooks"), callerKeyOf(req("2001:db8:1:bbbb::2"), true, "s", "webhooks"));
  assert.notEqual(callerKeyOf(req("2001:db8:1:aaaa::1"), true, "s"), callerKeyOf(req("2001:db8:1:bbbb::2"), true, "s"));
  assert.notEqual(callerKeyOf(req("2001:db8:1::1"), true, "s", "webhooks"), callerKeyOf(req("2001:db8:2::1"), true, "s", "webhooks"));
  // An IPv4 /24 is one caller for the webhooks — written as IPv4 or as IPv6 — while the reads count each address.
  assert.equal(callerKeyOf(req("203.0.113.7"), true, "s", "webhooks"), callerKeyOf(req("203.0.113.200"), true, "s", "webhooks"));
  assert.equal(callerKeyOf(req("::ffff:203.0.113.9"), true, "s", "webhooks"), callerKeyOf(req("203.0.113.7"), true, "s", "webhooks"));
  assert.notEqual(callerKeyOf(req("203.0.113.7"), true, "s", "webhooks"), callerKeyOf(req("203.0.114.7"), true, "s", "webhooks"));
  assert.notEqual(callerKeyOf(req("203.0.113.7"), true, "s"), callerKeyOf(req("203.0.113.200"), true, "s"));
  assert.equal(callerKeyOf(req("203.0.113.7"), false, "s", "webhooks"), callerKeyOf(req("198.51.100.1"), false, "s", "webhooks"), "off Vercel a header proves nothing");
  const none = await serveV1(new Request("https://rxn.gg/v1/webhooks", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }), ["webhooks"], { ...world().deps, webhooks: null });
  assert.equal(none.status, 503);
  assert.equal((await serveV1(new Request("https://rxn.gg/v1/webhooks", { method: "POST" }), ["webhooks"], { on: false })).status, 404, "off with the API");
});

test("one subscriber cannot take the deliveries: one ping waiting and a few an hour, a cap on what waits, and the due taken one subscription at a time", async () => {
  const w = world();
  const attacker = await w.subscribe([{ type: "listing" }], "attacker", "https://attacker.example.org/");
  const victim = await w.subscribe([{ type: "listing" }], "victim", "https://victim.example.org/");
  const pings = [];
  for (let i = 0; i < 59; i++) pings.push((await w.call(`/v1/webhooks/${attacker.id}/ping`, { method: "POST", secret: attacker.secret, caller: "attacker" })).status);
  assert.equal(pings.filter((s) => s === 202).length, 1, "one ping waits at a time");
  assert.ok(pings.slice(1).every((s) => s === 409));
  await w.call(`/v1/webhooks/${victim.id}/ping`, { method: "POST", secret: victim.secret, caller: "victim" });
  const before = w.sent.length;
  await w.minute();
  const sentNow = w.sent.slice(before).map((s) => s.url);
  assert.deepEqual(sentNow.sort(), ["https://attacker.example.org/", "https://victim.example.org/"], "each its own, once");
  let accepted = 1;
  for (let hour = 0; hour < 2; hour++) for (let i = 0; i < 10; i++) {
    if ((await w.call(`/v1/webhooks/${attacker.id}/ping`, { method: "POST", secret: attacker.secret, caller: "attacker" })).status === 202) accepted += 1;
    await w.minute();
  }
  assert.ok(accepted <= PINGS_PER_HOUR + 1, `${accepted} pings in the first stretch`);
  // A queue holds at most QUEUE_CAP; past it, events for that subscription are not kept.
  const store = memoryWebhookStore(() => NOW);
  let kept = 0;
  for (let i = 0; i < QUEUE_CAP + 15; i++) if (await store.enqueue({ id: `e${i}`, sub: "loud", type: "listing", data: {}, createdAt: NOW, attempt: 0 }, NOW, QUEUE_CAP)) kept += 1;
  assert.equal(kept, QUEUE_CAP);
  await store.enqueue({ id: "q", sub: "quiet", type: "listing", data: {}, createdAt: NOW, attempt: 0 }, NOW, QUEUE_CAP);
  const first = await store.lease(NOW, 2, NOW + LEASE_MS);
  assert.deepEqual(first.map((d) => d.sub).sort(), ["loud", "quiet"], "the quiet one is not behind the loud one's twenty");
});

test("leased, not lost: a run that dies after taking a delivery sends it again once its lease ends, under the same id", async () => {
  const store = memoryWebhookStore(() => NOW);
  await store.enqueue({ id: "evt_1", sub: "s", type: "ping", data: {}, createdAt: NOW, attempt: 0 }, NOW, QUEUE_CAP);
  const taken = await store.lease(NOW, 5, NOW + LEASE_MS);
  assert.equal(taken.length, 1);
  assert.deepEqual(await store.lease(NOW + 1_000, 5, NOW + 1_000 + LEASE_MS), [], "the lease holds it");
  const again = await store.lease(NOW + LEASE_MS, 5, NOW + 2 * LEASE_MS);
  assert.deepEqual(again.map((d) => d.id), ["evt_1"], "the dead run's try comes back");
  await store.done(again[0]);
  assert.deepEqual(await store.lease(NOW + 10 * LEASE_MS, 5, NOW + 11 * LEASE_MS), []);
});

test("the events of a minute are queued before they are remembered: a run that dies writing what it saw has queued them already", async () => {
  const w = world();
  await w.subscribe([{ type: "listing" }]);
  await w.store.setSeen(["BTC"]);
  const dying = { ...w.store, setSeen: async () => { throw new Error("the function died here"); } };
  await assert.rejects(runWebhooks({ reads: w.reads, store: dying, deliver: async () => ({ ok: true, status: 200 }), now: () => w.clock.now }), /died here/);
  const queued = await w.store.lease(w.clock.now, 100, w.clock.now + LEASE_MS);
  assert.ok(queued.filter((d) => d.type === "listing").length > 5, "every new listing waits in the queue");
});

test("a run takes nothing new past 40 s of its minute; a slow subscriber's tries wait for the next", async () => {
  const w = world({ onSend: (clock) => (clock.now += 9_000) });
  for (let i = 0; i < 4; i++) await w.subscribe([{ type: "listing" }], `c${i}`, `https://slow${i}.example.org/`);
  const subs = await w.store.all();
  for (const s of subs) await w.call(`/v1/webhooks/${s.id}/ping`, { method: "POST", secret: s.secret, caller: s.caller.split(":")[1] });
  for (let i = 0; i < 20; i++) await w.store.enqueue({ id: `extra${i}`, sub: subs[i % 4].id, type: "listing", data: {}, createdAt: w.clock.now, attempt: 0 }, w.clock.now, QUEUE_CAP);
  const report = await runWebhooks({ reads: w.reads, store: w.store, deliver: async (u, b) => { w.clock.now += 9_000; return { ok: true, status: 200 }; }, now: () => w.clock.now });
  assert.ok(report.sent < 24, `sent ${report.sent} of 24`);
  assert.ok(report.sent <= 6 * Math.ceil(SEND_UNTIL_MS / 9_000), "batches stop once 40 s have passed");
});

test("days: 30 unless renewed; a paused subscription goes after 7; an unverified one after a day", async () => {
  const w = world({ answer: () => ({ ok: false, status: 500, error: "http" }) });
  const sub = (id, extra) => ({ id, url: HOOK, events: [{ type: "listing" }], secret: "s", caller: "c", createdAt: NOW, status: "active", expiresAt: NOW + LIFE_MS, failures: 0, met: {}, last: null, ...extra });
  await w.store.add(sub("wh_old"), 5, 10);
  await w.store.add(sub("wh_paused", { status: "paused", pausedAt: NOW }), 5, 10);
  await w.store.add(sub("wh_pending", { status: "pending", challenge: "c" }), 5, 10);
  w.clock.now = NOW + UNVERIFIED_KEPT_MS;
  await w.minute();
  assert.equal(await w.store.get("wh_pending"), null);
  w.clock.now = NOW + PAUSED_KEPT_MS;
  await w.minute();
  assert.equal(await w.store.get("wh_paused"), null);
  assert.ok(await w.store.get("wh_old"));
  w.clock.now = NOW + LIFE_MS;
  await w.minute();
  assert.equal(await w.store.get("wh_old"), null);
});

test("retries: 1, 2, 5, 15, 30 minutes, 1 and 2 hours — eight tries, one id; three given up pause it; the error said only by its class", async () => {
  let failing = false;
  const w = world({ answer: (url, body) => (failing ? { ok: false, status: null, error: "refused" } : echo(url, body)) });
  const { id, secret } = await w.subscribe();
  failing = true;
  assert.deepEqual(BACKOFF_MS, [60_000, 120_000, 300_000, 900_000, 1_800_000, 3_600_000, 7_200_000]);
  for (let round = 1; round <= PAUSE_AFTER; round++) {
    assert.equal((await w.call(`/v1/webhooks/${id}/ping`, { method: "POST", secret })).status, 202);
    const tries = [];
    for (let m = 0; m < 300 && tries.length < MAX_ATTEMPTS; m++) {
      const before = w.sent.length;
      await w.minute();
      if (w.sent.length > before) tries.push(w.sent.at(-1));
    }
    assert.equal(tries.length, MAX_ATTEMPTS, `round ${round}`);
    assert.equal(new Set(tries.map((t) => JSON.parse(t.body).id)).size, 1);
    assert.deepEqual(tries.slice(1).map((t, i) => t.at - tries[i].at), BACKOFF_MS);
    for (let i = 0; i < 5; i++) await w.minute();
    w.clock.now += 3_600_000;
  }
  const paused = await w.call(`/v1/webhooks/${id}`, { secret });
  assert.equal(paused.body.status, "paused");
  assert.equal(paused.body.lastDelivery.error, "refused", "a class, never the connection's own words");
  assert.equal((await w.call(`/v1/webhooks/${id}/ping`, { method: "POST", secret })).status, 409);
  assert.equal(errorClassOf(Object.assign(new Error("connect ECONNREFUSED 10.1.2.3:443"), { code: "ECONNREFUSED" })), "refused");
  assert.equal(errorClassOf(Object.assign(new Error("getaddrinfo ENOTFOUND internal.corp"), { code: "ENOTFOUND" })), "dns");
  assert.equal(errorClassOf(Object.assign(new Error("x"), { code: "ENOTPUBLIC" })), "not-public");
});

test("funding records: each market at its own minute of the hour, at most a few a run, under the cron's own share; marked only once read", async () => {
  const w = world();
  const coins = (await w.call("/v1/markets?limit=100")).body.markets.map((m) => m.coin).slice(0, 30);
  const events = coins.map((coin) => ({ type: "funding-record", coin }));
  for (let i = 0; i < 3; i++) await w.subscribe(events.slice(i * 10, i * 10 + 10), `f${i}`);
  w.clock.now = Math.floor(w.clock.now / 3_600_000 + 1) * 3_600_000;
  const checked = [];
  let most = 0;
  for (let m = 0; m < 60; m++) {
    const before = w.venue.asked.filter((b) => b.type === "fundingHistory").length;
    const r = await w.minute();
    checked.push(r.fundingChecked);
    most = Math.max(most, w.venue.asked.filter((b) => b.type === "fundingHistory").length - before);
  }
  assert.ok(Math.max(...checked) <= FUNDING_PER_RUN, `at most ${FUNDING_PER_RUN} a run, saw ${Math.max(...checked)}`);
  assert.equal(checked.reduce((a, b) => a + b, 0), coins.length, "each market once in the hour");
  assert.ok(most <= FUNDING_PER_RUN);
  assert.ok(new Set(coins.map((c) => bucketOf(c))).size > 10, "spread over the hour");
  // The cron's share spent: the market is not marked, and is checked the next minute.
  const tight = world();
  await tight.subscribe([{ type: "funding-record", coin: "BTC" }]);
  tight.clock.now = Math.floor(tight.clock.now / 3_600_000 + 1) * 3_600_000 + bucketOf("btc") * 60_000;
  await tight.window.take("share:cron", 150, 150, 60_000, tight.clock.now);
  assert.equal((await tight.minute()).fundingChecked, 0, "refused by the cron's share: not marked");
  assert.equal((await tight.minute()).fundingChecked, 1, "checked the next minute");
});

test("the events of a minute: a listing after the first look, a price level once per crossing, a funding record past the week; the signature", () => {
  const subs = [{ id: "a", events: [{ type: "listing" }], met: {} }, { id: "b", events: [{ type: "listing", dex: "xyz" }, { type: "price", coin: "btc", above: 100 }], met: {} }];
  const m = (coin, dex, price) => ({ coin, dex, price });
  const first = listingsOf(null, [m("BTC", "hyperliquid", 90), m("xyz:TSLA", "xyz", 400)], subs);
  assert.deepEqual(first.fired, []);
  const next = listingsOf(new Set(first.seen), [m("BTC", "hyperliquid", 90), m("NEW", "hyperliquid", 1), m("xyz:NEW", "xyz", 2)], subs);
  assert.deepEqual(next.fired.map((f) => `${f.sub}:${f.data.coin}`), ["a:NEW", "a:xyz:NEW", "b:xyz:NEW"]);
  let met = {};
  const steps = [];
  for (const price of [90, 120, 130, 95, 101]) {
    const r = crossingsOf([{ ...subs[1], met }], [m("BTC", "hyperliquid", price)]);
    steps.push(r.fired.length);
    met = r.met.get("b") ?? met;
  }
  assert.deepEqual(steps, [0, 1, 0, 0, 1]);
  const f = (now, max, min, hours = 168) => ({ coin: "BTC", now: { hourlyPct: now }, history: { hours, maxHourlyPct: max, minHourlyPct: min } });
  assert.equal(fundingRecordOf(f(0.02, 0.015, -0.001)).direction, "high");
  assert.equal(fundingRecordOf(f(0.02, 0.015, -0.001, 30)), null);
  assert.deepEqual(parseEvents([{ type: "funding-record", coin: "xyz:TSLA" }]), { events: [{ type: "funding-record", coin: "xyz:TSLA" }] });
  const sig = signatureOf("whsec_test", 1_800_000_000, "{}");
  assert.equal(verifySignature("whsec_test", sig, "1800000000", "{}", 1_800_000_100), true);
  assert.equal(verifySignature("whsec_test", sig, "1800000000", "{} ", 1_800_000_100), false);
  assert.equal(verifySignature("whsec_test", sig, "1800000000", "{}", 1_800_000_301), false);
});

test("addresses: only the public internet, by the address as written and by every address its name resolves to", async () => {
  for (const ip of ["10.0.0.1", "127.0.0.1", "169.254.169.254", "172.16.0.1", "192.168.0.1", "100.64.0.1", "0.0.0.0", "::1", "fd00::1", "fe80::1", "::ffff:10.0.0.1", "64:ff9b::7f00:1", "2001:db8::1"]) assert.equal(publicAddress(ip), false, ip);
  for (const ip of ["8.8.8.8", "172.32.0.1", "2606:4700::1111"]) assert.equal(publicAddress(ip), true, ip);
  assert.equal(targetProblem("https://hooks.slack.com/services/x"), null);
  const answer = await new Promise((resolve) => publicLookup("localhost", {}, (error) => resolve(error)));
  assert.equal(answer?.code, "ENOTPUBLIC");
  assert.deepEqual(await deliverHttps("https://127.0.0.1/hook", "{}", {}), { ok: false, status: null, error: "not-public" });
  assert.deepEqual(await deliverHttps("https://localhost/hook", "{}", {}), { ok: false, status: null, error: "not-public" });
});

/** The keys a Lua script reaches that it was not given: every `redis.call` must name `KEYS[n]`, or a local set from one. */
function undeclaredKeys(script) {
  const named = new Set([...script.matchAll(/local\s+(\w+)\s*=\s*KEYS\[[^\]]+\]\s*$/gm)].map((m) => m[1]));
  const reassigned = [...script.matchAll(/^\s*(?:local\s+)?(\w+)\s*=\s*(.+)$/gm)].filter((m) => named.has(m[1]) && !/^KEYS\[[^\]]+\]\s*$/.test(m[2]));
  const calls = [...script.matchAll(/redis\.call\(\s*'(\w+)'\s*,\s*([^,)]+)/g)].map((m) => ({ command: m[1], key: m[2].trim() }));
  return [...reassigned.map((m) => `${m[1]} = ${m[2]}`), ...calls.filter((c) => !/^KEYS\[[^\]]+\]$/.test(c.key) && !named.has(c.key)).map((c) => `${c.command} ${c.key}`)];
}

test("every Lua script touches only the keys it is given in KEYS — Upstash, like a cluster, may hold it to them", () => {
  const scripts = { WINDOW_SCRIPT, ...Object.fromEntries(Object.entries(STORE).filter(([name, value]) => name.endsWith("_SCRIPT") && typeof value === "string")) };
  assert.ok(Object.keys(scripts).length >= 7, Object.keys(scripts).join(", "));
  for (const [name, script] of Object.entries(scripts)) assert.deepEqual(undeclaredKeys(script), [], name);
  // The check sees what it should: a queue built from ARGV is a key the script was never given.
  assert.deepEqual(undeclaredKeys("local q = ARGV[4] .. sub\nlocal first = redis.call('ZRANGEBYSCORE', q, '-inf', 1)"), ["ZRANGEBYSCORE q"]);
  assert.deepEqual(undeclaredKeys("local q = KEYS[2]\nq = ARGV[1]\nredis.call('DEL', q)"), ["q = ARGV[1]"]);
});

test("the cron: answers at once with the API off, closed without CRON_SECRET, 401 for anyone else, one run at a time", async () => {
  const w = world();
  const deps = (over = {}) => ({ on: true, secret: "s3cret", reads: w.reads, store: w.store, deliver: async () => ({ ok: true, status: 200 }), now: () => w.clock.now, ...over });
  const ask = (auth) => new Request("https://rxn.gg/api/cron/v1-webhooks", { headers: auth ? { authorization: auth } : {} });
  assert.equal((await serveWebhookRun(ask("Bearer s3cret"), deps({ on: false }))).status, 404);
  assert.equal((await serveWebhookRun(ask("Bearer s3cret"), deps({ secret: null }))).status, 503);
  assert.equal((await serveWebhookRun(ask("Bearer nope"), deps())).status, 401);
  assert.equal((await (await serveWebhookRun(ask("Bearer s3cret"), deps())).json()).ran, true);
  /* No subscription at all: the store is asked one thing — not the lock, so a held one does not matter. */
  const held = await w.store.lock(55_000);
  assert.equal((await (await serveWebhookRun(ask("Bearer s3cret"), deps())).json()).ran, true);
  await w.store.add({ id: "wh_one", url: HOOK, events: [{ type: "listing" }], secret: "s", caller: "c", createdAt: NOW, status: "active", expiresAt: NOW + LIFE_MS, failures: 0, met: {}, last: null }, 5, 10);
  assert.equal((await (await serveWebhookRun(ask("Bearer s3cret"), deps())).json()).why, "another run holds the minute");
  await w.store.unlock(held);
});
