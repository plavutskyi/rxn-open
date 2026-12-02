import { test } from "node:test";
import assert from "node:assert/strict";

import { areaOf, FLOOR, GAP, MIN, stuck } from "./geometry.ts";
import {
  carryIn,
  leastsHold,
  overlapsIn,
  closeIn,
  dockedIn,
  emptyLayout,
  exitFullIn,
  fullIn,
  gridIn,
  moveIn,
  openIn,
  placed,
  popOutIn,
  raiseIn,
  resizeIn,
  seamsIn,
  togetherIn,
  top,
} from "./layout.ts";

const DESK = { width: 1440, height: 860 };
const right = (r) => r.x + r.width;
const bottom = (r) => r.y + r.height;
const inside = (r, area) => r.x >= area.x && r.y >= area.y && right(r) <= right(area) && bottom(r) <= bottom(area);

const FOUR = [
  { id: "chart", min: { width: 420, height: 300 } },
  { id: "book", min: { width: 340, height: 200 } },
  { id: "trade", min: { width: 340, height: 200 } },
  { id: "positions", min: { width: 520, height: 180 } },
];

function four() {
  return FOUR.reduce((layout, ask) => openIn(layout, ask), emptyLayout(DESK));
}

test("windows open near the middle, each a step from the last, the newest in front", () => {
  const layout = four();
  assert.deepEqual(layout.windows.map((w) => w.id), ["chart", "book", "trade", "positions"]);
  assert.equal(top(layout).id, "positions");
  for (const w of layout.windows) assert.ok(inside(w.rect, layout.area));
  assert.equal(placed(layout, "book").rect.x - placed(layout, "chart").rect.x, 32);
  // The least a window asks for is kept, and the default fills in what it does not ask for.
  assert.deepEqual(placed(layout, "chart").min, { width: 420, height: 300 });
  assert.deepEqual(openIn(emptyLayout(DESK), { id: "x" }).windows[0].min, MIN);
  assert.deepEqual(openIn(emptyLayout(DESK), { id: "x", min: { width: 500 } }).windows[0].min, { width: 500, height: MIN.height });
});

test("opening an open window brings it to the front instead of a second one", () => {
  const layout = openIn(four(), { id: "chart" });
  assert.equal(layout.windows.length, 4);
  assert.equal(top(layout).id, "chart");
  assert.equal(raiseIn(layout, "chart"), layout);
  assert.equal(raiseIn(layout, "nothing"), layout);
});

test("closing takes the window away; closing the one on the whole screen gives the screen back", () => {
  const full = fullIn(four(), "book");
  assert.equal(full.full, "book");
  const closed = closeIn(full, "book");
  assert.equal(closed.full, null);
  assert.deepEqual(closed.windows.map((w) => w.id), ["chart", "trade", "positions"]);
  assert.equal(closeIn(closed, "book"), closed);
});

test("full screen: one window at a time, in front; back from it, the window is where it was", () => {
  const before = four();
  const full = fullIn(before, "chart");
  assert.equal(full.full, "chart");
  assert.equal(top(full).id, "chart");
  assert.deepEqual(placed(full, "chart").rect, placed(before, "chart").rect);
  // Another window on the whole screen takes the place of the first.
  assert.equal(fullIn(full, "trade").full, "trade");
  // Bringing another window to the front gives the screen up.
  assert.equal(raiseIn(full, "trade").full, null);
  const back = exitFullIn(full);
  assert.equal(back.full, null);
  assert.deepEqual(placed(back, "chart").rect, placed(before, "chart").rect);
  assert.equal(exitFullIn(back), back);
  assert.equal(fullIn(back, "nothing"), back);
});

test("the grid sticks every window into the workspace in the order they opened", () => {
  const grid = gridIn(fullIn(four(), "trade"));
  assert.equal(grid.full, null);
  const [chart, book, trade, positions] = ["chart", "book", "trade", "positions"].map((id) => placed(grid, id).rect);
  assert.ok(chart.width > book.width && book.x === trade.x && positions.width === grid.area.width);
  assert.ok(stuck(chart, book) && stuck(book, trade) && stuck(trade, positions));
  for (const id of ["chart", "book", "trade", "positions"]) assert.ok(dockedIn(grid, id));
  assert.ok(togetherIn(grid));
  assert.ok(!togetherIn(four()));
  assert.ok(togetherIn(emptyLayout(DESK)) && togetherIn(openIn(emptyLayout(DESK), { id: "one" })));
  assert.ok(!togetherIn(popOutIn(grid, "positions")));
  // The grid's seams, each once, for the grips.
  const seams = seamsIn(grid);
  assert.equal(seams.length, 5);
  assert.ok(seams.some((s) => s.axis === "x" && s.at === right(chart) + GAP / 2));
  assert.ok(seams.some((s) => s.axis === "y" && s.at === bottom(chart) + GAP / 2));
});

