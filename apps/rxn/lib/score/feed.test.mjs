/**
 * The honest feed: only those who signed are in it, `hide` takes everything out at once, an older word never
 * undoes a newer one, one signing is taken once whatever its bytes, a loss is a card as a gain is — each with its stop and
 * its depth, each leading to a receipt that opens — and the background read spends little on a quiet account.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { privateKeyToAccount } from "viem/accounts";

import { parseTradeKey } from "../../engine/discipline.ts";
import { memoryRedis } from "../memory-redis.ts";
import { recoverSigner } from "../partners/recover.ts";
import { memoryWindow } from "../v1/window.ts";
import { budgetedInfo, scoreBudget } from "./budget.ts";
import { FEED, feedView, readPerson, refreshRun } from "./feed.ts";
import { refreshRoute, statusRoute, wordRoute } from "./feed-http.ts";
import { feedMessageOf } from "./feed-sign.ts";
import { redisFeedStore } from "./feed-store.ts";
import { readReceipt } from "./read.ts";
import { EMPTY, LOOSE, NEWCOMER, RECORDED_AT, recordedInfo, STEADY } from "./recorded.ts";

const SIG = `0x${"ab".repeat(65)}`;
const NOW = RECORDED_AT;
const iso = (t) => new Date(t).toISOString();

/** A stand-in for a wallet's signature: «signed» by the wallet its words name. */
const namedRecover = async (message, signature) => (signature === SIG ? /Wallet: (0x[0-9a-f]{40})/.exec(message)?.[1] ?? null : null);

const storeOf = () => redisFeedStore(memoryRedis().call, "t:feed:");

const depsOf = (store, over = {}) => ({ on: true, store, info: recordedInfo, recover: namedRecover, now: NOW, readNow: NOW, onVercel: false, cronSecret: "cron-key", ...over });

const word = (deps, body, headers = { "sec-fetch-site": "same-origin" }) =>
  wordRoute(deps, new Request("https://rxn.gg/api/score/feed", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) }));

const show = (deps, address, at = NOW - 1_000) => word(deps, { word: "show", address, signedAt: iso(at), signature: SIG });
const hide = (deps, address, at = NOW - 500) => word(deps, { word: "hide", address, signedAt: iso(at), signature: SIG });

test("the words say what is shown, that it can be taken back, and that nothing is traded or paid", () => {
  const m = feedMessageOf({ word: "show", host: "rxn.gg", address: STEADY, signedAt: iso(NOW) });
  assert.match(m, /^rxn\.gg: show this wallet's closed trades in RXN's public feed\./);
  assert.match(m, /a loss as large as a gain, with its stop and its drawdown/);
  assert.match(m, /Take it back any time/);
  assert.match(m, /No trade\. No transaction, no approval, no gas\. Nothing is paid for it\./);
  assert.match(feedMessageOf({ word: "hide", host: "rxn.gg", address: STEADY, signedAt: iso(NOW) }), /take this wallet's trades out/);
  assert.doesNotMatch(m, /code|reward|earn|point/i);
});

test("only those who signed: a record without a consent, or under another one, is never shown", async () => {
  const store = storeOf();
  const deps = depsOf(store);
  assert.equal((await show(deps, STEADY)).status, 200);
  await refreshRun(store, recordedInfo, NOW);
  // LOOSE never said show: a record of it in the store (by hand) shows nothing.
  const loose = await readPerson(recordedInfo, { address: LOOSE, at: 1 }, null, NOW);
  await store.putRecord(loose);
  const view = await feedView(store, NOW);
  assert.ok(view.trades.length > 0);
  assert.ok(view.trades.every((t) => t.address === STEADY));
  assert.equal(view.people, 1);
  const status = await statusRoute(deps, new Request(`https://rxn.gg/api/score/feed?address=${LOOSE}`));
  assert.deepEqual(await status.json(), { in: false, since: null });
});

test("hide takes everything out at once: the view, the record, its places — and the status says so", async () => {
  const store = storeOf();
  const deps = depsOf(store);
  await show(deps, STEADY);
  await show(deps, LOOSE);
  await refreshRun(store, recordedInfo, NOW);
  assert.ok((await feedView(store, NOW)).trades.some((t) => t.address === LOOSE));
  const r = await hide(deps, LOOSE);
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { in: false, since: null });
  const view = await feedView(store, NOW);
  assert.ok(view.trades.length > 0);
  assert.ok(view.trades.every((t) => t.address !== LOOSE), "gone at once, before any run");
  assert.equal(await store.record(LOOSE), null);
  assert.equal((await store.newest()).has(LOOSE), false);
  assert.equal((await store.readTimes()).has(LOOSE), false);
  const status = await statusRoute(deps, new Request(`https://rxn.gg/api/score/feed?address=${LOOSE}`));
  assert.equal((await status.json()).in, false);
});

