import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fromDockview, toDockview } from "./dock.ts";
import { addWindow, anchorOf, apply, placeFor, closeWindow, emptyWorkspace, insertAt, normalize, openSnapshot, parseWorkspace, placedWindows, popIn, popOut, serialize, setInstrument, setLink, snapshotOf, windowsIn, windowsOfPage } from "./model.ts";
import { defaultWorkspace, isCleanDesk, PRESETS, presetSnapshot, withPagesSaved } from "./presets.ts";

/**
 * The desk as data: the layout kept and read back, windows linked by colour, windows out on another monitor and
 * back where they stood, the four ready layouts, and the layout library's format both ways.
 */

const NAMES = {
  scalp: "Scalp",
  "two-dom-chart": "2 DOMs + Chart",
  "doms-charts": "3 DOMs + Charts",
  "perp-spot-watch": "Perp + Spot Watch",
  pro: "Pro",
  "perp-spot": "Perp + spot",
  four: "4 books",
  six: "6 books",
  flow: "Flow",
};
const perp = (coin) => ({ coin, kind: "perp" });
const spot = (coin) => ({ coin, kind: "spot" });

/** The book-and-chart page a first visit used to open as its second: the quotes, the chart over positions and orders, the book, the ticket. */
const EARLIER_SCALP = {
  name: "Scalp",
  floats: [],
  windows: [
    { id: "d0", type: "quotes", instrument: perp("BTC"), link: "orange", settings: {}, lockKind: true },
    { id: "d1", type: "chart", instrument: perp("BTC"), link: "orange", settings: { frame: "1m" }, lockKind: true },
    { id: "d2", type: "positions", instrument: perp("BTC"), link: null, settings: {}, lockKind: true },
    { id: "d3", type: "orders", instrument: perp("BTC"), link: null, settings: {}, lockKind: true },
    { id: "d4", type: "dom", instrument: perp("BTC"), link: "orange", settings: {}, lockKind: true },
    { id: "d5", type: "ticket", instrument: perp("BTC"), link: "orange", settings: {}, lockKind: true },
  ],
  root: {
    kind: "split",
    dir: "row",
    sizes: [0.15, 0.38, 0.27, 0.2],
    children: [
      { kind: "tabs", windows: ["d0"], active: "d0" },
      { kind: "split", dir: "column", sizes: [0.72, 0.28], children: [{ kind: "tabs", windows: ["d1"], active: "d1" }, { kind: "tabs", windows: ["d2", "d3"], active: "d2" }] },
      { kind: "tabs", windows: ["d4"], active: "d4" },
      { kind: "tabs", windows: ["d5"], active: "d5" },
    ],
  },
};

/** Two pages to work on: a book and a chart with the quotes, positions and ticket; a perp beside its spot. */
function desk() {
  let ws = emptyWorkspace();
  ws = openSnapshot(ws, EARLIER_SCALP, "p0");
  ws = openSnapshot(ws, presetSnapshot("perp-spot", "Perp + spot"));
  return normalize({ ...ws, active: ws.pages[0].id });
}

test("a first visit opens one page: a chart and a book, nothing else", () => {
  const ws = defaultWorkspace(NAMES);
  assert.deepEqual(ws.pages.map((p) => p.name), ["Scalp"]);
  assert.equal(ws.active, ws.pages[0].id);
  const windows = windowsOfPage(ws.pages[0]).map((id) => ws.windows[id]);
  assert.deepEqual(windows.map((w) => w.type), ["chart", "dom"]);
  assert.ok(windows.every((w) => w.link === "orange" && w.instrument.coin === "BTC" && w.lockKind), "one coin, one colour");
  const root = ws.pages[0].root;
  assert.equal(root.dir, "row", "the chart beside the book");
  assert.ok(root.sizes[0] > root.sizes[1], "the chart the wider");
  assert.deepEqual(placedWindows(ws).sort(), Object.keys(ws.windows).sort());
  assert.equal(isCleanDesk(ws), true);
});

