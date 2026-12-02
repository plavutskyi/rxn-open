import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";

import { keccak256, stringToHex } from "viem";
import { privateKeyToAccount } from "viem/accounts";

import { parseReplayFills, replayTargets, replayTradesOf } from "../../engine/replay.ts";
import { chartOf, NARROW, WIDE } from "./chart.ts";
import { REPLAY_FLAG, replayOn } from "./flag.ts";
import { makeError, walletHolds, makeReplay } from "./mine.ts";
import { altOf, cardPathOf, finePctWord, heldWords, isReplayId, langOf, lostReplayPage, postOf, REPLAY_CSS, REPLAY_SCRIPT, replayCsp, replayLinkOf, replayPage, titleOf, tradeHrefOf } from "./page.ts";
import { infoOf, parseAsk, readReplay, replayOwnMostOf } from "./read.ts";
import { RECORDED_ADDRESS, RECORDED_KEY_WORDS, recordedAccount, recordedActiveAccount, recordedHeavyAccount, replayInfo } from "./recorded.mjs";
import { dropRoute, LIMITS, makeRoute, pageRoute, recordOf, SIGNATURE_SEEN_MS, weightPrefixOf } from "./serve.ts";
import { replayMessageOf, SIGNED_AHEAD_MS, SIGNED_TTL_MS, signedFresh, tradeIdOf } from "./sign.ts";
import { recoverSigner } from "../partners/recover.ts";
import { memoryReplayStore, parseReplayRecord, redisReplayStore, replayStoreOf } from "./store.ts";
import { isRef, SHARE_REFS } from "../ref.ts";
import { LOCALIZED_PATTERN } from "../../i18n/config.ts";
import { parseTrades } from "../portfolio/view.ts";
import { sharedWeight } from "../v1/budget.ts";
import { v1PrefixOf } from "../v1/server.ts";
import { memoryWindow } from "../v1/window.ts";

const NOW = Date.parse("2026-11-12T12:00:00Z");
const HOUR = 3_600_000;
const SITE = "https://rxn.gg";
const account = recordedAccount({ now: NOW });
const infoFor = (acc) => async (body) => replayInfo(acc, body) ?? [];
const info = infoFor(account);
const sha = (text) => createHash("sha256").update(text, "utf8").digest("base64");
/** The recorded account's wallet, made from its words; another person's, from words of its own. */
const RECORDED_WALLET = privateKeyToAccount(keccak256(stringToHex(RECORDED_KEY_WORDS)));
const STRANGER = privateKeyToAccount(keccak256(stringToHex("rxn-157 · someone else's wallet")));

const deps = (over = {}) => ({ on: true, store: memoryReplayStore(), info, budget: 600, network: "mainnet", site: SITE, now: NOW, onVercel: false, salt: "test", ...over });
const targets = (acc = account) => [...replayTargets(replayInfo(acc, { type: "userFills", user: acc.address }), acc.address).values()];
const askOf = (coin, show = { address: false, usd: false }, over = {}) => {
  const t = targets().find((x) => x.coin === coin);
  return { address: RECORDED_ADDRESS, coin, side: t.side, openedAt: t.openedAt, closedAt: t.closedAt, show, ...over };
};
/** The ask with the words of `sign.ts` signed — by the account's own wallet unless `by` says another — at `at`. */
async function signed(ask, { at = NOW, host = "rxn.gg", by = RECORDED_WALLET } = {}) {
  const signedAt = new Date(at).toISOString();
  const signature = await by.signMessage({ message: replayMessageOf({ host, address: ask.address.toLowerCase(), coin: ask.coin, side: ask.side, openedAt: ask.openedAt, closedAt: ask.closedAt, show: ask.show, signedAt }) });
  return { ...ask, signedAt, signature };
}

/** secp256k1's order: a signature's `s` and `n − s` sign the same words (the «high-s» form of one signature). */
const N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;
/** One signature written four ways, each of which viem takes: `v` 27/28 or 0/1, `s` low or high. */
function formsOf(signature) {
  const r = signature.slice(2, 66);
  const s = BigInt(`0x${signature.slice(66, 130)}`);
  const v = Number.parseInt(signature.slice(130), 16);
  const parity = v >= 27 ? v - 27 : v;
  const hi = (N - s).toString(16).padStart(64, "0");
  const lo = s.toString(16).padStart(64, "0");
  const byte = (n) => n.toString(16).padStart(2, "0");
  return [`0x${r}${lo}${byte(27 + parity)}`, `0x${r}${lo}${byte(parity)}`, `0x${r}${hi}${byte(27 + (1 - parity))}`, `0x${r}${hi}${byte(1 - parity)}`];
}
const post = (body, headers = {}) => new Request(`${SITE}/api/replay`, { method: "POST", headers: { "content-type": "application/json", "sec-fetch-site": "same-origin", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) });

let tick = 0;
/** A make as the window sends it: signed by the account's wallet, each at a moment of its own (a signature makes one). */
async function make(d, ask, sign = {}) {
  const body = typeof ask === "string" || ask?.signature !== undefined ? ask : await signed(ask, { at: NOW - (tick += 1), ...sign });
  const res = await makeRoute(d, post(body));
  return { res, body: await res.json() };
}

test("the recorded account's address is its words' key's: the tests and the eyes sign as its wallet", () => {
  assert.equal(RECORDED_WALLET.address.toLowerCase(), RECORDED_ADDRESS);
  assert.notEqual(STRANGER.address.toLowerCase(), RECORDED_ADDRESS);
});

test("the flag: on only where a deployment says «on»", () => {
  assert.equal(REPLAY_FLAG, "NEXT_PUBLIC_RXN_REPLAY");
  for (const word of [undefined, "", "true", "1", "yes", "off", "onn"]) assert.equal(replayOn(word), false, String(word));
  assert.equal(replayOn("on"), true);
  assert.equal(replayOn(" ON "), true);
});

test("the portfolio finds the account's closed trades in its fills: the BTC long and the ETH short, never the SOL still held", () => {
  const found = targets();
  assert.deepEqual(found.map((t) => [t.coin, t.side]).sort(), [["BTC", "long"], ["ETH", "short"]]);
  for (const t of found) assert.ok(t.closedAt > t.openedAt);
});

test("what a browser asks, checked field by field: anything else, or anything more, is none", async () => {
  const ask = askOf("BTC");
  assert.deepEqual(parseAsk(ask, NOW), { ...ask, address: RECORDED_ADDRESS.toLowerCase(), signedAt: "", signature: null }, "no signature is read as none — the server says so in words");
  const sent = await signed(ask);
  assert.deepEqual(parseAsk(sent, NOW), { ...sent, address: RECORDED_ADDRESS.toLowerCase() });
  for (const bad of [
    { ...ask, extra: 1 },
    { ...ask, address: "0x123" },
    { ...ask, coin: "BTC<script>" },
    { ...ask, coin: "BTC-PERP" },
    { ...ask, side: "up" },
    { ...ask, signature: "0x1234" },
    { ...ask, signedAt: "x".repeat(40) },
    { ...ask, openedAt: ask.closedAt + 1 },
    { ...ask, closedAt: NOW + 10 * 60_000 },
    { ...ask, openedAt: "1" },
    { ...ask, show: { address: "yes", usd: false } },
    { ...ask, show: { address: false } },
    { ...ask, openedAt: ask.closedAt - 200 * 24 * HOUR },
    null,
    [],
  ]) assert.equal(parseAsk(bad, NOW), null, JSON.stringify(bad)?.slice(0, 80));
});