test("a read that lands after hide shows nothing, and the next run sweeps it", async () => {
  const store = storeOf();
  const deps = depsOf(store);
  await show(deps, STEADY);
  // The run reads STEADY; the wallet hides while the read is out.
  let hidden = false;
  const slow = async (body) => {
    if (!hidden) {
      hidden = true;
      await hide(deps, STEADY);
    }
    return recordedInfo(body);
  };
  await refreshRun(store, slow, NOW);
  assert.equal(await store.record(STEADY), null, "the run checks the consent before it keeps anything");
  // Even a record written by a run older than this code, under the old consent, is not shown and is swept.
  await store.putRecord(await readPerson(recordedInfo, { address: STEADY, at: NOW - 1_000 }, null, NOW));
  assert.equal((await feedView(store, NOW)).trades.length, 0);
  const said = await refreshRun(store, recordedInfo, NOW + FEED.freshMs);
  assert.equal(said.swept, 1);
  assert.equal(await store.record(STEADY), null);
});

test("an older word never undoes a newer one; the same words twice are taken once", async () => {
  const store = storeOf();
  const deps = depsOf(store);
  assert.equal((await hide(deps, STEADY, NOW - 2_000)).status, 200);
  const older = await show(deps, STEADY, NOW - 3_000);
  assert.equal(older.status, 400);
  assert.equal((await older.json()).code, "stale");
  assert.equal(await store.consent(STEADY), null);
  assert.equal((await show(deps, STEADY, NOW - 1_000)).status, 200);
  const again = await show(deps, STEADY, NOW - 1_000);
  assert.equal((await again.json()).code, "stale");
  // A hide signed before that show (sent late) leaves the show standing.
  const late = await hide(deps, STEADY, NOW - 1_500);
  assert.equal((await late.json()).code, "stale");
  assert.ok(await store.consent(STEADY));
});

test("a real wallet's signature: taken once by the wallet and the moment, not by its bytes (v 27/28 or 0/1)", async () => {
  const wallet = privateKeyToAccount(`0x${"42".repeat(32)}`);
  const address = wallet.address.toLowerCase();
  const store = storeOf();
  const deps = depsOf(store, { recover: recoverSigner });
  const signedAt = iso(NOW - 1_000);
  const signature = await wallet.signMessage({ message: feedMessageOf({ word: "show", host: "rxn.gg", address, signedAt }) });
  const r = await word(deps, { word: "show", address, signedAt, signature });
  assert.equal(r.status, 200);
  assert.equal((await r.json()).in, true);
  const v = parseInt(signature.slice(-2), 16);
  const other = `${signature.slice(0, -2)}${(v >= 27 ? v - 27 : v + 27).toString(16).padStart(2, "0")}`;
  assert.notEqual(other, signature);
  const twice = await word(deps, { word: "show", address, signedAt, signature: other });
  assert.equal(twice.status, 400);
  assert.equal((await twice.json()).code, "stale");
  // Words signed for another site, or another word, are not this signature's.
  const hideWithShow = await word(deps, { word: "hide", address, signedAt: iso(NOW - 500), signature });
  assert.equal((await hideWithShow.json()).code, "signer");
  assert.ok(await store.consent(address));
});

