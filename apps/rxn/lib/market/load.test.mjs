import { test } from "node:test";
import assert from "node:assert/strict";
import { Worker } from "node:worker_threads";

import { weightOf } from "./info.ts";

/**
 * What the terminal asks Hyperliquid at load — the page's own market reading (`feed.ts` `startFeed`: the main perps, the
 * venue's dexes, each dex's markets, its notes) through the page's own reader (`info.ts`), each tab a thread of its own
 * and the tabs talking over a real `BroadcastChannel`, as a browser's do. Hyperliquid answers from the engine's
 * record (`engine/fixtures`: the main perps and ten HIP-3 dexes). Measured on the built site with the whole page
 * too.
 */

/** The load of one tab, by the record: the main perps, the dexes' list, the notes, and each of the ten dexes — once. */
const ONE_TAB_READS = 13;

/** The longest a tab's load is waited for — a machine busy with the whole suite starts a thread slowly; a tab that never loads is said. */
const LOAD_MS = 60_000;

/**
 * Opens `tabs` tabs — `after`: each once the one before has loaded; otherwise all at once — and gives every read any of
 * them sent. Each tab says itself when its load is over (`load-tab.mjs`, `done`): nothing here stands for that by time —
 * a second with no read is also what a thread still starting looks like (`slow`: a tab that starts that late).
 */
async function load(tabs, after, slow = 0) {
  const reads = [];
  const workers = [];
  const loads = [];
  try {
    for (let tab = 0; tab < tabs; tab += 1) {
      const worker = new Worker(new URL("./load-tab.mjs", import.meta.url), { workerData: { tab, slow } });
      workers.push(worker);
      const loaded = new Promise((resolve, reject) => {
        const late = setTimeout(() => reject(new Error(`tab ${tab} did not load in ${LOAD_MS / 1_000} s`)), LOAD_MS);
        worker.on("message", (m) => {
          if (m.read) reads.push(m);
          if (m.done === undefined) return;
          clearTimeout(late);
          resolve();
        });
        worker.on("error", (e) => {
          clearTimeout(late);
          reject(e);
        });
      });
      loads.push(loaded);
      if (after) await loaded;
    }
    await Promise.all(loads);
  } finally {
    /* Whatever happened, no tab outlives the test — and a tab that failed while another was waited for is no stray rejection. */
    await Promise.allSettled(loads);
    await Promise.all(workers.map((w) => w.terminate()));
  }
  return reads;
}

const weight = (reads) => reads.reduce((sum, r) => sum + weightOf(r.read), 0);
const keys = (reads) => reads.map((r) => JSON.stringify(r.read));

test("one tab at load asks each read once", async () => {
  const reads = await load(1, false);
  assert.equal(reads.length, ONE_TAB_READS);
  assert.equal(new Set(keys(reads)).size, reads.length);
  assert.equal(weight(reads), 260);
});

test("a tab slow to start is waited for: its load is counted when it says so, not after a second of silence", async () => {
  const reads = await load(1, false, 1_500);
  assert.equal(reads.length, ONE_TAB_READS);
  assert.equal(weight(reads), 260);
});

test("three tabs opened one after another read what one tab reads: the second and third take the first's answers", async () => {
  const reads = await load(3, true);
  assert.equal(reads.length, ONE_TAB_READS, `the venue was asked ${reads.length} times`);
  assert.deepEqual(new Set(reads.map((r) => r.tab)), new Set([0]));
});

test("three tabs opened at once still ask each read about once — never three times", async () => {
  const reads = await load(3, false);
  assert.ok(reads.length <= ONE_TAB_READS + 3, `the venue was asked ${reads.length} times`);
  const twice = keys(reads).filter((k, i, all) => all.indexOf(k) !== i);
  assert.ok(twice.length <= 3, `asked twice: ${twice.join(", ")}`);
});