test("POST /api/replay: the trade read from Hyperliquid by the server, kept without the wallet, the link and its key handed back", async () => {
  const d = deps();
  const { res, body } = await make(d, askOf("BTC"));
  assert.equal(res.status, 201);
  assert.ok(isReplayId(body.id), body.id);
  assert.equal(body.link, `${SITE}/replay/${body.id}`);
  assert.match(body.key, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(res.headers.get("cache-control"), "no-store, private");
  const record = await d.store.get(body.id);
  assert.equal(record.replay.coin, "BTC");
  assert.equal(record.replay.side, "long");
  assert.equal(record.replay.end, "take-profit", "closed by its take-profit's order");
  assert.equal(record.replay.address, null);
  assert.equal(record.replay.usd, null);
  assert.equal(body.usd, null);
  assert.equal(body.pct, record.replay.pct.net);
  assert.equal(record.keyHash, createHash("sha256").update(body.key).digest("hex"));
  // The wallet is in no part of what is kept, nor in the id; no fill's id or transaction, nor the signature, either.
  const kept = JSON.stringify(record);
  assert.ok(!kept.toLowerCase().includes(RECORDED_ADDRESS.slice(2).toLowerCase()), "no address");
  for (const f of account.fills) assert.ok(!kept.includes(f.hash), "no transaction");
  assert.ok(!/0x[0-9a-f]{130}/i.test(kept), "no signature");
  assert.ok(!body.id.toLowerCase().includes(RECORDED_ADDRESS.slice(2, 6)), "the id is random");
  // Two links of one trade are two ids.
  const again = await make(d, askOf("BTC"));
  assert.notEqual(again.body.id, body.id);
});

test("the wallet and the dollars only when the person shows them; the ETH short ended by its stop", async () => {
  const d = deps();
  const { body } = await make(d, askOf("ETH", { address: true, usd: true }));
  const record = await d.store.get(body.id);
  assert.equal(record.replay.end, "stop");
  assert.equal(record.replay.side, "short");
  assert.equal(record.replay.address, RECORDED_ADDRESS.toLowerCase());
  assert.ok(record.replay.usd);
  assert.equal(body.usd, record.replay.usd.net);
  assert.equal(record.replay.proof.length, 2, "the open's and the stop's fills");
  const html = replayPage(body.id, record, SITE);
  assert.ok(html.includes(RECORDED_ADDRESS.toLowerCase()));
  assert.ok(html.includes(`https://app.hyperliquid.xyz/explorer/tx/${record.replay.proof[1].hash}`));
});

test("a browser's word makes no replay: another moment, another market, another side, a trade still held — none, even signed", async () => {
  const d = deps();
  const ask = askOf("BTC");
  for (const bad of [
    { ...ask, openedAt: ask.openedAt + 60_000 },
    { ...ask, closedAt: ask.closedAt - 1 },
    { ...ask, coin: "ETH" },
    { ...ask, side: "short" },
  ]) {
    const { res, body } = await make(d, bad);
    assert.equal(res.status, 422, JSON.stringify(bad));
    assert.equal(body.error, "missing");
  }
  const sol = account.fills.find((f) => f.coin === "SOL");
  const { res } = await make(d, { ...ask, coin: "SOL", side: "long", openedAt: sol.time, closedAt: NOW });
  assert.equal(res.status, 422, "still held");
  // Another account, signed by its own wallet: its fills hold no such trade.
  const other = await make(d, { ...ask, address: STRANGER.address.toLowerCase() }, { by: STRANGER });
  assert.equal(other.res.status, 422);
  assert.equal(other.body.error, "missing");
});

test("only the account's own wallet makes its replay: unsigned, another's, words changed, another site, too old, sent twice — refused in words, nothing read", async () => {
  let reads = 0;
  const counted = async (body) => ((reads += 1), info(body));
  const d = deps({ info: counted });
  const ask = askOf("BTC");
  const refused = async (body, status, error, label) => {
    const res = await makeRoute(d, post(body));
    assert.equal(res.status, status, label);
    assert.equal((await res.json()).error, error, label);
  };
  await refused(ask, 401, "unsigned", "no signature at all");
  await refused({ ...ask, signedAt: new Date(NOW).toISOString(), signature: null }, 401, "unsigned", "a signature of null");
  // Someone else's wallet signs for this account — the replay would speak in this person's name.
  await refused(await signed(ask, { by: STRANGER }), 403, "signature", "another wallet");
  // The words signed are not the words sent: another trade, another side, another site.
  await refused({ ...(await signed(ask)), closedAt: ask.closedAt + 1 }, 403, "signature", "a moment changed after signing");
  await refused({ ...(await signed(ask)), side: "short" }, 403, "signature", "a side changed after signing");
  await refused(await signed(ask, { host: "rxn-gg.example" }), 403, "signature", "words signed for another site");
  // Too old, or from the future.
  await refused(await signed(ask, { at: NOW - SIGNED_TTL_MS - 1 }), 401, "stale", "too old");
  await refused(await signed(ask, { at: NOW + 3 * 60_000 }), 401, "stale", "ahead of the clock");
  assert.equal(reads, 0, "nothing read from Hyperliquid for any of them");
  // One signature, one replay.
  const once = await signed(ask, { at: NOW - 5 });
  assert.equal((await makeRoute(d, post(once))).status, 201);
  await refused(once, 409, "stale", "the same signature again");
  assert.ok(signedFresh(new Date(NOW - SIGNED_TTL_MS).toISOString(), NOW));
  assert.ok(!signedFresh("2026-11-12T12:00:00Z", NOW), "to the millisecond, as the page writes it");
});

test("one signature, one replay — however its bytes are written: `v` 27/28 or 0/1, `s` low or high, all are the same words signed", async () => {
  const d = deps();
  const once = await signed(askOf("BTC"), { at: NOW - 3 });
  const forms = formsOf(once.signature);
  assert.equal(new Set(forms).size, 4);
  assert.ok(forms.includes(once.signature.toLowerCase()) || forms.includes(once.signature), "the wallet's own form among them");
  // Each form recovers the account's own wallet: a counter of the signature's bytes would make four replays of it.
  for (const form of forms) assert.equal((await recoverSigner(replayMessageOf({ host: "rxn.gg", address: RECORDED_ADDRESS, coin: once.coin, side: once.side, openedAt: once.openedAt, closedAt: once.closedAt, show: once.show, signedAt: once.signedAt }), form))?.toLowerCase(), RECORDED_ADDRESS);
  const [first, ...again] = forms;
  const made = await makeRoute(d, post({ ...once, signature: first }));
  assert.equal(made.status, 201);
  for (const form of again) {
    const res = await makeRoute(d, post({ ...once, signature: form }));
    assert.equal(res.status, 409, form.slice(-2));
    assert.equal((await res.json()).error, "stale");
  }
});

test("a signature used again at its very last moment — written two minutes ahead of the server's clock, sent again twelve minutes later — is the same words seen", async () => {
  const d = deps();
  const once = await signed(askOf("BTC"), { at: NOW + SIGNED_AHEAD_MS });
  assert.equal((await makeRoute(d, post(once))).status, 201);
  const last = { ...d, now: NOW + SIGNED_AHEAD_MS + SIGNED_TTL_MS };
  assert.ok(signedFresh(once.signedAt, last.now), "still taken at its last moment");
  const res = await makeRoute(last, post(once));
  assert.equal(res.status, 409);
  assert.equal((await res.json()).error, "stale");
  assert.equal(SIGNATURE_SEEN_MS, SIGNED_TTL_MS + SIGNED_AHEAD_MS + 60_000, "remembered a minute past the longest a signature lives");
});

test("everyone's records of the day are counted only for a replay about to be kept: unsigned, forged, stale and missing tries spend none of it", async () => {
  const store = memoryReplayStore();
  const hits = [];
  const d = deps({ store: { ...store, hit: async (key, ...rest) => (hits.push(key), store.hit(key, ...rest)) } });
  const ask = askOf("BTC");
  const all = () => hits.filter((key) => key === "make:day:all").length;
  assert.equal((await makeRoute(d, post(ask))).status, 401, "unsigned");
  assert.equal((await makeRoute(d, post(await signed(ask, { by: STRANGER, at: NOW - 31 })))).status, 403, "another's wallet");
  assert.equal((await makeRoute(d, post(await signed(ask, { at: NOW - SIGNED_TTL_MS - 1 })))).status, 401, "too old");
  assert.equal((await makeRoute(d, post(await signed({ ...ask, closedAt: ask.closedAt + 1 }, { at: NOW - 32 })))).status, 422, "no such trade");
  assert.equal(all(), 0, "none of them spends everyone's day");
  assert.equal((await make(d, ask)).res.status, 201);
  assert.equal(all(), 1, "a replay kept is one record of the day");
  // Everyone's day spent: an unsigned try is still told it is unsigned, and a signed one is refused with nothing kept.
  let puts = 0;
  const full = deps({ store: { ...store, hit: async (key, ...rest) => (key === "make:day:all" ? false : store.hit(key, ...rest)), put: async (...a) => ((puts += 1), store.put(...a)) } });
  const unsigned = await makeRoute(full, post(ask));
  assert.equal(unsigned.status, 401);
  assert.equal((await unsigned.json()).error, "unsigned");
  const busy = await make(full, ask);
  assert.equal(busy.res.status, 429);
  assert.equal(busy.body.error, "busy");
  assert.equal(puts, 0, "nothing kept");
});

test("everyone's day spent: a signed try is refused before anything is read from Hyperliquid, and its signature is not used up", async () => {
  const store = memoryReplayStore();
  // The day's records, the first of them a day ago less a millisecond.
  for (let i = 0; i < LIMITS.make.allDay; i += 1) assert.equal(await store.hit("make:day:all", LIMITS.make.allDay, 86_400_000, i === 0 ? NOW - 86_400_000 + 1 : NOW - LIMITS.make.allDay + i), true);
  const hits = [];
  let reads = 0;
  const d = deps({ store: { ...store, hit: async (key, ...rest) => (hits.push(key), store.hit(key, ...rest)) }, info: async (body) => ((reads += 1), info(body)) });
  const ask = await signed(askOf("BTC"), { at: NOW - 51 });
  const res = await makeRoute(d, post(ask));
  assert.equal(res.status, 429);
  assert.equal((await res.json()).error, "busy");
  assert.equal(reads, 0, "nothing read");
  assert.deepEqual(hits.filter((key) => key.startsWith("sig:") || key === "make:day:all"), [], "the signature is not spent, and nothing more is counted");
  // A record of the day falls out of the window: the same signature makes the replay.
  const later = { ...d, now: NOW + 1 };
  const made = await makeRoute(later, post(ask));
  assert.equal(made.status, 201);
  assert.ok(reads >= 4);
});

test("what the link shows is signed: the wallet or the dollars switched on after the wallet signed — refused, nothing read", async () => {
  let reads = 0;
  const d = deps({ info: async (body) => ((reads += 1), info(body)) });
  const ask = askOf("BTC", { address: false, usd: false });
  const hidden = await signed(ask);
  for (const show of [{ address: true, usd: false }, { address: false, usd: true }, { address: true, usd: true }]) {
    const res = await makeRoute(d, post({ ...hidden, show }));
    assert.equal(res.status, 403, JSON.stringify(show));
    assert.equal((await res.json()).error, "signature");
  }
  assert.equal(reads, 0);
  // Signed with the wallet shown: made, and the wallet is on the replay.
  const shown = await signed(askOf("BTC", { address: true, usd: false }), { at: NOW - 7 });
  const res = await makeRoute(d, post(shown));
  assert.equal(res.status, 201);
  assert.equal((await d.store.get((await res.json()).id)).replay.address, RECORDED_ADDRESS);
});

test("the limit before the signature: past it, no signature is recovered — and a forged one counts as a try", async () => {
  let recovered = 0;
  const recover = async (message, signature) => ((recovered += 1), recoverSigner(message, signature));
  const d = deps({ recover });
  for (let i = 0; i < LIMITS.make.caller; i += 1) assert.equal((await make(d, askOf("BTC"))).res.status, 201);
  const seen = recovered;
  for (const body of [await signed(askOf("BTC"), { by: STRANGER, at: NOW - 11 }), await signed(askOf("BTC"), { at: NOW - 12 }), { ...askOf("BTC"), signedAt: new Date(NOW).toISOString(), signature: `0x${"ab".repeat(65)}` }]) {
    const res = await makeRoute(d, post(body));
    assert.equal(res.status, 429);
    assert.equal((await res.json()).error, "busy");
  }
  assert.equal(recovered, seen, "nothing recovered past the limit");
  // Forged signatures are tries of their caller: ten of them, and the caller's own next one waits.
  const forged = deps({ recover });
  for (let i = 0; i < LIMITS.make.caller; i += 1) assert.equal((await makeRoute(forged, post(await signed(askOf("BTC"), { by: STRANGER, at: NOW - 20 - i })))).status, 403);
  assert.equal((await make(forged, askOf("BTC"))).res.status, 429);
});

test("the words the wallet signs: short — the site, the account, the trade's id to the millisecond, what the link shows, when — and nothing happens but them", () => {
  const trade = { host: "rxn.gg", address: RECORDED_ADDRESS, coin: "BTC", side: "long", openedAt: Date.parse("2026-11-10T09:00:00.017Z"), closedAt: Date.parse("2026-11-10T12:05:00Z"), signedAt: "2026-11-12T12:00:00.000Z" };
  const words = replayMessageOf({ ...trade, show: { address: false, usd: true } });
  assert.equal(words, [
    "rxn.gg: make a replay link of my trade on Hyperliquid.",
    `Account: ${RECORDED_ADDRESS}`,
    "Trade: BTC long 2026-11-10T09:00:00.017Z → 2026-11-10T12:05:00.000Z",
    "Show dollars: yes",
    "Show my wallet: no",
    "Signed: 2026-11-12T12:00:00.000Z",
    "No transaction, no approval, no gas.",
  ].join("\n"));
  // Each choice is its own words: four choices, four texts.
  const all = [[false, false], [false, true], [true, false], [true, true]].map(([address, usd]) => replayMessageOf({ ...trade, show: { address, usd } }));
  assert.equal(new Set(all).size, 4);
  assert.ok(all[2].includes("Show dollars: no\nShow my wallet: yes"));
  assert.equal(tradeIdOf({ coin: "xyz:TSLA", side: "short", openedAt: 0, closedAt: 1 }), "xyz:TSLA short 1970-01-01T00:00:00.000Z → 1970-01-01T00:00:00.001Z");
});

test("the window: the account's wallet asked for its accounts, the words signed, the trade sent — or why not, in its words", async () => {
  const ask = askOf("ETH");
  const sent = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    sent.push(JSON.parse(init.body));
    return makeRoute(deps(), post(JSON.parse(init.body)));
  };
  try {
    const wallet = { request: async ({ method, params }) => (method === "eth_requestAccounts" ? [RECORDED_WALLET.address] : method === "personal_sign" ? RECORDED_WALLET.signMessage({ message: { raw: params[0] } }) : null) };
    assert.equal(await walletHolds(wallet, RECORDED_ADDRESS), "yes");
    assert.equal(await walletHolds({ request: async () => [STRANGER.address] }, RECORDED_ADDRESS), "no");
    assert.equal(await walletHolds({ request: async () => { throw Object.assign(new Error("no"), { code: 4001 }); } }, RECORDED_ADDRESS), "declined");
    let signedSaid = false;
    const got = await makeReplay(wallet, ask, "rxn.gg", NOW, () => (signedSaid = true));
    assert.equal(got.ok, true, JSON.stringify(got));
    assert.ok(signedSaid, "the window hears when the wallet has signed");
    assert.match(sent[0].signature, /^0x[0-9a-f]{130}$/i);
    assert.equal(sent[0].signedAt, new Date(NOW).toISOString());
    const declined = await makeReplay({ request: async () => { throw Object.assign(new Error("no"), { code: 4001 }); } }, ask, "rxn.gg", NOW);
    assert.deepEqual(declined, { ok: false, error: "declined" });
    const other = await makeReplay({ request: async ({ params }) => STRANGER.signMessage({ message: { raw: params[0] } }) }, ask, "rxn.gg", NOW + 1);
    assert.deepEqual(other, { ok: false, error: "signature" });
    assert.equal(sent.length, 2, "a refused signature is never sent");
  } finally {
    globalThis.fetch = realFetch;
  }
  for (const [status, body, word] of [[401, { error: "unsigned" }, "unsigned"], [503, { error: "spent" }, "spent"], [422, { error: "long" }, "long"], [409, { error: "stale" }, "stale"], [422, null, "missing"], [500, null, "down"]]) assert.equal(makeError(status, body), word);
});

