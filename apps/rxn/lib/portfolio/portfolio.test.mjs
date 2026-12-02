import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

import { readAccountNow, readAgg } from "./read.ts";
import { coinWord, everUsed, fundingTotal, nameShares, parseAgg, parseFunding, parseHistory, parseMoves, parseOrders, parsePerps, parseSpotBalances, parseTrades, pctWord, priceWord, spotPrices, summaryOf, usdWord } from "./view.ts";

/* Shapes as Hyperliquid's info API answers them (mainnet, read 2026-11-03), cut to a few entries. */

const ME = "0xf1c70000000000000000000000000000c7db4668";
const win = (value, pnl, vlm) => ({ accountValueHistory: value, pnlHistory: pnl, vlm });
const PORTFOLIO = [
  ["day", win([[1000, "100.0"], [2000, "110.5"]], [[1000, "0.0"], [2000, "10.5"]], "5000.25")],
  ["week", win([[500, "80.0"], [2000, "110.5"]], [[500, "0.0"], [2000, "30.5"]], "20000.0")],
  ["month", win([[100, "0.0"], [2000, "110.5"]], [[100, "0.0"], [2000, "-4.0"]], "90000.0")],
  ["allTime", win([[1, "0.0"], [2000, "110.5"]], [[1, "0.0"], [2000, "12.0"]], "100000.0")],
  ["perpDay", win([[1000, "1.0"]], [[1000, "0.0"]], "1.0")],
];

test("history: the four windows of the whole account, oldest first; the perps-only windows are not read", () => {
  const h = parseHistory(PORTFOLIO);
  assert.ok(h);
  assert.deepEqual(h.day.value, [[1000, 100], [2000, 110.5]]);
  assert.equal(h.allTime.volume, 100000);
  assert.equal(parseHistory([["day", { accountValueHistory: [[1, "x"]], pnlHistory: [], vlm: "0" }]]), null, "a broken point is no history");
  assert.equal(parseHistory(PORTFOLIO.slice(0, 2)), null, "a window missing is no history");
  assert.equal(parseHistory(null), null);
});

test("summary: value now from the day's window, the period's PnL over what it started with", () => {
  const h = parseHistory(PORTFOLIO);
  assert.deepEqual(summaryOf(h, "week"), { value: 110.5, pnl: 30.5, pnlPct: 30.5 / 80, volume: 20000, drawdown: 0 });
  assert.equal(summaryOf(h, "month").pnlPct, null, "a period that started empty has no percentage");
  assert.equal(everUsed(h), true);
  const empty = parseHistory(PORTFOLIO.map(([k]) => [k, win([[1, "0.0"]], [[1, "0.0"]], "0.0")]));
  assert.equal(everUsed(empty), false, "a wallet the venue never saw");
});

const SPOT_META = [
  {
    tokens: [
      { name: "USDC", index: 0 },
      { name: "PURR", index: 1 },
      { name: "HYPE", index: 150 },
    ],
    universe: [
      { tokens: [1, 0], name: "PURR/USDC", index: 0 },
      { tokens: [150, 0], name: "@107", index: 107 },
    ],
  },
  [{ markPx: "0.2" }, { markPx: "40.0" }],
];

test("spot: each token in dollars at its USDC pair's mark, largest first; outcome shares apart", () => {
  const prices = spotPrices(SPOT_META);
  assert.equal(prices.get("HYPE"), 40);
  assert.equal(prices.get("USDC"), 1);
  const spot = parseSpotBalances(
    {
      balances: [
        { coin: "USDC", token: 0, total: "100.0", hold: "40.0", entryNtl: "0.0" },
        { coin: "PURR", token: 1, total: "10.0", hold: "0.0", entryNtl: "1.0" },
        { coin: "HYPE", token: 150, total: "3.0", hold: "0.0", entryNtl: "100.0" },
        { coin: "DUST", token: 9, total: "0.0", hold: "0.0" },
        { coin: "NOPX", token: 12, total: "5", hold: "0" },
        { coin: "+14730", token: 99, total: "25.0", hold: "0.0", entryNtl: "12.5" },
      ],
    },
    prices,
  );
  assert.deepEqual(
    spot.tokens.map((t) => [t.coin, t.usd, t.free]),
    [
      ["HYPE", 120, 3],
      ["USDC", 100, 60],
      ["PURR", 2, 10],
      ["NOPX", null, 5],
    ],
  );
  assert.deepEqual(spot.shares, [{ coin: "#14730", shares: 25, cost: 12.5, name: null, side: null }]);
  const named = nameShares(spot.shares, { outcomes: [{ outcome: 1473, name: "BTC above 100k on Dec 31", sideSpecs: [{ name: "Yes", token: 1 }, { name: "No", token: 2 }] }] });
  assert.deepEqual(named[0], { coin: "#14730", shares: 25, cost: 12.5, name: "BTC above 100k on Dec 31", side: "Yes" });
  assert.equal(parseSpotBalances({ balances: [{ coin: "USDC", total: "x", hold: "0" }] }, prices), null, "a broken balance is no read");
});

