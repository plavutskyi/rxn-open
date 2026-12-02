import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

import { askDesk, holdDesk, noteExit, noteSent, riskState, riskWhy, setDaySource, useDeskRisk } from "./risk.ts";
import { useProHand } from "./hand.ts";

/**
 * The desk's risk limits as the page holds them: one rule for a book's click, the chart's and every order the
 * page sends any other way — the ticket's among them — and the trades limit counting every order that may still be a
 * trade: filled, resting, on its way.
 */

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const NONE = { orders: [], stops: [], position: null, exitRate: 0, pending: [] };

function reset(limits, fills = [], holdings = {}) {
  useDeskRisk.setState({ loaded: true, limits: { dayLossUsd: null, tradesPerDay: null, maxPositionUsd: null, ...limits }, sent: { live: [], paper: [] } });
  setDaySource("live", { fills, open: () => 0 });
  setDaySource("paper", { fills, open: () => 0 });
  useProHand.setState({ liveHoldings: holdings, paperHoldings: holdings });
}

const filled = (n) => Array.from({ length: n }, (_, i) => ({ time: Date.now() - 1_000 - i, order: i + 1, result: 0, trade: true }));
const limit = (price) => ({ kind: "limit", side: "buy", price: String(price), size: "0.01", usd: price / 100 });
/** The page's gate as `order-gate.ts` asks it: the answer, and the action held at once when it goes. */
const pass = (mode, orders) => {
  const why = askDesk(mode, orders);
  return why ?? (holdDesk(mode, orders), null);
};

test("trades a day: nine of ten filled, five post-only clicks one after another — one goes, the rest are refused", () => {
  reset({ tradesPerDay: 10 }, filled(9));
  let went = 0;
  for (let i = 0; i < 5; i += 1) {
    if (pass("live", [{ kind: "perp", coin: "BTC", side: "buy", size: 0.01, price: 97_000 - i }])) continue;
    went += 1;
  }
  assert.equal(went, 1, "the old rule counted only filled orders: all five went, and filled to fourteen");
  assert.equal(riskState("live").block, "TRADES");
  /* The account shows the one resting: still one, not two. */
  useProHand.setState({ liveHoldings: { "perp:BTC": { ...NONE, orders: [{ oid: 1, side: "buy", price: 97_000, size: 0.01 }] } } });
  assert.equal(riskState("live").day.trades, 10);
});

test("orders resting on any market count: a limit on ETH holds the trades limit for a click on BTC", () => {
  reset({ tradesPerDay: 3 }, filled(1), { "perp:ETH": { ...NONE, orders: [{ oid: 7, side: "sell", price: 3_100, size: 1 }], stops: [{ oid: 8, kind: "sl", side: "sell", trigger: 2_900, size: 1, reduceOnly: true }, { oid: 9, kind: "stop", side: "buy", trigger: 3_200, size: 1, reduceOnly: false }] } });
  /* One filled, a resting limit and a stop that opens: three; the stop-loss is the way out and not counted. */
  assert.equal(riskState("live").day.trades, 3);
  assert.equal(riskWhy("live", limit(97_000), "perp", NONE), "TRADES");
  /* A way out still goes. */
  assert.equal(riskWhy("live", { kind: "market", side: "sell", price: 96_000, size: "0.01", usd: 960, reduceOnly: true }, "perp", NONE), null);
});

test("a way out the book sends is on its way from the press: a close at nine of ten holds the next click", () => {
  reset({ tradesPerDay: 10 }, filled(9));
  noteExit("live", { kind: "market", side: "sell", price: 96_000, size: "0.01", usd: 960, reduceOnly: true }, "perp");
  assert.equal(riskState("live").day.trades, 10, "the close on its way: a trade already");
  /* An order that adds risk is noted where the gate lets it go, never twice. */
  reset({ tradesPerDay: 10 }, filled(8));
  noteExit("live", limit(97_000), "perp");
  assert.equal(riskState("live").day.trades, 8, "not noted by the book");
  assert.equal(askDesk("live", [{ kind: "perp", coin: "BTC", side: "buy", size: 0.01, price: 97_000 }]), null);
  assert.equal(riskState("live").day.trades, 8, "asking holds nothing");
  holdDesk("live", [{ kind: "perp", coin: "BTC", side: "buy", size: 0.01, price: 97_000 }]);
  assert.equal(riskState("live").day.trades, 9, "noted once, by the gate's hold");
  noteSent("paper");
  assert.equal(riskState("paper").day.trades, 9, "each mode its own");
});

