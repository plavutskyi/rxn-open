import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

import { ownAhead, partsAhead, tellOwnAhead } from "./own-ahead.ts";

/**
 * RXN's own TWAP and the desk's trades limit: the run is weighed whole as it starts — every part a trade it may
 * come to — its parts then go as the run's own, and the parts it has still to send are counted as orders that may still
 * fill. Before, the start asked nothing of the desk, each part asked as a new order, and nothing counted what was ahead.
 */

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const twap = (made, more = {}) => ({ kind: "twap", place: "live", state: "running", reduceOnly: false, made, plan: { children: new Array(10).fill(0) }, ...more });

test("the parts still to send of the TWAPs that run and may open, by place", () => {
  assert.equal(partsAhead([twap(3), twap(0, { place: "practice" })], "live"), 7);
  assert.equal(partsAhead([twap(3), twap(0, { place: "practice" })], "practice"), 10);
  assert.equal(partsAhead([twap(3, { reduceOnly: true })], "live"), 0, "the way out");
  assert.equal(partsAhead([twap(3, { state: "done" })], "live"), 0, "ended");
  assert.equal(partsAhead([twap(3, { away: true })], "live"), 7, "the old rule: driven by another tab, it fell out of this tab's count");
  assert.equal(partsAhead([{ kind: "trail", place: "live", state: "running" }], "live"), 0);
  assert.equal(partsAhead([twap(12)], "live"), 0, "never below none");
});

test("the part sent less than a step ago may not be among the fills read yet: counted, as a TWAP of Hyperliquid's is", () => {
  const now = 1_000_000;
  const run = (lastAt) => twap(3, { plan: { children: new Array(10).fill(0), stepMs: 60_000 }, children: [{ at: now - 200_000 }, { at: now - 130_000 }, { at: lastAt }] });
  assert.equal(partsAhead([run(now - 10_000)], "live", now), 8, "the old rule: 7, the part just sent counted by nothing");
  assert.equal(partsAhead([run(now - 70_000)], "live", now), 7, "sent more than a step ago: among the fills");
});

test("the store tells the count as it loads; without it nothing is ahead, and a count that throws is none", () => {
  assert.equal(ownAhead("live"), 0);
  const release = tellOwnAhead((place) => (place === "live" ? 4 : 1));
  assert.equal(ownAhead("live"), 4);
  assert.equal(ownAhead("practice"), 1);
  release();
  assert.equal(ownAhead("live"), 0);
  const broken = tellOwnAhead(() => {
    throw new Error("not read");
  });
  assert.equal(ownAhead("live"), 0);
  broken();
});

test("the run is weighed whole as it starts, its parts go as its own, and the hands count what is ahead", () => {
  const store = read("../algos/store.ts");
  assert.match(store, /gatePass\(input\.place === 'live' \? 'live' : 'paper', \[\{ kind: 'perp', coin: input\.coin, side: input\.side === 'long' \? 'buy' : 'sell', size: input\.coins, price: port\.mid\(input\.coin\) \?\? 0, count: plan\.children\.length \}\]\)/, "the old start asked nothing of the desk");
  assert.match(store, /if \(gate\?\.problem\) return 'LIMIT';/);
  assert.match(store, /if \(asked\) return stopped\(asked\);/, "stopped after the gate: its hold let go");
  assert.match(store, /tellOwnAhead\(\(place\) => partsAhead\(useOwnAlgos\.getState\(\)\.runs, place\)\);/);
  assert.match(read("../algos/tools-port.ts"), /tif: 'Ioc', reduceOnly: order\.reduceOnly, step: true \}/, "a part is the run's step, not a new order");
  assert.match(read("../algos/practice-port.ts"), /topLevels\(order\.coin\)\), true\);/);
  assert.match(read("../../components/trading/ProDomHand.tsx"), /ahead: \(\) => twapAhead\(twaps \?\? \[\], Date\.now\(\)\) \+ ownAhead\('live'\)/);
  assert.match(read("./paper.ts"), /ahead: \(\) => paperAhead\(\) \+ ownAhead\('practice'\)/);
  assert.doesNotMatch(read("../../components/trading/ProDomHand.tsx"), /from '@\/lib\/algos\/store'/, "the desk never loads RXN's own algorithms itself");
});
