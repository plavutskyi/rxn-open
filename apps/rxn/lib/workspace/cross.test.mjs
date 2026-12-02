import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { ARM_CELL, ARM_GAP, ARM_LEAST, ARM_PX, armSize, DESK_SHARE, deskLanding, deskShare, docks, docksDesk, landing, sideDirection, SIDES } from "./cross.ts";

/**
 * The cross a window is docked by: where each place lands the window, which places move anything, and that the board
 * draws it only for a mouse's carry.
 */

const box = { x: 100, y: 50, w: 800, h: 600 };

test("a place on a stack lands the window on that half of it; the middle — on all of it, a tab there", () => {
  assert.deepEqual(landing(box, "left"), { x: 100, y: 50, w: 400, h: 600 });
  assert.deepEqual(landing(box, "right"), { x: 500, y: 50, w: 400, h: 600 });
  assert.deepEqual(landing(box, "top"), { x: 100, y: 50, w: 800, h: 300 });
  assert.deepEqual(landing(box, "bottom"), { x: 100, y: 350, w: 800, h: 300 });
  assert.deepEqual(landing(box, "center"), box);
  /* The cross is one: a place a row and a column, the middle in the middle. */
  assert.deepEqual(Object.keys(ARM_CELL).sort(), ["bottom", "center", "left", "right", "top"]);
  assert.deepEqual(ARM_CELL.center, [2, 2]);
  assert.equal(new Set(Object.values(ARM_CELL).map(([r, c]) => `${r}:${c}`)).size, 5, "no two places in one cell");
});

test("a side of the desk lands the window along that whole side", () => {
  const desk = { x: 0, y: 0, w: 1800, h: 900 };
  assert.deepEqual(deskLanding(desk, "left", 1 / 3), { x: 0, y: 0, w: 600, h: 900 });
  assert.deepEqual(deskLanding(desk, "right", 1 / 3), { x: 1200, y: 0, w: 600, h: 900 });
  assert.deepEqual(deskLanding(desk, "top", 1 / 3), { x: 0, y: 0, w: 1800, h: 300 });
  assert.deepEqual(deskLanding(desk, "bottom", 1 / 3), { x: 0, y: 600, w: 1800, h: 300 });
  assert.deepEqual(deskLanding(desk, "bottom"), { x: 0, y: 450, w: 1800, h: 450 }, "half where nothing says otherwise");
  assert.equal(DESK_SHARE, 1 / 2);
  /* The share is the layout's own: two stacks side by side and a window let go under them — half the desk (seen on the
     stand: 467 px of 938); let go at their left — a third, a part equal to theirs. */
  const sideBySide = { orientation: "HORIZONTAL", parts: 2 };
  assert.equal(deskShare(sideBySide, "bottom", false), 1 / 2);
  assert.equal(deskShare(sideBySide, "top", true), 1 / 2);
  assert.equal(deskShare(sideBySide, "left", false), 1 / 3);
  assert.equal(deskShare(sideBySide, "right", true), 1 / 2, "a stack carried whole leaves its own part: two parts again");
  assert.equal(deskShare({ orientation: "VERTICAL", parts: 3 }, "bottom", false), 1 / 4);
  assert.equal(deskShare(null, "left", false), 1 / 2);
  assert.deepEqual(SIDES.map(sideDirection), ["above", "left", "right", "below"]);
});

test("the cross fits its window: whole in a wide one, smaller in a narrow one, none where a place could not be aimed at", () => {
  assert.equal(armSize(box), ARM_PX);
  assert.equal(armSize({ x: 0, y: 0, w: ARM_PX * 3 + ARM_GAP * 2 + 12, h: 900 }), ARM_PX);
  const narrow = armSize({ x: 0, y: 0, w: 110, h: 900 });
  assert.ok(narrow >= ARM_LEAST && narrow < ARM_PX, String(narrow));
  assert.equal(armSize({ x: 0, y: 0, w: 60, h: 900 }), 0);
});

test("a place is open only where letting go moves something", () => {
  const tab = { kind: "panel", id: "w1", from: "g1", alone: false };
  const only = { kind: "panel", id: "w1", from: "g1", alone: true };
  const stack = { kind: "group", id: "g1", from: "g1", alone: false };
  const other = { group: "g2", floating: false };
  const own = { group: "g1", floating: false };
  for (const arm of ["left", "right", "top", "bottom", "center"]) assert.ok(docks(tab, other, arm) && docks(only, other, arm) && docks(stack, other, arm), arm);
  /* Onto its own stack: a window of several goes to a side; the only window, and the stack itself, go nowhere. */
  assert.ok(docks(tab, own, "left") && docks(tab, own, "bottom"));
  assert.equal(docks(tab, own, "center"), false, "already a tab there");
  for (const arm of ["left", "right", "top", "bottom", "center"]) assert.equal(docks(only, own, arm) || docks(stack, own, arm), false, arm);
  /* A floating stack takes a tab, never a side. */
  assert.ok(docks(tab, { group: "g2", floating: true }, "center"));
  assert.equal(docks(tab, { group: "g2", floating: true }, "left"), false);
  /* The desk's sides: not for its only stack, nor its only window. */
  assert.equal(docksDesk(stack, 1), false);
  assert.equal(docksDesk(only, 1), false);
  assert.ok(docksDesk(tab, 1), "one of several windows of the only stack goes along a side");
  assert.ok(docksDesk(stack, 2) && docksDesk(only, 2));
});

test("the board draws the cross for a mouse's carry, and never on a locked desk", () => {
  const board = readFileSync(new URL("../../components/workspace/Board.tsx", import.meta.url), "utf8");
  assert.match(board, /\{!locked && <DockCross api=\{dock\} host=\{host\} \/>\}/);
  const cross = readFileSync(new URL("../../components/workspace/DockCross.tsx", import.meta.url), "utf8");
  assert.match(cross, /api\.onWillDragPanel\(/);
  assert.match(cross, /api\.onWillDragGroup\(/);
  assert.match(cross, /!\(native instanceof DragEvent\)\) return;/, "a finger's carry keeps the library's own places");
  assert.match(cross, /panel\.api\.moveTo\(\{ group: fresh, position: 'center' \}\)/, "a window along a side of the desk: a new stack there, the window into it");
  const css = readFileSync(new URL("../../components/workspace/workspace.module.css", import.meta.url), "utf8");
  assert.match(css, /\.cross \{\n  position: absolute;\n  inset: 0;\n  z-index: 80;\n  pointer-events: none;\n\}/, "the layer lets the mouse through: only its places take it");
});