const CH = (positions, value = "1000.0") => ({ marginSummary: { accountValue: value }, withdrawable: "250.0", assetPositions: positions.map((p) => ({ type: "oneWay", position: p })) });
const BTC = { coin: "BTC", szi: "-0.5", leverage: { type: "cross", value: 20 }, entryPx: "70000.0", positionValue: "34000.0", unrealizedPnl: "1000.0", returnOnEquity: "0.5", liquidationPx: "90000.0", marginUsed: "1700.0", cumFunding: { allTime: "-5", sinceOpen: "12.5", sinceChange: "0" } };
const TSLA = { coin: "xyz:TSLA", szi: "2", leverage: { type: "isolated", value: 5 }, entryPx: "400.0", positionValue: "820.0", unrealizedPnl: "20.0", returnOnEquity: "0.1", liquidationPx: null, marginUsed: "164.0", cumFunding: { allTime: "0", sinceOpen: "-1.0", sinceChange: "0" } };

test("perps: each dex's margin and positions, largest first — side, mark, leverage and funding as the person reads them", () => {
  const { dexes, positions } = parsePerps([
    ["", CH([BTC])],
    ["xyz", CH([TSLA], "200.0")],
    ["flx", CH([], "0.0")],
    ["km", null],
  ]);
  assert.deepEqual(dexes, [
    { dex: "", value: 1000, free: 250, margin: 1700 },
    { dex: "xyz", value: 200, free: 250, margin: 164 },
  ], "an empty HIP-3 dex and one that did not answer are left out");
  assert.equal(positions[0].coin, "BTC");
  assert.equal(positions[0].side, "short");
  assert.equal(positions[0].size, 0.5);
  assert.equal(positions[0].mark, 68000);
  assert.deepEqual(positions[0].leverage, { n: 20, isolated: false });
  assert.equal(positions[0].funding, -12.5, "sinceOpen above zero is paid: shown as money out");
  assert.deepEqual(positions[1].leverage, { n: 5, isolated: true });
  assert.equal(positions[1].funding, 1);
});

test("orders: every dex's, once each, newest first; a market trigger has no limit price", () => {
  const order = (oid, timestamp, extra = {}) => ({ coin: "BTC", side: "A", limitPx: "71000.0", sz: "0.1", origSz: "0.3", oid, timestamp, orderType: "Limit", tif: "Gtc", reduceOnly: false, isTrigger: false, ...extra });
  const rows = parseOrders([[order(1, 10), order(2, 30, { orderType: "Stop Market", isTrigger: true, triggerPx: "65000", reduceOnly: true })], [order(1, 10), order(3, 20, { coin: "xyz:TSLA", side: "B" })]]);
  assert.deepEqual(rows.map((r) => r.oid), [2, 3, 1]);
  assert.equal(rows[0].type, "stopMarket");
  assert.equal(rows[0].price, null);
  assert.equal(rows[0].trigger, 65000);
  assert.equal(rows[2].filled.toFixed(6), "0.200000");
  assert.equal(rows[1].side, "buy");
});

test("trades: Hyperliquid's fee and RXN's added back together; spot fills left out", () => {
  const rows = parseTrades([
    { coin: "BTC", px: "70000", sz: "0.01", side: "B", time: 5, dir: "Open Long", closedPnl: "0.0", fee: "0.35", builderFee: "0.14", oid: 1, tid: 9, hash: "0x1", feeToken: "USDC" },
    { coin: "@107", px: "40", sz: "1", side: "B", time: 6, dir: "Buy", closedPnl: "0", fee: "0.01", oid: 2, tid: 8, hash: "0x2", feeToken: "HYPE" },
    { coin: "xyz:TSLA", px: "410", sz: "2", side: "A", time: 7, dir: "Close Long", closedPnl: "20.0", fee: "0.1", oid: 3, tid: 7, hash: "0x3", feeToken: "USDC" },
  ]);
  assert.deepEqual(rows.map((r) => [r.coin, r.direction, r.value, r.pnl]), [
    ["xyz:TSLA", "Close Long", 820, 20],
    ["BTC", "Open Long", 700, 0],
  ]);
  assert.equal(rows[1].fee.toFixed(2), "0.35");
  assert.equal(parseTrades({}), null);
});

