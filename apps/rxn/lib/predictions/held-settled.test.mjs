import { test } from "node:test";
import assert from "node:assert/strict";

import { FILLS_WINDOW, readSettledFills, settledViews } from "./held-settled.ts";

// What ended: Hyperliquid's own fills of an account, made up here in the venue's shape — a side bought,
// part sold, the rest settled.
const fills = [
  { coin: "#358930", px: "0.84742", sz: "14", side: "B", dir: "Buy", fee: "0.0", time: 1_000 },
  { coin: "#358930", px: "0.9", sz: "4", side: "A", dir: "Sell", fee: "0.0072", builderFee: "0.00072", time: 2_000 },
  { coin: "#358930", px: "1.0", sz: "10", side: "A", dir: "Settlement", fee: "0.014", time: 3_000 },
  { coin: "#358941", px: "0.4", sz: "30", side: "B", dir: "Buy", fee: "0.0", time: 1_500 },
  { coin: "#358941", px: "0.0", sz: "30", side: "A", dir: "Settlement", fee: "0.0", time: 3_500 },
  /* Still held: never «ended», whatever its fills say. */
  { coin: "#358950", px: "0.5", sz: "20", side: "B", dir: "Buy", fee: "0.0", time: 1_000 },
  /* A perp's fill: not an outcome. */
  { coin: "BTC", px: "90000", sz: "0.01", side: "B", dir: "Open Long", fee: "0.3", time: 1_000 },
];

test("a settled side's result is the whole position's: sales and the settlement, less what buying cost — a loss as a figure too", () => {
  const names = { "#358930": { title: "Los Angeles Lakers vs Utah Jazz", side: "LAL", eventId: "o35893" } };
  const [lost, won] = settledViews(fills, new Set(["#358950"]), names);
  assert.equal(won.coin, "#358930");
  assert.equal(won.outcome, 35893);
  assert.deepEqual([won.title, won.side, won.eventId], ["Los Angeles Lakers vs Utah Jazz", "LAL", "o35893"]);
  assert.equal(won.won, true);
  assert.equal(won.known, true, "every share that left came in by a buy in sight");
  assert.equal(won.shares, 10);
  const cost = 14 * 0.84742;
  /* Hyperliquid's `fee` holds the builder's: counted once. */
  const brought = 4 * 0.9 - 0.0072 + 10 - 0.014;
  assert.ok(Math.abs(won.cost - cost) < 1e-9);
  assert.ok(Math.abs(won.brought - brought) < 1e-9);
  assert.ok(Math.abs(won.result - (brought - cost)) < 1e-9);
  assert.equal(lost.won, false);
  assert.equal(lost.title, null, "a name this device never showed is not made up");
  assert.ok(Math.abs(lost.result + 12) < 1e-9);
  assert.ok(lost.resultPct < 0);
  assert.equal(lost.at > won.at, true, "newest first");
});

test("no settlement, or still held: nothing ended; any other answer is nothing", () => {
  assert.deepEqual(settledViews(fills.filter((f) => !/Settlement/.test(f.dir)), new Set()), []);
  assert.deepEqual(settledViews(fills, new Set(["#358930", "#358941"])), []);
  assert.deepEqual(settledViews(null, new Set()), []);
  assert.equal(settledViews(fills, new Set(), {}, 1).length, 1);
});

// Hyperliquid answers `userFills` with an account's latest 2,000 fills of every market: an active trader's buy of a side
// falls out of it. A side whose buys are not all in sight is won or lost by its settlement, its result never guessed.
const busy = (n, from) => Array.from({ length: n }, (_, i) => ({ coin: "BTC", px: "90000", sz: "0.001", side: i % 2 ? "A" : "B", dir: "Open Long", fee: "0.01", time: from + i, tid: from + i }));

test("a cut window: the side's buy is out of it — no «Lost $0.00», no win of the whole payout: won or lost, result unknown", () => {
  /* Won 10 shares at a dollar, bought out of sight: without the check, a $10 win on nothing. */
  const winCut = [{ coin: "#358930", px: "1.0", sz: "10", side: "A", dir: "Settlement", fee: "0.0", time: 9_000 }];
  /* Lost, bought out of sight: without the check, «Lost $0.00». */
  const lossCut = [{ coin: "#358941", px: "0.0", sz: "30", side: "A", dir: "Settlement", fee: "0.0", time: 9_500 }];
  /* Part of the buys in sight: 4 of the 14 that left. */
  const someCut = [
    { coin: "#358950", px: "0.6", sz: "4", side: "B", dir: "Buy", fee: "0.0", time: 8_000 },
    { coin: "#358950", px: "1.0", sz: "14", side: "A", dir: "Settlement", fee: "0.0", time: 9_800 },
  ];
  const views = settledViews([...winCut, ...lossCut, ...someCut], new Set());
  assert.equal(views.length, 3);
  for (const v of views) {
    assert.equal(v.known, false, v.coin);
    assert.equal(v.result, null, `${v.coin}: no figure`);
    assert.equal(v.resultPct, null);
    assert.equal(v.cost, null);
    assert.equal(v.brought, null);
  }
  assert.deepEqual(views.map((v) => [v.coin, v.won]), [["#358950", true], ["#358941", false], ["#358930", true]], "won or lost by the settlement itself");
});

