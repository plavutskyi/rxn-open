import assert from "node:assert/strict";
import test from "node:test";

import { CLUSTER_COMPACT, SHRINK_LEAST, TAPE_COMPACT, TAPE_LEAST, columnAt, edgeAt, ladderNumber, placeColumns, quantile, rowAt, rowsFit, shortNumber, shouldRecentre } from "./layout.ts";
import { DEFAULT_SETTINGS } from "./settings.ts";

const COLS = DEFAULT_SETTINGS.columns;

test("the ladder is a narrow strip at the right edge; the tape takes all the room the others leave", () => {
  const at = placeColumns(COLS, 560);
  assert.deepEqual(at.map((c) => c.key), ["clusters", "tape", "pullStack", "orders", "book", "price"]);
  assert.equal(at.at(-1).x + at.at(-1).w, 560);
  assert.equal(at.find((c) => c.key === "pullStack").w, 44);
  assert.equal(at.find((c) => c.key === "orders").w, 42);
  assert.equal(at.find((c) => c.key === "book").w, 82);
  assert.equal(at.find((c) => c.key === "price").w, 72);
  assert.equal(at.find((c) => c.key === "tape").w, 560 - 126 - 44 - 42 - 82 - 72);
  const wide = placeColumns(COLS, 900);
  assert.equal(wide.find((c) => c.key === "tape").w, 900 - 126 - 44 - 42 - 82 - 72);
  assert.equal(wide.find((c) => c.key === "book").w, 82);
  assert.equal(wide.find((c) => c.key === "price").w, 72);
  assert.equal(wide.find((c) => c.key === "price").x, 900 - 72);
});

test("multi-DOM density: 4 DOMs keep clusters+tape, 6 DOMs keep tape+ladder, and ultra-narrow widths never clip or overflow", () => {
  const keys = (w) => placeColumns(COLS, w).map((c) => c.key);
  assert.equal(TAPE_LEAST, 120);
  assert.equal(TAPE_COMPACT, 56);
  assert.equal(CLUSTER_COMPACT, 46);
  /* 4 DOMs on 1440px (~345px each): still shows clusters + tape + full ladder! */
  assert.deepEqual(keys(345), ["clusters", "tape", "pullStack", "orders", "book", "price"]);
  assert.deepEqual(keys(310), ["clusters", "tape", "orders", "book", "price"]);
  /* 6 DOMs on 1440px (~235px each): drops clusters, keeps compact tape + full ladder! */
  assert.deepEqual(keys(260), ["tape", "orders", "book", "price"]);
  /* 8 DOMs (~175px each) and ultra-narrow (80px, 120px): clean ladder with exact width sum and zero overflow */
  assert.deepEqual(keys(175), ["orders", "book", "price"]);
  for (const w of [60, 80, 94, 120, 175, 255, 345, 560]) {
    const placed = placeColumns(COLS, w);
    assert.ok(placed.length >= 3, `width ${w} keeps orders+book+price`);
    assert.equal(placed.at(-1).x + placed.at(-1).w, w, `exact width match at ${w}`);
    assert.ok(placed.every((c) => c.w >= 0 && c.x >= 0 && c.x + c.w <= w), `no overflow at ${w}`);
  }
  const narrow = placeColumns(COLS, 120);
  assert.deepEqual(narrow.map((c) => c.key), ["orders", "book", "price"]);
  assert.ok(narrow.every((c) => c.w >= SHRINK_LEAST));
  const allOn = COLS.map((c) => ({ ...c, on: true }));
  assert.deepEqual(placeColumns(allOn, 700).map((c) => c.key), ["clusters", "volume", "delta", "tape", "pullStack", "orders", "book", "price"]);
  const noTape = placeColumns(COLS.map((c) => (c.key === "tape" || c.key === "clusters" || c.key === "pullStack" ? { ...c, on: false } : c)), 300);
  assert.equal(noTape.find((c) => c.key === "book").w, 300 - 72 - 42);
  assert.deepEqual(placeColumns([], 300), []);
  assert.equal(columnAt(placeColumns(COLS, 600), 0), "clusters");
  assert.equal(columnAt(placeColumns(COLS, 600), 599), "price");
  assert.equal(columnAt(placeColumns(COLS, 600), 605), null);
});