test("funding: each hourly payment once across pages, newest first; the total as the account sees it", () => {
  const pay = (time, coin, usdc) => ({ time, hash: "0x0", delta: { type: "funding", coin, usdc, szi: "1", fundingRate: "0.0000125", nSamples: null } });
  const rows = parseFunding([[pay(1, "BTC", "-2.5"), pay(2, "ETH", "1.0")], [pay(2, "ETH", "1.0"), pay(3, "BTC", "-0.5")]]);
  assert.deepEqual(rows.map((r) => [r.time, r.coin, r.usd]), [
    [3, "BTC", -0.5],
    [2, "ETH", 1],
    [1, "BTC", -2.5],
  ]);
  assert.equal(fundingTotal(rows), -2);
  assert.equal(parseFunding([{}]), null);
});

test("money in and out: deposits in, withdrawals out with their fee, transfers by direction, perps ⇄ spot inside", () => {
  const e = (time, delta) => ({ time, hash: `0x${time}`, delta });
  const rows = parseMoves(
    [
      [
        e(1, { type: "deposit", usdc: "10.0" }),
        e(2, { type: "withdraw", usdc: "14.0", nonce: 1, fee: "1.0" }),
        e(3, { type: "internalTransfer", usdc: "3181.28", user: "0xf1c700000000000000000000000000002af13293", destination: ME, fee: "0.0" }),
        e(4, { type: "internalTransfer", usdc: "5.0", user: ME, destination: "0xf1c700000000000000000000000000002af13293", fee: "0.0" }),
        e(5, { type: "accountClassTransfer", usdc: "76103.62", toPerp: true }),
        e(6, { type: "spotTransfer", token: "PIP", amount: "0.5", usdcValue: "1.4088", user: "0xf1c700000000000000000000000000002485e297", destination: ME, fee: "0.0" }),
        e(7, { type: "spotGenesis", token: "PURR", amount: "1027672.0" }),
      ],
    ],
    ME.toUpperCase(),
  );
  assert.deepEqual(rows.map((r) => [r.time, r.kind, r.word, r.usd, r.amount]), [
    [6, "in", "received", 1.4088, "0.5 PIP"],
    [5, "inside", "toPerps", 76103.62, null],
    [4, "out", "sent", -5, null],
    [3, "in", "received", 3181.28, null],
    [2, "out", "withdrawal", -15, null],
    [1, "in", "deposit", 10, null],
  ]);
});

test("AGG: active outcomes held, largest first; signed out or another shape is none", () => {
  const view = parseAgg({
    wallet: ME,
    balance: { cashUsd: 12.5, availableUsd: 9.5, reservedUsd: 3, tokens: [{ symbol: "USDC", usd: 12.5, chains: [{ chainId: 8453, usd: 12.5 }] }], positionsUsd: 30 },
    positions: [
      { venueEventId: "e1", question: "Fed cuts in December?", image: "https://assets.agg.market/x.png", outcomes: [{ label: "Yes", totalSize: 40, totalValue: 22, unrealizedPnl: 2, unrealizedPnlPercent: 10 }, { label: "No", totalSize: 0, totalValue: 0, unrealizedPnl: 0 }] },
      { venueEventId: "e2", question: "BTC above 120k?", image: "https://elsewhere.example/x.png", outcomes: [{ label: "No", totalSize: 10, totalValue: 8, unrealizedPnl: -1, unrealizedPnlPercent: -11.1 }] },
    ],
  });
  assert.equal(view.cash, 12.5, "all the cash, what open orders hold included");
  assert.deepEqual(view.positions.map((p) => [p.question, p.outcome, p.value, p.pnlPct]), [
    ["Fed cuts in December?", "Yes", 22, 0.1],
    ["BTC above 120k?", "No", 8, -0.111],
  ]);
  assert.equal(view.positions[1].image, null, "pictures from AGG's own host only");
  assert.equal(parseAgg({ error: "Sign in." }), null);
});