test("refusals: the flag off, no store, another site, a body that is not one, too many tries, the venue silent", async () => {
  assert.equal((await make(deps({ on: false }), askOf("BTC"))).res.status, 404);
  assert.equal((await make(deps({ store: null }), askOf("BTC"))).res.status, 503);
  const cross = await makeRoute(deps(), post(await signed(askOf("BTC")), { "sec-fetch-site": "cross-site" }));
  assert.equal(cross.status, 403);
  assert.equal((await makeRoute(deps(), post("{not json"))).status, 400);
  assert.equal((await makeRoute(deps(), post("x".repeat(3_000)))).status, 413);
  const d = deps();
  for (let i = 0; i < LIMITS.make.caller; i += 1) assert.equal((await make(d, askOf("BTC"))).res.status, 201);
  const busy = await make(d, askOf("BTC"));
  assert.equal(busy.res.status, 429);
  assert.equal(busy.body.error, "busy");
  const silent = await make(deps({ info: async () => { throw new Error("timeout"); } }), askOf("BTC"));
  assert.equal(silent.res.status, 503);
  assert.equal(silent.body.error, "down");
});

test("Hyperliquid's weight: every read from the project's one budget — the public REST's own window — and past it «spent», never queued", async () => {
  assert.equal(Object.hasOwn(LIMITS.make, "all"), false, "no ceiling of makes of its own: the weight decides");
  for (const env of [{}, { VERCEL_ENV: "production" }, { VERCEL_ENV: "preview" }, { VERCEL_ENV: " development " }]) assert.equal(weightPrefixOf(env), v1PrefixOf(env), JSON.stringify(env));
  const window = memoryWindow();
  const asked = [];
  const venue = async (url, init) => {
    const body = JSON.parse(init.body);
    asked.push(body.type);
    return new Response(JSON.stringify(replayInfo(account, body) ?? []), { status: 200, headers: { "content-type": "application/json" } });
  };
  const read = infoOf({ network: "mainnet", shared: sharedWeight(window, () => NOW, 600), budget: 600, fetch: venue, now: () => NOW });
  const { res } = await make(deps({ info: read }), askOf("BTC"));
  assert.equal(res.status, 201);
  const used = (await window.take("hl-weight", 0, 600, 60_000, NOW)).used;
  assert.deepEqual(asked.sort(), ["candleSnapshot", "historicalOrders", "userFillsByTime", "userFunding"]);
  assert.ok(used >= 80 && used < 200, `four reads of 20 and their rows: ${used}`);
  // The budget spent by the REST, push or other makes: refused at once, with when to ask again; nothing read.
  await window.take("hl-weight", 600, 600, 60_000, NOW, true);
  asked.length = 0;
  const spent = await make(deps({ info: read }), askOf("BTC"));
  assert.equal(spent.res.status, 503);
  assert.equal(spent.body.error, "spent");
  assert.ok(Number(spent.res.headers.get("retry-after")) >= 1);
  assert.deepEqual(asked, [], "nothing read past the budget");
});

