import assert from "node:assert/strict";
import test from "node:test";
import { baseStep, Footprint, regroup } from "./cluster.ts";
import { fineKey, printRow, rowOf, stepAt, tickAt, tickFor, tradedRows } from "./prodom.ts";

/* One rule of the tick for the book and the clusters, and one row for a print at any grouping. */

test("the book's tick and the clusters' step are one rule", () => {
  const cases = [
    [76_816.5, "perp", 5],
    [121_510, "perp", 5],
    [3_012.4, "perp", 4],
    [23.456, "perp", 2],
    [0.0041, "perp", 0],
    [0.0041, "spot", 0],
    [38.12, "spot", 2],
    [0.000123, "spot", 0],
  ];
  for (const [price, kind, sz] of cases) {
    const most = (kind === "perp" ? 6 : 8) - sz;
    assert.equal(baseStep(price, most), tickAt(price, kind, sz), `${price} ${kind} ${sz}`);
    assert.equal(tickFor(price, most), tickAt(price, kind, sz));
  }
});

test("a print stands on the row of the level it took: a buy at or over, a sale at or under", () => {
  const step = { units: 5, decimals: 0 };
  assert.equal(printRow(76_812, step, "buy"), rowOf(76_812, step, "sell"), "a buy lifts the ask: the ask's row");
  assert.equal(printRow(76_812, step, "sell"), rowOf(76_812, step, "buy"), "a sale hits the bid: the bid's row");
  assert.equal(printRow(76_815, step, "buy"), printRow(76_815, step, "sell"), "on the grid both are the price");
});

test("the book's volume column and a cluster put every print on the same row at every grouping", () => {
  const prints = [
    [3_012.3, "buy", 0.5],
    [3_012.4, "sell", 1.2],
    [3_012.7, "buy", 0.3],
    [3_013.0, "sell", 0.8],
    [3_013.1, "buy", 2],
    [3_014.9, "sell", 0.4],
    [3_015.0, "buy", 0.7],
  ];
  const decimals = 2;
  for (const group of [1, 2, 5, 10, 25]) {
    const step = stepAt(3_013, "perp", 4, group);
    /* The book: prints kept at the market's finest unit, regrouped at the row's step. */
    const fine = new Map();
    for (const [price, side, size] of prints) {
      const key = fineKey(price, decimals);
      const at = fine.get(key) ?? { buy: 0, sell: 0 };
      at[side] += size;
      fine.set(key, at);
    }
    const book = tradedRows(fine, decimals, step);
    /* The clusters: a footprint on the tick, regrouped by the multiple. */
    const fp = new Footprint({ frameMs: 60_000, step: tickAt(3_013, "perp", 4) });
    prints.forEach(([price, side, size], i) => fp.add({ id: i + 1, time: 1_000 + i, price, size, side }));
    const cluster = regroup(fp.last().levels, group);
    const rows = (m) => [...m.entries()].filter(([, v]) => v.buy + v.sell > 0).map(([k, v]) => [k, Number(v.buy.toFixed(8)), Number(v.sell.toFixed(8))]).sort((a, b) => a[0] - b[0]);
    assert.deepEqual(rows(cluster), rows(book), `×${group}`);
  }
});
