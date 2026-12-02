/**
 * What a trade reads on a page, the page's own way: `account.ts` → `venue.ts` `info` → `hlFetchFresh` → the page's one
 * reader (`lib/market/info.ts`, `pageGate`) → the network. A page of a browser is made up here — a window, a document in
 * sight, no other tab — and Hyperliquid is a made-up venue behind `fetch`, so every read that reaches it is counted.
 *
 * The trading code never takes an answer the reader kept: what changed on Hyperliquid with no action of this page — a stop
 * that filled, a price that fell — is in the very next read. «Flip» and «Panic» stand on that.
 *
 * And in a minute full to the reader's ceiling the light reads of a trade — an account, a book — still go, out of the
 * reserve kept for them; the page's own tick, which reads the same account every five seconds, leaves it alone.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

process.env.NEXT_PUBLIC_RXN_TRADING = "on";
globalThis.window = { addEventListener() {}, removeEventListener() {} };
globalThis.document = { hidden: false, visibilityState: "visible", addEventListener() {}, removeEventListener() {} };
/* This tab alone: no channel to other tabs (and none left open when the tests end). */
globalThis.BroadcastChannel = undefined;

const USER = "0x4b118f6e1d1b19437d8f07074684a3cb2b2b0ea7";
const INFO = "https://api.hyperliquid.xyz/info";

const position = (coin, size, entry) => ({ position: { coin, szi: String(size), entryPx: String(entry), positionValue: String(Math.abs(size) * entry), unrealizedPnl: "0", liquidationPx: null, marginUsed: String((Math.abs(size) * entry) / 5), leverage: { type: "isolated", value: 5 }, returnOnEquity: "0", cumFunding: { sinceOpen: "0" } } });
const day = (px) => ({ markPx: String(px), midPx: String(px), oraclePx: String(px), funding: "0.00001", openInterest: "100", prevDayPx: String(px), dayNtlVlm: "1000000" });
const level = (px) => ({ px: String(px), sz: "50", n: 3 });

/** Hyperliquid, made up: its own perps (BTC) and one HIP-3 dex (`xyz`, TSLA), an account on each; every read written down. */
const hl = { btc: 100_000, tsla: 100, positions: [], xyz: [], reads: [] };
globalThis.fetch = async (url, init) => {
  assert.equal(String(url), INFO, "only reads of /info come this way");
  const body = JSON.parse(init.body);
  hl.reads.push(body);
  const account = (positions) => ({ marginSummary: { accountValue: "1000000" }, crossMarginSummary: { accountValue: "1000000" }, crossMaintenanceMarginUsed: "0", withdrawable: "1000000", assetPositions: positions, time: Date.now() });
  const answer = () => {
    switch (body.type) {
      case "perpDexs":
        return [null, { name: "xyz", fullName: "XYZ", deployer: `0x${"8".repeat(40)}`, oracleUpdater: null, feeRecipient: null, assetToStreamingOiCap: [] }];
      case "metaAndAssetCtxs":
        return body.dex === "xyz" ? [{ universe: [{ name: "xyz:TSLA", szDecimals: 3, maxLeverage: 10 }], collateralToken: 0 }, [day(hl.tsla)]] : [{ universe: [{ name: "BTC", szDecimals: 5, maxLeverage: 40 }] }, [day(hl.btc)]];
      case "clearinghouseState":
        return account(body.dex === "xyz" ? hl.xyz : hl.positions);
      case "l2Book": {
        const mid = body.coin === "BTC" ? hl.btc : hl.tsla;
        return { coin: body.coin, time: 1, levels: [Array.from({ length: 20 }, (_, i) => level(mid * (1 - (i + 1) / 10_000))), Array.from({ length: 20 }, (_, i) => level(mid * (1 + (i + 1) / 10_000)))] };
      }
      case "frontendOpenOrders":
      case "twapHistory":
      case "userFillsByTime":
      case "userFunding":
        return [];
      case "userAbstraction":
        return "default";
      case "spotClearinghouseState":
        return { balances: [] };
      default:
        return null;
    }
  };
  return new Response(JSON.stringify(answer()), { status: 200, headers: { "content-type": "application/json" } });
};