test("refused: off, not from this site, unsigned, stale, another wallet's signature, past the tries", async () => {
  const store = storeOf();
  assert.equal((await show(depsOf(store, { on: false }), STEADY)).status, 404);
  assert.equal((await word(depsOf(store), { word: "show", address: STEADY, signedAt: iso(NOW), signature: SIG }, { "sec-fetch-site": "cross-site" })).status, 403);
  assert.equal((await (await word(depsOf(store), { word: "show", address: STEADY, signedAt: iso(NOW) })).json()).code, "unsigned");
  assert.equal((await (await show(depsOf(store), STEADY, NOW - 11 * 60_000)).json()).code, "stale");
  const wrong = await word(depsOf(store, { recover: async () => LOOSE }), { word: "show", address: STEADY, signedAt: iso(NOW - 10), signature: SIG });
  assert.equal((await wrong.json()).code, "signer");
  assert.equal((await feedView(store, NOW)).people, 0);
  const busy = storeOf();
  let last;
  for (let i = 0; i <= 10; i += 1) last = await show(depsOf(busy), EMPTY, NOW - 20_000 + i);
  assert.equal(last.status, 429);
});

test("a loss is a card as a gain is: each with its stop and its depth, each leading to a receipt that opens", async () => {
  const store = storeOf();
  const deps = depsOf(store);
  await show(deps, LOOSE);
  await show(deps, STEADY);
  await refreshRun(store, recordedInfo, NOW);
  const { trades } = await feedView(store, NOW);
  assert.ok(trades.some((t) => t.net < 0), "losses are in it");
  assert.ok(trades.some((t) => t.net > 0), "and gains");
  for (const t of trades) {
    assert.ok(["from-open", "late", "none", "short", "gap", "unknown"].includes(t.stop));
    if (t.stop === "from-open") assert.equal(typeof t.stopPx, "number");
    assert.ok(t.drawdown && t.drawdown.pct >= 0, "the depth read from the candles");
    assert.ok(parseTradeKey(t.key));
  }
  // Newest first; the receipt the card leads to opens on the same numbers before funding.
  for (let i = 1; i < trades.length; i += 1) assert.ok(trades[i - 1].closedAt >= trades[i].closedAt);
  const card = trades[0];
  const receipt = await readReceipt(recordedInfo, card.address, parseTradeKey(card.key), NOW);
  assert.ok(receipt);
  assert.equal(receipt.key, card.key);
  assert.equal(receipt.stop.kind, card.stop);
  assert.ok(Math.abs(receipt.pnl - receipt.fees - card.net) < 1e-9);
});

test("the background read: a quiet account costs one small read; new trades wait for their candles a few at a time", async () => {
  const store = storeOf();
  await store.putConsent({ address: STEADY, at: NOW - 10_000 });
  const asked = [];
  const spy = async (body) => {
    asked.push(body.type);
    return recordedInfo(body);
  };
  await refreshRun(store, spy, NOW);
  assert.ok(asked.includes("userFills") && asked.includes("historicalOrders"));
  assert.ok(asked.filter((t) => t === "candleSnapshot").length <= FEED.receiptsPerRead);
  // STEADY has more new trades than a read writes: the next run reads it whole again, until all are written.
  let rec = await store.record(STEADY);
  assert.equal(rec.lastFill, null);
  for (let i = 1; i < 6 && rec.lastFill === null; i += 1) {
    await refreshRun(store, spy, NOW + i * FEED.freshMs);
    rec = await store.record(STEADY);
  }
  assert.notEqual(rec.lastFill, null);
  assert.ok(rec.trades.length > FEED.receiptsPerRead);
  asked.length = 0;
  const said = await refreshRun(store, spy, NOW + 10 * FEED.freshMs);
  assert.deepEqual(asked, ["userFillsByTime"], "quiet: fills since the last one seen, nothing more");
  assert.equal(said.quiet, 1);
  // A view reads the store only.
  asked.length = 0;
  await feedView(store, NOW);
  assert.deepEqual(asked, []);
});

test("the run stops when the score's minute is spent and keeps what it had", async () => {
  const store = storeOf();
  for (const a of [STEADY, LOOSE, NEWCOMER]) await store.putConsent({ address: a, at: NOW - 10_000 });
  // A minute smaller than three people's reads: each read takes only its own 20 before it goes, so 300 fits all three.
  const info = budgetedInfo(recordedInfo, scoreBudget(memoryWindow(), memoryWindow(), () => 9, { perMinute: 120, alonePerMinute: 60 }));
  const said = await refreshRun(store, info, NOW);
  assert.equal(said.busy, true);
  assert.ok(said.read >= 1);
  const kept = await Promise.all([STEADY, LOOSE, NEWCOMER].map((a) => store.record(a)));
  assert.ok(kept.some((r) => r === null), "the rest wait for the next minute");
});

