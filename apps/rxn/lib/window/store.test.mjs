import { test } from "node:test";
import assert from "node:assert/strict";

// The API the desk's blocks plug into, over a browser stand-in: a screen and a storage.
const items = new Map();
globalThis.window = {
  innerWidth: 1440,
  innerHeight: 900,
  localStorage: { getItem: (k) => items.get(k) ?? null, setItem: (k, v) => items.set(k, v) },
};

const { closeWindow, forgetMemoryForTests, layout, openWindow, presetsFrom, rememberedDesk, updateWindow, useWindows } = await import("./store.ts");
const { layoutKey } = await import("./memory.ts");
const { stuck, areaOf } = await import("./geometry.ts");
const { emptyLayout } = await import("./layout.ts");
const { BLOCK_MIN, presetOf, VIEWS } = await import("../blocks.ts");

const render = () => null;
const FOUR = [
  { id: "chart", title: "Chart", render, min: { width: 320, height: 220 } },
  { id: "book", title: "Order book", render, min: { width: 240, height: 260 } },
  { id: "trade", title: "Trade", render, min: { width: 280, height: 340 } },
  { id: "positions", title: "Positions", render, min: { width: 420, height: 150 } },
];
const ALL = [...FOUR, ...["markets", "funding", "journal"].map((id) => ({ id, title: id, render }))];
const SCREEN = { width: 1440, height: 900 };
const preset = (view) => presetOf(view, areaOf(SCREEN));
const KEY = layoutKey("trade");

/** A page loaded again: nothing open, the device's memory read afresh. */
function reload() {
  forgetMemoryForTests();
  const first = emptyLayout(SCREEN);
  useWindows.setState({ layout: first, base: first, specs: {}, guides: [], viewport: SCREEN, desk: true, view: "trade", locked: false, out: {} });
}

test("one line opens a block; opening it again brings it to the front with its new title", () => {
  items.clear();
  reload();
  for (const spec of FOUR) openWindow(spec);
  assert.deepEqual(layout().map((p) => p.id), ["chart", "book", "trade", "positions"]);
  assert.equal(layout().at(-1).front, true);
  openWindow({ ...FOUR[0], title: "Chart · ETH-USD" });
  assert.equal(layout().length, 4);
  assert.equal(layout().at(-1).id, "chart");
  assert.equal(useWindows.getState().specs.chart.title, "Chart · ETH-USD");
  closeWindow("book");
  closeWindow("book");
  assert.deepEqual(layout().map((p) => p.id).sort(), ["chart", "positions", "trade"]);
  assert.equal(useWindows.getState().specs.book, undefined);
});

test("every view first stands its blocks stuck edge to edge, filling the workspace, nothing outside", () => {
  const area = areaOf(SCREEN);
  const expectedCount = { trade: 4, simple: 2, scalp: 4, multichart: 5, screener: 4, research: 4 };
  for (const view of VIEWS) {
    const { order, rects } = preset(view);
    assert.equal(order.length, expectedCount[view], view);
    const list = order.map((id) => rects.get(id));
    for (const r of list) assert.ok(r.x >= area.x && r.y >= area.y && r.x + r.width <= area.x + area.width && r.y + r.height <= area.y + area.height, `${view}: inside`);
    // Each block sticks to at least one other, and the four cover the workspace exactly, seams aside.
    for (const r of list) assert.ok(list.some((o) => o !== r && stuck(r, o)), `${view}: stuck`);
    const covered = list.reduce((sum, r) => sum + r.width * r.height, 0);
    assert.ok(covered < area.width * area.height && covered > area.width * area.height * 0.97, `${view}: fills`);
  }
  // The trade view on a laptop: the ticket the whole height on the right, in front; the book and the ticket at their
  // own widths, the positions in a band two positions high (`lib/blocks.test.mjs` has the wide desk).
  const trade = preset("trade");
  assert.equal(trade.order.at(-1), "trade");
  assert.equal(trade.rects.get("trade").height, area.height);
  assert.equal(trade.rects.get("trade").x + trade.rects.get("trade").width, area.x + area.width);
  assert.deepEqual([trade.rects.get("book").width, trade.rects.get("trade").width, trade.rects.get("positions").height], [282, 320, 220]);
});

