import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { DICTIONARIES } from "../i18n/messages/index.ts";
import { LIVE_LOCALES } from "../i18n/config.ts";

/**
 * The pro desk's money sums live in the engine, and what the desk says of itself is true.
 *
 * - The desk's own sums — an order weighed against the limits, the live day's fills and open result, Demo's open result —
 *   were written in the page's code, untested; they are the engine's now (`engine/desk-risk.ts`, with its tests).
 * - The words: the gear and the docs say the limits hold every order of the desk, the ticket in its window too, and that
 *   the live day counts spot.
 */

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (path) => readFileSync(join(ROOT, path), "utf8");

test("the desk's sums are the engine's: no weighing, no day and no open result written in the page's code", () => {
  const risk = read("lib/prodom/risk.ts");
  assert.doesNotMatch(risk, /function weigh\(/, "the old rule: the plan weighed in the page");
  assert.doesNotMatch(risk, /\.reduce\(\(sum, o\) => sum \+ o\.size, 0\)/, "nor the resting orders summed there");
  assert.match(risk, /deskOrderOf\(plan, kind, holding\)/);
  const paper = read("lib/prodom/paper.ts");
  /* One open result for both accounts: spot's day from its start, the same sum (`spotDayResult`) — never from what a coin cost. */
  assert.match(paper, /const result = spotDayResult\(coins, today\.map\(/);
  assert.match(paper, /return result\.unread\.length > 0 \? null : deskOpenResult\(perps, result\.result\);/);
  assert.doesNotMatch(paper, /open \+= held\.coins \* bid - held\.cost/);
  assert.doesNotMatch(paper, /held\.cost/, "never from what the coins cost");
  const hand = read("components/trading/ProDomHand.tsx");
  assert.match(hand, /const held = liveSpotDay\(balances, markets, spotDay\?\.trades \?\? \[\], \{ bidOf, priceOf, startOf: \(coin\) => dayStart\(coin, since, \(\) => bidOf\(coin\) \?\? priceOf\(coin\) \?\? null\) \}, moves\.moves, moves\.unknown\);/);
  assert.match(hand, /const result = spotDayResult\(held\.coins, held\.trades, held\.moves\);\n      if \(result\.unread\.length > 0\) return null;\n      lastSpot\.current = \{ result: result\.result, at: now, since, owner \};\n      return deskOpenResult\(perps, result\.result\);/);
  assert.doesNotMatch(hand, /entryNtl/, "never from what the coins cost");
  /* Midnight, today's spot trades and the prices are read as the limits ask — never kept from when the hand last ran. */
  assert.match(hand, /const open = \(\): number \| null => \{\n      const now = Date\.now\(\);\n      unknownKind = false;\n      const since = dayBounds\(now, offset\)\.since;\n      const spotDay = spotDayOf\(since\);/);
  assert.match(hand, /const bidOf = \(coin: string\): number \| null => freshBid\(coin, now\);/, "the bid of a book that still speaks");
  assert.match(hand, /const moves = dayMoves\(owner, since, coinsHeld\);/, "today's moves with no trade, from the ledger, told with the balances");
  assert.match(hand, /if \(moves === 'behind'\) \{\n        const last = lastSpot\.current;\n        return last && last\.since === since && last\.owner === owner && now - last\.at < SPOT_KEPT_MS \? deskOpenResult\(perps, last\.result\) : null;\n      \}\n      if \(!moves\) return null;/, "the balances moved: spot's day as last read for a moment, never unread at every spot fill");
  assert.match(hand, /spotAt\.current = useTrading\.getState\(\)\.tools\(\)\?\.engine\.venueNow\(\) \?\? null;/, "when the balances came, on Hyperliquid's clock");
  assert.match(read("lib/prodom/paper.ts"), /const bidOf = \(coin: string\) => freshBid\(coin, now\);/, "Demo the same");
  assert.match(hand, /perpDayFills\(fills\)/);
  assert.match(hand, /ahead: \(\) => twapAhead\(twaps \?\? \[\], Date\.now\(\)\) \+ ownAhead\('live'\)/);
  for (const name of ["deskOrderOf", "deskOrder", "deskResting", "deskTrades", "deskAction", "deskActionCheck", "twapAhead", "perpDayFills", "openResult", "deskOpenResult", "liveSpotDay", "spotDayResult", "priceAtStart", "parseSpotFills", "spotDayFills"]) assert.match(read("engine/desk-risk.ts"), new RegExp(`export (function|const) ${name}\\b`), name);
});

test("every language says the limits hold the ticket too, and the docs say a chart opens in View and spot counts", () => {
  assert.equal(LIVE_LOCALES.length, 12);
  for (const locale of LIVE_LOCALES) {
    const hint = DICTIONARIES[locale].prodom.panel.riskHint;
    assert.ok(hint.length > 80 && hint !== DICTIONARIES.en.prodom.panel.riskHint || locale === "en", `${locale}: the gear’s hint, in its own language`);
    assert.equal(typeof DICTIONARIES[locale].workspace.chartTrade.marketChanged, "string", `${locale}: the chart's market moved`);
  }
  assert.match(DICTIONARIES.en.prodom.panel.riskHint, /the ticket in its window too/);
  assert.match(DICTIONARIES.en.prodom.panel.riskHint, /each resting order and each one on its way/);
  const docs = read("lib/docs/content/en.ts");
  assert.match(docs, /the books, the charts and the ticket in its window alike/);
  assert.match(docs, /Every chart opens in \*\*View\*\*, after a reload too, and goes back to it when you switch to Live/);
  assert.match(docs, /Live counts spot fills too/);
});

test("the desk's ticket says Demo's refusal in its own window: the desk has no foot of the terminal's where Practice speaks", () => {
  const ticket = read("components/workspace/windows/TicketWindow.tsx");
  assert.match(ticket, /<TradeBlock \/>\n      <DemoLine \/>/, "the perp's ticket");
  assert.match(ticket, /\{SpotPageDoor \? <SpotPageDoor coin=\{instrument\.coin\} \/> : <TradeBlock \/>\}\n        <DemoLine \/>/, "the spot pair's");
  assert.match(ticket, /if \(!said \|\| said\.at < since\.current\) return;/, "only what is said while the window stands");
  assert.doesNotMatch(read("components/workspace/DeskPage.tsx"), /PracticeFrame/, "the terminal's foot is not on the desk: the window says it");
});