test("a sale out of sight — more bought than left — is unknown too; a fee taken in shares is not", () => {
  const saleCut = [
    { coin: "#358930", px: "0.5", sz: "20", side: "B", dir: "Buy", fee: "0.0", time: 1_000 },
    { coin: "#358930", px: "1.0", sz: "10", side: "A", dir: "Settlement", fee: "0.0", time: 3_000 },
  ];
  assert.equal(settledViews(saleCut, new Set())[0].known, false);
  /* A buy's fee taken in the side's own shares: 20 bought, 19.99 came in, 19.99 settled. */
  const feeInShares = [
    { coin: "#358930", px: "0.5", sz: "20", side: "B", dir: "Buy", fee: "0.01", feeToken: "+35893", time: 1_000 },
    { coin: "#358930", px: "1.0", sz: "19.99", side: "A", dir: "Settlement", fee: "0.0", time: 3_000 },
  ];
  const [v] = settledViews(feeInShares, new Set());
  assert.equal(v.known, true);
  assert.ok(Math.abs(v.cost - 10) < 1e-9, "the dollars paid were the fill's");
  assert.ok(Math.abs(v.result - (19.99 - 10)) < 1e-9);
});

test("a full window with a side short: its buys are read before the window, nearest first, a few pages at most", async () => {
  const BUY = { coin: "#358930", px: "0.4", sz: "10", side: "B", dir: "Buy", fee: "0.0", time: 50_000, tid: 1 };
  const SETTLE = { coin: "#358930", px: "1.0", sz: "10", side: "A", dir: "Settlement", fee: "0.0", time: 200_000_000, tid: 2 };
  /* The window: the settlement and 1,999 perp fills after the buy — the buy is out of it. */
  const window = [SETTLE, ...busy(FILLS_WINDOW - 1, 100_000_000)];
  const asked = [];
  const info = async (body) => {
    asked.push(body);
    if (body.type === "userFills") return window;
    if (body.type === "userFillsByTime") return [BUY, ...busy(3, 60_000)].filter((f) => f.time >= body.startTime && f.time <= body.endTime);
    throw new Error("not asked");
  };
  assert.equal(settledViews(window, new Set())[0].known, false, "the window alone: unknown");
  const all = await readSettledFills("0x0000000000000000000000000000000000000001", info);
  const [v] = settledViews(all, new Set());
  assert.equal(v.known, true, "the buy found before the window");
  assert.ok(Math.abs(v.result - 6) < 1e-9);
  const back = asked.filter((b) => b.type === "userFillsByTime");
  assert.ok(back.length >= 1 && back.length <= 3, `${back.length} pages`);
  assert.equal(back[0].endTime, 100_000_000, "from the window's oldest fill back");
  assert.equal(back[0].startTime, 100_000_000 - 86_400_000, "a day first");
});

test("a window not full, or none short: nothing more is read; a side still short after the pages stays unknown", async () => {
  let more = 0;
  const reader = (window, back = []) => async (body) => {
    if (body.type === "userFills") return window;
    more += 1;
    return back;
  };
  await readSettledFills("0x1", reader([{ coin: "#358930", px: "1.0", sz: "10", side: "A", dir: "Settlement", time: 5 }]));
  assert.equal(more, 0, "under 2,000: the whole history");
  await readSettledFills("0x1", reader([...fills, ...busy(FILLS_WINDOW, 10_000)]));
  assert.equal(more, 0, "every settled side adds up");
  const cut = [{ coin: "#358930", px: "1.0", sz: "10", side: "A", dir: "Settlement", time: 900_000_000 }, ...busy(FILLS_WINDOW - 1, 800_000_000)];
  const all = await readSettledFills("0x1", reader(cut, busy(FILLS_WINDOW, 1)));
  assert.equal(more, 3, "three pages at most");
  assert.equal(settledViews(all, new Set())[0].known, false);
  await assert.rejects(readSettledFills("0x1", async () => ({ error: "x" })));
});