test("a view opens its preset; another view opens its own; each comes back as the person left it", () => {
  items.clear();
  reload();
  const desk = useWindows.getState();
  desk.showView("trade", ALL, preset("trade"));
  assert.deepEqual(layout().map((p) => p.id), ["chart", "book", "positions", "trade"]);
  for (const p of layout()) assert.deepEqual(p.rect, preset("trade").rects.get(p.id), p.id);
  assert.equal(items.get("rxn.view.v1"), "trade");

  // The person drags the chart and opens the markets: the trade view remembers both.
  const state = useWindows.getState();
  const moved = { ...state.layout, windows: state.layout.windows.map((w) => (w.id === "chart" ? { ...w, rect: { ...w.rect, x: w.rect.x + 120 } } : w)) };
  state.drag(moved, []);
  useWindows.getState().settle();
  openWindow(ALL.find((s) => s.id === "markets"), preset("trade"));
  const tradeLeft = layout();

  useWindows.getState().showView("research", ALL, preset("research"));
  assert.deepEqual(layout().map((p) => p.id), ["markets", "funding", "journal", "chart"]);
  for (const p of layout()) assert.deepEqual(p.rect, preset("research").rects.get(p.id), `research ${p.id}`);
  assert.equal(items.get("rxn.view.v1"), "research");

  // A reload: the trade view comes back as it was left, the same blocks in the same places.
  reload();
  useWindows.getState().showView("trade", ALL, preset("trade"));
  assert.deepEqual(layout(), tradeLeft);
  assert.deepEqual(rememberedDesk(VIEWS), { view: "trade", locked: false });
});

test("«Reset» puts the view back as it first stands and forgets what the device remembered for it", () => {
  items.clear();
  reload();
  useWindows.getState().showView("scalp", ALL, preset("scalp"));
  closeWindow("book");
  assert.ok(!layout().some((p) => p.id === "book"));
  useWindows.getState().resetView(ALL, preset("scalp"));
  assert.deepEqual(layout().map((p) => p.id), preset("scalp").order);
  for (const p of layout()) assert.deepEqual(p.rect, preset("scalp").rects.get(p.id), p.id);
  reload();
  useWindows.getState().showView("scalp", ALL, preset("scalp"));
  assert.deepEqual(layout().map((p) => p.id), preset("scalp").order, "the reset view is what comes back");
});

test("the lock holds every block: no drag, no close, no pop out, no grid, no reset; full screen still opens", () => {
  items.clear();
  reload();
  useWindows.getState().showView("trade", ALL, preset("trade"));
  const before = layout();
  useWindows.getState().setLocked(true);
  assert.equal(items.get("rxn.lock.v1"), "1");
  const state = useWindows.getState();
  state.drag({ ...state.layout, windows: state.layout.windows.map((w) => ({ ...w, rect: { ...w.rect, x: w.rect.x + 40 } })) }, [{ axis: "x", at: 1, from: 0, to: 1 }]);
  state.dismiss("book");
  state.popOut("chart");
  state.grid();
  state.resetView(ALL, preset("trade"));
  assert.deepEqual(layout(), before);
  assert.equal(useWindows.getState().guides.length, 0);
  state.full("chart");
  assert.equal(layout().find((p) => p.id === "chart").full, true);
  useWindows.getState().exitFull();
  useWindows.getState().setLocked(false);
  assert.equal(items.get("rxn.lock.v1"), "0");
  assert.deepEqual(rememberedDesk(VIEWS).locked, false);
  useWindows.getState().setLocked(true);
  assert.deepEqual(rememberedDesk(VIEWS).locked, true);
  useWindows.getState().setLocked(false);
});