test("a trade with more fills than one replay reads: «long», not «no longer shows this trade whole»", async () => {
  const ask = askOf("BTC");
  // Every page of fills full to the brim, each later than the last: past six pages the trade is too long to read.
  const full = async (body) => (body.type === "userFillsByTime" ? Array.from({ length: 2_000 }, (_, i) => ({ ...account.fills[0], tid: body.startTime + i, time: body.startTime + i + 1 })) : info(body));
  const { res, body } = await make(deps({ info: full }), ask);
  assert.equal(res.status, 422);
  assert.equal(body.error, "long");
});

const heavy = (fills) => recordedHeavyAccount({ now: NOW, fills });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
/** Hyperliquid answering the account's reads; `late` — how long a read of a type takes to answer, in ms. */
const venueOf = (acc, asked, late = {}) => async (url, init) => {
  const body = JSON.parse(init.body);
  asked?.push(body.type);
  if (late[body.type]) await sleep(late[body.type]);
  return new Response(JSON.stringify(replayInfo(acc, body) ?? []), { status: 200, headers: { "content-type": "application/json" } });
};
/** One instance's reads within a budget of `budget` a minute, the shared window counted in `window`. */
const readerOf = (acc, budget, window = memoryWindow(), asked) => infoOf({ network: "mainnet", shared: sharedWeight(window, () => NOW, 600), budget, fetch: venueOf(acc, asked), now: () => NOW });
const askOfTrade = (acc) => ({ address: RECORDED_ADDRESS, ...acc.trade, show: { address: false, usd: false } });