test("pop out: out of the grid the window floats free, in front, sticking to nothing", () => {
  const grid = gridIn(four());
  const out = popOutIn(grid, "book");
  assert.equal(top(out).id, "book");
  assert.ok(!dockedIn(out, "book"));
  assert.ok(inside(placed(out, "book").rect, out.area));
  // The others stay stuck where they were.
  for (const id of ["chart", "trade", "positions"]) assert.deepEqual(placed(out, id).rect, placed(grid, id).rect);
  // A window that already floats stays where it is.
  assert.deepEqual(placed(popOutIn(out, "book"), "book").rect, placed(out, "book").rect);
});

test("pop out from the whole screen: the screen given back, the window floating free", () => {
  const full = fullIn(gridIn(four()), "chart");
  const out = popOutIn(full, "chart");
  assert.equal(out.full, null);
  assert.equal(top(out).id, "chart");
  assert.ok(!dockedIn(out, "chart"));
});

test("dragging a window out of the grid moves it alone; the seam it leaves stays with the others", () => {
  const grid = gridIn(four());
  const start = placed(grid, "trade").rect;
  const { layout } = moveIn(grid, "trade", start, -300, -200);
  assert.deepEqual(placed(layout, "trade").rect, { ...start, x: start.x - 300, y: start.y - 200 });
  for (const id of ["chart", "book", "positions"]) assert.deepEqual(placed(layout, id).rect, placed(grid, id).rect);
  // Dragged back near its old place, it sticks back in.
  const back = moveIn(layout, "trade", placed(layout, "trade").rect, 300 - 5, 200 + 6);
  assert.deepEqual(placed(back.layout, "trade").rect, start);
  assert.ok(back.guides.length > 0);
});

test("stretching a seam in the grid keeps every window stuck and at least its least", () => {
  const grid = gridIn(four());
  for (const [id, handle, dx, dy] of [
    ["chart", "e", -2000, 0],
    ["chart", "e", 2000, 0],
    ["positions", "n", 0, -2000],
    ["positions", "n", 0, 2000],
    ["chart", "se", 900, 900],
    ["book", "s", 0, 900],
    ["trade", "nw", -900, -900],
  ]) {
    const { layout } = resizeIn(grid, id, handle, dx, dy);
    const rects = Object.fromEntries(layout.windows.map((w) => [w.id, w.rect]));
    for (const w of layout.windows) {
      assert.ok(w.rect.width >= w.min.width && w.rect.height >= w.min.height, `${id} ${handle}: ${w.id}`);
      assert.ok(inside(w.rect, layout.area), `${id} ${handle}: ${w.id}`);
    }
    assert.ok(stuck(rects.chart, rects.book) && stuck(rects.book, rects.trade) && stuck(rects.chart, rects.positions), `${id} ${handle}`);
    assert.equal(seamsIn(layout).length, 5, `${id} ${handle}`);
  }
});