test("AGG: the cash is the account route's own balance — as the route maps AGG's answer, not a shape made up here", async () => {
  assert.equal(parseAgg({ wallet: ME, balance: { cashUsd: 4.2, availableUsd: 4.2, reservedUsd: 0, tokens: [], positionsUsd: 0 }, positions: [] }).cash, 4.2);
  assert.equal(parseAgg({ wallet: ME, balance: { availableUsd: 3.1 }, positions: [] }).cash, 3.1, "what is free, where the total is not said");
  assert.equal(parseAgg({ wallet: ME, balance: { cashBalance: 12.5 }, positions: [] }).cash, 0, "the old paper account's field is not the route's");
  /* Where this tree holds AGG's server code (the open copy does not): the route's own mapping of AGG's recorded balances. */
  const funding = new URL("../predictions/agg/vendor/lib/predictions/funding.ts", import.meta.url);
  const recorded = new URL("../predictions/agg/vendor/lib/predictions/fixtures/agg-funding.json", import.meta.url);
  if (!existsSync(funding) || !existsSync(recorded)) return;
  const { mapLiveBalance } = await import(funding.href);
  const balance = mapLiveBalance(JSON.parse(readFileSync(recorded, "utf8")).balancesLive.body);
  assert.ok(balance.cashUsd > 0, "the recorded account holds cash");
  assert.equal(parseAgg({ wallet: ME, balance, positions: [] }).cash, balance.cashUsd);
});

test("AGG: money read on paper is marked paper — never passed off as dollars; real money read live is not", () => {
  const body = (extra) => ({ wallet: ME, balance: { cashUsd: 10000, availableUsd: 10000, reservedUsd: 0, tokens: [], positionsUsd: 0 }, positions: [{ venueEventId: "e1", question: "Fed cuts in December?", outcomes: [{ label: "Yes", totalSize: 40, totalValue: 22, unrealizedPnl: 2 }] }], ...extra });
  assert.equal(parseAgg(body({ appMode: "paper", balanceMode: "paper" })).paper, true, "AGG's «Paper trading»: the $10,000 is made up");
  assert.equal(parseAgg(body({ appMode: "live", balanceMode: "live" })).paper, false);
  assert.equal(parseAgg(body({ appMode: "unknown", balanceMode: "live" })).paper, false, "read live: real, whatever the status said");
  assert.equal(parseAgg(body({ appMode: "paper" })).paper, true, "an answer that does not say goes by AGG's mode");
  assert.equal(parseAgg(body({})).paper, true, "a mode not known is never called real");
});

test("AGG: the account is asked only for the wallet the session is — another address, or no session, asks nothing and sees nothing", async () => {
  const A = "0x00000000000000000000000000000000000000a1";
  const B = "0x00000000000000000000000000000000000000b2";
  const HELD = { balance: { cashUsd: 7, availableUsd: 7, reservedUsd: 0, tokens: [], positionsUsd: 0 }, positions: [{ venueEventId: "e1", question: "Fed cuts?", outcomes: [{ label: "Yes", totalSize: 5, totalValue: 3, unrealizedPnl: 0 }] }] };
  /* A site answering as RXN's routes do; every path asked is kept. */
  const site = (status, account = (wallet) => ({ ok: true, body: { wallet, ...HELD } })) => {
    const asked = [];
    const fetchImpl = async (url) => {
      asked.push(url);
      const wallet = new URL(url, "https://rxn.gg").searchParams.get("wallet");
      const answer = url.startsWith("/api/predictions/agg/status") ? status : url.startsWith("/api/predictions/agg/account") ? account(wallet) : { ok: false, body: {} };
      return { ok: answer.ok, status: answer.ok ? 200 : 409, json: async () => answer.body };
    };
    return { asked, fetchImpl };
  };
  const route = (url) => url.split("?")[0];

  const other = site({ ok: true, body: { account: true, wallet: A } });
  assert.equal(await readAgg(B, other.fetchImpl), null, "another wallet's session shows nothing");
  assert.deepEqual(other.asked.map(route), ["/api/predictions/agg/status"], "and the account route is never asked: no 409 in the console");

  const none = site({ ok: true, body: { account: true, wallet: null } });
  assert.equal(await readAgg(B, none.fetchImpl), null);
  assert.deepEqual(none.asked.map(route), ["/api/predictions/agg/status"], "no session: the same");

  const closed = site({ ok: true, body: { account: false, wallet: null } });
  assert.equal(await readAgg(A, closed.fetchImpl), null);
  assert.deepEqual(closed.asked.map(route), ["/api/predictions/agg/status"], "accounts not open here: the same");

  const down = site({ ok: false, body: {} });
  assert.equal(await readAgg(A, down.fetchImpl), null);
  assert.deepEqual(down.asked.map(route), ["/api/predictions/agg/status"], "status unanswered: nothing more");

  const own = site({ ok: true, body: { account: true, wallet: A } });
  const mine = await readAgg(A.toUpperCase().replace("0X", "0x"), own.fetchImpl);
  assert.equal(mine.cash, 7, "the session's own wallet: its account, whatever the address's case");
  assert.deepEqual(own.asked, ["/api/predictions/agg/status", `/api/predictions/agg/account?wallet=${A}`]);

  const crossed = site({ ok: true, body: { account: true, wallet: A } }, () => ({ ok: true, body: { wallet: B, ...HELD } }));
  assert.equal(await readAgg(A, crossed.fetchImpl), null, "an answer naming another wallet is never shown");

  const refused = site({ ok: true, body: { account: true, wallet: A } }, () => ({ ok: false, body: { error: { code: "NOT_LINKED" } } }));
  assert.equal(await readAgg(A, refused.fetchImpl), null, "a session ended between the two reads: nothing shown");
});