test("a clean desk is one page of one chart and one book, whatever their coin, settings and seam", () => {
  const ws = defaultWorkspace(NAMES);
  const [chart, dom] = windowsOfPage(ws.pages[0]);
  assert.equal(isCleanDesk(apply(ws, { t: "instrument", id: dom, instrument: perp("SOL") })), true, "another coin");
  assert.equal(isCleanDesk(apply(ws, { t: "settings", id: chart, settings: { frame: "5m" } })), true, "a setting");
  assert.equal(isCleanDesk({ ...ws, pages: ws.pages.map((p) => ({ ...p, name: "Mine", root: { ...p.root, sizes: [0.5, 0.5] } })) }), true, "a name and a seam");
  /* As rxn.gg kept it in a browser after a first visit: three pages, ten windows of «Pro» on the first. */
  const live = parseWorkspace(JSON.parse(readFileSync(new URL("./earlier-desk.fixture.json", import.meta.url), "utf8")));
  assert.equal(isCleanDesk(live), false, "the earlier first desk");
  assert.equal(isCleanDesk(openSnapshot(emptyWorkspace(), presetSnapshot("pro", "Pro"), "p0")), false, "ten windows of Pro");
  assert.equal(isCleanDesk(openSnapshot(ws, presetSnapshot("four", "4 books"))), false, "a page added");
  assert.equal(isCleanDesk(addWindow(ws, "positions", perp("BTC"), null, { page: ws.active, near: dom, side: "below" })[0]), false, "a window added");
  assert.equal(isCleanDesk(closeWindow(ws, dom)), false, "the book closed");
});

test("a desk put away keeps every page first among the saved layouts; with no room for them it stays", () => {
  const live = parseWorkspace(JSON.parse(readFileSync(new URL("./earlier-desk.fixture.json", import.meta.url), "utf8")));
  const mine = [{ id: "mine1", snap: presetSnapshot("four", "My books") }];
  const next = withPagesSaved(live, mine, 1_700_000_000_000);
  assert.deepEqual(next.map((s) => s.snap.name), [...live.pages.map((p) => p.name), "My books"]);
  assert.equal(new Set(next.map((s) => s.id)).size, next.length);
  assert.ok(next.every((s) => /^[a-z0-9]{1,16}$/.test(s.id)));
  for (const [i, page] of live.pages.entries()) assert.deepEqual(next[i].snap.windows.map((w) => w.type).sort(), windowsOfPage(page).map((id) => live.windows[id].type).sort(), page.name);
  const full = Array.from({ length: 24 - live.pages.length + 1 }, (_, i) => ({ id: `s${i}`, snap: presetSnapshot("four", `Mine ${i}`) }));
  assert.equal(withPagesSaved(live, full, 1), null);
});

test("each ready layout is what its name says", () => {
  for (const id of PRESETS) {
    const snap = presetSnapshot(id, id);
    const types = snap.windows.map((w) => w.type);
    if (id === "scalp") assert.ok(types.includes("dom") && types.includes("chart"));
    if (id === "perp-spot") {
      assert.equal(types.filter((t) => t === "dom").length, 2);
      assert.equal(types.filter((t) => t === "chart").length, 2);
      assert.deepEqual(snap.windows.filter((w) => w.type === "dom").map((w) => w.instrument.kind).sort(), ["perp", "spot"]);
      assert.ok(snap.windows.filter((w) => w.type !== "positions" && w.type !== "orders").every((w) => w.link === "violet"), "one colour: one coin for both");
    }
    if (id === "four") {
      const doms = snap.windows.filter((w) => w.type === "dom");
      assert.equal(doms.length, 4);
      assert.equal(new Set(doms.map((w) => w.link)).size, 4, "four colours: four markets");
    }
    if (id === "six") {
      const doms = snap.windows.filter((w) => w.type === "dom");
      assert.equal(doms.length, 6);
      assert.equal(new Set(doms.map((w) => w.link)).size, 6, "six colours: six markets");
    }
    if (id === "perp-spot-watch") {
      const spotDom = snap.windows.find((w) => w.type === "dom" && w.instrument.kind === "spot");
      assert.ok(spotDom && spotDom.settings.watchOnly === true, "spot companion DOM defaults to watch-only");
    }
    if (id === "doms-charts") {
      assert.equal(types.filter((t) => t === "dom").length, 3);
      assert.equal(types.filter((t) => t === "chart").length, 3);
    }
    if (id === "two-dom-chart") {
      assert.equal(types.filter((t) => t === "dom").length, 2);
      assert.equal(types.filter((t) => t === "chart").length, 1);
    }
    if (id === "flow") for (const t of ["dom", "tape", "clusters"]) assert.ok(types.includes(t), t);
    // The tree holds every window of the snapshot, once.
    assert.deepEqual(windowsIn(snap.root).sort(), snap.windows.map((w) => w.id).sort());
  }
});

