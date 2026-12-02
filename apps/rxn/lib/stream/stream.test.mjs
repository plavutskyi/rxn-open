import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { keccak256, stringToHex } from "viem";
import { privateKeyToAccount } from "viem/accounts";

import { returnOfPnl, returnOnMargin, shortWallet, streamFrame } from "../../engine/stream.ts";
import { WeightSpentError } from "../reads/hl.ts";
import { openPnl, pnlPercent } from "../pnl.ts";
import { memoryPartnerStore } from "../partners/store.ts";
import { FRAME_EVERY_MS, isStreamId, maskedLink, streamLinkOf } from "./link.ts";
import { CALM_MS, FAST_MS, FILLS_IDLE_MS, FILLS_KEPT, ORDERS_MS, PACES, paceFor, regularWeight, SLOW_MS, STALE_MS, StreamReads } from "./live.ts";
import { makeError, mineOf } from "./mine.ts";
import { qrPathOf, streamRefOf } from "./ref.ts";
import { changeRoute, dropRoute, FRAME_CACHE, frameRoute, makeRoute, overlayOf, parseAsk, READ_LIMITS, statusRoute, STATUS_CACHE, weightPrefixOf } from "./serve.ts";
import { v1PrefixOf } from "../v1/server.ts";
import { signedAtOf, streamMessageOf } from "./sign.ts";
import { memoryStreamStore, parseStreamRecord } from "./store.ts";
import { memoryPart, PART_SCRIPT, redisPart, shareOf, STREAM_LIMITS, streamWeightOf } from "./weight.ts";
import { sharedWeight } from "../v1/budget.ts";
import { V1_LIMITS } from "../v1/limits.ts";
import { memoryWindow, redisWindow } from "../v1/window.ts";
import { HAS_REDIS, realRedis } from "../agents/test-redis.mjs";

const SITE = "https://rxn.gg";
const NOW = Date.parse("2026-11-13T12:00:00.000Z");
/** Made-up wallets: the account's own, and someone else's. */
const OWNER = privateKeyToAccount(keccak256(stringToHex("rxn-164 · the streamer's made-up wallet")));
const STRANGER = privateKeyToAccount(keccak256(stringToHex("rxn-164 · someone else's made-up wallet")));
const ACCOUNT = OWNER.address.toLowerCase();

const deps = (over = {}) => ({ on: true, store: memoryStreamStore(), partners: null, frames: null, callers: null, site: SITE, now: NOW, onVercel: false, salt: "test", ...over });
/** An open overlay's asks: its link's status and its frame, from `ip` when the deps say they are on Vercel. */
const get = (id, ip = "198.51.100.7") => new Request(`${SITE}/api/stream/${id}`, { headers: { "x-real-ip": ip } });
const frameAsk = (id, ip = "198.51.100.7", shape = null) => new Request(`${SITE}/api/stream/${id}/frame${shape ? `?shape=${shape}` : ""}`, { headers: { "x-real-ip": ip } });
const post = (body, headers = {}) => new Request(`${SITE}/api/stream`, { method: "POST", headers: { "content-type": "application/json", "sec-fetch-site": "same-origin", ...headers }, body: JSON.stringify(body) });
const keyed = (method, id, key, body, headers = {}) => new Request(`${SITE}/api/stream/${id}`, { method, headers: { "sec-fetch-site": "same-origin", "x-stream-key": key, ...(body ? { "content-type": "application/json" } : {}), ...headers }, ...(body ? { body: JSON.stringify(body) } : {}) });

/** The ask the terminal's window sends: the account, the switch, the language, signed by `by` at `at`. */
async function signedAsk({ by = OWNER, address = ACCOUNT, hidden = true, locale = "en", at = NOW } = {}) {
  const signedAt = signedAtOf(at);
  const signature = await by.signMessage({ message: streamMessageOf({ host: "rxn.gg", address, hidden, signedAt }) });
  return { address, hidden, locale, signedAt, signature };
}

async function made(d, ask) {
  const res = await makeRoute(d, post(ask ?? (await signedAsk())));
  assert.equal(res.status, 201);
  return res.json();
}

test("without the flag every answer is a 404 — the link, its status, its change, its drop and the overlay's page", async () => {
  const on = deps();
  const body = await made(on);
  const off = { ...on, on: false };
  assert.equal((await makeRoute(off, post(await signedAsk({ at: NOW + 1 })))).status, 404);
  assert.equal((await statusRoute(off, get(body.id), body.id)).status, 404);
  assert.equal((await changeRoute(off, keyed("PATCH", body.id, body.key, { hidden: false }), body.id)).status, 404);
  assert.equal((await dropRoute(off, keyed("DELETE", body.id, body.key), body.id)).status, 404);
  assert.equal(await overlayOf(off, body.id), null, "the page is the 404");
  // The page itself: the 404 whenever there is no overlay, and the API's routes only call the answers above.
  const page = readFileSync(new URL("../../app/stream/[id]/page.tsx", import.meta.url), "utf8");
  assert.match(page, /if \(!overlay\) notFound\(\);/);
  assert.match(readFileSync(new URL("../../app/api/stream/[id]/route.ts", import.meta.url), "utf8"), /statusRoute\(depsOf\(request\), request, id\)/);
  assert.match(readFileSync(new URL("../../app/api/stream/[id]/frame/route.ts", import.meta.url), "utf8"), /frameRoute\(depsOf\(request\), request, id\)/);
});

test("hidden by default — the window's switch starts on, the overlay's page reads it, and neither the status nor the page names the account", async () => {
  const window = readFileSync(new URL("../../components/trading/StreamButton.tsx", import.meta.url), "utf8");
  assert.match(window, /const \[hidden, setHidden\] = useState\(true\);/, "the switch starts on");
  const d = deps();
  const body = await made(d);
  assert.equal(body.hidden, true);
  assert.ok(isStreamId(body.id));
  assert.equal(body.link, streamLinkOf(body.id, SITE));
  assert.equal(body.link.toLowerCase().includes(ACCOUNT.slice(2)), false, "the account is nowhere in the link");
  const status = await statusRoute(d, get(body.id), body.id);
  assert.equal(status.status, 200);
  assert.equal(status.headers.get("cache-control"), STATUS_CACHE);
  assert.match(STATUS_CACHE, /no-store/, "the switch reaches the overlay at once: no cache keeps the status");
  assert.match(STATUS_CACHE, /private/);
  const text = await status.text();
  assert.equal(text.toLowerCase().includes(ACCOUNT.slice(2)), false, "the overlay's status says nothing of the account");
  assert.deepEqual(JSON.parse(text), { hidden: true, locale: "en", ref: null });
  const overlay = await overlayOf(d, body.id);
  assert.deepEqual(overlay, { hidden: true, locale: "en", ref: null }, "the page is never told which account it shows");
  // An ask without the switch is no ask: the window always says it.
  assert.equal(parseAsk({ address: ACCOUNT, locale: "en", signedAt: signedAtOf(NOW) }), null);
});

