import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

import { createKeyOwner, pressable, typing } from "./keys.ts";

/**
 * The desk's order books and their keys: one key, one book. The book under the pointer acts; the book holding the focus
 * acts only while the pointer is over no book. Two books never both take one key — in «4 books», a click in BTC's book
 * and the pointer over ETH's, X used to cancel everything on both markets and F + Enter to close both positions.
 */

/**
 * Two copies of a book on one page, as the window listens: each on the page's keydown (capture), each asking the page's
 * owner of the keys with whether the focus is inside it — the window's own check (`ProDom.tsx`).
 */
function page() {
  const owner = createKeyOwner();
  const target = new EventTarget();
  const acted = [];
  let focused = null;
  const book = (name) => {
    const me = { name };
    target.addEventListener("keydown", (event) => {
      if (!owner.owns(me, focused === me)) return;
      acted.push(`${name}:${event.code}`);
    }, { capture: true });
    return me;
  };
  return {
    owner,
    acted,
    btc: book("BTC"),
    eth: book("ETH"),
    focus: (b) => (focused = b),
    press: (code) => {
      const event = new Event("keydown");
      event.code = code;
      target.dispatchEvent(event);
    },
  };
}

test("two books, one key: the book under the pointer acts, never the focused one beside it", () => {
  const p = page();
  /* A click in BTC's book (it takes the focus), then the pointer over ETH's. */
  p.focus(p.btc);
  p.owner.enter(p.eth);
  p.press("KeyX");
  assert.deepEqual(p.acted, ["ETH:KeyX"], "X cancels on ETH alone");
  p.press("KeyF");
  p.press("Enter");
  assert.deepEqual(p.acted, ["ETH:KeyX", "ETH:KeyF", "ETH:Enter"], "F asks once and Enter answers once: one position closed");
});

test("with the pointer over no book, the book holding the focus has the keys; over its own book, that one", () => {
  const p = page();
  p.focus(p.btc);
  p.press("KeyX");
  assert.deepEqual(p.acted, ["BTC:KeyX"], "the pointer away (over a chart, the quotes): the focused book");
  p.owner.enter(p.btc);
  p.press("KeyZ");
  assert.deepEqual(p.acted.slice(1), ["BTC:KeyZ"], "under the pointer and focused: once");
  p.owner.leave(p.btc);
  p.focus(null);
  p.press("KeyX");
  assert.equal(p.acted.length, 2, "no book under the pointer, none focused: no book acts");
});

test("the pointer from one book to the next: whichever way the browser orders leave and enter, one book holds the keys", () => {
  const p = page();
  p.focus(p.btc);
  /* Leave first, then enter. */
  p.owner.enter(p.btc);
  p.owner.leave(p.btc);
  p.owner.enter(p.eth);
  p.press("KeyX");
  /* Enter first, then the old one's leave: it must not take the new one's place away. */
  p.owner.enter(p.btc);
  p.owner.leave(p.eth);
  p.press("KeyX");
  assert.deepEqual(p.acted, ["ETH:KeyX", "BTC:KeyX"]);
  assert.equal(p.owner.hovered(), p.btc);
  /* A book that closes under the pointer gives the keys back to the focused one. */
  p.focus(p.eth);
  p.owner.leave(p.btc);
  p.press("KeyX");
  assert.deepEqual(p.acted.at(-1), "ETH:KeyX");
});

test("the window asks the page's one owner, says where the pointer is, and lets go when it closes", () => {
  const pro = readFileSync(new URL("../../components/prodom/ProDom.tsx", import.meta.url), "utf8");
  assert.match(pro, /import \{ bookKeys, typing \} from '@\/lib\/prodom\/keys';/);
  assert.match(pro, /const me = useRef<object>\(\{\}\);\n  const keys = bookKeys\(\);/);
  assert.match(pro, /if \(!keys\.owns\(me\.current, root\.contains\(document\.activeElement\)\)\) return;\n      keysRef\.current\(event\);/, "a key goes to the window only when it owns the keys");
  assert.doesNotMatch(pro, /pointer\.current\.inside \|\| root\.contains/, "no more «under the pointer or focused» — that was two books");
  assert.match(pro, /onPointerEnter=\{\(\) => keys\.enter\(me\.current\)\}\n      onPointerMove=\{\(\) => keys\.enter\(me\.current\)\}\n      onPointerLeave=\{\(\) => keys\.leave\(me\.current\)\}/);
  assert.match(pro, /useEffect\(\(\) => \{\n    const book = me\.current;\n    return \(\) => keys\.leave\(book\);\n  \}, \[keys\]\);/, "a book that closes under the pointer is forgotten");
});