test("the desk kept and read back is the same desk", () => {
  const ws = desk();
  const back = parseWorkspace(JSON.parse(serialize(ws)));
  assert.deepEqual(back, ws);
});

test("a desk read back keeps only what it may: unknown types, bad coins, deep trees and junk are left out", () => {
  const ws = desk();
  const raw = JSON.parse(serialize(ws));
  const first = Object.keys(raw.windows)[0];
  raw.windows[first].type = "teleport";
  const second = Object.keys(raw.windows)[1];
  raw.windows[second].instrument = { coin: "<script>", kind: "perp" };
  raw.pages[0].name = "x".repeat(500);
  const back = parseWorkspace(raw);
  assert.ok(back);
  assert.equal(back.windows[first], undefined);
  assert.equal(back.windows[second], undefined);
  assert.equal(back.pages[0].name.length, 40);
  assert.ok(!placedWindows(back).includes(first), "a window that is not kept is not placed either");
  assert.equal(parseWorkspace(null), null);
  assert.equal(parseWorkspace({ v: 2 }), null);
  assert.equal(parseWorkspace("{}"), null);
  let deep = { kind: "tabs", windows: ["w1"], active: "w1" };
  for (let i = 0; i < 20; i += 1) deep = { kind: "split", dir: i % 2 ? "row" : "column", children: [deep, { kind: "tabs", windows: ["w1"], active: "w1" }], sizes: [1, 1] };
  const odd = parseWorkspace({ v: 1, windows: { w1: { id: "w1", type: "chart", instrument: perp("BTC"), link: null, settings: {} } }, pages: [{ id: "p1", name: "A", root: deep, floats: [] }], active: "p1", popouts: {}, seq: 2 });
  assert.ok(odd);
  assert.deepEqual(placedWindows(odd), ["w1"], "a window stands once, however deep the tree that names it");
  // Settings too large are dropped, not kept.
  const big = parseWorkspace({ v: 1, windows: { w1: { id: "w1", type: "chart", instrument: perp("BTC"), link: null, settings: { a: "x".repeat(10_000) } } }, pages: [{ id: "p1", name: "A", root: { kind: "tabs", windows: ["w1"], active: "w1" }, floats: [] }], active: "p1", popouts: {}, seq: 2 });
  assert.deepEqual(big.windows.w1.settings, {});
});

test("ids never repeat after a desk is read back, whatever counter it kept", () => {
  const ws = desk();
  const raw = JSON.parse(serialize(ws));
  raw.seq = 1;
  const back = parseWorkspace(raw);
  const [after, id] = addWindow(back, "chart", perp("ETH"), null, { page: back.active, near: null, side: "right" });
  assert.ok(id);
  assert.equal(Object.keys(after.windows).filter((k) => k === id).length, 1);
  assert.ok(!Object.keys(back.windows).includes(id));
});