const { info, tradeInfo } = await import("./venue.ts");
const { readAccount, readAccountAt, readDexAccount, readFills, readOpenOrders, readSpot } = await import("./account.ts");
const { createTradeTools } = await import("./tools/tools.ts");
const { hlFetch } = await import("../market/info.ts");
const { readMeta } = await import("../market/feed.ts");

/** The page's tools, as `lib/trading/store.ts` makes them: the account and its orders read by `account.ts`, the rest by `venue.info`. */
function pageTools(dexes = []) {
  const sent = [];
  let nonce = 0;
  const io = {
    user: USER,
    sign: async (action, expiresAfter) => ({ nonce: ++nonce, signature: { r: "0x1", s: "0x2", v: 27 }, expiresAfter }),
    /* Every order fills whole; nothing here goes to `/exchange`. */
    post: async (body) => {
      sent.push(body.action);
      return { status: "ok", response: { type: "order", data: { statuses: (body.action.orders ?? []).map((o, i) => ({ filled: { oid: 7 + i, totalSz: o.s, avgPx: o.p, cloid: o.c } })) } } };
    },
    /* As `venueIo`: the trade tools' reads are a trade's. */
    info: (body) => tradeInfo(body),
    now: () => Date.now(),
    sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
  };
  const tools = createTradeTools({
    io,
    builder: () => null,
    rates: () => ({ taker: 0.00045, maker: 0.00015 }),
    dexes: () => dexes,
    mode: () => "default",
    reads: { account: async (dex = "") => (await readDexAccount(USER, dex, "default", undefined, "trade")).account, orders: (dex = "") => readOpenOrders(USER, dex, undefined, "trade") },
  });
  return { tools, sent };
}

const readsOf = (type, dex) => hl.reads.filter((r) => r.type === type && (r.dex ?? "") === (dex ?? "")).length;
const moment = (ms) => new Promise((r) => setTimeout(r, ms));

test("flip a moment after a stop filled on Hyperliquid: the account is read from the venue — nothing opens, never a sell of twice a position that is gone", async () => {
  const { tools, sent } = pageTools();
  /* The page's tick reads the account, the page's own way: long 1 BTC. */
  hl.positions = [position("BTC", 1, 100_000)];
  assert.equal((await readAccountAt(USER)).account.positions[0].size, 1);
  /* The stop-loss fills on Hyperliquid: no action of this page. A moment later — inside the 1.5 s the reader keeps an account for the page — «Flip». */
  hl.positions = [];
  await moment(50);
  const before = readsOf("clearinghouseState");
  const flipped = await tools.flipPosition({ coin: "BTC" });
  assert.equal(readsOf("clearinghouseState") - before, 1, "the account came from Hyperliquid, not from what the page read");
  assert.deepEqual([flipped.problems, sent.length], [["NO_POSITION"], 0]);
  /* And with the position there, «Flip» is twice what Hyperliquid has now. */
  hl.positions = [position("BTC", 0.002, 100_000)];
  const turned = await tools.flipPosition({ coin: "BTC" });
  assert.equal(turned.ok, true, JSON.stringify(turned.problems));
  assert.deepEqual([sent.at(-1).orders[0].b, sent.at(-1).orders[0].s, sent.at(-1).orders[0].r], [false, "0.004", false]);
});

test("«Panic» on a HIP-3 dex the page's tools do not list: its markets are read from the venue — while the page still shows its list, the close is priced at the price now", async () => {
  const { tools, sent } = pageTools();
  hl.positions = [];
  hl.xyz = [position("xyz:TSLA", 1, 100)];
  /* The market feed of the page (`hlFetch`) reads the dex: TSLA at 100 — kept 20 s for the page. */
  const listed = await (await hlFetch(INFO, { method: "POST", body: JSON.stringify({ type: "metaAndAssetCtxs", dex: "xyz" }) })).json();
  assert.equal(listed[1][0].midPx, "100");
  /* The price falls to 85. Still inside those 20 s, «Panic». */
  hl.tsla = 85;
  const before = readsOf("metaAndAssetCtxs", "xyz");
  const post = sent.length;
  const outcome = await tools.panic();
  assert.ok(readsOf("metaAndAssetCtxs", "xyz") - before >= 1, "the dex's markets came from Hyperliquid");
  const close = sent.slice(post).find((a) => a.type === "order" && a.orders[0].r);
  assert.ok(close, JSON.stringify(outcome));
  /* A sell 8 % under the middle now — 78.2 — fills; one from the 100 the page still shows (92) would rest above the market. */
  assert.deepEqual([close.orders[0].b, close.orders[0].p], [false, "78.2"]);
  /* The page's own list is still the one it kept: its reads cost nothing more. */
  const again = readsOf("metaAndAssetCtxs", "xyz");
  await hlFetch(INFO, { method: "POST", body: JSON.stringify({ type: "metaAndAssetCtxs", dex: "xyz" }) });
  assert.equal(readsOf("metaAndAssetCtxs", "xyz"), again);
});