/**
 * A chart's question beside the books. The chart used to listen for Enter on the whole page with no look at
 * where the key went: a forgotten question on the chart, and Enter typed into the ticket's amount — the chart's order
 * went; two charts asking — one Enter sent both; a book's question and the chart's — one Enter sent both.
 */
function desk() {
  const owner = createKeyOwner();
  const target = new EventTarget();
  const acted = [];
  let focused = null;
  const window = (name, kind) => {
    const me = { name, kind, pending: false };
    target.addEventListener("keydown", (event) => {
      /* The windows' own checks, as `ProDom.tsx` and `ChartTrade.tsx` make them. */
      if (typing(event.target)) return;
      if (kind === "chart" && !me.pending) return;
      if (!owner.owns(me, focused === me)) return;
      acted.push(`${name}:${event.code}`);
    }, { capture: true });
    return me;
  };
  return {
    owner,
    acted,
    chart: window("chart", "chart"),
    chart2: window("chart2", "chart"),
    book: window("book", "book"),
    focus: (w) => (focused = w),
    /* A key, from the page's body or from a field. */
    press: (code, from = { tagName: "BODY" }) => {
      const event = new Event("keydown");
      event.code = code;
      Object.defineProperty(event, "target", { value: from });
      target.dispatchEvent(event);
    },
  };
}

const AMOUNT = { tagName: "INPUT" };

test("a key typed into a field is the field's: Enter in the ticket's amount never sends the chart's waiting order", () => {
  const d = desk();
  d.chart.pending = true;
  d.focus(null);
  d.press("Enter", AMOUNT);
  d.press("Enter", { tagName: "TEXTAREA" });
  d.press("Enter", { tagName: "SELECT" });
  d.press("Enter", { tagName: "DIV", isContentEditable: true });
  assert.deepEqual(d.acted, [], "the old rule: the chart's order went on the ticket's Enter");
  assert.equal(typing(AMOUNT), true);
  assert.equal(typing({ tagName: "BUTTON" }), false);
  assert.equal(typing(null), false);
});

test("two questions, one Enter: only the window under the pointer answers — or, with the pointer over none, the one holding the focus", () => {
  const d = desk();
  d.chart.pending = true;
  d.chart2.pending = true;
  /* Each chart claims the keys while its question waits and the pointer is over it. */
  d.owner.enter(d.chart2);
  d.press("Enter");
  assert.deepEqual(d.acted, ["chart2:Enter"], "two charts: one");
  d.owner.leave(d.chart2);
  d.focus(d.chart);
  d.press("Enter");
  assert.deepEqual(d.acted.slice(1), ["chart:Enter"], "the pointer over none: the focused chart");
  /* A book's question and the chart's: the pointer over the book — the book alone; over the chart — the chart alone. */
  d.acted.length = 0;
  d.owner.enter(d.book);
  d.press("Enter");
  assert.deepEqual(d.acted, ["book:Enter"]);
  d.owner.enter(d.chart);
  d.press("Enter");
  assert.deepEqual(d.acted, ["book:Enter", "chart:Enter"]);
});

test("a chart with no question never takes the keys from the books", () => {
  const d = desk();
  d.focus(d.book);
  /* The pointer resting over a chart that asks nothing: it claims nothing, the focused book keeps its keys. */
  d.press("KeyX");
  assert.deepEqual(d.acted, ["book:KeyX"]);
});

