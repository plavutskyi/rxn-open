import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

import { gatePass, gateWords, isGateProblem, setOrderGate } from "../order-gate.ts";
import { riskState, setDaySource, startDeskGate, useDeskRisk } from "../prodom/risk.ts";
import { useProHand } from "../prodom/hand.ts";
import { createDay } from "./tools/day.ts";
import { problemWords } from "./words.ts";

/**
 * The pro desk's risk limits over the terminal's ticket in its window. The desk's books and charts asked the
 * limits before each order, but the ticket beside them sent through the trade tools alone: at the loss limit, the shield
 * red, a ticket order went with nothing in its way. A page's own gate now stands in the one check every order that adds
 * risk passes before it is signed — the trade tools' day check for the live account, the paper account's own check for
 * Demo — so whatever the page sends asks it.
 */

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const BUY = { kind: "perp", coin: "BTC", side: "buy", size: 0.01, price: 97_000 };
const gateRefusal = (mode, order) => gatePass(mode, order ? [order] : null).problem;

/** The trade tools' day check with no day limit of the account's own: what a ticket's order asks before it is signed. */
function dayCheck() {
  const asked = [];
  const day = createDay({ info: async (body) => (asked.push(body), []), user: () => "0x0000000000000000000000000000000000000001", now: () => Date.UTC(2026, 10, 22, 12) });
  return { day, asked };
}

test("no gate on the page: every order goes as it always did", async () => {
  const { day } = dayCheck();
  assert.equal(gateRefusal("live", BUY), null);
  assert.deepEqual(await day.problems({ opens: true, valueUsd: 970, leverage: 5, order: BUY }), []);
});

test("the desk's gate stands: a ticket's order that adds risk is refused before it is signed, in the desk's words", async () => {
  const asks = [];
  const release = setOrderGate({ ask: (mode, orders) => (asks.push([mode, orders?.[0]?.coin ?? null]), "DAY_LOSS"), words: (code) => `limit ${code}` });
  try {
    const { day, asked } = dayCheck();
    const problems = await day.problems({ opens: true, valueUsd: 970, leverage: 5, order: BUY });
    assert.deepEqual(problems, ["page:DAY_LOSS"], "the old rule: the ticket's order went at the loss limit");
    assert.deepEqual(asks, [["live", "BTC"]], "asked with the order, for the live account");
    assert.equal(asked.length, 0, "a refusal the page made needs no read of the day");
    /* Said as the terminal says a refusal: the page's own words. */
    assert.equal(problemWords("page:DAY_LOSS"), "limit DAY_LOSS");
    assert.equal(isGateProblem("page:TRADES"), true);
    assert.equal(isGateProblem("DAY_LOSS"), false, "the account's own day limit keeps its words");
    /* A way out never asks: a close, a reduce-only order. */
    assert.deepEqual(await day.problems({ opens: false, valueUsd: 970, order: BUY }), []);
    assert.equal(asks.length, 1);
    /* An action the gate cannot weigh by its size (an outcome's share): asked with no order — what stops all still stops it. */
    assert.deepEqual(await day.problems({ opens: true, valueUsd: 10, leverage: null }), ["page:DAY_LOSS"]);
    assert.deepEqual(asks.at(-1), ["live", null]);
  } finally {
    release();
  }
  assert.equal(gateRefusal("live", BUY), null, "the page that set it let go: nothing left standing");
  assert.equal(gateWords("page:DAY_LOSS"), null);
});

test("a gate that cannot answer opens nothing; a gate let go by another page's release stays", () => {
  const release = setOrderGate({
    ask: () => {
      throw new Error("not read");
    },
    words: (code) => code,
  });
  assert.equal(gateRefusal("paper", BUY), "page:UNREAD");
  const second = setOrderGate({ ask: () => null, words: (code) => code });
  release();
  assert.equal(gateRefusal("paper", BUY), null, "the second gate stands and lets it go");
  second();
});