test("the market feed tells the store when the venue gave a list: one the reader kept is as old as it is, not of now", async () => {
  const first = await readMeta("xyz");
  await moment(40);
  const before = readsOf("metaAndAssetCtxs", "xyz");
  const kept = await readMeta("xyz");
  assert.equal(readsOf("metaAndAssetCtxs", "xyz"), before, "the list the page keeps");
  assert.equal(kept.at, first.at);
  assert.ok(Number.isFinite(kept.at) && Date.now() - kept.at >= 40, "so the store never puts it over a newer day from the socket");
});

/* Last in this file but one: it leaves the page's minute full. */
test("a minute full to the ceiling: the page's tick waits for room and leaves the reserve alone — an order's account and book are read at once, from the venue", async () => {
  /* The reader's wait for room is up to a minute long: here it is never let run — a read that waits is ended by its caller's signal. */
  const timer = globalThis.setTimeout;
  globalThis.setTimeout = (run, ms, ...rest) => (ms > 1_000 ? 0 : timer(run, ms, ...rest));
  try {
    /* A caller's patience, on a timer that holds the test open (`AbortSignal.timeout` would let the process end under a read that waits). */
    const within = (ms) => {
      const stop = new AbortController();
      timer(() => stop.abort(new DOMException("waited too long", "TimeoutError")), ms);
      return stop.signal;
    };
    const patience = () => within(150);
    const waits = (read) => assert.rejects(read, (e) => e.name === "TimeoutError");
    /* The page fills its minute: the trade's heavy reads (20 each) until one finds no room under the ceiling, then its tick's light ones (2). */
    for (let i = 0, full = false; !full; i += 1) {
      assert.ok(i < 70, "the ceiling is reached well before 1 400 of weight");
      full = await info({ type: "metaAndAssetCtxs", dex: `fill${i}` }, patience()).then(() => false, () => true);
    }
    for (let i = 0, full = false; !full; i += 1) {
      assert.ok(i < 12);
      full = await readAccountAt(USER, `fill${i}`, patience()).then(() => false, () => true);
    }
    /* The page's tick, five seconds on: long 1 BTC is what it would read — it waits for room, and the venue is not asked. */
    hl.positions = [position("BTC", 1, 100_000)];
    const before = hl.reads.length;
    await waits(readAccountAt(USER, "", patience()));
    const tickSpot = readSpot(USER);
    tickSpot.catch(() => undefined);
    await moment(30);
    assert.equal(hl.reads.length, before, "no tick went past the ceiling");
    /* The stop fills. The person closes: the trade's own read of the account goes at once — and sees what Hyperliquid has now. */
    hl.positions = [];
    const { account } = await readAccountAt(USER, "", within(1_000), "trade");
    assert.deepEqual([account.positions.length, readsOf("clearinghouseState") > 0, hl.reads.length - before], [0, true, 1]);
    /* So does the book an order is weighed against, and a unified account's spot — never joined to the tick's read of it, which still waits. */
    assert.ok(await tradeInfo({ type: "l2Book", coin: "BTC" }, within(1_000)));
    assert.equal((await Promise.race([readSpot(USER, "trade"), moment(1_000).then(() => "waited behind the tick")])).balances?.size, 0);
    assert.equal(hl.reads.length - before, 3);
    /* A heavy read of the trade — its open orders — waits for room under the ceiling, as before the reserve. */
    await waits(readOpenOrders(USER, "", patience(), "trade"));
    assert.equal(hl.reads.length - before, 3);
    /* The reserve is a trade's by what the read is for, not by its weight: a light read of anything else — a bell's order
       status, the day limit's look, a bot's progress — waits for room like the tick, and the venue is not asked. */
    await waits(info({ type: "orderStatus", user: USER, oid: 7 }, patience()));
    await waits(info({ type: "l2Book", coin: "ETH" }, patience()));
    assert.equal(hl.reads.length - before, 3, "no plain read went past the ceiling");
    await tradeInfo({ type: "orderStatus", user: USER, oid: 7 }, within(1_000));
    assert.equal(hl.reads.length - before, 4, "the same status, read for a close, goes at once");
  } finally {
    globalThis.setTimeout = timer;
  }
});

