import { test } from "node:test";
import assert from "node:assert/strict";

/**
 * The screener's page loads none of the levels' own code: «Near a level» brings it with its first hours
 * (`lib/movers/hours-pick.ts`, a dynamic import of `lib/movers/feed.ts`). Without levels on the chart the pick never
 * reads hours, so the page carries what it carried before — the levels' engine, its reads of candles and the trend's
 * plan behind them stay out of it.
 */

const HEAVY = ["engine/levels.ts", "engine/hour-levels.ts", "engine/backtest.ts", "engine/plan.ts", "engine/trend.ts", "lib/levels/read.ts", "lib/movers/hours-pick.ts"];

test("the screener's page loads none of the levels' code until Near a level reads hours", async () => {
  const { loaded } = await import("./page-modules.mjs");
  await import("../components/movers/ScreenerPage.tsx");
  for (const own of ["components/movers/Screener.tsx", "components/movers/Tile.tsx", "lib/movers/feed.ts", "lib/movers/day.ts", "engine/near-level.ts"]) assert.ok(loaded.includes(own), `${own} is the page's`);
  assert.deepEqual(HEAVY.filter((path) => loaded.includes(path)), [], "none of the levels' own code on the page");
  // The one way in: the feed's dynamic import, once the pick has hours to read.
  const { readFileSync } = await import("node:fs");
  const feed = readFileSync(new URL("../lib/movers/feed.ts", import.meta.url), "utf8");
  assert.match(feed, /await import\('\.\/hours-pick\.ts'\)/);
  const { levelsOfHours } = await import("../lib/movers/hours-pick.ts");
  assert.equal(typeof levelsOfHours, "function");
});