test("every action of the trade tools that adds risk carries all of its orders to the gate; Demo's paper account asks it last", () => {
  const tools = read("./tools/tools.ts");
  const carried = [...tools.matchAll(/await day\.gated\(\{[^\n]*\}/g)].map((m) => m[0]);
  /* The ticket's order (a flip and a chase's first among them), a chase's step, a TWAP — each with its order. */
  assert.equal(carried.filter((c) => /order: \{ kind: 'perp', coin: (listed|market)\.coin, side: request\.side === 'long' \? \('buy' as const\) : \('sell' as const\), size: /.test(c)).length, 3);
  /* A scale: every rung; a grid's batch: every order that opens; a TWAP: its slices; a chase's step: placed again. */
  assert.match(tools, /orders: ladder\.rungs\.map\(\(rung\) => \(\{ kind: 'perp' as const, coin: listed\.coin, side: request\.side === 'long' \? \('buy' as const\) : \('sell' as const\), size: Number\(rung\.size\), price: Number\(rung\.price\) \}\)\)/);
  assert.match(tools, /orders: opening\.map\(\(o\) => \(\{ kind: 'perp' as const, coin: market\.coin, side: o\.side, size: o\.size, price: o\.price \}\)\)/);
  assert.match(tools, /price: mid, count: twapSlices\(request\.minutes\) \}/);
  assert.match(tools, /step: request\.step === true \}, dexOfCoin\(market\.coin\), true\);/);
  /* Stopped before signing — the engine's preflight, leverage, the venue's refusal before signing: the hold let go. */
  assert.equal((tools.match(/settled\(gate\.release, /g) ?? []).length, 5, "the ticket's order, a scale, a chase's step, a grid's batch, a TWAP");
  assert.equal((tools.match(/settledQuote\(gate\.release, quote\)/g) ?? []).length, 6);
  assert.match(read("./tools/spot.ts"), /deps\.dayGate\(\{ opens: buying, valueUsd: quote\.notional, leverage: null, order: \{ kind: 'spot', coin: pair\.coin, side: request\.side, size: quote\.sizeNumber, price: quote\.average \?\? Number\(quote\.price\) \}, moved: live\.moved === true \}\)/);
  assert.match(read("./tools/day.ts"), /const pass = action\.opens && action\.moved !== true && action\.step !== true \? gatePass\('live', gateOrders\(action\)\) : null;\n    if \(pass\?\.problem\) return \{ problems: \[pass\.problem\], release: NOTHING \};\n    const verdict = await check\(action, dex, paced\)/);
  const practice = read("../practice/engine.ts");
  assert.match(practice, /if \(marginShort\(draft, book, summarize\(\)\)\) return 'insufficient_margin';\n  return pageRefused\(draft, book, value\);\n\}/, "the paper account's check: last, once every other check passed");
  assert.match(practice, /if \(!orderOpens\(\{ held, isBuy: side === 'buy', size, reduceOnly: draft\.params\.reduce_only === true \}\)\) return null;\n  return pageSays\(\{ kind: 'perp', coin: book\.instrument\.id, side, size, price: value \/ size \}\) \? null : 'not_offered';/, "only an entry that opens or adds asks, as a live order asks only when it opens");
  assert.match(practice, /if \(movedPlacing \|\| stepPlacing \|\| draft\.action !== 'perp_order' \|\| !draft\.size\) return null;/, "an order placed again is not asked again");
  assert.match(read("../practice/algos.ts"), /if \(!pageAllowsRun\(coin, sideOf\(side\), coins, mid, slices\)\) return 'REFUSED';/, "Demo's TWAP weighed whole as it starts");
});