test("a link turned off is a 404 — its page; its status says gone, its key changes nothing; and a new link takes the place of the last", async () => {
  const d = deps();
  const first = await made(d);
  assert.equal((await dropRoute(d, keyed("DELETE", first.id, "x".repeat(43)), first.id)).status, 403, "another key turns nothing off");
  const off = await dropRoute(d, keyed("DELETE", first.id, first.key), first.id);
  assert.equal(off.status, 200);
  const gone = await statusRoute(d, get(first.id), first.id);
  assert.deepEqual([gone.status, await gone.json()], [200, { gone: true }], "the open overlay is told it is gone, and goes blank");
  assert.equal(await overlayOf(d, first.id), null, "the page is the 404");
  assert.equal((await changeRoute(d, keyed("PATCH", first.id, first.key, { hidden: false }), first.id)).status, 404, "a link turned off stays off");
  assert.equal((await dropRoute(d, keyed("DELETE", first.id, first.key), first.id)).status, 200, "turned off twice is still off");
  // One link an account: made again — elsewhere, without this browser's key — the last one goes.
  const second = await made(d, await signedAsk({ at: NOW + 1 }));
  const third = await made(d, await signedAsk({ at: NOW + 2, hidden: false }));
  assert.deepEqual(await (await statusRoute(d, get(second.id), second.id)).json(), { gone: true }, "the new link took its place");
  assert.equal(await overlayOf(d, second.id), null);
  assert.equal((await statusRoute(d, get(third.id), third.id)).status, 200);
  assert.equal((await overlayOf(d, third.id)).hidden, false);
  assert.deepEqual(await (await statusRoute(d, get("not-an-id"), "not-an-id")).json(), { gone: true });
});

test("the switch changes in place by the key — the overlay follows; a wrong key, another site or a bad body changes nothing", async () => {
  const d = deps();
  const body = await made(d);
  assert.equal((await changeRoute(d, keyed("PATCH", body.id, "y".repeat(43), { hidden: false }), body.id)).status, 403);
  assert.equal((await changeRoute(d, keyed("PATCH", body.id, body.key, { hidden: false }, { "sec-fetch-site": "cross-site" }), body.id)).status, 403);
  assert.equal((await changeRoute(d, keyed("PATCH", body.id, body.key, { hidden: "no" }), body.id)).status, 400);
  assert.equal((await overlayOf(d, body.id)).hidden, true);
  const res = await changeRoute(d, keyed("PATCH", body.id, body.key, { hidden: false, locale: "uk" }), body.id);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { hidden: false, locale: "uk", ref: null });
  assert.deepEqual(await overlayOf(d, body.id), { hidden: false, locale: "uk", ref: null });
});

test("only the account's own wallet makes its overlay — unsigned, another wallet's, stale or used once, another site's page", async () => {
  const d = deps();
  const ask = await signedAsk();
  assert.equal((await makeRoute(d, post({ ...ask, signature: undefined }))).status, 401);
  assert.equal((await makeRoute(d, post(await signedAsk({ by: STRANGER })))).status, 403, "someone else's wallet signs nothing of this account");
  assert.equal((await makeRoute(d, post({ ...ask, hidden: false }))).status, 403, "a switch turned off after the wallet signed is words it never signed");
  assert.equal((await makeRoute(d, post(await signedAsk({ at: NOW - 11 * 60_000 })))).status, 401, "stale");
  assert.equal((await makeRoute(d, post(ask, { "sec-fetch-site": "cross-site" }))).status, 403, "another site's page");
  assert.equal((await makeRoute(d, post(ask))).status, 201);
  assert.equal((await makeRoute(d, post(ask))).status, 409, "one signature, one link");
  assert.equal((await makeRoute({ ...d, store: null }, post(await signedAsk({ at: NOW + 1 })))).status, 503, "no store, no link");
  assert.equal(makeError(429, null), "busy");
  assert.equal(makeError(403, { error: "signature" }), "signature");
});

test("the partner's link in the frame — a QR of rxn.gg/r/<code> and its short line; none for no partner or a code taken back", async () => {
  const partners = memoryPartnerStore();
  await partners.claim({ code: "nightdesk", address: ACCOUNT, at: NOW });
  const d = deps({ partners });
  const body = await made(d);
  const status = await (await statusRoute(d, get(body.id), body.id)).json();
  assert.equal(status.ref.code, "nightdesk");
  assert.equal(status.ref.link, "https://rxn.gg/r/nightdesk");
  assert.equal(status.ref.short, "rxn.gg/r/nightdesk");
  assert.deepEqual(status.ref.qr, qrPathOf("https://rxn.gg/r/nightdesk"));
  assert.ok(status.ref.qr.size >= 21 && status.ref.qr.d.startsWith("M"));
  assert.equal(streamRefOf(null, SITE), null);
  assert.equal(streamRefOf({ code: "0x4480aaaaaaaaaaaaaaaa" }, SITE), null, "a word that is no code is never drawn");
  // A store of the programme that does not answer: no code in the frame, and the overlay still stands.
  const down = deps({ partners: { byAddress: async () => { throw new Error("down"); } } });
  const other = await made(down);
  assert.deepEqual(await (await statusRoute(down, get(other.id), other.id)).json(), { hidden: true, locale: "en", ref: null });
});

test("the records and this browser's list read back only as they were written", () => {
  assert.equal(parseStreamRecord({ v: 1, address: ACCOUNT, hidden: true, locale: "xx", keyHash: "0".repeat(64), day: "2026-11-13" }), null);
  assert.ok(parseStreamRecord(JSON.stringify({ v: 1, address: ACCOUNT, hidden: false, locale: "uk", keyHash: "a".repeat(64), day: "2026-11-13" })));
  const one = { address: ACCOUNT, id: "AbCdEfGhIjKlMnOp", key: "k".repeat(43), link: "https://rxn.gg/stream/AbCdEfGhIjKlMnOp", at: 1 };
  const newer = { ...one, id: "QrStUvWxYzAbCdEf", link: "https://rxn.gg/stream/QrStUvWxYzAbCdEf", at: 2 };
  assert.deepEqual(mineOf(JSON.stringify([one, newer, { ...one, link: "https://evil.example/x" }, null])), [newer], "one link an account, the newest");
  assert.deepEqual(mineOf("{"), []);
});