test("words: dollars, percentages, prices and markets as the page writes them", () => {
  assert.equal(usdWord(1234.567), "$1,234.57");
  assert.equal(usdWord(-12.3), "−$12.30");
  assert.equal(usdWord(5, { sign: true }), "+$5.00");
  assert.equal(usdWord(0.001, { sign: true }), "$0.00");
  assert.equal(usdWord(103446716.05, { compact: true }), "$103.45M");
  assert.equal(usdWord(null), "—");
  assert.equal(pctWord(0.0241), "+2.41%");
  assert.equal(pctWord(-0.5), "−50.00%");
  assert.equal(priceWord(77167.3), "77,167");
  assert.equal(priceWord(3.14159), "3.1416");
  assert.equal(priceWord(0.11466), "0.11466");
  assert.equal(coinWord("xyz:TSLA"), "TSLA");
  assert.equal(coinWord("BTC"), "BTC");
});

test("a unified account's perps margin stands inside its spot balance: its money is said once, a standard account's per dex", async () => {
  const STATE = { marginSummary: { accountValue: "40" }, withdrawable: "12", crossMarginSummary: { accountValue: "40" }, assetPositions: [] };
  const answers = (mode) => async (_url, init) => {
    const body = JSON.parse(init.body);
    const answer = {
      perpDexs: [null],
      userAbstraction: mode,
      clearinghouseState: STATE,
      spotClearinghouseState: { balances: [{ coin: "USDC", token: 0, total: "100", hold: "28" }] },
      spotMetaAndAssetCtxs: SPOT_META,
    }[body.type];
    return new Response(JSON.stringify(answer ?? null), { status: 200 });
  };
  const unified = await readAccountNow("0x1234567890abcdef1234567890abcdef12345678", answers("unifiedAccount"));
  assert.equal(unified.unified, true);
  assert.deepEqual(unified.mode, { kind: "unified", name: "unifiedAccount" }, "the mode itself, from the same answer");
  assert.deepEqual(unified.dexes, [], "not the $40 of margin again, beside the $100 it stands in");
  assert.deepEqual(unified.spot.map((r) => r.total), [100]);
  const margin = await readAccountNow("0x1234567890abcdef1234567890abcdef12345678", answers("portfolioMargin"));
  assert.equal(margin.unified, true, "portfolio margin keeps its money in spot too");
  assert.equal(margin.mode.kind, "portfolio", "and is said as portfolio margin, not as unified");
  const standard = await readAccountNow("0x1234567890abcdef1234567890abcdef12345678", answers("default"));
  assert.equal(standard.unified, false);
  assert.deepEqual(standard.mode, { kind: "standard", name: "default" });
  assert.deepEqual(standard.dexes.map((d) => d.value), [40]);
  const other = await readAccountNow("0x1234567890abcdef1234567890abcdef12345678", answers("dexAbstraction"));
  assert.equal(other.unified, false, "another word: its margin read as a standard account's");
  assert.deepEqual(other.mode, { kind: "other", name: "dexAbstraction" }, "and said by its own name");
  assert.equal(await readAccountNow("0x1234567890abcdef1234567890abcdef12345678", answers(null)), null, "an unread mode is never taken for standard");
});
