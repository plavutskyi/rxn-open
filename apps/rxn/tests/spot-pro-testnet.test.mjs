/**
 * The spot market page as Hyperliquid's testnet showed it with real orders: what the page does after an order,
 * on a unified account, on a coarse lot, at the minimum and with a balance finer than its lot.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { coinDigits } from "../lib/spot/digits.ts";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (path) => readFileSync(join(ROOT, path), "utf8");

test("after a spot order or a cancel that went, the balance is read again soon — the venue's balance can trail a fill, and a sale by share counts on it", () => {
  const store = read("lib/trading/store.ts");
  assert.match(store, /const SPOT_SETTLE_READS_MS = \[1_500, 4_000\] as const;/);
  const place = store.slice(store.indexOf("async placeSpot(request, live)"), store.indexOf("async cancelSpot(request)"));
  const cancel = store.slice(store.indexOf("async cancelSpot(request)"), store.indexOf("async cancelSpot(request)") + 400);
  for (const [name, body] of [["placeSpot", place], ["cancelSpot", cancel]]) {
    assert.match(body, /await get\(\)\.readSpotBalances\(\);\n(\s+\/\*.*\*\/\n)?\s+if \(wentOut\(outcome\)\) settleSpotBalances\(\);/, name);
  }
  /* Only once something left for the venue: nothing is read again after a press that sent nothing. */
  assert.match(store, /const wentOut = \(outcome: ToolOutcome \| null\) => outcome !== null && outcome\.state !== 'refused';/);
  /* For the same account only: a wallet switched meanwhile never gets the old one's balance. */
  assert.match(store, /setTimeout\(\(\) => void \(mine\(owner, at\) && get\(\)\.readSpotBalances\(\)\), ms\)/);
});

test("Transfers offers no move until the account's mode is read — and a read that hangs offers to ask again", () => {
  const live = read("components/trading/SpotProLive.tsx");
  const at = live.indexOf("const move =\n");
  const move = live.slice(at, at + 600);
  assert.match(move, /mode === null \? \(\n\s+<ModeReading \/>/);
  assert.match(move, /: mode === 'unified' \? \(\n\s+<p className=\{p\.moveLine\} data-testid="spot-unified">/);
  assert.ok(move.indexOf("mode === null") < move.indexOf("<MoveBox"), "the move only after the mode is known");
  const reading = live.slice(live.indexOf("function ModeReading()"), live.indexOf("function LiveMine("));
  assert.match(reading, /setTimeout\(\(\) => setLate\(true\), MODE_WAIT_MS\)/);
  assert.match(reading, /trading\.profile \? trading\.marginSure\(\) : trading\.readAgain\(\)/);
  assert.match(reading, /<Reading failed=\{late\} again=\{again\} \/>/);
});

test("a coin amount is cut, never rounded up — and one under a lot is shown, not a bare 0", () => {
  const en = (value, lot) => new Intl.NumberFormat("en-US", coinDigits(value, lot)).format(value);
  /* 999.6 WARS on a lot of one: 100 % sells 999, so the balance reads 999. */
  assert.equal(en(999.6, 0), "999");
  assert.equal(en(1.239, 2), "1.23");
  assert.equal(en(0.06, 2), "0.06");
  /* 0.004888 HYPE on a lot of 0.01: three figures, cut. */
  assert.equal(en(0.004888, 2), "0.00488");
  assert.equal(en(0, 2), "0");
  assert.match(read("components/spot/pro/MineViews.tsx"), /coinDigits\(r\.total, r\.pair\?\.szDecimals \?\? 4\)/);
  assert.match(read("components/trading/spot-pro/TicketForm.tsx"), /const coins = \(v: number\) => f\.number\(v, coinDigits\(v, pair\.szDecimals\)\);/);
});

test("on the desk a long history scrolls in its panel under a header that stays — the page and the pair list keep their height", () => {
  const css = read("components/spot/pro/pro.module.css");
  assert.match(css, /\.deskMine \.tableBox \{\n\s+max-height: 420px;\n\s+overflow-y: auto;\n\}/);
  assert.match(css, /\.deskMine \.table th \{\n\s+position: sticky;\n\s+top: 0;/);
  assert.match(read("components/spot/pro/SpotPro.tsx"), /className=\{`\$\{s\.panel\} \$\{s\.deskMine\}`\}/);
});

test("rxn.gg/spot is laid out as the perps terminal — chart, book and trades as tabs, ticket right, never a column of pairs", () => {
  const css = read("components/spot/pro/pro.module.css");
  const desk = css.slice(css.indexOf(".desk {"), css.indexOf("}", css.indexOf(".desk {")));
  /* The terminal's trade view (`lib/blocks.ts` presetOf): book 20 % (240–320), ticket 22.7 % (280–360), 8 px between. */
  assert.match(desk, /grid-template-columns: minmax\(0, 1fr\) clamp\(240px, 20vw, 320px\) clamp\(280px, 22\.7vw, 360px\);/);
  assert.match(desk, /'head head head'\s+'chart book ticket'\s+'mine mine ticket';/);
  assert.match(desk, /gap: 8px;/);
  assert.match(desk, /height: max\(640px, calc\(100dvh - 82px\)\);/);
  /* No width puts the pairs beside the chart, and the book and the trades never stand apart. */
  assert.doesNotMatch(css, /deskList|listPop|min-width: 1680px|min-width: 1920px/);
  /* The terminal's frame. */
  assert.match(css, /\.panel \{[^}]*border-radius: 3px;[^}]*background: var\(--glass\);[^}]*inset 0 0 0 1px var\(--edge\)/);
  const pro = read("components/spot/pro/SpotPro.tsx");
  assert.doesNotMatch(pro, /PairList|<aside/);
  assert.equal(pro.match(/<PairSearch /g)?.length, 2, "the same window on a desk and a phone");
  /* The window is the terminal's market window: its frame, field, tabs, heads and rows. */
  const search = read("components/spot/pro/PairSearch.tsx");
  assert.ok(search.includes("desk/search.module.css"), "the terminal's market window's own styles");
  assert.match(search, /\{LIST_TABS\.map\(\(key\) => \(/);
  assert.match(search, /searchPairs\(list, query\) : sortPairs\(pairsIn\(list, tab, favs\), sort\.key, sort\.dir, latest\.current, favs\)/);
  assert.ok(!existsSync(join(ROOT, "components/spot/pro/PairList.tsx")), "the old list is gone");
});