test("the chart listens as the books do: never a field's key, only while it holds the page's keys, and it lets go", () => {
  const chart = readFileSync(new URL("../../components/workspace/windows/ChartTrade.tsx", import.meta.url), "utf8");
  assert.match(chart, /import \{ bookKeys, pressable, typing \} from '@\/lib\/prodom\/keys';/);
  assert.match(chart, /if \(!now \|\| typing\(event\.target\)\) return;\n      if \(event\.key === 'Enter' && pressable\(event\.target\)\) return;\n      if \(!keys\.owns\(me\.current, frame\.current\?\.contains\(document\.activeElement\) \?\? false\)\) return;/);
  assert.match(chart, /const claim = \(\) => \{\n    if \(over\.current && pendingRef\.current\) keys\.enter\(me\.current\);\n  \};/, "claimed only while a question waits");
  assert.match(chart, /onPointerLeave: \(\) => \{\n      over\.current = false;\n      keys\.leave\(me\.current\);/);
  assert.match(chart, /if \(!pending\) keys\.leave\(chart\);/, "the question gone: the keys go back");
  const window = readFileSync(new URL("../../components/workspace/windows/ChartWindow.tsx", import.meta.url), "utf8");
  assert.match(window, /ref=\{trade\.capture\.ref\}/);
  assert.match(window, /onPointerEnter=\{trade\.capture\.onPointerEnter\}\n      onPointerMove=\{trade\.capture\.onPointerMove\}\n      onPointerLeave=\{trade\.capture\.onPointerLeave\}/);
  const pro = readFileSync(new URL("../../components/prodom/ProDom.tsx", import.meta.url), "utf8");
  assert.match(pro, /if \(typing\(event\.target\)\) return;/, "the books, by the same rule");
});

test("Enter on a button the focus is on is the button's: another chart's «Place» in focus, the chart under the pointer takes nothing", () => {
  /* Two charts, each with its question waiting, listening as the chart does (`ChartTrade.tsx`): the pointer over ETH's,
     the focus on BTC's «Place» in BTC's foot. */
  const owner = createKeyOwner();
  const acted = [];
  const btc = { name: "BTC" };
  const eth = { name: "ETH" };
  let focusIn = btc;
  const listen = (me) => (event) => {
    if (typing(event.target)) return;
    if (event.key === "Enter" && pressable(event.target)) return;
    if (!owner.owns(me, focusIn === me)) return;
    acted.push(`${me.name}:${event.key}`);
  };
  const charts = [listen(btc), listen(eth)];
  const press = (key, target) => charts.forEach((on) => on({ key, target }));
  owner.enter(eth);
  press("Enter", { tagName: "BUTTON" });
  assert.deepEqual(acted, [], "the old rule: ETH's order went while BTC's «Place» held the focus — the button's own Enter places BTC's");
  /* The focus on no control: the chart under the pointer answers, alone. */
  press("Enter", { tagName: "DIV" });
  assert.deepEqual(acted, ["ETH:Enter"]);
  /* Esc takes back the question of the chart under the pointer, wherever the focus is. */
  press("Escape", { tagName: "BUTTON" });
  assert.deepEqual(acted, ["ETH:Enter", "ETH:Escape"]);
  /* The pointer over neither: the chart holding the focus. */
  owner.leave(eth);
  focusIn = btc;
  press("Enter", { tagName: "DIV" });
  assert.deepEqual(acted.at(-1), "BTC:Enter");
});

test("what presses itself on Enter: a button, a link, a summary, an element in such a role", () => {
  const el = (tagName, role = null) => ({ tagName, getAttribute: (name) => (name === "role" ? role : null) });
  assert.equal(pressable(el("BUTTON")), true);
  assert.equal(pressable(el("A")), true);
  assert.equal(pressable(el("SUMMARY")), true);
  assert.equal(pressable(el("DIV", "button")), true);
  assert.equal(pressable(el("SPAN", "tab")), true);
  assert.equal(pressable(el("DIV")), false);
  assert.equal(pressable(el("SECTION", "dialog")), false, "the question's own frame is no button");
  assert.equal(pressable(null), false);
});