test("windows of one colour hold one coin: another coin in one moves them all, each keeping its kind", () => {
  let ws = desk();
  const page = ws.pages[1];
  const ids = windowsOfPage(page);
  const domPerp = ids.find((id) => ws.windows[id].type === "dom" && ws.windows[id].instrument.kind === "perp");
  const domSpot = ids.find((id) => ws.windows[id].type === "dom" && ws.windows[id].instrument.kind === "spot");
  ws = setInstrument(ws, domPerp, perp("ETH"));
  assert.deepEqual(ws.windows[domPerp].instrument, perp("ETH"));
  assert.deepEqual(ws.windows[domSpot].instrument, spot("ETH"), "the spot book follows the coin, still spot");
  for (const id of ids) if (ws.windows[id].link === "violet") assert.equal(ws.windows[id].instrument.coin, "ETH");
  assert.deepEqual(ws.links.violet, { coin: "ETH" });
  // A HIP-3 perp: the perps take its dex, the spot window the coin alone.
  ws = setInstrument(ws, domPerp, { coin: "TSLA", kind: "perp", dex: "xyz" });
  assert.deepEqual(ws.windows[domPerp].instrument, { coin: "TSLA", kind: "perp", dex: "xyz" });
  assert.deepEqual(ws.windows[domSpot].instrument, spot("TSLA"));
  // Positions and orders hold no colour: they stay.
  for (const id of ids) if (ws.windows[id].link === null) assert.equal(ws.windows[id].instrument.coin, "HYPE");
});

test("a window with no colour stands alone; joining a colour takes its coin, an empty colour takes the window's", () => {
  let ws = desk();
  const page = ws.pages[0];
  const chart = windowsOfPage(page).find((id) => ws.windows[id].type === "chart");
  const dom = windowsOfPage(page).find((id) => ws.windows[id].type === "dom");
  ws = setLink(ws, chart, null);
  ws = setInstrument(ws, chart, perp("SOL"));
  assert.equal(ws.windows[chart].instrument.coin, "SOL");
  assert.equal(ws.windows[dom].instrument.coin, "BTC", "the book in orange stays");
  ws = setLink(ws, chart, "orange");
  assert.equal(ws.windows[chart].instrument.coin, "BTC", "joining orange takes orange's coin");
  ws = setLink(ws, dom, "pink");
  assert.deepEqual(ws.links.pink, { coin: "BTC" }, "an empty colour takes the window's coin");
  ws = setInstrument(ws, dom, perp("ETH"));
  assert.equal(ws.windows[chart].instrument.coin, "BTC", "pink moves alone now");
});

test("a link group's market is its windows' own after any change", () => {
  let ws = desk();
  const chart = windowsOfPage(ws.pages[0]).find((id) => ws.windows[id].type === "chart");
  ws = { ...ws, links: { ...ws.links, orange: { coin: "DOGE" } } };
  ws = normalize(ws);
  assert.equal(ws.windows[chart].instrument.coin, "DOGE");
});

test("a window closed leaves no hole; the last window of a stack takes the stack with it", () => {
  let ws = desk();
  const page = ws.pages[0];
  const before = windowsOfPage(page).length;
  const dom = windowsOfPage(page).find((id) => ws.windows[id].type === "dom");
  ws = closeWindow(ws, dom);
  assert.equal(ws.windows[dom], undefined);
  assert.equal(windowsOfPage(ws.pages[0]).length, before - 1);
  const walk = (n) => (n.kind === "tabs" ? assert.ok(n.windows.length > 0) : (assert.ok(n.children.length > 1), n.children.forEach(walk), assert.ok(Math.abs(n.sizes.reduce((a, b) => a + b, 0) - 1) < 1e-9)));
  walk(ws.pages[0].root);
});

test("a stack out on another monitor comes back where it stood", () => {
  let ws = desk();
  const page = ws.pages[0];
  const dom = windowsOfPage(page).find((id) => ws.windows[id].type === "dom");
  const quotes = windowsOfPage(page).find((id) => ws.windows[id].type === "quotes");
  const before = JSON.stringify(page.root);
  const anchor = anchorOf(page.root, [dom], page.id);
  assert.equal(anchor.side, "right", "beside the window before it in the row");
  let pop;
  [ws, pop] = popOut(ws, page.id, [dom], dom, { left: 1920, top: 0, width: 900, height: 1000 });
  assert.ok(pop);
  assert.ok(!windowsOfPage(ws.pages[0]).includes(dom));
  assert.deepEqual(windowsIn(ws.popouts[pop].root), [dom]);
  assert.ok(ws.windows[dom], "out there, the window lives on");
  ws = popIn(ws, pop);
  assert.deepEqual(ws.popouts, {});
  assert.ok(windowsOfPage(ws.pages[0]).includes(dom));
  // The same order across the row: quotes, chart column, book, ticket.
  const order = (root) => root.children.map((c) => windowsIn(c).map((id) => ws.windows[id].type).join("+"));
  assert.deepEqual(order(ws.pages[0].root), ["quotes", "chart+positions+orders", "dom", "ticket"]);
  assert.ok(quotes);
  assert.equal(typeof before, "string");
});