test("layout('grid') sticks the open blocks together, and the device remembers it across a reload", () => {
  items.clear();
  reload();
  for (const spec of FOUR) openWindow(spec);
  const grid = Object.fromEntries(layout("grid").map((p) => [p.id, p.rect]));
  assert.ok(stuck(grid.chart, grid.book) && stuck(grid.book, grid.trade) && stuck(grid.trade, grid.positions));
  assert.ok(items.has(KEY));
  reload();
  for (const spec of [...FOUR].reverse()) openWindow(spec);
  const again = Object.fromEntries(layout().map((p) => [p.id, p.rect]));
  assert.deepEqual(again, grid);
});

test("full screen and back, remembered; a smaller screen carries the layout and the same screen gives it back exactly", () => {
  items.clear();
  reload();
  for (const spec of FOUR) openWindow(spec);
  const grid = layout("grid");
  useWindows.getState().full("book");
  assert.equal(layout().find((p) => p.id === "book").full, true);
  reload();
  openWindow(FOUR[1]);
  assert.equal(layout()[0].full, true);
  useWindows.getState().exitFull();
  assert.deepEqual(layout()[0].rect, grid.find((p) => p.id === "book").rect);
  for (const spec of FOUR) openWindow(spec);
  const set = layout().map((p) => p.rect);
  // A narrower browser for a moment, many sizes on the way, then back: not a pixel lost.
  for (let w = 1440; w >= 960; w -= 37) useWindows.getState().setViewport({ width: w, height: 900 - (1440 - w) / 4 });
  assert.equal(useWindows.getState().desk, true);
  useWindows.getState().setViewport({ width: 390, height: 844 });
  assert.equal(useWindows.getState().desk, false);
  useWindows.getState().setViewport(SCREEN);
  assert.deepEqual(layout().map((p) => p.rect), set);
});

test("the phone's page clears the desk without touching what the device remembers", () => {
  items.clear();
  reload();
  useWindows.getState().showView("trade", ALL, preset("trade"));
  const kept = items.get(KEY);
  useWindows.getState().clear();
  assert.equal(layout().length, 0);
  assert.equal(items.get(KEY), kept);
  useWindows.getState().showView("trade", ALL, preset("trade"));
  assert.deepEqual(layout().map((p) => p.id), preset("trade").order);
});

test("on a phone the sheets open and close without touching the desk's remembered places", () => {
  items.clear();
  reload();
  useWindows.getState().showView("trade", ALL, preset("trade"));
  const kept = items.get(KEY);
  useWindows.setState({ desk: false });
  useWindows.getState().clear();
  openWindow(FOUR[1]);
  closeWindow(FOUR[1].id);
  assert.equal(items.get(KEY), kept);
  useWindows.setState({ desk: true });
});

test("a drag draws without remembering; settling remembers and drops the guides", () => {
  items.clear();
  reload();
  openWindow(FOUR[1]);
  const before = items.get(KEY);
  const state = useWindows.getState();
  const moved = { ...state.layout, windows: state.layout.windows.map((w) => ({ ...w, rect: { ...w.rect, x: w.rect.x + 40 } })) };
  state.drag(moved, [{ axis: "x", at: 100, from: 0, to: 100 }]);
  assert.equal(useWindows.getState().guides.length, 1);
  assert.equal(items.get(KEY), before);
  useWindows.getState().settle();
  assert.equal(useWindows.getState().guides.length, 0);
  assert.notEqual(items.get(KEY), before);
  assert.equal(JSON.parse(items.get(KEY)).places.book.rect.x, moved.windows[0].rect.x);
});

test("a held block waits: «Close» in its frame does nothing until it is let go; the desk hears of a close", () => {
  reload();
  let closed = 0;
  const spec = { id: "trade", title: "Trade", render, held: true, onClose: () => (closed += 1) };
  openWindow(spec);
  useWindows.getState().dismiss("trade");
  assert.equal(layout().length, 1);
  assert.equal(closed, 0);
  openWindow({ ...spec, held: false });
  useWindows.getState().dismiss("trade");
  assert.equal(layout().length, 0);
  assert.equal(closed, 1);
  // closeWindow is a direct call: it closes even a held block and does not call back.
  openWindow(spec);
  closeWindow("trade");
  assert.equal(layout().length, 0);
  assert.equal(closed, 1);
});