test("a trade whose own reads weigh more than a minute's budget: «long» — never a «spent, try again» that never passes", async () => {
  // 9 000 fills: four pages of them alone weigh 480, past two thirds of 600 — the funding, orders and candles after them can never fit.
  const nine = heavy(9_000);
  for (let i = 0; i < 2; i += 1) {
    const { res, body } = await make(deps({ info: readerOf(nine, 600), budget: 600 }), askOfTrade(nine));
    assert.equal(res.status, 422, `try ${i + 1}: ${JSON.stringify(body)}`);
    assert.equal(body.error, "long");
    assert.equal(res.headers.get("retry-after"), null, "nothing to wait for");
  }
  // 5 000 fills fit 600: made — and on an instance that reads within 300 a minute (no Redis), they never fit: «long».
  const five = heavy(5_000);
  const fits = await make(deps({ info: readerOf(five, 600), budget: 600 }), askOfTrade(five));
  assert.equal(fits.res.status, 201, JSON.stringify(fits.body));
  const small = await make(deps({ info: readerOf(five, 300), budget: 300 }), askOfTrade(five));
  assert.equal(small.res.status, 422);
  assert.equal(small.body.error, "long");
  // The same trade while the REST, push or other makes have spent the minute: «spent», with when to ask again — it fits then.
  const window = memoryWindow();
  await window.take("hl-weight", 400, 600, 60_000, NOW, true);
  const asked = [];
  const spent = await make(deps({ info: readerOf(five, 600, window, asked), budget: 600 }), askOfTrade(five));
  assert.equal(spent.res.status, 503);
  assert.equal(spent.body.error, "spent");
  assert.ok(Number(spent.res.headers.get("retry-after")) >= 1);
  // The light trades read as before: a few reads of 20 and their rows.
  assert.equal((await make(deps({ info: readerOf(account, 300), budget: 300 }), askOf("BTC"))).res.status, 201);
  // `readReplay` on its own: past the budget it says so before the read that would pass it.
  let reads = 0;
  const counted = async (body) => ((reads += 1), replayInfo(nine, body) ?? []);
  const got = await readReplay(counted, "mainnet", { address: RECORDED_ADDRESS, ...nine.trade }, { address: null, usd: false }, NOW, 600);
  assert.deepEqual(got, { ok: false, why: "long" });
  assert.equal(reads, 4, "four pages of fills, and no read past two thirds of the budget");
});

test("a trade between two thirds of a minute's budget and all of it: «long» on a quiet minute and a busy one — never a «spent» that waits on the REST and push", async () => {
  assert.equal(replayOwnMostOf(600), 400);
  assert.equal(replayOwnMostOf(300), 200);
  // 6 000 fills: the trade's own reads weigh 442 — within 600, past 400. Up to the third the REST and push are left, the
  // trade is told it is too long, whatever they spend.
  const six = heavy(6_000);
  for (const others of [0, 100, 200]) {
    const window = memoryWindow();
    if (others > 0) await window.take("hl-weight", others, 600, 60_000, NOW, true);
    const { res, body } = await make(deps({ info: readerOf(six, 600, window), budget: 600 }), askOfTrade(six));
    assert.equal(res.status, 422, `${others} spent by others: ${JSON.stringify(body)}`);
    assert.equal(body.error, "long");
    assert.equal(res.headers.get("retry-after"), null, "nothing to wait for");
  }
  // 5 000 fills weigh 371, within two thirds: made while the REST and push spend the last third of the minute.
  const window = memoryWindow();
  await window.take("hl-weight", 200, 600, 60_000, NOW, true);
  const five = heavy(5_000);
  const made = await make(deps({ info: readerOf(five, 600, window), budget: 600 }), askOfTrade(five));
  assert.equal(made.res.status, 201, JSON.stringify(made.body));
});

test("the orders are read whole before the funding's pages: a trade near the share is «long» every time — never «spent» while the orders' rows are on their way", async () => {
  // 4 200 fills (270 of weight), 2 000 orders (a hundred more of weight once they answer) and two pages of funding: the
  // trade's own reads weigh past 400.
  const base = heavy(4_200);
  const { openedAt } = base.trade;
  const near = {
    ...base,
    funding: Array.from({ length: 700 }, (_, i) => ({ time: openedAt + (i + 1) * 5_000, hash: `0x${"0".repeat(64)}`, delta: { type: "funding", coin: "BTC", usdc: "-0.0001", szi: "0.01", fundingRate: "0.0000125", nSamples: null } })),
    orders: Array.from({ length: 2_000 }, (_, i) => ({ order: { coin: "ETH", side: "B", limitPx: "3000", sz: "0.1", oid: 4_000_000 + i, timestamp: openedAt - HOUR - i * 1_000, isTrigger: false, triggerPx: "0.0", orderType: "Limit" }, status: "canceled", statusTimestamp: openedAt - HOUR - i * 1_000 + 500 })),
  };
  for (const others of [0, 200]) {
    const window = memoryWindow();
    if (others > 0) await window.take("hl-weight", others, 600, 60_000, NOW, true);
    // The shared window counts a long list's rows as soon as it is told, and its word comes back 10 ms later — as the
    // project's Redis does; the orders answer 5 ms after the funding's first page.
    const real = sharedWeight(window, () => NOW, 600);
    const shared = { take: async (weight, after) => (await real.take(weight, after), after ? sleep(10) : undefined) };
    const asked = [];
    const read = infoOf({ network: "mainnet", shared, budget: 600, fetch: venueOf(near, asked, { historicalOrders: 5 }), now: () => NOW });
    const { res, body } = await make(deps({ info: read, budget: 600 }), askOfTrade(near));
    assert.equal(res.status, 422, `${others} spent by others: ${JSON.stringify(body)}`);
    assert.equal(body.error, "long");
    assert.equal(res.headers.get("retry-after"), null, "nothing to wait for");
    assert.deepEqual(asked.slice(-1), ["historicalOrders"], "nothing read after the orders said the trade is past its share");
  }
});