/* After the minute is full: the bell's reads on a hidden tab, the ticket's money and the deposit's — none is a trade's. */
test("the bell on a hidden tab cannot eat the reserve: its reads, the ticket's money and the deposit's wait like the tick — a close's read still goes at once", async () => {
  const timer = globalThis.setTimeout;
  globalThis.setTimeout = (run, ms, ...rest) => (ms > 1_000 ? 0 : timer(run, ms, ...rest));
  const shown = { hidden: document.hidden, visibilityState: document.visibilityState };
  /* The tab is out of sight: the bell reads every dex's account and orders, and the fills, by itself (`Notify.tsx`). */
  Object.assign(document, { hidden: true, visibilityState: "hidden" });
  try {
    const within = (ms) => {
      const stop = new AbortController();
      timer(() => stop.abort(new DOMException("waited too long", "TimeoutError")), ms);
      return stop.signal;
    };
    const patience = () => within(150);
    const waits = (read) => assert.rejects(read, (e) => e.name === "TimeoutError");
    const before = hl.reads.length;
    /* Round after round of the bell, as it calls them — the reads' own default, never a trade's. */
    for (let round = 0; round < 3; round += 1) {
      for (const dex of ["", "xyz"]) {
        await waits(readAccount(USER, dex, patience()));
        await waits(readOpenOrders(USER, dex, patience()));
      }
    }
    /* The ticket's money and the deposit read the spot balance the same way (`ticket/money.tsx`, `Deposit.tsx`). */
    const spot = readSpot(USER);
    spot.catch(() => undefined);
    await moment(30);
    assert.equal(hl.reads.length, before, "nothing of the bell, the ticket or the deposit went past the ceiling");
    /* The person closes from the bell: the close's read of the account is a trade's, and the reserve is whole for it. */
    hl.positions = [position("BTC", 2, 100_000)];
    const { account } = await readAccountAt(USER, "", within(1_000), "trade");
    assert.equal(account.positions[0].size, 2);
    assert.equal(hl.reads.length - before, 1);
    /* The fills too are the bell's own: they wait. */
    await waits(readFills(USER, patience()));
    assert.equal(hl.reads.length - before, 1);
  } finally {
    Object.assign(document, shown);
    globalThis.setTimeout = timer;
  }
});

test("only a trade's code asks for the reserve: the bell, the ticket's money, the deposit and the withdrawal read as the page", async () => {
  const { readFileSync } = await import("node:fs");
  const source = (file) => readFileSync(new URL(`../../${file}`, import.meta.url), "utf8");
  for (const file of ["components/trading/Notify.tsx", "components/trading/ticket/money.tsx", "components/trading/Deposit.tsx", "lib/deposit/withdraw.ts"]) {
    assert.doesNotMatch(source(file), /['"]trade['"]\s*\)/, `${file} names no trade's read`);
  }
  /* And the reads that are a trade's say so: the round after an action and the Guard's, the trade tools', the pilot's. */
  const store = source("lib/trading/store.ts");
  assert.match(store, /readDexes\(owner, what !== 'tick', undefined, what !== 'tick' \|\| guardReads\(owner\) \? 'trade' : 'page'\)/);
  assert.match(store, /readDexes\(owner, true, standing\.mode\)/, "the read when a wallet connects is the page's");
  for (const file of ["lib/pilot/store.ts", "lib/pilot/follow-store.ts"]) assert.doesNotMatch(source(file), /readDexAccount\([^)]*null\)\.catch|readOpenOrders\(owner, ''\)/, `${file} reads as a trade`);
});
