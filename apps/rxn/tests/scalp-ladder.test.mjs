import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * The trading ladder on Scalp comes with its own build flag only (`RXN_LADDER`, `lib/network.ts`, off by
 * default and on rxn.gg): the Scalp view's chart asks the core for its price ladder through one condition written out in
 * the desk (`components/scalp/desk.ts`), and nowhere else. The ladder places nothing of its own: the core draws it only
 * with a trading layer and drafts through that layer's hand — the chart's «+», Review unless one-click, the paper account
 * in Practice — so no order logic is added here.
 */

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (path) => readFileSync(join(ROOT, path), "utf8");

/* The chart core (`@ryntra/core`) is installed with the app where the tree has it; a tree without it skips what reads it. */
const NO_CORE = existsSync(new URL("../node_modules/@ryntra/core/package.json", import.meta.url)) ? false : "reads the chart core (@ryntra/core), which is not in this tree";

test("the desk asks for the ladder only on Scalp and only with RXN_LADDER on — and never beside the desk's own trading ladder (RXN_DOM)", () => {
  const desk = read("components/scalp/desk.ts");
  assert.match(desk, /^import \{ DOM, LADDER \} from '@\/lib\/network';$/m);
  assert.match(desk, /^export const CHART_LADDER: boolean = LADDER && !DOM;$/m, "one ladder on the view: the desk's own takes its place");
  assert.match(desk, /^  return CHART_LADDER && place === 'scalp' \? \{ rows: LADDER_ROWS \} : null;$/m);
  /* The layout reads the same: without the chart's ladder the book block keeps its own width. */
  assert.equal(read("components/desk/Desk.tsx").match(/MULTI, CHART_LADDER,/g)?.length, 4);
  const network = read("lib/network.ts");
  assert.match(network, /^export const LADDER: boolean = process\.env\.NEXT_PUBLIC_RXN_LADDER === 'on';$/m);
});

test("the super-chart takes the ladder from the desk alone, and never on a replay of another day", () => {
  const chart = read("components/chart/SuperChart.tsx");
  assert.equal(chart.match(/ladder=/g)?.length, 1, "one ladder prop, on the core chart");
  assert.match(chart, /^  const ladder = replay \? null : deskLadder\(place\);$/m);
  assert.match(chart, /^          ladder=\{ladder\}$/m);
  // The desk hears whether the ladder stands, so the view keeps one book: the Scalp chart's alone.
  assert.match(chart, /^  useLadderShown\(keysChart \? ladder !== null && shown === 'candles' && \(layer !== null \|\| practice !== undefined\) : null\);$/m);
  // Nothing else in the app asks the core for a ladder: the desk is the one way to it.
  for (const path of ["components/trading/TradingChart.tsx", "components/practice/PracticeChart.tsx", "components/blocks/Blocks.tsx"]) {
    assert.doesNotMatch(read(path), /\bladder[=:]/, path);
  }
});

test("on Scalp the keys trade through the market's own chart — an extra pane of another coin never takes it from them", () => {
  const chart = read("components/chart/SuperChart.tsx");
  // The one chart the keys reach (`useDeskChart`) and the one that says whether the ladder stands: Scalp's, without a coin of its own.
  assert.match(chart, /^  const keysChart = place === 'scalp' && coinOverride === undefined;$/m);
  assert.match(chart, /^      if \(keysChart\) useDeskChart\.getState\(\)\.setChart\(api\);$/m);
  assert.equal(chart.match(/useDeskChart\.getState\(\)\.setChart/g)?.length, 1, "one place hands the keys their chart");
  // The extra panes always name their own coin: that is what keeps them out of the keys' way.
  const blocks = read("components/blocks/Blocks.tsx");
  assert.match(blocks, /<SuperChart place=\{place\} coinOverride=\{coin\} \/>/);
});

test("the core draws the ladder only over a trading layer, at most sixty prices, on its own book at the venue's step", { skip: NO_CORE }, () => {
  const require = createRequire(join(ROOT, "package.json"));
  const core = readFileSync(join(dirname(require.resolve("@ryntra/core/chart")), "RyntraChart.js"), "utf8");
  assert.match(core, /const ladderOn = Boolean\(ladder\) && Boolean\(layerState\);/, "no trading layer, no ladder");
  assert.match(core, /Math\.max\(5, Math\.min\(60, Math\.floor\(ladder\.rows\)\)\)/);
  assert.match(core, /const ladderStep = \(typeof ladder === "object" && ladder\?\.step\) \|\| instrument\?\.tick \|\| null;/);
  const ladder = readFileSync(join(dirname(require.resolve("@ryntra/core/chart")), "trading", "PriceLadder.js"), "utf8");
  // A click drafts through the layer's hand; an old book is shown stale, and nothing is placed from it.
  assert.match(ladder, /onPick: \(side, price\) => controller\.pick\(side, price, "ui"\)/);
  assert.match(ladder, /const bookLive = book\?\.status\.state === "live" && ageMs !== null && ageMs <= bookLimitMs\(instrument\);/);
  assert.match(ladder, /const open = snapshot\.placing && bookLive;/);
});