test("updateWindow changes an open block's title and hold where it stands, and never opens a closed one", () => {
  reload();
  for (const spec of FOUR) openWindow(spec);
  const before = layout();
  updateWindow({ ...FOUR[0], title: "Chart · SOL-USD", held: true });
  assert.deepEqual(layout(), before, "the chart stays at its depth and place");
  assert.equal(useWindows.getState().specs.chart.title, "Chart · SOL-USD");
  // A held block: «Close» in its frame waits, and lets go once the hold is lifted.
  useWindows.getState().dismiss("chart");
  assert.ok(layout().some((p) => p.id === "chart"));
  updateWindow({ ...FOUR[0], held: false });
  useWindows.getState().dismiss("chart");
  assert.ok(!layout().some((p) => p.id === "chart"));
  updateWindow({ id: "funding", title: "Funding", render });
  assert.ok(!layout().some((p) => p.id === "funding"));
  assert.equal(useWindows.getState().specs.funding, undefined);
});

test("a layout too large for a smaller screen gives way to the view's own places there, and comes back on a screen it fits", () => {
  forgetMemoryForTests();
  presetsFrom((view, area) => presetOf(view, area));
  const specs = ["chart", "book", "positions", "trade"].map((id) => ({ id, title: id, render: () => null, min: BLOCK_MIN[id] }));
  const state = useWindows.getState();
  state.setViewport({ width: 1920, height: 1040 });
  state.resetView(specs, presetOf(state.view, areaOf({ width: 1920, height: 1040 })));
  const first = Object.fromEntries(useWindows.getState().layout.windows.map((w) => [w.id, w.rect]));
  for (const [width, height] of [[1280, 720], [960, 940], [1100, 800]]) {
    useWindows.getState().setViewport({ width, height });
    const now = useWindows.getState().layout;
    const preset = presetOf(state.view, now.area).rects;
    for (const w of now.windows) {
      assert.ok(w.rect.width >= w.min.width && w.rect.height >= w.min.height, `${w.id} at ${width}`);
      assert.deepEqual(w.rect, preset.get(w.id), `${w.id} at ${width}`);
    }
  }
  useWindows.getState().setViewport({ width: 1920, height: 1040 });
  for (const w of useWindows.getState().layout.windows) assert.deepEqual(w.rect, first[w.id], w.id);
  presetsFrom(() => null);
});

test("a press that moves nothing on a smaller screen leaves the person's layout remembered; a real move there is theirs", () => {
  items.clear();
  forgetMemoryForTests();
  presetsFrom((view, area) => presetOf(view, area));
  const specs = ["chart", "book", "positions", "trade"].map((id) => ({ id, title: id, render: () => null, min: BLOCK_MIN[id] }));
  const state = useWindows.getState();
  state.setViewport({ width: 1920, height: 1040 });
  state.resetView(specs, presetOf(state.view, areaOf({ width: 1920, height: 1040 })));
  const first = Object.fromEntries(useWindows.getState().layout.windows.map((w) => [w.id, w.rect]));
  const saved = items.get(layoutKey(state.view));
  useWindows.getState().setViewport({ width: 1100, height: 800 });
  useWindows.getState().settle();
  assert.equal(items.get(layoutKey(state.view)), saved, "the press saved nothing");
  useWindows.getState().setViewport({ width: 1920, height: 1040 });
  for (const w of useWindows.getState().layout.windows) assert.deepEqual(w.rect, first[w.id], w.id);
  useWindows.getState().setViewport({ width: 1100, height: 800 });
  const moved = useWindows.getState().layout;
  const landed = { ...moved, windows: moved.windows.map((w) => (w.id === "trade" ? { ...w, rect: { ...w.rect, y: w.rect.y + 8 } } : w)) };
  useWindows.getState().settle(landed);
  assert.notEqual(items.get(layoutKey(state.view)), saved, "the move is remembered");
  presetsFrom(() => null);
});

