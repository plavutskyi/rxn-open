import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { DRAFT_LEVEL_KINDS, draftEnd, draftLayers, endId, ladderPicture, sideAt } from "../components/chart/draft-lines.ts";
import { pictureKey, useChartDraft } from "../components/chart/draft.ts";
import { pictureFromForms } from "../components/chart/peek.ts";
import { markHush, markTags } from "../components/chart/draft-dom.ts";
import { gridOf, gridPicture } from "../components/grid/picture.ts";
import { gridPlan } from "../lib/trading/algo/grid.ts";

/**
 * The ticket on the chart before its button: what a panel would place stands on the candles — a grid's
 * every line, buys under the price and sells over it, its two ends to drag, where it stops and where its full position
 * would be liquidated; a scale's rungs; the Guard; the order's liquidation — and leaves with the ticket.
 */

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (path) => readFileSync(join(ROOT, path), "utf8");
const WORDS = { buy: "Buy", sell: "Sell" };
const BASIS = { kind: "last", unit: "USD" };

const grid = (practice = false) => ({
  coin: "BTC",
  practice,
  kind: "grid",
  ends: [
    { price: 76000, side: "buy", size: 0.00027, field: "lower" },
    { price: 78000, side: "sell", size: 0.00027, field: "upper" },
  ],
  orders: [
    { price: 76500, side: "buy", size: 0.00027 },
    { price: 77500, side: "sell", size: 0.00027 },
  ],
  marks: [
    { id: "stop-below", price: 75500, kind: "stop", label: "Grid stops" },
    { id: "liquidation", price: 60000, kind: "liquidation", label: "Liq. at full grid" },
  ],
});

/* The chart core (`@ryntra/core`) is installed with the app where the tree has it; a tree without it skips what reads it. */
const NO_CORE = existsSync(new URL("../node_modules/@ryntra/core/package.json", import.meta.url)) ? false : "reads the chart core (@ryntra/core), which is not in this tree";

test("a live grid: its ends are the ticket's draft lines to drag, the rungs between and its marks are levels of their kind", () => {
  const { lines, levels } = draftLayers([grid()], { coin: "BTC", practice: false, basis: BASIS, words: WORDS });
  assert.deepEqual(
    lines.map((l) => [l.id, l.role, l.state, l.side, l.price, l.size, l.tif]),
    [
      ["draft:grid:lower", "limit", "draft", "buy", "76000", "0.00027", "post_only"],
      ["draft:grid:upper", "limit", "draft", "sell", "78000", "0.00027", "post_only"],
    ],
  );
  assert.deepEqual(
    levels.map((l) => [l.id, l.kind, l.price, l.label]),
    [
      ["draft:grid:0", "draft-buy", "76500", "Buy"],
      ["draft:grid:1", "draft-sell", "77500", "Sell"],
      ["draft:grid:stop-below", "draft-stop", "75500", "Grid stops"],
      ["draft:grid:liquidation", "draft-liquidation", "60000", "Liq. at full grid"],
    ],
  );
  for (const level of levels) assert.deepEqual(level.basis, BASIS);
});

test("practice draws the paper account's lines alone: there every line of the picture is a level, the ends too", () => {
  const { lines, levels } = draftLayers([grid(true)], { coin: "BTC", practice: true, basis: BASIS, words: WORDS });
  assert.equal(lines.length, 0);
  assert.deepEqual(levels.slice(0, 2).map((l) => [l.id, l.kind]), [["draft:grid:lower", "draft-buy"], ["draft:grid:upper", "draft-sell"]]);
  // Each chart draws its own pictures only, of its own market.
  assert.equal(draftLayers([grid(true)], { coin: "BTC", practice: false, basis: BASIS, words: WORDS }).levels.length, 0);
  assert.equal(draftLayers([grid()], { coin: "ETH", practice: false, basis: BASIS, words: WORDS }).levels.length, 0);
});