test("the desk sets its gate on every page of it, with Demo's hand kept running", () => {
  const links = read("../../components/workspace/DeskLinks.tsx");
  assert.match(links, /usePaperHand\(demo\);/);
  assert.match(links, /useEffect\(\(\) => startDeskGate\(\(why\) => say\.current\(why\)\), \[\]\);/);
  assert.match(read("../../components/workspace/Popout.tsx"), /<DeskLinks \/>/, "a window out on another monitor too");
});

const NONE = { orders: [], stops: [], position: null, exitRate: 0, pending: [] };
const filledN = (n) => Array.from({ length: n }, (_, i) => ({ time: Date.now() - 1_000 - i, order: i + 1, result: 0, trade: true }));
function desk(limits, fills = [], holdings = {}) {
  useDeskRisk.setState({ loaded: true, limits: { dayLossUsd: null, tradesPerDay: null, maxPositionUsd: null, ...limits }, sent: { live: [], paper: [] } });
  setDaySource("live", { fills, open: () => 0 });
  useProHand.setState({ liveHoldings: holdings, paperHoldings: holdings });
}

test("the desk's own gate over the ticket: at the loss limit the trade tools refuse a ticket's order in the desk's words; a close goes", async () => {
  desk({ dayLossUsd: 100 }, [{ time: Date.now() - 1_000, order: 1, result: -100, trade: true }]);
  const release = startDeskGate((why) => `desk ${why}`);
  try {
    const day = createDay({ info: async () => [], user: () => "0x0000000000000000000000000000000000000001", now: () => Date.now() });
    const problems = await day.problems({ opens: true, valueUsd: 970, leverage: 5, order: BUY });
    assert.deepEqual(problems, ["page:DAY_LOSS"], "the old rule: the ticket's order went at the loss limit, the shield red beside it");
    assert.equal(problemWords(problems[0]), "desk DAY_LOSS");
    assert.deepEqual(await day.problems({ opens: false, valueUsd: 970, order: BUY }), [], "a close, a reduce-only order: never asked");
    /* The largest position, for a ticket's order too: the market's position and resting orders as the hands tell them. */
    desk({ maxPositionUsd: 1_000 }, [], { "perp:BTC": { ...NONE, position: { size: 0.009, entry: 97_000, liquidation: null } } });
    assert.deepEqual(await day.problems({ opens: true, valueUsd: 970, leverage: 5, order: BUY }), ["page:MAX_SIZE"]);
    assert.deepEqual(await day.problems({ opens: true, valueUsd: 97, leverage: 5, order: { ...BUY, coin: "ETH", price: 3_000 } }), [], "another market, room under the limit");
  } finally {
    release();
  }
});

/* ------------------------------------------------------------------ an action of many orders -- */

const rungs = (n, coin = "BTC") => Array.from({ length: n }, (_, i) => ({ kind: "perp", coin, side: "buy", size: 0.001, price: 97_000 - i * 10 }));

test("a scale of twenty rungs under a limit of ten trades is refused whole by the trade tools' check", async () => {
  desk({ tradesPerDay: 10 });
  const release = startDeskGate((why) => `desk ${why}`);
  try {
    const day = createDay({ info: async () => [], user: () => "0x0000000000000000000000000000000000000001", now: () => Date.now() });
    const twenty = await day.gated({ opens: true, valueUsd: 1_940, leverage: 5, orders: rungs(20) });
    assert.deepEqual(twenty.problems, ["page:TRADES"], "the old gate weighed a scale as one order: twenty rungs went under a limit of ten");
    assert.equal(riskState("live").day.trades, 0, "refused: nothing on its way");
    /* Ten rungs go, each on its way at once: the next single order is refused. */
    const ten = await day.gated({ opens: true, valueUsd: 970, leverage: 5, orders: rungs(10) });
    assert.deepEqual(ten.problems, []);
    assert.equal(riskState("live").day.trades, 10);
    assert.deepEqual(await day.problems({ opens: true, valueUsd: 970, leverage: 5, order: BUY }), ["page:TRADES"]);
    /* The ten stopped before signing: let go, and the room is back. */
    ten.release();
    assert.equal(riskState("live").day.trades, 0);
  } finally {
    release();
  }
});