test("a trade opened in the millisecond that closed the one before it, on the same side: read from that millisecond, it is found whatever order the venue writes it in", async () => {
  // A long of 1 held for two hours; in one millisecond it is closed and a long of 1 opened again through two makers; an
  // hour later that one is closed. The server reads the fills from the moment the trade opened — the fill before it is
  // not among them.
  const at = NOW - 3 * HOUR;
  const shut = NOW - 2 * HOUR;
  const f = (px, sz, side, time, start, tid) => ({ coin: "BTC", px: String(px), sz: String(sz), side, time, startPosition: String(start), dir: side === "B" ? "Open Long" : "Close Long", closedPnl: "0.0", hash: `0x${(tid * 7919).toString(16).padStart(64, "0")}`, oid: tid + 100, crossed: true, fee: "1.0", tid, feeToken: "USDC" });
  const before = f(95_000, 1, "B", at - 2 * HOUR, 0, 1);
  const moment = [f(96_000, 1, "A", at, 1, 9_100_000_000_002), f(96_010, 0.4, "B", at, 0, 4_200_000_000_003), f(96_020, 0.6, "B", at, 0.4, 7_300_000_000_004)];
  const close = f(97_000, 1, "A", shut, 1, 5);
  const orders = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
  for (const order of orders) {
    const fills = [before, ...order.map((i) => moment[i]), close];
    const read = infoFor({ address: RECORDED_ADDRESS, fills, funding: [], orders: [], priceAt: account.priceAt, now: NOW });
    // The portfolio reads the fill before it too: both trades, the one held two hours and this one.
    assert.deepEqual(targets({ address: RECORDED_ADDRESS, fills }).map((t) => [t.side, t.openedAt, t.closedAt]), [["long", at - 2 * HOUR, at], ["long", at, shut]], `the portfolio, ${order}`);
    const got = await readReplay(read, "mainnet", { address: RECORDED_ADDRESS, coin: "BTC", side: "long", openedAt: at, closedAt: shut }, { address: null, usd: true }, NOW, 600);
    assert.equal(got.ok, true, `the server, ${order}: ${JSON.stringify(got)}`);
    assert.equal(got.replay.entry, 96_016);
    assert.equal(got.replay.usd.price, 984);
  }
});

test("a link answered is a link that opens: a position of 10 BTC and an add of 0.0001 — and a record that would not read back is never kept", async () => {
  const at = (h) => NOW - h * HOUR;
  const f = (px, sz, side, time, start, tid) => ({ coin: "BTC", px: String(px), sz: String(sz), side, time, startPosition: String(start), dir: side === "B" ? "Open Long" : "Close Long", closedPnl: "0.0", hash: `0x${(tid * 7919).toString(16).padStart(64, "0")}`, oid: tid + 100, crossed: true, fee: "1.0", tid, feeToken: "USDC" });
  const tiny = { address: RECORDED_ADDRESS, fills: [f(96_000, 10, "B", at(6), 0, 1), f(96_100, 0.0001, "B", at(5), 10, 2), f(96_500, 10.0001, "A", at(4), 10.0001, 3)], funding: [], orders: [], priceAt: account.priceAt, now: NOW };
  const d = deps({ info: infoFor(tiny) });
  const [target] = targets(tiny);
  const { res, body } = await make(d, { address: RECORDED_ADDRESS, coin: "BTC", side: target.side, openedAt: target.openedAt, closedAt: target.closedAt, show: { address: false, usd: false } });
  assert.equal(res.status, 201);
  const record = await d.store.get(body.id);
  assert.equal(record.replay.marks.find((m) => m.kind === "add").part, 0);
  assert.equal((await pageRoute(d, body.id)).status, 200, "the page opens");
  // The venue answers more candles than asked: the engine's replay would not read back — 500, and nothing kept.
  const many = async (q) => (q.type === "candleSnapshot" ? Array.from({ length: 400 }, (_, i) => ({ t: q.req.startTime + i * 60_000, o: "96000", h: "96100", l: "95900", c: "96050" })) : info(q));
  const store = memoryReplayStore();
  let puts = 0;
  const watched = { ...store, put: async (...a) => ((puts += 1), store.put(...a)) };
  const broken = await make(deps({ info: many, store: watched }), askOf("BTC"));
  assert.equal(broken.res.status, 500);
  assert.equal(broken.body.error, "down");
  assert.equal(puts, 0);
});

test("an active account as Hyperliquid writes it — market orders through many makers in one ms, `tid`s a hash: every closed trade found, by the portfolio and by the server", async () => {
  const active = recordedActiveAccount({ now: NOW });
  const answer = replayInfo(active, { type: "userFillsByTime", user: RECORDED_ADDRESS, startTime: 0, endTime: NOW, aggregateByTime: false });
  const key = (t) => `${t.coin}:${t.side}:${t.openedAt}:${t.closedAt}`;
  const want = active.trades.map(key).sort();
  assert.equal(want.length, 39);
  // The case itself: many moments of one market with several fills, whose `tid`s run in no order of the chain.
  const moments = new Map();
  for (const fill of answer) moments.set(`${fill.coin}:${fill.time}`, [...(moments.get(`${fill.coin}:${fill.time}`) ?? []), fill]);
  const several = [...moments.values()].filter((m) => m.length > 1);
  const outOfTid = several.filter((m) => m.map((x) => x.tid).some((tid, i, all) => i > 0 && tid < all[i - 1]));
  assert.ok(answer.length > 1_000 && several.length > 100 && outOfTid.length > 100, `${answer.length} fills, ${several.length} moments of several, ${outOfTid.length} out of tid order`);
  // The portfolio's button: as the venue writes them, by `tid`, and shuffled within each moment — all 39 every time.
  const byTid = [...answer].sort((a, b) => a.time - b.time || a.tid - b.tid);
  const shuffled = [...moments.values()].flatMap((m) => [...m].reverse());
  for (const order of [answer, byTid, shuffled, [...answer].reverse()]) assert.deepEqual([...replayTargets(order, RECORDED_ADDRESS).values()].map(key).sort(), want);
  const fills = parseReplayFills(answer, RECORDED_ADDRESS);
  assert.equal(["BTC", "ETH", "SOL"].flatMap((coin) => replayTradesOf(fills, coin)).filter((t) => t.closedAt !== null).length, 39);
  // The portfolio's Trades tab offers each one — with the flag on, and nothing at all with it off.
  const rows = parseTrades(answer, true);
  assert.equal(rows.filter((r) => r.replay).length, 39);
  assert.equal(parseTrades(answer, false).filter((r) => r.replay).length, 0, "the flag off: the fills are not followed");
  // The server reads each one whole from the venue's answers.
  const read = infoFor(active);
  for (const t of active.trades) {
    const got = await readReplay(read, "mainnet", { address: RECORDED_ADDRESS, coin: t.coin, side: t.side, openedAt: t.openedAt, closedAt: t.closedAt }, { address: null, usd: false }, NOW, 600);
    assert.equal(got.ok, true, key(t));
  }
});