test("a line let go names the field it stands for; nothing else does", () => {
  assert.deepEqual(draftEnd(endId("grid", "lower")), { kind: "grid", field: "lower" });
  assert.deepEqual(draftEnd("draft:scale:to"), { kind: "scale", field: "to" });
  for (const other of ["draft:entry", "draft:tp", "draft:grid:3", "oid:12", "draft:grid:stop-below"]) assert.equal(draftEnd(other), null, other);
  // A line rests a buy under the price, a sell at it and over it.
  assert.equal(sideAt(76000, 77000), "buy");
  assert.equal(sideAt(77000, 77000), "sell");
  assert.equal(sideAt(78000, null), "sell");
});

test("nothing the chart cannot draw: a price that is not one stays off", () => {
  const broken = { ...grid(), ends: [{ price: 0, side: "buy", size: 1, field: "lower" }], orders: [{ price: Number.NaN, side: "sell", size: 1 }], marks: [{ id: "x", price: -1, kind: "stop", label: "" }] };
  const { lines, levels } = draftLayers([broken], { coin: "BTC", practice: false, basis: BASIS, words: WORDS });
  assert.equal(lines.length + levels.length, 0);
});

test("the core draws a level of any kind and writes its kind on the row: the site's own colours ride on that", { skip: NO_CORE }, () => {
  const require = createRequire(join(ROOT, "package.json"));
  const layer = readFileSync(join(dirname(require.resolve("@ryntra/core/chart")), "trading", "TradingLayer.js"), "utf8");
  assert.match(layer, /"data-row": "level", "data-price": level\.price, "data-kind": level\.kind/);
  // Levels are filtered by their unit alone, never by their kind.
  assert.match(layer, /const shownLevels = marks && view \? marks\.levels\.filter\(\(l\) => sameUnit\(l\.basis, view\)\) : \[\];/);
  const css = read("components/chart/chart.module.css");
  for (const kind of DRAFT_LEVEL_KINDS) assert.ok(css.includes(`.ryntra-trade__row--level[data-kind='${kind}']`), kind);
});