test("a TWAP is every slice it comes to; a grid's batch every order that opens", async () => {
  desk({ tradesPerDay: 10 }, filledN(5));
  const release = startDeskGate((why) => why);
  try {
    const day = createDay({ info: async () => [], user: () => "0x0000000000000000000000000000000000000001", now: () => Date.now() });
    /* Five minutes: ten slices, at five trades of ten. */
    assert.deepEqual((await day.gated({ opens: true, valueUsd: 970, leverage: 5, order: { ...BUY, count: 10 } })).problems, ["page:TRADES"]);
    assert.deepEqual((await day.gated({ opens: true, valueUsd: 970, leverage: 5, order: { ...BUY, count: 5 } })).problems, []);
    desk({ tradesPerDay: 10 }, filledN(5));
    assert.deepEqual((await day.gated({ opens: true, valueUsd: 600, orders: rungs(6, "SOL") })).problems, ["page:TRADES"], "six orders of a grid at five of ten");
  } finally {
    release();
  }
});

test("the account's day limit refusing after the gate lets the gate's hold go: a refused order is no order on its way", async () => {
  desk({ tradesPerDay: 10 }, filledN(9));
  const release = startDeskGate((why) => why);
  try {
    /* The account's own limit: leverage up to 3. */
    const day = createDay({ info: async () => [], user: () => "0x0000000000000000000000000000000000000001", now: () => Date.now(), limit: () => ({ lossUsd: null, volumeUsd: null, leverage: 3 }) });
    const refused = await day.gated({ opens: true, valueUsd: 970, leverage: 10, order: BUY });
    assert.equal(refused.problems.length, 1);
    assert.equal(isGateProblem(refused.problems[0]), false, "the account's own day limit refused it");
    assert.equal(riskState("live").day.trades, 9, "the old rule: the gate wrote it on its way before the day limit refused it, and the next order was refused for nothing");
    assert.deepEqual((await day.gated({ opens: true, valueUsd: 970, leverage: 2, order: BUY })).problems, []);
    assert.equal(riskState("live").day.trades, 10);
  } finally {
    release();
  }
});

test("a chase's step is no new order: not asked again at the trades limit; the day limit still asks", async () => {
  desk({ tradesPerDay: 10 }, filledN(10));
  const release = startDeskGate((why) => why);
  try {
    const day = createDay({ info: async () => [], user: () => "0x0000000000000000000000000000000000000001", now: () => Date.now(), limit: () => ({ lossUsd: null, volumeUsd: null, leverage: 3 }) });
    assert.deepEqual(await day.problems({ opens: true, valueUsd: 970, leverage: 2, order: BUY }), ["page:TRADES"], "a new order at the limit");
    assert.deepEqual(await day.problems({ opens: true, valueUsd: 970, leverage: 2, order: BUY, step: true }), [], "the old rule: the step asked as a new order, and the chase stopped half filled");
    assert.equal(riskState("live").day.trades, 10, "a step is no new order on its way");
    assert.equal((await day.problems({ opens: true, valueUsd: 970, leverage: 10, order: BUY, step: true })).length, 1, "the account's day limit still asks");
  } finally {
    release();
  }
});

test("a gate's hold is let go once at most; a gate with no hold of its own still answers", () => {
  const holds = [];
  const release = setOrderGate({ ask: () => null, hold: (mode, orders) => (holds.push(orders.length), () => holds.push("let go")), words: (code) => code });
  try {
    const pass = gatePass("live", rungs(3));
    assert.equal(pass.problem, null);
    pass.release();
    pass.release();
    assert.deepEqual(holds, [3, "let go"]);
  } finally {
    release();
  }
  const bare = setOrderGate({ ask: () => null, words: (code) => code });
  assert.equal(gatePass("live", [BUY]).problem, null);
  bare();
});