test("a column edge: the column a drag widens, the tape giving the room — the edge stays under the pointer", () => {
  const at = placeColumns(COLS, 560);
  const tape = at.find((c) => c.key === "tape");
  const pullStack = at.find((c) => c.key === "pullStack");
  const orders = at.find((c) => c.key === "orders");
  const book = at.find((c) => c.key === "book");
  const price = at.find((c) => c.key === "price");
  assert.deepEqual(edgeAt(at, tape.x), { key: "clusters", sign: 1 });
  assert.deepEqual(edgeAt(at, pullStack.x + 2), { key: "pullStack", sign: -1 });
  assert.deepEqual(edgeAt(at, orders.x + 2), { key: "orders", sign: -1 });
  assert.deepEqual(edgeAt(at, book.x - 3), { key: "book", sign: -1 });
  assert.deepEqual(edgeAt(at, price.x), { key: "price", sign: -1 });
  assert.equal(edgeAt(at, book.x + 20), null);
  const noTape = placeColumns(COLS.map((c) => (c.key === "tape" || c.key === "clusters" || c.key === "pullStack" ? { ...c, on: false } : c)), 300);
  assert.deepEqual(edgeAt(noTape, noTape.find((c) => c.key === "book").x), { key: "orders", sign: 1 });
  assert.deepEqual(edgeAt(noTape, noTape.find((c) => c.key === "price").x), { key: "price", sign: -1 });
});

test("rows: whole rows in the height, the row under a point, when to come back to the price", () => {
  assert.equal(rowsFit(400, 16), 25);
  assert.equal(rowsFit(10, 16), 3);
  assert.equal(rowAt(1000, 0, 16), 1000);
  assert.equal(rowAt(1000, 33, 16), 998);
  assert.equal(shouldRecentre({ centre: 100, priceRow: 105, rows: 30, still: false, auto: true }), false);
  assert.equal(shouldRecentre({ centre: 100, priceRow: 110, rows: 30, still: false, auto: true }), true);
  assert.equal(shouldRecentre({ centre: 100, priceRow: 110, rows: 30, still: true, auto: true }), false);
  assert.equal(shouldRecentre({ centre: 100, priceRow: 140, rows: 30, still: false, auto: false }), false);
});

test("short numbers, as a book's column reads them", () => {
  assert.equal(shortNumber(950), "950");
  assert.equal(shortNumber(1_250), "1.25K");
  assert.equal(shortNumber(12_340), "12.3K");
  assert.equal(shortNumber(123_400), "123K");
  assert.equal(shortNumber(1_200_000), "1.2M");
  assert.equal(shortNumber(15_000_000), "15M");
  assert.equal(shortNumber(2.5), "2.5");
  assert.equal(shortNumber(0.01234), "0.0123");
  assert.equal(shortNumber(-4_500), "-4.5K");
  assert.equal(shortNumber(0), "0");
});

test("a ladder's sizes: whole with a thin space, millions short, small coins with their decimals", () => {
  assert.equal(ladderNumber(245_000.4), "245 000");
  assert.equal(ladderNumber(1_905), "1 905");
  assert.equal(ladderNumber(2_450_000), "2.45M");
  assert.equal(ladderNumber(15_000_000), "15M");
  assert.equal(ladderNumber(512), "512");
  assert.equal(ladderNumber(12.345), "12.35");
  assert.equal(ladderNumber(0.5234), "0.523");
  assert.equal(ladderNumber(0), "0");
  assert.equal(quantile([5, 1, 3, 2, 4], 0.5), 3);
  assert.equal(quantile([], 0.9), 0);
});

test("a size as a scalper reads it at a glance: whole under a thousand, then K and M", async () => {
  const { compactSize } = await import("./layout.ts");
  const read = (v) => compactSize(v);
  assert.deepEqual([826, 761, 100, 99.5, 12.34, 0.52, 0].map(read), ["826", "761", "100", "99.5", "12.34", "0.52", "0"]);
  assert.deepEqual([1_000, 1_200, 2_849, 4_500, 45_230, 99_949].map(read), ["1K", "1.2K", "2.8K", "4.5K", "45.2K", "99.9K"]);
  assert.deepEqual([99_950, 452_300, 968_403].map(read), ["100K", "452K", "968K"]);
  assert.deepEqual([999_950, 1_470_000, 2_200_000, 12_340_000, 3_000_000_000].map(read), ["1M", "1.47M", "2.2M", "12.3M", "3B"]);
  assert.equal(read(999.4), "999");
  assert.equal(read(999.6), "1K");
  assert.equal(read(-2_849), "-2.8K");
  assert.equal(read(0.000123), "0.000123");
});

test("the rows come back to the price by themselves — the pointer on them does not hold them, a drag or a scroll away does", async () => {
  const { shouldRecentre } = await import("./layout.ts");
  const far = { centre: 100, priceRow: 130, rows: 60, auto: true, share: 0.22 };
  assert.equal(shouldRecentre({ ...far, still: false }), true);
  assert.equal(shouldRecentre({ ...far, still: true }), false);
  const { readFileSync } = await import("node:fs");
  const pro = readFileSync(new URL("../../components/prodom/ProDom.tsx", import.meta.url), "utf8");
  assert.match(pro, /const still = drag\.current !== null \|\| view\.current\.manual;/);
  assert.match(pro, /if \(centre !== null && pointer\.current\.inside\) jumpedAt\.current = performance\.now\(\);/);
  assert.match(pro, /if \(performance\.now\(\) - jumpedAt\.current < JUMP_GUARD_MS\) \{/);
  assert.match(pro, /const JUMP_GUARD_MS = 350;/);
});