test("a position's percent is the terminal's own — the engine's return on margin equals lib/pnl's percent", () => {
  for (const [size, entry, mark, leverage] of [[0.5, 100_000, 101_234.5, 10], [-3, 2_500, 2_430, 5], [12, 1.234, 1.199, null], [-0.01, 60_000, 61_000, 40]]) {
    const theirs = pnlPercent(size, entry, openPnl(size, entry, mark), leverage);
    assert.ok(Math.abs(returnOnMargin(size, entry, mark, leverage) - theirs) < 1e-9, `${size} ${entry} ${mark} ${leverage}`);
    assert.ok(Math.abs(returnOfPnl(size, entry, openPnl(size, entry, mark), leverage) - theirs) < 1e-9);
  }
});

/* ----------------------------------------------- the server's reads -- */

const fill = (o) => ({ coin: o.coin ?? "BTC", px: String(o.px), sz: String(o.sz), side: o.side, time: o.time, startPosition: String(o.start), dir: o.dir, closedPnl: String(o.pnl ?? 0), hash: `0x${"2".repeat(64)}`, oid: o.oid, crossed: true, fee: "0.1", builderFee: "0", tid: o.tid, feeToken: "USDC" });
const account = (positions) => ({
  marginSummary: { accountValue: "10000" },
  crossMarginSummary: { accountValue: "10000" },
  withdrawable: "9000",
  assetPositions: positions.map((p) => ({ position: { coin: p.coin, szi: String(p.szi), entryPx: String(p.entry), positionValue: String(Math.abs(p.szi) * p.entry), unrealizedPnl: "0", returnOnEquity: "0", liquidationPx: null, marginUsed: "100", leverage: { type: "cross", value: p.lev }, cumFunding: { sinceOpen: "0" } } })),
});
const BOOK = { coin: "BTC", time: NOW, levels: [[{ px: "99990", sz: "1", n: 1 }, { px: "99000", sz: "2", n: 1 }], [{ px: "100010", sz: "1", n: 1 }, { px: "100500", sz: "3", n: 1 }]] };

/** Hyperliquid as the server reads it: one made-up account, what it holds and did, and every read asked of it. */
function venue() {
  const v = {
    reads: [],
    positions: [{ coin: "BTC", szi: 0.2, entry: 99_400, lev: 10 }],
    fills: [fill({ px: 100_000, sz: 0.2, side: "B", start: 0, dir: "Open Long", time: NOW - 60_000 - 7_431, oid: 1, tid: 10 })],
    orders: [{ coin: "BTC", side: "B", limitPx: "99000", sz: "0.1", oid: 11, timestamp: NOW }],
    down: false,
    users: new Set([ACCOUNT]),
    async info(body) {
      v.reads.push(body);
      if (v.down) throw new Error("Hyperliquid did not answer");
      const mine = v.users.has(body.user);
      if (body.type === "clearinghouseState") return account(mine && !body.dex ? v.positions : []);
      if (body.type === "userFills" || body.type === "userFillsByTime") return mine ? v.fills.filter((f) => f.time >= (body.startTime ?? 0)) : [];
      if (body.type === "frontendOpenOrders") return mine && !body.dex ? v.orders : [];
      if (body.type === "l2Book") return { ...BOOK, coin: body.coin };
      if (body.type === "allMids") return { BTC: "100000", ETH: "3000" };
      return null;
    },
    count: (type) => v.reads.filter((r) => r.type === type).length,
  };
  return v;
}

/** A clock the test turns by hand, and the server's reads on it. */
function server(v, over = {}) {
  const clock = { now: NOW };
  const reads = new StreamReads({ info: v.info, weight: null, allDexes: false, now: () => clock.now, ...over });
  return { clock, reads };
}

test("the server reads the account and counts the frame — the page, the status and the frame never name it", async () => {
  const v = venue();
  const { reads } = server(v);
  const d = deps({ frames: reads });
  const body = await made(d);
  const page = await overlayOf(d, body.id);
  assert.deepEqual(page, { hidden: true, locale: "en", ref: null }, "the page is told the switch, the language and the partner link — never the account");
  assert.equal("address" in page, false);

  const res = await frameRoute(d, frameAsk(body.id), body.id);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("cache-control"), FRAME_CACHE, "hidden: two seconds at the edge, one read for every viewer");
  const text = await res.text();
  for (const secret of [ACCOUNT.slice(2), ACCOUNT.slice(2, 12), ACCOUNT.slice(-8), shortWallet(ACCOUNT), "99400", ":1:", String(NOW - 60_000 - 7_431)]) assert.equal(text.toLowerCase().includes(secret), false, `«${secret}» is not in the frame`);
  const view = JSON.parse(text);
  for (const key of ["size", "value", "pnl", "entry", "leverage"]) assert.equal(view.frame.positions[0][key], null, key);
  assert.equal(view.state, "live");
  assert.deepEqual(view.frame.positions.map((p) => [p.coin, p.side]), [["BTC", "long"]]);
  assert.deepEqual(view.frame.trades.map((t) => [t.kind, t.time % 60_000]), [["open", 0]], "a trade's moment to the minute");
  assert.deepEqual(view.frame.ladder.rows.find((r) => r.mine)?.mine, { side: "buy", count: 1, size: null }, "the order on its row, no coins");
  assert.equal(view.frame.ladder.entry, null, "no entry on the ladder");
  assert.ok(v.reads.some((r) => r.type === "clearinghouseState" && r.user === ACCOUNT), "the server is the one that reads the account");

  // The switch off: the frame adds what it hides, kept by no cache — and still not the whole address.
  await changeRoute(d, keyed("PATCH", body.id, body.key, { hidden: false }), body.id);
  const shown = await frameRoute(d, frameAsk(body.id), body.id);
  assert.match(shown.headers.get("cache-control"), /no-store/);
  assert.match(shown.headers.get("cache-control"), /private/);
  const shownText = await shown.text();
  assert.equal(shownText.toLowerCase().includes(ACCOUNT.slice(2)), false, "never the whole address");
  const open = JSON.parse(shownText).frame;
  assert.equal(open.address, shortWallet(ACCOUNT));
  assert.equal(open.positions[0].size, 0.2);
  assert.equal(open.trades[0].time, NOW - 60_000 - 7_431, "with the switch off, the exact moment");
  // On again: the very next frame hides it — a frame with the switch off was never kept by a cache.
  await changeRoute(d, keyed("PATCH", body.id, body.key, { hidden: true }), body.id);
  assert.equal(JSON.parse(await (await frameRoute(d, frameAsk(body.id), body.id)).text()).frame.positions[0].size, null);

  // Turned off: the frame says gone and the overlay goes blank; without the flag, the 404 of every answer.
  await dropRoute(d, keyed("DELETE", body.id, body.key), body.id);
  assert.deepEqual(await (await frameRoute(d, frameAsk(body.id), body.id)).json(), { gone: true });
  assert.equal((await frameRoute({ ...d, on: false }, frameAsk(body.id), body.id)).status, 404);
  assert.deepEqual(await (await frameRoute(d, frameAsk("not-an-id"), "not-an-id")).json(), { gone: true });
});