test("a window out there whose neighbour has gone comes back at the right edge; whose page has gone, to the page in front", () => {
  let ws = desk();
  const page = ws.pages[0];
  const dom = windowsOfPage(page).find((id) => ws.windows[id].type === "dom");
  const chart = windowsOfPage(page).find((id) => ws.windows[id].type === "chart");
  let pop;
  [ws, pop] = popOut(ws, page.id, [dom], dom);
  ws = closeWindow(ws, ws.popouts[pop].anchor.near);
  assert.ok(ws.popouts[pop], "closing its neighbour leaves it out there");
  ws = popIn(ws, pop);
  const root = ws.pages[0].root;
  assert.equal(root.kind, "split");
  assert.deepEqual(windowsIn(root.children.at(-1)), [dom]);
  // Its page closed: back to the page in front.
  const quotes = windowsOfPage(ws.pages[0]).find((id) => ws.windows[id].type === "quotes");
  [ws, pop] = popOut(ws, ws.pages[0].id, [quotes], quotes);
  ws = apply(ws, { t: "page", id: ws.pages[1].id });
  ws = apply(ws, { t: "closePage", id: ws.pages[0].id });
  ws = popIn(ws, pop);
  assert.ok(windowsOfPage(ws.pages[0]).includes(quotes));
  assert.equal(ws.windows[chart], undefined, "its neighbour was closed above");
});

test("a window put back inside a stack joins it as a tab", () => {
  const root = { kind: "split", dir: "row", children: [{ kind: "tabs", windows: ["w1", "w2"], active: "w1" }, { kind: "tabs", windows: ["w3"], active: "w3" }], sizes: [0.5, 0.5] };
  const next = insertAt(root, { kind: "tabs", windows: ["w9"], active: "w9" }, "w2", "within");
  assert.deepEqual(next.children[0].windows, ["w1", "w2", "w9"]);
  assert.equal(next.children[0].active, "w9");
  const below = insertAt(root, { kind: "tabs", windows: ["w9"], active: "w9" }, "w3", "below");
  assert.equal(below.children[1].kind, "split");
  assert.equal(below.children[1].dir, "column");
  assert.deepEqual(windowsIn(below.children[1]), ["w3", "w9"]);
});

test("a ready layout opens as a new page or in place of one; the page's old windows go with it", () => {
  let ws = desk();
  const first = ws.pages[0];
  const old = windowsOfPage(first);
  ws = apply(ws, { t: "open", snap: presetSnapshot("four", "4 books"), replace: null });
  assert.equal(ws.pages.length, 3);
  assert.equal(ws.pages.at(-1).name, "4 books");
  assert.equal(ws.active, ws.pages.at(-1).id);
  ws = apply(ws, { t: "open", snap: presetSnapshot("flow", "Flow"), replace: first.id });
  assert.equal(ws.pages[0].id, first.id);
  assert.equal(ws.pages[0].build, first.build + 1, "laid out anew: the view draws it whole");
  for (const id of old) assert.equal(ws.windows[id], undefined);
});

test("a saved layout is a snapshot: opened again it is the same layout with windows of its own", () => {
  let ws = desk();
  const snap = snapshotOf(ws, ws.pages[1].id, "Mine");
  assert.equal(snap.name, "Mine");
  const kept = JSON.parse(JSON.stringify(snap));
  ws = apply(ws, { t: "open", snap: kept, replace: null });
  const added = ws.pages.at(-1);
  assert.equal(added.name, "Mine");
  const types = (page) => windowsOfPage(page).map((id) => ws.windows[id].type).sort();
  assert.deepEqual(types(added), types(ws.pages[1]));
  assert.equal(new Set(windowsOfPage(added)).size, windowsOfPage(added).length);
  assert.ok(windowsOfPage(added).every((id) => !windowsOfPage(ws.pages[1]).includes(id)));
});