test("«Snap together» stands the view's blocks where the view has them; with a block it has no place for, one grid", () => {
  items.clear();
  reload();
  useWindows.getState().showView("trade", ALL, preset("trade"));
  const state = useWindows.getState();
  state.drag({ ...state.layout, windows: state.layout.windows.map((w) => (w.id === "book" ? { ...w, rect: { ...w.rect, x: 400, y: 300 } } : w)) }, []);
  useWindows.getState().settle();
  useWindows.getState().grid(preset("trade"));
  for (const p of layout()) assert.deepEqual(p.rect, preset("trade").rects.get(p.id), p.id);
  openWindow(ALL.find((s) => s.id === "markets"));
  useWindows.getState().grid(preset("trade"));
  const rects = layout().map((p) => p.rect);
  for (let i = 0; i < rects.length; i += 1) for (let j = i + 1; j < rects.length; j += 1) {
    const [a, b] = [rects[i], rects[j]];
    assert.ok(!(a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height), "no two blocks overlap in the grid");
  }
});

test("the page moves the view's own places only where they stand untouched — never a layout the person arranged, never remembered", () => {
  const area = areaOf(SCREEN);
  const usual = presetOf("trade", area);
  const quiet = presetOf("trade", area, false, false, true);
  const band = () => layout().find((w) => w.id === "positions").rect.height;
  items.clear();
  reload();
  useWindows.getState().showView("trade", ALL, quiet);
  assert.equal(band(), BLOCK_MIN.positions.height, "opened with nothing to show: the band at its least");
  // The first wallet or position: the band takes its own height, the chart gives it back.
  useWindows.getState().stand(quiet, usual);
  assert.equal(band(), usual.rects.get("positions").height);
  assert.deepEqual(layout().find((w) => w.id === "chart").rect, usual.rects.get("chart"));
  assert.equal(items.get(KEY) ?? null, null, "nothing the person did: nothing remembered");
  // Asked again, or from places the blocks do not stand in: nothing moves.
  const before = layout();
  useWindows.getState().stand(quiet, usual);
  assert.deepEqual(layout(), before);
  // …and back, the same way.
  useWindows.getState().stand(usual, quiet);
  assert.equal(band(), BLOCK_MIN.positions.height);

  // A layout the person arranged is theirs: a block moved by hand, and the band stays where they left it.
  const moved = useWindows.getState().layout;
  const chart = moved.windows.find((w) => w.id === "chart");
  const theirs = { ...moved, windows: moved.windows.map((w) => (w === chart ? { ...w, rect: { ...w.rect, height: w.rect.height - 60 } } : w)) };
  useWindows.getState().drag(theirs, []);
  useWindows.getState().settle();
  useWindows.getState().stand(quiet, usual);
  assert.equal(band(), BLOCK_MIN.positions.height, "not the view's stand any more: left alone");

  // A locked desk holds every block; a block on the whole screen stays there; a block the view has no place for means the person arranged the desk.
  for (const prepare of [() => useWindows.getState().setLocked(true), () => useWindows.getState().full("chart"), () => openWindow({ id: "funding", title: "Funding", render })]) {
    items.clear();
    reload();
    useWindows.getState().showView("trade", ALL, quiet);
    prepare();
    const was = band();
    useWindows.getState().stand(quiet, usual);
    assert.equal(band(), was);
    useWindows.getState().setLocked(false);
  }

  // A phone has no desk to stand.
  items.clear();
  reload();
  useWindows.getState().showView("trade", ALL, quiet);
  useWindows.setState({ desk: false });
  useWindows.getState().stand(quiet, usual);
  assert.equal(band(), BLOCK_MIN.positions.height);
});