test("a trade older than the 2,000 orders Hyperliquid keeps: its stop «Not known», said on the page and the card — never a plain «None»", async () => {
  const old = { ...account, orders: Array.from({ length: 2_000 }, (_, i) => ({ order: { coin: "DOGE", side: "B", oid: 70_000 + i, timestamp: NOW - 60_000 + i, isTrigger: false, orderType: "Limit" }, status: "filled", statusTimestamp: NOW - 60_000 + i })) };
  const d = deps({ info: infoFor(old) });
  const { body } = await make(d, askOf("ETH"));
  const record = await d.store.get(body.id);
  assert.equal(record.replay.levelsKnown, false);
  assert.equal(record.replay.stop, null);
  assert.equal(record.replay.end, "close", "the stop's order is gone: the close cannot be called the stop's");
  const html = await (await pageRoute(d, body.id)).text();
  assert.ok(html.includes("<dd>Not known"), "the stop: not known");
  assert.ok(html.includes("Hyperliquid keeps an account’s last 2,000 orders. This trade is older, so its stop and take-profit are not known."));
  const uk = await (await pageRoute(d, body.id, "uk")).text();
  assert.ok(uk.includes("<dd>Невідомо"));
  // Known orders: none is «None».
  const fresh = deps();
  const known = (await fresh.store.get((await make(fresh, askOf("ETH"))).body.id)).replay;
  assert.equal(known.levelsKnown, true);
  assert.equal(known.end, "stop");
});

