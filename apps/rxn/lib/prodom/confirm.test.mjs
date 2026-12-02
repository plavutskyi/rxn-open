import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

import { keptOn, keptOver, yesStands, yesStandsOn } from "./confirm.ts";

/**
 * An order book's question survives no switch between Demo and Live: «Place?» opened in Demo, the person switched to
 * Live and pressed Place — a real order went. The question remembers its mode; a switch drops it; a yes from the other
 * mode sends nothing.
 */

/** The window's question and yes as `ProDom.tsx` runs them, with the hands it would send through. */
function windowOf() {
  const sent = { paper: 0, live: 0 };
  const said = [];
  let demo = true;
  let pending = null;
  return {
    sent,
    said,
    get pending() {
      return pending;
    },
    ask: () => (pending = { act: "place", text: "Buy 0.01 BTC", demo }),
    /* The mode switch, and the window's effect on it. */
    switchTo: (next) => {
      demo = next;
      pending = keptOver(pending, demo);
    },
    /* The yes kept by an old render (the button's click, Enter): the question as it stood then. */
    go: (now) => {
      pending = null;
      if (!yesStands(now, demo)) return said.push("confirm.modeChanged");
      sent[demo ? "paper" : "live"] += 1;
    },
  };
}

test("asked in Demo, switched to Live: the question is gone, and a yes kept from before sends nothing", () => {
  const w = windowOf();
  const asked = w.ask();
  w.switchTo(false);
  assert.equal(w.pending, null, "the switch drops the question");
  w.go(asked);
  assert.deepEqual(w.sent, { paper: 0, live: 0 }, "no real order from a paper question");
  assert.deepEqual(w.said, ["confirm.modeChanged"], "and the window says why");
});

test("asked and answered in one mode: the order goes through that mode's hand; a question of this mode outlives no switch back", () => {
  const w = windowOf();
  w.go(w.ask());
  assert.deepEqual(w.sent, { paper: 1, live: 0 });
  w.switchTo(false);
  w.go(w.ask());
  assert.deepEqual(w.sent, { paper: 1, live: 1 });
  const live = w.ask();
  w.switchTo(true);
  w.switchTo(false);
  assert.equal(w.pending, null, "Live → Demo → Live: the question went with the first switch");
  assert.equal(yesStands(live, false), true, "a question is of its mode alone");
  assert.equal(yesStands(live, true), false);
  assert.equal(yesStands(null, true), false);
  assert.equal(keptOver(live, false), live, "nothing switched: it stays");
});

test("the window: every question carries its mode, a switch drops it, and the yes checks it", () => {
  const pro = readFileSync(new URL("../../components/prodom/ProDom.tsx", import.meta.url), "utf8");
  assert.match(pro, /type Pending = Readonly<\{ act: 'place' \| 'close' \| 'reverse'; plan: Exclude<ProPlan, \{ kind: 'refuse' \}>; text: string; key: number; demo: boolean; first\?: boolean \}>;/);
  const asks = [...pro.matchAll(/setPending\(\{[^}]*\}\)/g)].map((m) => m[0]);
  assert.equal(asks.length, 2, "a press's order, and Close or Reverse");
  for (const ask of asks) assert.match(ask, /, demo \}\)$/, ask);
  assert.match(pro, /useEffect\(\(\) => setPending\(\(was\) => keptOver\(was, demo\)\), \[demo\]\);/);
  assert.match(pro, /const go = \(now: Pending\) => \{\n    setPending\(null\);\n    if \(!yesStands\(now, demo\)\) return say\(t\('confirm\.modeChanged'\), 'info'\);/, "the yes refuses in the other mode before any hand is asked");
});

/**
 * A chart's question and its market: the chart window keeps its hand while its colour moves it to another market
 * — «Buy 0.32 ETH at market», asked; the person clicks BTC in the quotes of the same colour; Place or Enter used to buy
 * 0.32 BTC at the market. The question remembers its market: moving drops it, and a yes kept from before sends nothing.
 */
function chartOf() {
  const sent = [];
  const said = [];
  const demo = false;
  let market = "perp:ETH";
  let pending = null;
  return {
    sent,
    said,
    get pending() {
      return pending;
    },
    ask: () => (pending = { act: "place", text: "Buy 0.32 ETH at market", size: 0.32, demo, target: market }),
    /* The colour moves the chart, and the window's effect on it. */
    moveTo: (next) => {
      market = next;
      pending = keptOn(pending, demo, market);
    },
    /* The yes kept by an old render (the button's click, Enter): sent through the hand on the market the chart shows now. */
    go: (now) => {
      pending = null;
      if (!yesStandsOn(now, demo, market)) return said.push(now.demo !== demo ? "confirm.modeChanged" : "chartTrade.marketChanged");
      sent.push(`${now.size} ${market}`);
    },
  };
}

test("asked on ETH, the chart moved to BTC: the question is gone, and a yes kept from before buys nothing", () => {
  const c = chartOf();
  const asked = c.ask();
  /* The old rule: the mode alone — the same mode, so the yes stood, and 0.32 BTC went at the market. */
  assert.equal(yesStands(asked, false), true, "what used to let it through");
  c.moveTo("perp:BTC");
  assert.equal(c.pending, null, "the move drops the question");
  c.go(asked);
  assert.deepEqual(c.sent, [], "no 0.32 BTC at the market");
  assert.deepEqual(c.said, ["chartTrade.marketChanged"], "and the chart says why");
  /* Asked again on BTC: it goes there. */
  c.go(c.ask());
  assert.deepEqual(c.sent, ["0.32 perp:BTC"]);
  /* The same market named again (the list read again): the question stays. */
  const kept = c.ask();
  c.moveTo("perp:BTC");
  assert.equal(c.pending, kept);
  assert.equal(yesStandsOn(kept, true, "perp:BTC"), false, "and it is of its mode too");
  assert.equal(keptOn(kept, true, "perp:BTC"), null);
  assert.equal(yesStandsOn(null, false, "perp:BTC"), false);
});

test("the chart: every question carries its mode and market, a move drops it, and the yes checks both before any hand", () => {
  const chart = readFileSync(new URL("../../components/workspace/windows/ChartTrade.tsx", import.meta.url), "utf8");
  assert.match(chart, /type Pending = Readonly<\{ act: 'place' \| 'close' \| 'reverse'; plan: Plan; text: string; demo: boolean; target: string; pressed: string \}>;/);
  const asks = chart.split("\n").filter((line) => line.includes("setPending({ act:"));
  assert.equal(asks.length, 2, "a click's order, and Close or Reverse");
  for (const ask of asks) assert.match(ask, /demo, target: marketKey, pressed:/, ask);
  assert.match(chart, /useEffect\(\(\) => setPending\(\(was\) => keptOn\(was, demo, marketKey\)\), \[demo, marketKey\]\);/, "the market moved: the question goes");
  assert.match(chart, /const go = \(now: Pending\) => \{\n    setPending\(null\);\n    \/\* [^*]*\*\/\n    if \(!yesStandsOn\(now, demo, marketKey\)\) return say\(/, "the yes refuses on another market before any hand is asked");
  assert.doesNotMatch(chart, /yesStands\(now, demo\)/, "never the mode alone");
});