test("the cron: closed without its key, refused with a wrong one, a run with the right one", async () => {
  const store = storeOf();
  const get = (deps, auth) => refreshRoute(deps, new Request("https://rxn.gg/api/score/feed/refresh", { headers: auth ? { authorization: `Bearer ${auth}` } : {} }));
  assert.equal((await get(depsOf(store, { cronSecret: null }), "x")).status, 503);
  assert.equal((await get(depsOf(store), "nope")).status, 401);
  assert.equal((await get(depsOf(store, { on: false }), "cron-key")).status, 404);
  const ok = await get(depsOf(store), "cron-key");
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).ran, true);
});

test("full: past FEED.most people a new show is refused; one already in may sign again", async () => {
  const store = storeOf();
  const many = Array.from({ length: FEED.most }, (_, i) => ({ address: `0x${(i + 1).toString(16).padStart(40, "0")}`, at: 1 }));
  for (const c of many) await store.putConsent(c);
  const r = await show(depsOf(store), STEADY);
  assert.equal(r.status, 409);
  assert.equal((await r.json()).code, "full");
  assert.equal((await show(depsOf(store), many[0].address)).status, 200);
});

// The door stays open to a hide, a signature survives a click turned away, IPv6 by its /64, a heavy account never stalls the run.

test("junk without a signature never shuts the door: past two thousand junk posts from many callers, a signed hide still goes", async () => {
  const store = storeOf();
  const deps = depsOf(store, { onVercel: true });
  await store.putConsent({ address: STEADY, at: NOW - 10_000 });
  for (let i = 0; i < 2_050; i += 1) {
    const ip = `2001:db8:${Math.floor(i / 10).toString(16)}::${(i % 10) + 1}`;
    await word(deps, {}, { "sec-fetch-site": "same-origin", "x-real-ip": ip });
  }
  const r = await word(deps, { word: "hide", address: STEADY, signedAt: iso(NOW - 500), signature: SIG }, { "sec-fetch-site": "same-origin", "x-real-ip": "203.0.113.9" });
  assert.equal(r.status, 200);
  assert.equal(await store.consent(STEADY), null);
});

test("a second click turned away while the first is taken keeps its signature good", async () => {
  const store = storeOf();
  const deps = depsOf(store);
  assert.equal(await store.once(`hold:${STEADY}`, 5_000), true, "as if another word of this wallet were being taken");
  const busy = await show(deps, STEADY);
  assert.equal(busy.status, 429);
  await store.release(`hold:${STEADY}`);
  const again = await show(deps, STEADY);
  assert.equal(again.status, 200, "the same signature, not spent by the click turned away");
});

test("an IPv6 caller by its /64, `::` written out", async () => {
  const { net64Of } = await import("./feed-http.ts");
  assert.equal(net64Of("2001:db8::1:2:3:4"), "2001:db8:0:0");
  assert.equal(net64Of("2001:db8:5::1"), "2001:db8:5:0");
  assert.equal(net64Of("2001:db8:5:0:1::"), "2001:db8:5:0");
  assert.equal(net64Of("2001:0db8:000a:000b:1:2:3:4"), "2001:db8:a:b");
  assert.equal(net64Of("203.0.113.9"), "203.0.113.9");
});

test("a person whose candles find the minute spent keeps what was written and goes to the back of the line", async () => {
  const store = storeOf();
  await store.putConsent({ address: STEADY, at: NOW - 10_000 });
  await store.putConsent({ address: LOOSE, at: NOW - 10_000 });
  // As the budget throws it (`WeightSpentError`): this test signs with viem, so it never imports the shared reads.
  const noCandles = async (body) => {
    if (body.type === "candleSnapshot") throw Object.assign(new Error("spent"), { code: "WEIGHT_SPENT", retryInMs: 30_000 });
    return recordedInfo(body);
  };
  await refreshRun(store, noCandles, NOW);
  const [steady, loose] = await Promise.all([store.record(STEADY), store.record(LOOSE)]);
  assert.ok(steady && loose, "both read: one heavy account no longer stops the run for everyone");
  assert.equal(steady.lastFill, null, "its trades waiting for candles: read whole next time");
  assert.equal(steady.readAt, NOW, "stamped: the next run starts with whoever waited longest");
});