test("GET /replay/<id>: the page under its own policy — every inline style and script named by hash — never indexed, its card in the tags", async () => {
  const d = deps();
  const { body } = await make(d, askOf("BTC"));
  const res = await pageRoute(d, body.id);
  assert.equal(res.status, 200);
  const html = await res.text();
  const csp = res.headers.get("content-security-policy");
  assert.equal(csp, replayCsp());
  for (const [, style] of html.matchAll(/<style>([\s\S]*?)<\/style>/g)) assert.ok(csp.includes(`'sha256-${sha(style)}'`), "style by hash");
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.ok(scripts.length >= 2);
  for (const script of scripts) assert.ok(csp.includes(`'sha256-${sha(script)}'`), "script by hash");
  assert.ok(!/<script[^>]+src=/.test(html), "no script from anywhere");
  assert.ok(!/ style="/.test(html), "no inline style attribute");
  assert.equal(res.headers.get("x-robots-tag"), "noindex, nofollow");
  assert.match(html, /<meta name="robots" content="noindex, nofollow">/);
  assert.ok(html.includes(`<meta property="og:image" content="${SITE}${cardPathOf(body.id)}">`));
  assert.ok(html.includes('<meta name="twitter:card" content="summary_large_image">'));
  assert.ok(html.includes(`<meta property="og:url" content="${SITE}/replay/${body.id}">`));
  assert.ok(html.includes(`href="/trade?market=BTC&amp;ref=replay"`), "the way into the terminal carries the replay's ref");
  // The chart twice (wide and phone), every candle with its frame's words; the play button with its words.
  assert.equal((html.match(/data-chart /g) ?? []).length, 2);
  const record = await d.store.get(body.id);
  assert.equal((html.match(/data-k="/g) ?? []).length, record.replay.candles.length * 2);
  assert.match(html, /data-play aria-pressed="false" data-word-play="Play" data-word-pause="Pause" data-word-again="Replay"/);
  assert.match(html, /data-scrub aria-label="Move through the trade"/);
  assert.ok(html.includes("The wallet is not shown."));
  assert.ok(!html.toLowerCase().includes(RECORDED_ADDRESS.slice(2).toLowerCase()), "no wallet on the page");
  assert.ok(!html.includes("explorer/tx"), "no transaction to find it by");
  // One line of result: after fees and funding, how it ended, roughly how long.
  assert.match(html, /<p class="rp-sum">[+−][\d.,]+% after fees and funding · closed at its take-profit · held about \d+ h<\/p>/);
  assert.equal(res.headers.get("cache-control"), "public, max-age=60, s-maxage=60");
});

test("the page in each language: its words, its `lang`, its own link and way into the terminal", async () => {
  const d = deps();
  const { body } = await make(d, askOf("ETH"));
  const res = await pageRoute(d, body.id, "uk");
  const html = await res.text();
  assert.match(html, /<html lang="uk">/);
  assert.ok(html.includes("Повтор угоди"));
  assert.ok(html.includes("після комісій і фандингу"));
  assert.ok(html.includes(`<meta property="og:url" content="${SITE}/uk/replay/${body.id}">`));
  assert.ok(html.includes(`href="/uk/trade?market=ETH&amp;ref=replay"`));
  for (const locale of ["es", "tr", "ru", "zh", "ko", "pt", "vi", "ja", "id", "fr"]) {
    const page = await (await pageRoute(d, body.id, locale)).text();
    assert.ok(page.includes(`/${locale}/replay/${body.id}`), locale);
    assert.ok(!page.includes("after fees and funding"), `${locale}: no English left`);
  }
  // The language door moves a replay's address for someone who chose a language.
  assert.ok(new RegExp(LOCALIZED_PATTERN).test(`/replay/${body.id}`));
  assert.ok(!new RegExp(LOCALIZED_PATTERN).test("/replay/short"));
});

test("a replay not there — never made, a wrong id, the flag off, the store silent — is the short page, never kept", async () => {
  const d = deps();
  for (const [dd, id] of [[d, "AAAAAAAAAAAAAAAA"], [d, "../../etc"], [deps({ on: false }), "AAAAAAAAAAAAAAAA"]]) {
    const res = await pageRoute(dd, id);
    assert.equal(res.status, 404);
    assert.equal(res.headers.get("cache-control"), "no-store");
    assert.ok((await res.text()).includes("This replay is not here"));
  }
  const broken = { ...memoryReplayStore(), get: async () => { throw new Error("down"); } };
  const res = await pageRoute(deps({ store: broken }), "AAAAAAAAAAAAAAAA");
  assert.equal(res.status, 503);
  assert.equal(await recordOf(deps({ on: false }), "AAAAAAAAAAAAAAAA"), null);
  assert.ok(lostReplayPage("ja").includes('<html lang="ja">'));
});

test("DELETE /api/replay/<id>: only with the key of the browser that made it; then the page is gone", async () => {
  const d = deps();
  const { body } = await make(d, askOf("BTC"));
  const del = (key, headers = {}) => dropRoute(d, new Request(`${SITE}/api/replay/${body.id}`, { method: "DELETE", headers: { "sec-fetch-site": "same-origin", "x-replay-key": key, ...headers } }), body.id);
  assert.equal((await del("A".repeat(43))).status, 403);
  assert.equal((await del(body.key, { "sec-fetch-site": "cross-site" })).status, 403);
  assert.equal((await del("short")).status, 400);
  assert.equal((await pageRoute(d, body.id)).status, 200);
  assert.equal((await del(body.key)).status, 200);
  assert.equal((await pageRoute(d, body.id)).status, 404);
  assert.equal((await del(body.key)).status, 200, "gone stays gone");
});

test("the store: a record is checked as it is read back; one id is never written twice; memory never on production", async () => {
  const d = deps();
  const { body } = await make(d, askOf("BTC"));
  const record = await d.store.get(body.id);
  assert.deepEqual(parseReplayRecord(JSON.stringify(record)), record);
  assert.equal(parseReplayRecord({ ...record, keyHash: "x" }), null);
  assert.equal(parseReplayRecord({ ...record, replay: { ...record.replay, coin: "<b>" } }), null);
  assert.equal(parseReplayRecord("not json"), null);
  await assert.rejects(d.store.put(body.id, record));
  assert.equal(replayStoreOf({ RXN_REPLAY_STORE: "memory", VERCEL_ENV: "production" }), null);
  assert.ok(replayStoreOf({ RXN_REPLAY_STORE: "memory" }));
  assert.equal(replayStoreOf({ RXN_REPLAY_STORE: "off", KV_REST_API_URL: "https://x", KV_REST_API_TOKEN: "t" }), null);
  assert.equal(replayStoreOf({}), null);
});

test("the store's `full` looks at what `hit` counts — the same key, the same edge of the window — and counts nothing", async () => {
  // Redis as the hit script uses it: a sorted set a key, each hit a member scored by its moment.
  const sets = new Map();
  const calls = [];
  const call = async (command) => {
    calls.push(command[0]);
    const [name, ...args] = command;
    if (name === "EVAL") {
      const [, , key, now, windowMs, limit, cost, id] = args;
      const kept = (sets.get(key) ?? []).filter((m) => m.score > now - windowMs);
      if (kept.length + cost > limit) return (sets.set(key, kept), 0);
      return (sets.set(key, [...kept, { score: now, member: `${cost}:${id}` }]), 1);
    }
    if (name === "ZCOUNT") {
      const [key, min, max] = args;
      assert.ok(min.startsWith("(") && max === "+inf");
      return (sets.get(key) ?? []).filter((m) => m.score > Number(min.slice(1))).length;
    }
    throw new Error(`no ${name}`);
  };
  const W = 1_000;
  for (const store of [redisReplayStore(call, "rxn:replay:test:"), memoryReplayStore()]) {
    assert.equal(await store.hit("make:day:all", 2, W, NOW), true);
    assert.equal(await store.full("make:day:all", 2, W, NOW), false);
    assert.equal(await store.full("make:day:all", 2, W, NOW), false, "looking counts nothing");
    assert.equal(await store.hit("make:day:all", 2, W, NOW + 10), true);
    assert.equal(await store.full("make:day:all", 2, W, NOW + 10), true);
    assert.equal(await store.hit("make:day:all", 2, W, NOW + 10), false, "full: the next hit is refused too");
    // A window later, the first hit is out of it for both.
    assert.equal(await store.full("make:day:all", 2, W, NOW + W), false);
    assert.equal(await store.hit("make:day:all", 2, W, NOW + W), true);
    assert.equal(await store.full("other", 1, W, NOW), false);
  }
  assert.ok(calls.includes("ZCOUNT"));
});

test("words: the title within X's 70, the alt, the post, how long it was held — roughly unless the wallet is shown", async () => {
  const d = deps();
  const { body } = await make(d, askOf("BTC", { address: false, usd: true }));
  const view = (await d.store.get(body.id)).replay;
  const lang = langOf("en");
  assert.ok(titleOf(view, lang).length <= 70);
  assert.match(titleOf(view, lang), /^BTC long [+-][\d.]+% · Trade replay · RXN$/);
  assert.match(altOf(view, lang), /^RXN trade replay: BTC long, [+-]\$[\d,.]+ \([+-][\d.]+%\) after fees and funding, closed at its take-profit\.$/);
  assert.match(postOf(view, lang), /^Replay of my \$BTC long: [+-]\$[\d,.]+ \([+-][\d.]+%\) after fees and funding\.$/);
  assert.equal(heldWords(40 * 60_000, true, lang), "40 min");
  assert.equal(heldWords(3 * HOUR + 5 * 60_000, true, lang), "3 h 05 min");
  assert.equal(heldWords(50 * HOUR, true, lang), "2 d 2 h");
  assert.equal(heldWords(40 * 60_000, false, lang), "under an hour");
  assert.equal(heldWords(3 * HOUR + 5 * 60_000, false, lang), "about 3 h");
  assert.equal(heldWords(50 * HOUR, false, lang), "about 2 d");
  // Fees and funding are small: finer than a result, and never «0.00%» for a payment made.
  assert.equal(finePctWord(-0.1123), "−0.11%");
  assert.equal(finePctWord(-0.0874), "−0.087%");
  assert.equal(finePctWord(0.0042), "+0.0042%");
  assert.equal(finePctWord(0.00001), "0%");
  assert.equal(replayLinkOf("AAAAAAAAAAAAAAAA", "https://rxn.gg/", "ko"), "https://rxn.gg/ko/replay/AAAAAAAAAAAAAAAA");
  assert.equal(tradeHrefOf("xyz:NVDA"), "/trade?market=xyz:NVDA&ref=replay");
});

test("the replay's ref is a card's mark (the partner programme counts it as one), and the page's script and style stay one text", () => {
  assert.ok(SHARE_REFS.includes("replay"));
  assert.equal(isRef("replay"), true);
  assert.ok(!REPLAY_SCRIPT.includes("${"), "no value written into the script");
  assert.ok(REPLAY_CSS.includes(".rp-svg"));
});

test("the chart: candles in the box, the tags never on one another, a head's place on each candle", async () => {
  const d = deps();
  const { body } = await make(d, askOf("BTC"));
  const view = (await d.store.get(body.id)).replay;
  for (const box of [WIDE, NARROW]) {
    const m = chartOf(view, box);
    assert.equal(m.candles.length, view.candles.length);
    assert.equal(m.xs.length, view.candles.length);
    for (const c of m.candles) {
      assert.ok(c.x > box.left && c.x < box.right);
      assert.ok(c.wickTop >= box.top - 0.01 && c.wickBottom <= box.bottom + 0.01);
    }
    const ys = m.tags.map((t) => t.y).sort((a, b) => a - b);
    for (let i = 1; i < ys.length; i += 1) assert.ok(ys[i] - ys[i - 1] >= 17.9, `${box.width}: tags apart`);
    assert.deepEqual(m.tags.map((t) => t.kind).sort(), ["entry", "exit", "stop", "take-profit"]);
    for (const tick of m.ticks) for (const tag of m.tags) assert.ok(Math.abs(tick.y - tag.y) >= 16, `${box.width}: a price tick clear of the tags`);
    assert.ok(m.band.w > 0);
  }
});