test("the ticket's draft leaves the chart with the ticket, and the panels' pictures come with it", () => {
  const chart = read("components/trading/TradingChart.tsx");
  assert.match(chart, /const own = ticketOpen \? layer\.lines : layer\.lines\.filter\(\(l\) => l\.state !== 'draft'\);/);
  assert.match(chart, /if \(end\?\.kind === 'grid'\) return useGridForm\.getState\(\)\.set\(end\.field === 'lower' \? \{ lower: price \} : \{ upper: price \}\);/);
  assert.match(read("components/trading/Ticket.tsx"), /^  useTicketOpen\(!simple\);$/m);
  assert.match(read("components/grid/GridPanel.tsx"), /useDraftPicture\(`grid:\$\{practice \? 'practice' : 'live'\}`, picture\);/);
  assert.match(read("components/practice/PracticeChart.tsx"), /draftLayers\(Object\.values\(pictures\), \{ coin, practice: true,/);
});

test("the grid's panel says no paragraph in sight: how it works, how it runs and what a pair makes wait behind its «i»", () => {
  const panel = read("components/grid/GridPanel.tsx");
  const info = panel.slice(panel.indexOf("<Info label={t('about')}"), panel.indexOf("</Info>"));
  for (const words of ["t('aboutText')", "t('liveNote')", "t('practiceNote')", "t('honest')"]) {
    assert.ok(info.includes(words), `${words} behind the «i»`);
    assert.equal(panel.split(words).length - 1, 1, `${words} said once`);
  }
  // The rest of the figures behind «Details», one tap away; three figures in sight.
  assert.match(panel, /<details className=\{s\.details\}[\s\S]*?data-testid="grid-details">\s*<summary>\{t\('details'\)\}<\/summary>\s*\{rows\.length > 0 && <Rows rows=\{rows\} testId="grid-preview" \/>\}/);
  assert.match(panel, /<Figures\s+testId="grid-figures"/);
});

/* ----------------------- the grid, the scale and the ticket laid aside -- */

const FIELDS = { lower: "76000", upper: "78000", lines: 5, spacing: "arithmetic", perOrder: "20", leverage: 2, cap: "" };
const TERMS = { side: "long", price: 77000, szDecimals: 5, maxLeverage: 40, makerRate: 0.00025 };
const RECIPE = { kind: "grid", side: "long", price: 77000, szDecimals: 5, maxLeverage: 40, makerRate: 0.00025, stop: "Grid stops", liquidation: "Liq." };

test("«In orders» is what the grid's orders put to work at most — every opening order, held to the max position — and its margin the same", () => {
  const { plan, preview } = gridOf(FIELDS, TERMS);
  assert.ok(plan && preview);
  /* No cap: every opening order together — a long grid's buys on each line but the top. */
  const buys = plan.lines.slice(0, -1).reduce((s, p) => s + p * plan.size, 0);
  assert.ok(Math.abs(preview.maxValue - buys) < 1e-9);
  /* A cap: `gridSync` holds no more than it, so the orders put no more to work — the figure is the capped one, and the margin
     under it is counted on that same figure. */
  const capped = gridOf({ ...FIELDS, cap: String(plan.size * 2) }, TERMS);
  const all = capped.plan.lines.slice(0, -1).reduce((s, p) => s + p * capped.plan.size, 0);
  assert.ok(capped.preview.maxValue < all);
  assert.ok(Math.abs(capped.preview.margin - capped.preview.maxValue / 2) < 1e-9);
  const panel = read("components/grid/GridPanel.tsx");
  /* The tile one figure; its margin said behind «Details», on the largest position's row. */
  assert.match(panel, /\{ label: t\('inOrders'\), value: money\(preview\.maxValue\) \}/);
  assert.match(panel, /\[t\('largest'\), t\('largestValue', \{ size: coins\(preview\.maxCoins, szDecimals\), coin: name, value: money\(preview\.maxValue\), margin: money\(preview\.margin\) \}\)\]/);
  /* A running grid's closed pairs are counted before fees (`realised`): said so; the fees stand in «Details». */
  assert.match(panel, /value: money\(totals\.realised - run\.outside, true\), sub: t\('beforeFees'\)/);
});

test("the phone's ticket laid aside: a dragged end lays the grid and the ladder out again from the form — nothing springs back", () => {
  const { plan, preview } = gridOf(FIELDS, TERMS);
  const before = gridPicture(plan, preview, { coin: "BTC", practice: false, recipe: RECIPE });
  const after = pictureFromForms(before, { grid: { ...FIELDS, lower: "75000" }, scale: { scaleFrom: "", scaleTo: "", scaleCount: 5 } });
  assert.equal(after.ends[0].price, 75000);
  assert.equal(after.ends[1].price, 78000);
  assert.equal(after.orders.length, 3);
  assert.ok(after.marks.find((m) => m.id === "stop-below").price < 75000, "the stop line follows the range");
  const ladder = ladderPicture({ coin: "BTC", from: 76900, to: 76000, count: 4, recipe: { kind: "scale", side: "buy", szDecimals: 5, sizes: [0.001, 0.001, 0.001, 0.001] } });
  const moved = pictureFromForms(ladder, { grid: FIELDS, scale: { scaleFrom: "76950", scaleTo: "75500", scaleCount: 4 } });
  assert.deepEqual(moved.ends.map((e) => [e.field, e.price]), [["from", 76950], ["to", 75500]]);
  /* What has no recipe stands as it was put; a form that no longer makes a picture takes it away. */
  const marks = { coin: "BTC", practice: false, kind: "ticket", ends: [], orders: [], marks: [{ id: "guard", price: 70000, kind: "guard", label: "Guard if sent" }] };
  assert.equal(pictureFromForms(marks, { grid: FIELDS, scale: { scaleFrom: "", scaleTo: "", scaleCount: 4 } }), marks);
  assert.equal(pictureFromForms(ladder, { grid: FIELDS, scale: { scaleFrom: "", scaleTo: "75500", scaleCount: 4 } }), null);
  assert.match(read("components/trading/TradingChart.tsx"), /const now = peeking \? pictureFromForms\(p, \{ grid: gridForm, scale: form \}, livePrice/);
});

test("a scale's ends carry a size the chart can place before the quote: one lot, never 0", () => {
  const ladder = ladderPicture({ coin: "BTC", from: 76900, to: 76000, count: 3, recipe: { kind: "scale", side: "buy", szDecimals: 5, sizes: [] } });
  for (const end of ladder.ends) assert.equal(end.size, 0.00001);
  const { lines } = draftLayers([ladder], { coin: "BTC", practice: false, basis: BASIS, words: WORDS });
  assert.deepEqual(lines.map((l) => l.size), ["0.00001", "0.00001"]);
  /* Sent, the ladder rests as orders: its draft goes. */
  assert.match(read("components/trading/Ticket.tsx"), /useTrading\.getState\(\)\.scale\(scaleRequest, \{ book \}\)\.then\(\(outcome\) => \(planSent\(coin, side, outcome\?\.ok === true\), outcome\?\.ok && set\(\{ scaleFrom: '', scaleTo: '' \}\)\)\)/);
});

test("laid aside, the live ticket's pictures stay and practice's go; put away, the live ones go", () => {
  const st = useChartDraft.getState();
  const live = { coin: "BTC", practice: false, kind: "grid", ends: [], orders: [], marks: [] };
  st.put("grid:live", live);
  st.put("grid:practice", { ...live, practice: true });
  st.setPeek(true);
  st.leave("grid:live");
  st.leave("grid:practice");
  assert.deepEqual(Object.keys(useChartDraft.getState().pictures), ["grid:live"]);
  st.setPeek(false);
  assert.deepEqual(Object.keys(useChartDraft.getState().pictures), []);
  /* A ticket that opens again ends the look aside. */
  st.setPeek(true);
  st.open(1);
  assert.equal(useChartDraft.getState().peek, false);
  st.open(-1);
});

test("the worst holds while the stops run: said behind the grid's «Details», never on its panel — and one quiet line under a chase's fields", () => {
  const panel = read("components/grid/GridPanel.tsx");
  assert.match(panel, /<summary>\{t\('details'\)\}<\/summary>\s*\{rows\.length > 0 && <Rows rows=\{rows\} testId="grid-preview" \/>\}[\s\S]{0,160}<p className=\{s\.note\} data-testid="grid-stops-open">\s*\{t\('stopsOpen'\)\}\s*<\/p>/);
  assert.doesNotMatch(panel, /runsNote|grid-follow-note|grid-per-order-hint/);
  assert.match(read("components/trading/ticket/algo.tsx"), /<p className=\{s\.runsNote\} data-testid="chase-runs-open">\s*<span>\{t\('ticket\.chase\.runsOpen'\)\}<\/span>\s*<ChaseAbout \/>/);
});


test("the small ones: one «See on chart» a ticket, the Guard of a draft named apart, RXN's rate explained behind the «i»", () => {
  const ticket = read("components/trading/Ticket.tsx");
  assert.equal(ticket.match(/<PeekOpen \/>/g).length, 2, "one in the grid's return, one in the ticket's");
  assert.doesNotMatch(ticket, /<div className=\{s\.kindsRow\}>\s*<div className=\{s\.kindsRow\}>/);
  assert.match(read("components/trading/Guard.tsx"), /kind: 'guard', label: tc\('draft\.guard'\)/);
  assert.match(read("components/trading/ticket/lines.tsx"), /<summary>\{say\('ticket\.rate\.about'\)\}<\/summary>\s*\{rateAbout\}/);
  assert.match(ticket, /rateAbout=\{t\('ticket\.rate\.aboutText', \{ off: rates\.builderRides \? 'no' : 'yes' \}\)\}/);
});

test("the chart names the grid in this site's words: «Grid · Upper 78,000» on its end, «Grid stops» at its line — no «Draft · Limit», no «Level:»", () => {
  const { plan, preview } = gridOf(FIELDS, TERMS);
  const picture = gridPicture(plan, preview, { coin: "BTC", practice: false, recipe: RECIPE });
  const ends = (kind, field) => `Grid · ${field === "lower" ? "Lower" : "Upper"}`;
  const fmt = (n) => n.toLocaleString("en-US");
  const { tags } = draftLayers([picture], { coin: "BTC", practice: false, basis: BASIS, words: WORDS, ends, fmt });
  assert.deepEqual(tags.slice(0, 2), [
    { key: "line|76000", text: "Grid · Lower 76,000" },
    { key: "line|78000", text: "Grid · Upper 78,000" },
  ]);
  assert.ok(tags.some((t) => t.key.startsWith("level|draft-stop|") && t.text === "Grid stops"));
  /* In practice the ends are levels: their names ride on the level rows. */
  const practice = draftLayers([{ ...picture, practice: true }], { coin: "BTC", practice: true, basis: BASIS, words: WORDS, ends, fmt });
  assert.equal(practice.tags[0].key, "level|draft-buy|76000");
  const chart = read("components/chart/SuperChart.tsx");
  /* Kept as the core draws again: the names and the one hushed note, on every change of its rows (draft-dom.ts). */
  assert.match(chart, /markTags\(root as unknown as Root, tags \?\? \[\]\);\s*markHush\(root as unknown as Root, hushNote\);/);
  assert.match(chart, /watch\.observe\(root, \{ subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: \['data-price', 'aria-label'\] \}\);/);
  const css = read("components/chart/chart.module.css");
  assert.match(css, /\.core :global\(\.ryntra-trade__tag\[data-rxn-tag\] > :not\(\.ryntra-trade__spin\)\) \{\s*display: none;/);
  assert.match(css, /\.core :global\(\.ryntra-trade__level\[data-rxn-tag\]\)::after \{\s*content: attr\(data-rxn-tag\);/);
  assert.match(read("components/trading/TradingChart.tsx"), /tags=\{drafts\?\.tags\}/);
});

/** Stand-in elements: what `draft-dom.ts` reads and writes of the core's rows and badges. */
function element(text = "", data = {}) {
  const attrs = {};
  const kids = {};
  return {
    dataset: { ...data },
    textContent: text,
    getAttribute: (n) => attrs[n] ?? null,
    setAttribute: (n, v) => void (attrs[n] = v),
    querySelector: (sel) => kids[sel] ?? null,
    kids,
    attrs,
  };
}
const rootOf = (rows, badges) => ({ querySelectorAll: (sel) => (sel.includes("badge") ? badges : rows) });

test("only the badge that says «Turn trading on in the ticket» keeps off a draft's lines; «data not live», a Panic's lock stand", () => {
  const turnOn = element("Turn trading on in the ticket to trade from the chart.");
  const notLive = element("Changes from the chart are off: the data is not live. Cancelling an order always works.");
  const panic = element("Panic is running: wait until it ends.");
  const root = rootOf([], [turnOn, notLive, panic]);
  markHush(root, "Turn trading on in the ticket to trade from the chart.");
  assert.deepEqual([turnOn, notLive, panic].map((b) => b.dataset.rxnHush !== undefined), [true, false, false]);
  /* The note goes (trading on, or no draft): every badge stands again. */
  markHush(root, null);
  assert.deepEqual([turnOn, notLive, panic].map((b) => b.dataset.rxnHush !== undefined), [false, false, false]);
  /* The same badge saying something else is not hushed. */
  markHush(root, "Turn trading on in the ticket to trade from the chart.");
  turnOn.textContent = "Changes from the chart are off: the data is not live.";
  markHush(root, "Turn trading on in the ticket to trade from the chart.");
  assert.equal(turnOn.dataset.rxnHush, undefined);
  assert.match(read("components/chart/chart.module.css"), /\.core :global\(\.ryntra-trade__badge\[data-rxn-hush\]\) \{\s*display: none;/);
});

test("the draft's rows take this site's names — a line's tag and its label, a level's name — and a row not named keeps the core's", () => {
  const end = element("", { row: "line", price: "78000" });
  end.kids[".ryntra-trade__tag"] = element("Draft · Limit sell 0.01");
  const stop = element("", { row: "level", kind: "draft-stop", price: "78500" });
  stop.kids[".ryntra-trade__level"] = element("Level: Grid stops");
  const other = element("", { row: "line", price: "77000" });
  other.kids[".ryntra-trade__tag"] = element("Draft · Limit buy 0.01", { rxnTag: "stale" });
  markTags(rootOf([end, stop, other], []), [
    { key: "line|78000", text: "Grid · Upper 78,000" },
    { key: "level|draft-stop|78500", text: "Grid stops" },
  ]);
  assert.equal(end.kids[".ryntra-trade__tag"].dataset.rxnTag, "Grid · Upper 78,000");
  assert.equal(end.kids[".ryntra-trade__tag"].getAttribute("aria-label"), "Grid · Upper 78,000");
  assert.equal(stop.kids[".ryntra-trade__level"].dataset.rxnTag, "Grid stops");
  assert.equal(other.kids[".ryntra-trade__tag"].dataset.rxnTag, undefined, "a row not named keeps the core's words");
});

test("laid aside, a grid takes its lines' sides from the price now, not the one its picture was put at", () => {
  const { plan, preview } = gridOf(FIELDS, TERMS);
  const put = gridPicture(plan, preview, { coin: "BTC", practice: false, recipe: { ...RECIPE, price: 77100 } });
  const side = (p, price) => [...p.ends, ...p.orders].find((l) => l.price === price).side;
  assert.equal(side(put, 77000), "buy");
  /* The price fell under 77,000 since: that line now sells. */
  const now = pictureFromForms(put, { grid: FIELDS, scale: { scaleFrom: "", scaleTo: "", scaleCount: 5 } }, 76800);
  assert.equal(side(now, 77000), "sell");
  assert.equal(side(now, 76500), "buy");
  /* No price read: the one it was put at. */
  assert.equal(side(pictureFromForms(put, { grid: FIELDS, scale: { scaleFrom: "", scaleTo: "", scaleCount: 5 } }), 77000), "buy");
});

test("a grid's picture is told apart without the live price its recipe carries: the same lines at every tick are put once", () => {
  const { plan, preview } = gridOf(FIELDS, TERMS);
  /* Two ticks between the same two lines. */
  const a = gridPicture(plan, preview, { coin: "BTC", practice: false, recipe: { ...RECIPE, price: 77100 } });
  const b = gridPicture(plan, preview, { coin: "BTC", practice: false, recipe: { ...RECIPE, price: 77212.5 } });
  assert.equal(pictureKey(a), pictureKey(b));
  const st = useChartDraft.getState();
  st.put("grid:live", a);
  const kept = useChartDraft.getState().pictures;
  st.put("grid:live", b);
  assert.equal(useChartDraft.getState().pictures, kept, "nothing put again, nothing drawn again");
  /* A line that changes its side is a new picture. */
  const crossed = gridPicture(plan, preview, { coin: "BTC", practice: false, recipe: { ...RECIPE, price: 75000 } });
  assert.notEqual(pictureKey(crossed), pictureKey(a));
  st.put("grid:live", null);
  assert.match(read("components/chart/draft.ts"), /const key = pictureKey\(picture\);/);
});

test("a phone's first screen holds the three figures: the quick ranges and the lines share a row, the spacing waits in «Details»", () => {
  const panel = read("components/grid/GridPanel.tsx");
  assert.match(panel, /<div className=\{s\.line\}>\s*\{price && \(\s*<div className=\{s\.quick\}[\s\S]*?<div className=\{`\$\{s\.stepper\} \$\{s\.end\}`\} role="group" aria-label=\{t\('lines'\)\}>/);
  const details = panel.slice(panel.indexOf('data-testid="grid-details"'), panel.indexOf("</details>", panel.indexOf('data-testid="grid-details"')));
  assert.ok(details.includes("label={t('spacing')}"), "the spacing behind «Details»");
  assert.equal(panel.match(/label=\{t\('spacing'\)\}/g).length, 1);
});