test("one book on Scalp: with the ladder on the chart the book block shows the book or the tape, a tab each — the book first, the choice kept", () => {
  const one = read("components/scalp/ScalpDesk.tsx");
  assert.match(one, /data-pane=\{ladder \? \(tab === 'trades' \? 'tape' : 'book'\) : undefined\}/, "one pane only while the ladder stands: the Order book block's tab");
  const tab = read("components/blocks/book-tab.ts");
  assert.match(tab, /^  return stored === 'trades' \? 'trades' : 'book';$/m, "the book unless Trades was chosen");
  const css = read("components/scalp/scalp.module.css");
  assert.match(css, /^\.desk\[data-pane='tape'\] > \.book,\n\.desk\[data-pane='book'\] > \.tape \{\n  display: none;\n\}$/m, "the other pane out of sight, still drawn: the keys keep the book's age");
  const blocks = read("components/blocks/Blocks.tsx");
  assert.match(blocks, /const ladder = useDeskView\(\(st\) => st\.ladder\) && !MULTI;/, "several markets keep each market's book and tape");
  // Book, then Trades — on Scalp as on Trade — and a press keeps the tab for the next visit.
  assert.match(blocks, /\? \[\n\s+\['book', t\('block\.book'\)\],\n\s+\['trades', t\('block\.trades'\)\],\n\s+\]/);
  assert.match(blocks, /if \(next === 'book' \|\| next === 'trades'\) useBookTab\.getState\(\)\.setTab\(next\);/);
  assert.match(blocks, /if \(next !== 'spot'\) useBookTab\.getState\(\)\.setTab\(next\);/, "Trade's Order book keeps it too");
});

test("the Order book block's tab: the book on a first visit, the tab chosen on the next — kept on the device, Spot never", async () => {
  const items = new Map();
  const storage = { getItem: (k) => items.get(k) ?? null, setItem: (k, v) => items.set(k, String(v)) };
  globalThis.window = { localStorage: storage };
  try {
    const first = await import(`../components/blocks/book-tab.ts?first=${Date.now()}`);
    assert.equal(first.useBookTab.getState().tab, "book", "a first visit opens on the book");
    first.useBookTab.getState().setTab("trades");
    assert.equal(items.get(first.BOOK_TAB_KEY), "trades");
    const next = await import(`../components/blocks/book-tab.ts?next=${Date.now()}`);
    assert.equal(next.useBookTab.getState().tab, "trades", "the next visit opens where the person left it");
    assert.equal(next.bookTabOf("spot"), "book", "Spot is the market's, never kept");
    assert.equal(next.bookTabOf(null), "book");
    // Storage that throws (a private window, blocked site data): the book, every time, and no error.
    globalThis.window = {
      localStorage: {
        getItem: () => {
          throw new Error("blocked");
        },
        setItem: () => {
          throw new Error("blocked");
        },
      },
    };
    const blocked = await import(`../components/blocks/book-tab.ts?blocked=${Date.now()}`);
    assert.equal(blocked.useBookTab.getState().tab, "book");
    blocked.useBookTab.getState().setTab("trades");
    assert.equal(blocked.useBookTab.getState().tab, "trades", "kept for this visit");
  } finally {
    delete globalThis.window;
  }
});

test("one face for figures on Scalp: the canvases' figures are Mona Sans's tabular ones, the letters Mona Sans", () => {
  const css = read("components/scalp/scalp.module.css");
  assert.match(css, /^  --ryntra-font-mono: var\(--font-figures\), var\(--font-ui\), system-ui, sans-serif;$/m);
  const fonts = read("styles/fonts.ts");
  assert.match(fonts, /localFont\(\{ src: '\.\/rxn-figures\.woff2', variable: '--font-figures'/);
  assert.match(fonts, /\$\{figures\.variable\}/, "the variable on the root");
  const file = readFileSync(join(ROOT, "styles/rxn-figures.woff2"));
  assert.equal(file.subarray(0, 4).toString("latin1"), "wOF2");
  assert.ok(file.length < 8_000, `a few kilobytes (${file.length})`);
  // Mona Sans is under the OFL with the Reserved Font Name «Mona»: the license beside it, the name another.
  assert.match(read("styles/rxn-figures.OFL.txt"), /SIL Open Font License, Version 1\.1/);
  assert.match(read("scripts/figures-font.py"), /^NAME = "RXN Figures"$/m);
});