test("pages: switch, rename, move, close — never the last one", () => {
  let ws = desk();
  const [a, b] = ws.pages;
  ws = apply(ws, { t: "rename", id: a.id, name: "  Morning\u0007 " });
  assert.equal(ws.pages[0].name, "Morning");
  ws = apply(ws, { t: "movePage", id: b.id, to: 0 });
  assert.deepEqual(ws.pages.map((p) => p.id), [b.id, a.id]);
  ws = apply(ws, { t: "page", id: a.id });
  assert.equal(ws.active, a.id);
  ws = apply(ws, { t: "closePage", id: a.id });
  assert.equal(ws.active, b.id);
  assert.deepEqual(apply(ws, { t: "closePage", id: b.id }), ws, "the last page stays");
});

test("a change that names what is gone changes nothing", () => {
  const ws = desk();
  assert.equal(apply(ws, { t: "instrument", id: "w999", instrument: perp("ETH") }), ws);
  assert.equal(apply(ws, { t: "page", id: "p999" }), ws);
  assert.equal(apply(ws, { t: "popin", pop: "o999" }), ws);
  assert.equal(apply(ws, { t: "instrument", id: Object.keys(ws.windows)[0], instrument: { coin: "../x", kind: "perp" } }), ws);
});

test("a window added goes beside the window asked, or to the right edge", () => {
  let ws = emptyWorkspace();
  ws = apply(ws, { t: "add", type: "chart", instrument: perp("BTC"), link: "violet", place: { page: "p0", near: null, side: "right" } });
  const [first] = Object.keys(ws.windows);
  ws = apply(ws, { t: "add", type: "dom", instrument: perp("ETH"), link: "violet", place: { page: "p0", near: first, side: "within" } });
  const ids = Object.keys(ws.windows);
  assert.equal(ids.length, 2);
  assert.equal(ws.pages[0].root.kind, "tabs");
  assert.equal(ws.windows[ids[1]].instrument.coin, "BTC", "a window added in violet takes violet's coin");
});

test("the layout library's format both ways keeps the tree, its shares and its floats", () => {
  const ws = desk();
  const page = ws.pages[1];
  const json = toDockview(page.root, [{ tabs: { kind: "tabs", windows: ["w77"], active: "w77" }, box: { x: 40, y: 50, w: 400, h: 300 } }], 1440, 860, (id) => id);
  assert.equal(json.grid.orientation, "VERTICAL", "the page is a column: books and charts over the account");
  assert.equal(json.grid.width, 1440);
  assert.deepEqual(Object.keys(json.panels).sort(), [...windowsOfPage(page), "w77"].sort());
  const back = fromDockview(json);
  assert.deepEqual(windowsIn(back.root), windowsIn(page.root));
  const shares = (n) => (n.kind === "tabs" ? [] : [...n.sizes.map((s) => Math.round(s * 100)), ...n.children.flatMap(shares)]);
  assert.deepEqual(shares(back.root), shares(page.root));
  assert.deepEqual(back.floats, [{ tabs: { kind: "tabs", windows: ["w77"], active: "w77" }, box: { x: 40, y: 50, w: 400, h: 300 } }]);
  // A page of one stack, and an empty page.
  const one = toDockview({ kind: "tabs", windows: ["w1", "w2"], active: "w2" }, [], 800, 600, (id) => id);
  assert.equal(one.grid.root.data[0].data.activeView, "w2");
  assert.deepEqual(fromDockview(one).root, { kind: "tabs", windows: ["w1", "w2"], active: "w2" });
  assert.equal(fromDockview(toDockview(null, [], 800, 600, (id) => id)).root, null);
  assert.deepEqual(fromDockview(null), { root: null, floats: [] });
});