test("the overlay's page has no account to give — no address in its props, no socket, nothing asked of Hyperliquid", () => {
  const page = readFileSync(new URL("../../app/stream/[id]/page.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(page, /address/, "the page's props name no account");
  const overlay = readFileSync(new URL("../../components/stream/Overlay.tsx", import.meta.url), "utf8");
  assert.match(overlay, /^'use client';/);
  assert.doesNotMatch(overlay, /WebSocket|lib\/stream\/live|lib\/network|engine\/feed|api\.hyperliquid/, "no socket, no reads of its own");
  assert.doesNotMatch(overlay, /function Overlay\(\{[^}]*address/, "no account among its props");
  assert.match(overlay, /\/api\/stream\/\$\{id\}\/frame/, "it asks the server for the frame");
  // The server's reads are the server's: no page of the site imports them.
  const live = readFileSync(new URL("./live.ts", import.meta.url), "utf8");
  assert.doesNotMatch(live, /WebSocket|window\.|document\./);
  assert.equal(FRAME_EVERY_MS <= 2_000, true);
});

test("the server's full pace — positions and the book every 3 s, orders every 30 s, fills when a position changed and once a minute; within a link's share", async () => {
  const v = venue();
  const clock = { now: NOW };
  const fillsAt = [];
  const reads = new StreamReads({ info: (body) => (body.type.startsWith("userFills") && fillsAt.push((clock.now - NOW) / 1_000), v.info(body)), weight: null, allDexes: false, now: () => clock.now });
  // An overlay asks every second for two minutes; the position grows at 75 s.
  for (let s = 0; s < 120; s += 1) {
    clock.now = NOW + s * 1_000;
    if (s === 75) {
      v.positions = [{ coin: "BTC", szi: 0.3, entry: 100_000, lev: 10 }];
      v.fills = [fill({ px: 100_100, sz: 0.1, side: "B", start: 0.2, dir: "Open Long", time: clock.now - 500, oid: 2, tid: 20 }), ...v.fills];
    }
    const view = await reads.view("AbCdEfGhIjKlMnOp", ACCOUNT, true, "wide");
    assert.equal(view.state, "live");
    assert.ok(reads.spentBy("AbCdEfGhIjKlMnOp") <= shareOf(1), `${s} s: within the link's share`);
  }
  assert.equal(v.count("clearinghouseState"), 40, "every 3 s");
  assert.equal(v.count("l2Book"), 40, "every 3 s");
  assert.equal(v.count("frontendOpenOrders"), 4, "every 30 s — not the 12 of every 10 s");
  assert.equal(v.count("allMids"), 0, "no prices: the ladder's market has its book");
  // Fills: the first read; the minute after, nothing having changed; and the change at 75 s — read in the very ask that found it.
  assert.deepEqual(fillsAt, [0, 60, 75]);
  assert.deepEqual(v.reads.filter((r) => r.type.startsWith("userFills")).map((r) => r.type), ["userFills", "userFillsByTime", "userFillsByTime"], "then on from the newest kept");
  const last = await reads.view("AbCdEfGhIjKlMnOp", ACCOUNT, true, "wide");
  assert.deepEqual(last.frame.trades.map((t) => t.kind), ["open", "open"], "the trade made at 75 s is in, once");
  assert.equal(FAST_MS, 3_000);
  assert.equal(SLOW_MS, 10_000);
  assert.equal(ORDERS_MS, 30_000);
  // A new trade usually within ten seconds, at the latest within the minute — as rxn.gg/docs says it.
  assert.equal(FILLS_IDLE_MS, 60_000);
});

test("no gaps — a trade made between two reads comes in once, and asks that come together share one set of reads", async () => {
  const v = venue();
  const { clock, reads } = server(v);
  await reads.view("AbCdEfGhIjKlMnOp", ACCOUNT, true, "wide");
  // A close made while no one asked; the next asks read it, and the reads after it repeat it.
  v.positions = [];
  v.fills = [fill({ px: 100_500, sz: 0.2, side: "A", start: 0.2, dir: "Close Long", pnl: 100, time: NOW + 4_000, oid: 2, tid: 20 }), ...v.fills];
  for (const s of [5, 12, 25, 40]) {
    clock.now = NOW + s * 1_000;
    await reads.view("AbCdEfGhIjKlMnOp", ACCOUNT, true, "wide");
  }
  const view = await reads.view("AbCdEfGhIjKlMnOp", ACCOUNT, false, "wide");
  assert.deepEqual(view.frame.trades.map((t) => (t.pct === null ? [t.kind, t.side] : [t.kind, t.side, Number(t.pct.toFixed(6))])), [["close", "long", 5], ["open", "long"]], "the close once, +0.5 % at the 10× it was seen at; the open once");
  assert.equal(view.frame.positions.length, 0);
  const since = v.reads.filter((r) => r.type === "userFillsByTime").map((r) => r.startTime);
  assert.ok(since.length >= 1 && since.every((t) => t >= NOW - 60_000 - 7_431), "the fills read on from the newest kept");

  // Two asks at once: one set of reads.
  clock.now = NOW + 60_000;
  const before = v.count("clearinghouseState");
  await Promise.all([reads.view("AbCdEfGhIjKlMnOp", ACCOUNT, true, "wide"), reads.view("AbCdEfGhIjKlMnOp", ACCOUNT, true, "tall")]);
  assert.equal(v.count("clearinghouseState"), before + 1);
  assert.equal(FILLS_KEPT >= 100, true);
});

test("a take refused — nothing read, no error: the last frame stands, said busy, and nothing is asked again before the window says it fits", async () => {
  const v = venue();
  let refuse = false;
  const asked = [];
  const weight = { async take(link, cost, after = false) { asked.push({ cost, after }); return refuse && !after ? { ok: false, waitMs: 5_000, live: 1, limit: 300 } : { ok: true, waitMs: 0, live: 1, limit: 300 }; } };
  const { clock, reads } = server(v, { weight });
  const first = await reads.view("AbCdEfGhIjKlMnOp", ACCOUNT, true, "wide");
  assert.equal(first.state, "live");
  assert.ok(asked.length > 0 && asked.every((a) => a.cost > 0), "the reads were taken from the overlays' part");
  assert.equal(v.reads.length, 4, "positions and fills, then the book and the orders of the market they made known");
  refuse = true;
  const count = v.reads.length;
  const takes = asked.length;
  clock.now = NOW + STALE_MS + 1;
  const busy = await reads.view("AbCdEfGhIjKlMnOp", ACCOUNT, true, "wide");
  assert.equal(v.reads.length, count, "refused: nothing read");
  assert.equal(busy.state, "busy", "RXN's own pace, said calmly — not «reconnecting»");
  assert.deepEqual(busy.frame.positions.map((p) => p.coin), ["BTC"], "the last frame stands");
  // Asked every second while the window said five: no take, no read until then.
  for (let s = 1; s < 5; s += 1) {
    clock.now = NOW + STALE_MS + 1 + s * 1_000;
    assert.equal((await reads.view("AbCdEfGhIjKlMnOp", ACCOUNT, true, "wide")).state, "busy");
  }
  assert.equal(asked.length, takes + 1, "one refused take, then nothing asked of the part before it fits");
  assert.equal(reads.paceOf("AbCdEfGhIjKlMnOp"), PACES[1], "one step slower");
  // Taken again: still busy for a calm minute, then live — one change, never a flicker.
  refuse = false;
  const seen = [];
  for (let s = 5; s <= 150; s += 2) {
    clock.now = NOW + STALE_MS + 1 + s * 1_000;
    seen.push((await reads.view("AbCdEfGhIjKlMnOp", ACCOUNT, true, "wide")).state);
  }
  const changes = seen.filter((state, i) => i > 0 && state !== seen[i - 1]).length;
  assert.deepEqual([seen[0], seen.at(-1), changes], ["busy", "live", 1], "busy, then live once — and only once");
  assert.ok(seen.indexOf("live") * 2 + 5 >= CALM_MS / 1_000, "not live before a calm minute");
});

test("refused within a calm minute the frame says busy, never stale — though its positions are older than its pace keeps", async () => {
  const v = venue();
  let refuse = false;
  const weight = { async take(_link, _cost, after = false) { return refuse && !after ? { ok: false, waitMs: 50_000, live: 1, limit: 300 } : { ok: true, waitMs: 0, live: 1, limit: 300 }; } };
  const { clock, reads } = server(v, { weight });
  const ID = "AbCdEfGhIjKlMnOp";
  const at = (ms) => ((clock.now = NOW + ms), reads.view(ID, ACCOUNT, true, "wide"));
  assert.equal((await at(0)).state, "live");
  refuse = true;
  const from = STALE_MS + 1;
  assert.equal((await at(from)).state, "busy", "refused: one step slower, said busy");
  // The window said fifty seconds: nothing is read, and the positions grow older than a pace of two keeps — the
  // refusal is still the reason, so the word is RXN's own pace, not «Hyperliquid has not answered».
  const later = await at(from + 20_000);
  assert.ok(clock.now - NOW > STALE_MS * reads.paceOf(ID), "the positions are older than the pace keeps");
  assert.equal(later.state, "busy");
  assert.deepEqual(later.frame.positions.map((p) => p.coin), ["BTC"], "the last frame stands");
  // Past the calm minute, taken again but Hyperliquid silent: now it is Hyperliquid — stale.
  refuse = false;
  v.down = true;
  const silent = await at(from + CALM_MS + 1_000);
  assert.equal(silent.state, "stale");
});

test("faster only after a calm minute — a share that grew is used once it has fit for CALM_MS, and a crowd back within it starts that minute again", async () => {
  const v = venue();
  let live = 5;
  const takes = [];
  const weight = { async take(_link, _cost, after = false) { if (!after) takes.push({ at: clock.now - NOW, live }); return { ok: true, waitMs: 0, live, limit: 300 }; } };
  const { clock, reads } = server(v, { weight });
  const ID = "AbCdEfGhIjKlMnOp";
  const crowd = paceFor({ held: 0, book: true, orders: true, dexes: 0 }, shareOf(5));
  assert.ok(crowd > 1);
  await reads.view(ID, ACCOUNT, true, "wide");
  assert.equal(reads.paceOf(ID), crowd, "five links: slower at once");
  // The other links leave at 2 s; they are back for one take near 45 s, then gone again. Asked every second.
  const seen = [];
  for (let s = 1; s <= 180; s += 1) {
    live = s >= 2 && !(s >= 44 && s < 47) ? 1 : 5;
    clock.now = NOW + s * 1_000;
    const view = await reads.view(ID, ACCOUNT, true, "wide");
    seen.push({ s, pace: reads.paceOf(ID), state: view.state });
  }
  const back = takes.find((t) => t.at >= 44_000 && t.live === 5);
  assert.ok(back, "a take answered while the crowd was back");
  const calm = takes.find((t) => t.at > back.at && t.live === 1);
  const faster = seen.find((x) => x.pace === 1);
  assert.ok(faster, "faster in the end");
  assert.ok(faster.s * 1_000 >= calm.at + CALM_MS, "not before the share has fit for a calm minute since the crowd left again");
  assert.ok(faster.s * 1_000 < calm.at + CALM_MS + 2_000, "and at the first ask after it");
  assert.ok(seen.filter((x) => x.s < faster.s).every((x) => x.pace === crowd), "never faster in between: no flicker");
  // The frame says one calm word while slower, then live — once.
  const words = seen.map((x) => x.state);
  assert.deepEqual([words[0], words.at(-1), words.filter((w, i) => i > 0 && w !== words[i - 1]).length], ["busy", "live", 1]);
});

test("Hyperliquid silent — the last frame stands, said stale; each read tried at its own pace, live again at once", async () => {
  const v = venue();
  const { clock, reads } = server(v);
  assert.equal((await reads.view("AbCdEfGhIjKlMnOp", ACCOUNT, true, "wide")).state, "live");
  v.down = true;
  const tries = v.reads.length;
  // The overlay asking every 2 s for a minute: the positions every 3 s and the orders every 30, never at every ask.
  for (let s = 2; s <= 60; s += 2) {
    clock.now = NOW + s * 1_000;
    const view = await reads.view("AbCdEfGhIjKlMnOp", ACCOUNT, true, "wide");
    assert.equal(view.state, s * 1_000 > STALE_MS ? "stale" : "live", `${s} s`);
    assert.deepEqual(view.frame.positions.map((p) => p.coin), ["BTC"], "the last frame stands");
  }
  const silent = v.reads.slice(tries);
  assert.ok(silent.filter((r) => r.type === "clearinghouseState").length <= 20, "the positions tried every 3 s, not at every ask");
  assert.ok(silent.filter((r) => r.type === "frontendOpenOrders").length <= 2, "the orders every 30 s");
  assert.ok(reads.spentBy("AbCdEfGhIjKlMnOp") <= shareOf(1));
  v.down = false;
  clock.now += 3_000;
  assert.equal((await reads.view("AbCdEfGhIjKlMnOp", ACCOUNT, true, "wide")).state, "live", "answering again: live at once");
  // A link never read while Hyperliquid is silent: no frame rather than an empty one.
  const quiet = venue();
  quiet.down = true;
  const cold = server(quiet);
  assert.deepEqual(await cold.reads.view("QrStUvWxYzAbCdEf", ACCOUNT, true, "wide"), { state: "connecting", frame: null });
});

test("the overlays' reads count in the very window of Hyperliquid's weight the public REST counts in", () => {
  for (const env of [{ VERCEL_ENV: "production" }, { VERCEL_ENV: "preview" }, {}]) assert.equal(weightPrefixOf(env), v1PrefixOf(env));
});

test("a market's book is read once for every link that shows it", async () => {
  const v = venue();
  const other = "0x00000000000000000000000000000000000000b2";
  v.users.add(other);
  const { reads } = server(v);
  await reads.view("AbCdEfGhIjKlMnOp", ACCOUNT, true, "wide");
  await reads.view("QrStUvWxYzAbCdEf", other, true, "wide");
  assert.equal(v.count("l2Book"), 1, "one book of BTC for both links");
  assert.deepEqual(v.reads.filter((r) => r.type === "clearinghouseState").map((r) => r.user).sort(), [ACCOUNT, other].sort(), "each account's own state");
});

test("the terminal's window writes the link masked — in clear only while its field has the focus; «Open» shows no address", () => {
  assert.equal(maskedLink("https://rxn.gg/stream/AbCdEfGhIjKlMnOp"), "https://rxn.gg/stream/••••••••••••••••");
  const window = readFileSync(new URL("../../components/trading/StreamButton.tsx", import.meta.url), "utf8");
  assert.match(window, /value=\{shown \? mine\.link : maskedLink\(mine\.link\)\}/);
  assert.match(window, /onFocus=\{\(\) => setShown\(true\)\}/);
  assert.match(window, /onBlur=\{\(\) => setShown\(false\)\}/);
  assert.doesNotMatch(window, /href=\{mine\.link\}/, "no link whose address a hover shows");
});

test("a frame of nothing read holds nothing hidden", () => {
  const frame = streamFrame({ hidden: true, address: ACCOUNT, accounts: [], mids: {}, fills: [], orders: [], book: null, leverages: {} });
  assert.deepEqual(frame, { hidden: true, address: null, positions: [], trades: [], ladder: null });
});

/* ------------------------------------------------- the overlays' part -- */

test("the capacity, as it adds up — a link's regular minute at full pace is 140; two links fit at full pace, up to 21 at the slowest", () => {
  const one = { held: 0, book: true, orders: true, dexes: 0 };
  // Positions 40, the book 40, the orders 40 (every 30 s — not 120 every 10 s), the fills once a minute 20.
  assert.equal(regularWeight(one), 40 + 40 + 40 + 20);
  // Mainnet looks over every HIP-3 dex every five minutes (thirteen of them): still within half the part.
  assert.ok(regularWeight({ ...one, dexes: 13 }) <= shareOf(2), "mainnet: two links at full pace still");
  assert.equal(STREAM_LIMITS.weightPerMinute, V1_LIMITS.weightPerMinute / 2, "the overlays' part: half the deployment's minute");
  const paces = [1, 2, 3, 4, 5, 6, 8, 10, 21, 40].map((links) => [links, paceFor(one, shareOf(links))]);
  assert.deepEqual(paces, [[1, 1], [2, 1], [3, 2], [4, 2], [5, 3], [6, 3], [8, 5], [10, 5], [21, 10], [40, 10]]);
  for (const k of PACES) assert.ok(regularWeight(one, k) <= shareOf(k === 1 ? 2 : k === 2 ? 4 : k === 3 ? 6 : k === 5 ? 10 : 21), `pace ${k}`);
  assert.ok(regularWeight(one, PACES.at(-1)) * 22 > STREAM_LIMITS.weightPerMinute, "past 21 links even the slowest pace does not fit: the part refuses, and the frames say busy");
});

/** Every take of the overlays' part, so a test can sum any rolling minute of it. */
function logged(counter) {
  const log = [];
  return { log, counter: { limit: counter.limit, async take(ask) { const answer = await counter.take(ask); if (answer.ok && ask.cost > 0) log.push({ at: ask.now, cost: ask.cost }); return answer; } } };
}
/** The most a log of takes spent in any rolling minute. */
const worstMinute = (log) => Math.max(0, ...log.map((e) => log.filter((f) => f.at > e.at - 60_000 && f.at <= e.at).reduce((sum, f) => sum + f.cost, 0)));

test("the overlays' part ahead of the deployment's window — never past 300 a minute, the REST keeps the rest, and a refusal is counted in neither", async () => {
  let now = NOW;
  const window = memoryWindow();
  const rest = sharedWeight(window, () => now, V1_LIMITS.weightPerMinute);
  const part = memoryPart(STREAM_LIMITS.weightPerMinute, V1_LIMITS.weightPerMinute, window);
  const weight = streamWeightOf({ primary: part, now: () => now, instance: "a" });
  // Overlays asking for far more than their part, the REST idle: 300 and not one more.
  let got = 0;
  for (let i = 0; i < 40; i += 1) if ((await weight.take(`link${i % 7}`, 20)).ok) got += 20;
  assert.equal(got, STREAM_LIMITS.weightPerMinute);
  // The REST reads the other 300 of the same minute; then the minute is spent for everyone.
  await rest.take(300);
  await assert.rejects(rest.take(2), WeightSpentError);
  // A minute later the REST spends all of it: the overlays are refused by the deployment's window — counted in neither.
  now += 60_001;
  await rest.take(590);
  const refused = await weight.take("link0", 20);
  assert.deepEqual([refused.ok, refused.live], [false, 1]);
  await rest.take(10);
  assert.equal((await weight.take("link0", 2)).ok, false, "the deployment's minute spent");
  now += 60_001;
  assert.equal((await weight.take("link0", 300)).ok, true, "the refused weight was never counted in the part");
  // Links that read: each counted once, and forgotten a minute after their last take.
  assert.equal((await weight.take("link1", 0)).live, 2);
  now += STREAM_LIMITS.liveMs + 1;
  assert.equal((await weight.take("link2", 0)).live, 1);
});

test("the part's script in Redis is its memory twin — the same answers, in the REST's very window", { skip: !HAS_REDIS && "redis-server is not installed" }, async () => {
  const redis = await realRedis();
  try {
    const prefix = "rxn:v1:test:";
    let now = NOW;
    const scripted = streamWeightOf({ primary: redisPart(redis.call, prefix), now: () => now, instance: "a" });
    const window = memoryWindow();
    const twin = streamWeightOf({ primary: memoryPart(STREAM_LIMITS.weightPerMinute, V1_LIMITS.weightPerMinute, window), now: () => now, instance: "a" });
    const rest = sharedWeight(redisWindow(redis.call, prefix), () => now, V1_LIMITS.weightPerMinute);
    const restTwin = sharedWeight(window, () => now, V1_LIMITS.weightPerMinute);
    // A made-up sequence: links on and off, overlays and the REST spending, forced rows, minutes going by.
    let seed = 7;
    const random = () => ((seed = (seed * 48_271) % 2_147_483_647) / 2_147_483_647);
    for (let i = 0; i < 400; i += 1) {
      now += Math.floor(random() * 2_500);
      if (random() < 0.15) {
        const cost = 2 + Math.floor(random() * 40);
        const a = await rest.take(cost).then(() => true, () => false);
        const b = await restTwin.take(cost).then(() => true, () => false);
        assert.equal(a, b, `REST take ${i}`);
        continue;
      }
      const link = `link${Math.floor(random() * 4)}`;
      const cost = [0, 2, 4, 20, 22, 44][Math.floor(random() * 6)];
      const after = random() < 0.1;
      const [x, y] = [await scripted.take(link, cost, after), await twin.take(link, cost, after)];
      assert.deepEqual([x.ok, x.live], [y.ok, y.live], `take ${i}`);
    }
    // And it counts in the REST's own key: the REST sees what the overlays spent.
    now += 60_001;
    assert.equal((await scripted.take("link0", 300)).ok, true);
    await assert.rejects(rest.take(301), WeightSpentError, "the overlays' 300 are in the REST's minute");
    await rest.take(300);
    assert.equal(PART_SCRIPT.startsWith("-- rxn:stream:part"), true);
  } finally {
    redis.stop();
  }
});

test("Redis failing — this instance's overlays alone, 150 a minute, counted with what they spent through Redis", async () => {
  let now = NOW;
  let down = false;
  const part = memoryPart(STREAM_LIMITS.weightPerMinute, V1_LIMITS.weightPerMinute);
  const primary = { limit: part.limit, take: (ask) => (down ? Promise.reject(new Error("redis is down")) : part.take(ask)) };
  const weight = streamWeightOf({ primary, now: () => now, instance: "a" });
  assert.equal((await weight.take("link0", 100)).ok, true);
  down = true;
  const taken = await weight.take("link0", 60);
  assert.deepEqual([taken.ok, taken.limit], [false, STREAM_LIMITS.localWeightPerMinute], "100 spent through Redis count here too: 60 more is past 150");
  assert.equal((await weight.take("link0", 50)).ok, true);
  now += 60_001;
  assert.equal((await weight.take("link0", 150)).ok, true);
});

/**
 * Overlays on a deployment for `minutes`: `links` links spread over `instances` instances of the server, each asked
 * every 2 s, every instance taking from one part in one deployment's window — and the REST asking for 30 of weight
 * every 6 s all along: the 300 a minute the overlays leave it. What the overlays spent at worst in a minute, what the
 * REST got, and each link's states.
 */
async function deployment({ links, instances = 1, minutes = 6 }) {
  const clock = { now: NOW };
  const window = memoryWindow();
  const { log, counter } = logged(memoryPart(STREAM_LIMITS.weightPerMinute, V1_LIMITS.weightPerMinute, window));
  const rest = sharedWeight(window, () => clock.now, V1_LIMITS.weightPerMinute);
  const venues = [];
  const servers = Array.from({ length: instances }, (_, i) => {
    const v = venue();
    venues.push(v);
    return new StreamReads({ info: v.info, weight: streamWeightOf({ primary: counter, now: () => clock.now, instance: `i${i}` }), allDexes: false, now: () => clock.now });
  });
  const ids = Array.from({ length: links }, (_, i) => `Link${String(i).padStart(2, "0")}AbCdEfGhIj`.slice(0, 16));
  const states = ids.map(() => []);
  let restGot = 0;
  let restAsked = 0;
  for (let t = 0; t < minutes * 60_000; t += 1_000) {
    clock.now = NOW + t;
    if (t % 6_000 === 0) {
      restAsked += 30;
      if (await rest.take(30).then(() => true, () => false)) restGot += 30;
    }
    // Each link asked every 2 s, the links spread over the two seconds, each by its own instance.
    for (const [i, id] of ids.entries()) if ((t / 1_000 + i) % 2 === 0) states[i].push((await servers[i % instances].view(id, ACCOUNT, true, "wide")).state);
  }
  // After the first two minutes: how often each link's word changed.
  const settled = states.map((list) => list.slice(60));
  const flips = settled.map((list) => list.filter((s, i) => i > 0 && s !== list[i - 1]).length);
  return { worst: worstMinute(log), restGot, restAsked, settled, flips, paces: ids.map((id, i) => servers[i % instances].paceOf(id)), reads: venues.reduce((n, v) => n + v.reads.length, 0) };
}

test("one, three and ten live links — the overlays never pass their part, the REST is never starved, and every link says one calm word", async () => {
  const one = await deployment({ links: 1 });
  assert.ok(one.worst <= STREAM_LIMITS.weightPerMinute);
  assert.deepEqual([one.paces, one.flips], [[1], [0]]);
  assert.ok(one.settled[0].every((s) => s === "live"), "one link: live at full pace");
  for (const run of [await deployment({ links: 3, instances: 2 }), await deployment({ links: 10, instances: 3 })]) {
    assert.ok(run.worst <= STREAM_LIMITS.weightPerMinute, `overlays at worst ${run.worst} a minute`);
    assert.equal(run.restGot, run.restAsked, "the REST got every read it asked for");
    for (const list of run.settled) assert.ok(list.every((s) => s === "busy"), "past two links: busy, and nothing else");
    assert.deepEqual(run.flips, run.flips.map(() => 0), "no flicker");
  }
});

/* ------------------------------------------------ asks per caller -- */

test("asks per caller — the frame 120 a minute and the status 30; past them 429 with when to ask again, before the store is read", async () => {
  const v = venue();
  const { reads } = server(v);
  const store = memoryStreamStore();
  let gets = 0;
  const counted = { ...store, get: (id) => ((gets += 1), store.get(id)) };
  const callers = memoryWindow();
  let takes = 0;
  const window = { take: (...a) => ((takes += 1), callers.take(...a)), give: callers.give };
  const d = deps({ store: counted, frames: reads, callers: window, onVercel: true });
  const body = await made(d);
  for (let i = 0; i < READ_LIMITS.frame; i += 1) assert.equal((await frameRoute(d, frameAsk(body.id), body.id)).status, 200, `ask ${i}`);
  const before = gets;
  const refused = await frameRoute(d, frameAsk(body.id), body.id);
  assert.equal(refused.status, 429);
  assert.match(refused.headers.get("cache-control"), /no-store/, "a refusal is kept by no cache");
  assert.ok(Number(refused.headers.get("retry-after")) >= 1);
  assert.equal(gets, before, "refused before the store is read");
  // Answered from this instance's memory until the wait ends: no more counting, no store.
  const counting = takes;
  for (let i = 0; i < 50; i += 1) assert.equal((await frameRoute(d, frameAsk(body.id), body.id)).status, 429);
  assert.equal(takes, counting, "a flood past the limit costs no store call");
  assert.equal((await frameRoute(d, frameAsk(body.id, "203.0.113.9"), body.id)).status, 200, "another caller is not refused");
  // The status: 30 a minute.
  for (let i = 0; i < READ_LIMITS.status; i += 1) assert.equal((await statusRoute(d, get(body.id), body.id)).status, 200);
  assert.equal((await statusRoute(d, get(body.id), body.id)).status, 429);
  // A minute later the caller asks again.
  const later = { ...d, now: NOW + 61_000 };
  assert.equal((await frameRoute(later, frameAsk(body.id), body.id)).status, 200);
  // An overlay asks the frame 30 times a minute and the status 4: four of them fit from one network.
  assert.ok(READ_LIMITS.frame >= 4 * (60_000 / FRAME_EVERY_MS));
  assert.ok(READ_LIMITS.status >= 4 * 4 + 1);
  // The overlay waits a 429 out as told, the last frame standing.
  const overlay = readFileSync(new URL("../../components/stream/Overlay.tsx", import.meta.url), "utf8");
  assert.match(overlay, /res\.status === 429/);
  assert.match(overlay, /retry-after/);
});

/* ------------------------------------------------------- the words -- */

test("the words in 12 languages — the busy word, a new trade usually within 10 s and at most a minute, the public feed's two wallets; «no one gets the wallet» only with the switch on", async () => {
  const { LOCALES } = await import("../../i18n/config.ts");
  assert.equal(LOCALES.length, 12);
  const en = (await import("../../i18n/messages/en/stream.ts")).default;
  assert.match(en.window.hideHint, /both wallets/);
  for (const locale of LOCALES) {
    const words = (await import(`../../i18n/messages/${locale}/stream.ts`)).default;
    assert.ok(words.overlay.busy && words.overlay.busy.startsWith(words.overlay.live), `${locale}: the busy word is the live word, slower`);
    // The hint goes on past Hyperliquid's name — to its public feed of both wallets — instead of stopping at «public on Hyperliquid».
    const hint = words.window.hideHint;
    assert.ok(hint.lastIndexOf("Hyperliquid") >= 0 && hint.length - hint.lastIndexOf("Hyperliquid") > 40, `${locale}: ${hint}`);
    const docs = readFileSync(new URL(`../docs/content/${locale}.ts`, import.meta.url), "utf8");
    const section = docs.slice(docs.indexOf("id: 'stream'"), docs.indexOf("id: 'fee-meter'"));
    assert.ok(section.includes(`'**${words.overlay.busy}**`), `${locale}: /docs names the busy word as the overlay shows it`);
    assert.match(section, /\b30\b/, `${locale}: orders every 30 seconds`);
    assert.doesNotMatch(section, /\b10\b[^.。]*\b10\b[^.。]*\b10\b/, `${locale}: no longer «orders every 10, a trade within 10»`);
    assert.ok(section.includes("Hyperliquid"), locale);
  }
  const window = readFileSync(new URL("../../components/trading/StreamButton.tsx", import.meta.url), "utf8");
  assert.match(window, /\{hidden && \(\s*<p className=\{r\.signs\} data-testid="stream-server">\s*\{t\('window\.server'\)\}/, "the line that no one gets the wallet only while the frame names none");
});

test("orders not read again for two of their intervals are not drawn — no marks long gone from the book", async () => {
  const v = venue();
  let orders = true;
  const info = (body) => (body.type === "frontendOpenOrders" && !orders ? Promise.reject(new Error("no answer")) : v.info(body));
  const { clock, reads } = server(v, { info });
  const first = await reads.view("AbCdEfGhIjKlMnOp", ACCOUNT, true, "wide");
  assert.ok(first.frame.ladder.rows.some((r) => r.mine), "the order on the ladder");
  // From now on the orders are not read again (no room for them, or no answer): the positions and the book still are.
  orders = false;
  const seen = [];
  for (let s = 2; s <= 2 * ORDERS_MS / 1_000 + 10; s += 2) {
    clock.now = NOW + s * 1_000;
    const view = await reads.view("AbCdEfGhIjKlMnOp", ACCOUNT, true, "wide");
    seen.push([s, view.frame.ladder.rows.some((r) => r.mine)]);
  }
  assert.deepEqual(seen.filter(([, mine]) => mine).at(-1)?.[0], 2 * ORDERS_MS / 1_000, "drawn while read within twice the orders' interval, then not");
  assert.equal(seen.at(-1)[1], false);
});

test("a position on another market is drawn from its own P/L in the positions' read — no middle prices read, 40 a minute saved", async () => {
  const v = venue();
  v.positions = [{ coin: "BTC", szi: 0.2, entry: 99_400, lev: 10 }, { coin: "ETH", szi: -3, entry: 3_100, lev: 5 }];
  const { clock, reads } = server(v);
  for (let s = 0; s < 60; s += 2) {
    clock.now = NOW + s * 1_000;
    await reads.view("AbCdEfGhIjKlMnOp", ACCOUNT, true, "wide");
  }
  assert.equal(v.count("allMids"), 0);
  const view = await reads.view("AbCdEfGhIjKlMnOp", ACCOUNT, true, "wide");
  const eth = view.frame.positions.find((p) => p.coin === "ETH");
  assert.equal(eth.side, "short");
  assert.ok(eth.pct !== undefined, "its percent from Hyperliquid's own unrealised P/L (0 here)");
  assert.equal(reads.paceOf("AbCdEfGhIjKlMnOp"), 1);
  assert.equal(regularWeight({ held: 0, book: true, orders: true, dexes: 0 }), 140, "two positions on Hyperliquid's own dex cost what one does");
});