/* The same gate over the ticket's orders through the trade tools: `lib/trading/order-gate.test.mjs`. */

test("the books and the chart say the limits in one way, and note only their ways out", () => {
  const pro = read("../../components/prodom/ProDom.tsx");
  const chart = read("../../components/workspace/windows/ChartTrade.tsx");
  for (const [name, src] of [["book", pro], ["chart", chart]]) {
    assert.doesNotMatch(src, /noteSent\(/, `${name}: an order that adds risk is noted by the gate, never after its answer`);
    assert.match(src, /noteExit\(/, `${name}: a way out is noted as it goes`);
    assert.match(src, /riskWords\(t, fmtUsd, why, /, `${name}: the limits' words, one way`);
  }
});

test("an action is every order it places: a scale of twenty at no trades of ten is refused; ten go and hold the next", () => {
  reset({ tradesPerDay: 10 });
  const rungs = (n) => Array.from({ length: n }, (_, i) => ({ kind: "perp", coin: "BTC", side: "buy", size: 0.001, price: 97_000 - i }));
  assert.equal(askDesk("live", rungs(20)), "TRADES", "the old gate weighed the first rung alone");
  assert.equal(pass("live", rungs(10)), null);
  assert.equal(riskState("live").day.trades, 10, "all ten on their way");
  assert.equal(askDesk("live", rungs(1)), "TRADES");
});

test("the largest position weighs every order of an action on a side together", () => {
  reset({ maxPositionUsd: 1_000 });
  const four = [1_000, 990, 980, 970].map((price) => ({ kind: "perp", coin: "SOL", side: "buy", size: 0.3, price }));
  assert.equal(askDesk("live", four), "MAX_SIZE", "each alone $300; the four $1 200");
  assert.equal(askDesk("live", four.slice(0, 3)), null);
});

test("a hold let go takes the action back: what stopped before it was signed is no order on its way", () => {
  reset({ tradesPerDay: 10 }, filled(8));
  const release = holdDesk("live", [{ kind: "perp", coin: "BTC", side: "buy", size: 0.01, price: 97_000, count: 2 }]);
  assert.equal(riskState("live").day.trades, 10);
  release();
  assert.equal(riskState("live").day.trades, 8);
  release();
  assert.equal(riskState("live").day.trades, 8, "once");
  const exit = noteSent("paper");
  assert.equal(riskState("paper").day.trades, 9);
  exit();
  assert.equal(riskState("paper").day.trades, 8);
});

test("a running TWAP's slices still to come count as orders that may still fill", () => {
  reset({ tradesPerDay: 10 }, filled(2));
  setDaySource("live", { fills: filled(2), open: () => 0, ahead: () => 8 });
  assert.equal(riskState("live").day.trades, 10);
  assert.equal(riskState("live").block, "TRADES", "the old count: two filled, eight more on their way unseen");
  /* A source that cannot tell counts none, never breaks the day. */
  setDaySource("live", {
    fills: filled(2),
    open: () => 0,
    ahead: () => {
      throw new Error("not read");
    },
  });
  assert.equal(riskState("live").day.trades, 2);
});

test("an open result that cannot be told leaves the day unread: a spot coin's price at midnight not known yet", () => {
  reset({ dayLossUsd: 100 });
  setDaySource("live", { fills: [], open: () => null });
  assert.equal(riskState("live").day, null);
  assert.equal(riskState("live").block, "UNREAD", "not read is not zero");
  setDaySource("live", { fills: [], open: () => -150 });
  assert.equal(riskState("live").block, "DAY_LOSS");
});