test("off the screen never: a smaller screen carries every window inside, the seams kept", () => {
  const grid = gridIn(four());
  const small = carryIn(grid, { width: 1100, height: 720 });
  assert.deepEqual(small.area, areaOf({ width: 1100, height: 720 }));
  const rects = Object.fromEntries(small.windows.map((w) => [w.id, w.rect]));
  for (const w of small.windows) assert.ok(inside(w.rect, small.area), w.id);
  assert.ok(stuck(rects.chart, rects.book) && stuck(rects.book, rects.trade) && stuck(rects.trade, rects.positions));
  // Smaller than the leasts allow (544 px of height for 200 + 200 + 180): stuck and inside first, never below the floor.
  for (const w of small.windows) assert.ok(w.rect.width >= FLOOR.width && w.rect.height >= FLOOR.height, w.id);
  // Back on the first screen the grid is as it was, give or take the rounding of a pixel.
  carryIn(small, DESK).windows.forEach((w, i) => {
    const was = grid.windows[i].rect;
    for (const k of ["x", "y", "width", "height"]) assert.ok(Math.abs(w.rect[k] - was[k]) <= 1, `${w.id}.${k}`);
  });
  assert.equal(carryIn(grid, DESK), grid);
  // A floating window keeps its size and stays whole when the screen narrows.
  const opened = openIn(emptyLayout(DESK), { id: "book", size: { width: 500, height: 400 } });
  const one = moveIn(opened, "book", placed(opened, "book").rect, 300, 0).layout;
  assert.ok(!dockedIn(one, "book"));
  const narrow = carryIn(one, { width: 960, height: 860 });
  assert.ok(inside(placed(narrow, "book").rect, narrow.area));
  assert.deepEqual([placed(narrow, "book").rect.width, placed(narrow, "book").rect.height], [500, 400]);
});

test("a layout says when a block stands under its least, and when one stands over another", () => {
  let layout = emptyLayout(DESK);
  const area = layout.area;
  layout = openIn(layout, { id: "chart", min: { width: 320, height: 220 } }, { rect: { x: area.x, y: area.y, width: 600, height: 400 }, full: false, docked: true });
  layout = openIn(layout, { id: "band", min: { width: 420, height: 150 } }, { rect: { x: area.x, y: area.y + 400 + GAP, width: 600, height: 150 }, full: false, docked: true });
  assert.equal(leastsHold(layout), true);
  assert.equal(overlapsIn(layout, "band"), false);
  const small = carryIn(layout, { width: DESK.width, height: 500 });
  assert.equal(leastsHold(small), false);
  layout = openIn(layout, { id: "over", min: { width: 280, height: 180 } }, { rect: { x: area.x + 100, y: area.y + 100, width: 300, height: 200 }, full: false, docked: true });
  assert.equal(overlapsIn(layout, "over"), true);
});

test("a remembered place opens the window there, carried onto the workspace, and on the whole screen if it was", () => {
  const area = areaOf(DESK);
  const remembered = { rect: { x: area.x, y: area.y, width: 600, height: 400 }, full: false };
  const layout = openIn(emptyLayout(DESK), { id: "book" }, remembered);
  assert.deepEqual(placed(layout, "book").rect, remembered.rect);
  const full = openIn(emptyLayout(DESK), { id: "book" }, { ...remembered, full: true });
  assert.equal(full.full, "book");
  // A remembered place off this workspace is moved back into it.
  const off = openIn(emptyLayout(DESK), { id: "book" }, { rect: { x: 5000, y: -300, width: 600, height: 400 }, full: false });
  assert.ok(inside(placed(off, "book").rect, off.area));
});

test("let go over another block, the two swap places; over its own empty place, it goes home; elsewhere, nothing snaps", async () => {
  const { dropAt, dropIn } = await import("./layout.ts");
  const grid = gridIn(["chart", "book", "trade", "positions"].reduce((l, id) => openIn(l, { id }), emptyLayout(DESK)));
  const at = (id) => placed(grid, id).rect;
  const from = at("book");
  const mid = (r) => [r.x + r.width / 2, r.y + r.height / 2];
  // Over the chart: the book takes the chart's place and the chart the book's.
  const swap = dropAt(grid, "book", from, ...mid(at("chart")));
  assert.deepEqual(swap, { kind: "swap", rect: at("chart"), with: "chart" });
  const swapped = dropIn(grid, "book", from, swap);
  assert.deepEqual(placed(swapped, "book").rect, at("chart"));
  assert.deepEqual(placed(swapped, "chart").rect, from);
  // Dragged off and brought back over its own place: home, exactly where it stood.
  const away = { ...grid, windows: grid.windows.map((w) => (w.id === "book" ? { ...w, rect: { ...w.rect, x: 40, y: 600 } } : w)) };
  const home = dropAt(away, "book", from, ...mid(from));
  assert.equal(home.kind, "home");
  assert.deepEqual(placed(dropIn(away, "book", from, home), "book").rect, from);
  // The dragged block itself never counts as a place to snap into.
  assert.equal(dropAt(grid, "book", { x: 0, y: 0, width: 1, height: 1 }, ...mid(at("book"))), null);
});