test("a view that shows part of a page puts each missing window beside what it shows", () => {
  const root = { kind: "split", dir: "row", children: [{ kind: "tabs", windows: ["w1"], active: "w1" }, { kind: "split", dir: "column", children: [{ kind: "tabs", windows: ["w2", "w3"], active: "w2" }, { kind: "tabs", windows: ["w4"], active: "w4" }], sizes: [0.5, 0.5] }], sizes: [0.4, 0.6] };
  assert.deepEqual(placeFor(root, "w3", new Set(["w1", "w2"])), { near: "w2", side: "within" });
  assert.deepEqual(placeFor(root, "w4", new Set(["w1", "w2"])), { near: "w2", side: "below" });
  assert.deepEqual(placeFor(root, "w2", new Set(["w1"])), { near: "w1", side: "right" });
  assert.deepEqual(placeFor(root, "w1", new Set(["w4"])), { near: "w4", side: "left" });
  assert.equal(placeFor(root, "w1", new Set()), null);
});

test("insertAt with near=null places shared panes across top, bottom, left or right of the whole page", () => {
  const base = { kind: "split", dir: "row", children: [{ kind: "tabs", windows: ["w1"], active: "w1" }, { kind: "tabs", windows: ["w2"], active: "w2" }], sizes: [0.5, 0.5] };
  const added = { kind: "tabs", windows: ["w3"], active: "w3" };
  const top = insertAt(base, added, null, "above");
  assert.equal(top.kind, "split");
  assert.equal(top.dir, "column");
  assert.deepEqual(windowsIn(top.children[0]), ["w3"]);
  assert.deepEqual(windowsIn(top.children[1]), ["w1", "w2"]);
  const bottom = insertAt(base, added, null, "below");
  assert.equal(bottom.dir, "column");
  assert.deepEqual(windowsIn(bottom.children[1]), ["w3"]);
  const left = insertAt(base, added, null, "left");
  assert.equal(left.dir, "row");
  assert.deepEqual(windowsIn(left.children[0]), ["w3"]);
});

test("clearDomSetting strips overridden keys from every DOM window without touching non-DOM windows", () => {
  let ws = openSnapshot(emptyWorkspace(), presetSnapshot("four", "4 books"), "p0");
  const ids = Object.keys(ws.windows).filter((id) => ws.windows[id].type === "dom");
  ws = apply(ws, { t: "settings", id: ids[0], settings: { theme: "amber", group: 5 } });
  ws = apply(ws, { t: "settings", id: ids[1], settings: { theme: "cobalt", watchOnly: true } });
  ws = apply(ws, { t: "clearDomSetting", keys: ["theme"] });
  assert.deepEqual(ws.windows[ids[0]].settings, { group: 5 });
  assert.deepEqual(ws.windows[ids[1]].settings, { watchOnly: true });
});

test("a pane's own split (⊞) splits that pane alone — a chart below the second of two books stands under it, not under the first", () => {
  // «2 books + chart»: a chart over a row of two books.
  const root = {
    kind: "split",
    dir: "column",
    children: [
      { kind: "tabs", windows: ["chart"], active: "chart" },
      { kind: "split", dir: "row", children: [{ kind: "tabs", windows: ["btc"], active: "btc" }, { kind: "tabs", windows: ["eth"], active: "eth" }], sizes: [0.5, 0.5] },
    ],
    sizes: [0.5, 0.5],
  };
  const added = { kind: "tabs", windows: ["new"], active: "new" };
  const own = insertAt(root, added, "eth", "below", true);
  const row = own.children[1];
  assert.equal(row.kind, "split");
  assert.equal(row.dir, "row");
  assert.deepEqual(row.children[0], { kind: "tabs", windows: ["btc"], active: "btc" }, "the first book is left as it was");
  assert.equal(row.children[1].kind, "split", "the second book's pane is split in two");
  assert.equal(row.children[1].dir, "column");
  assert.deepEqual(windowsIn(row.children[1]), ["eth", "new"], "the new chart under the second book");
  // The board places it the same way: below the second book.
  assert.deepEqual(placeFor(own, "new", new Set(["chart", "btc", "eth"])), { near: "eth", side: "below" });
  // Without `own` the old way stands: beside the whole column (a page-wide insert).
  const wide = insertAt(root, added, "eth", "below");
  assert.equal(wide.children.length, 3, "the column gains a third child");
});
