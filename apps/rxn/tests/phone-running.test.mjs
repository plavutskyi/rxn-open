import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { phoneSized } from "../lib/window/geometry.ts";

/**
 * On a phone only the START of «Algo» and its grid leaves the ticket; whatever
 * runs — the grid, a chase, Hyperliquid's TWAP, a Demo bot — stays in sight with its Stop at every width; and a phone's
 * own style never stands on the desk's page (a ticket out on its own, a narrow chart block) or on a tablet.
 */

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (path) => readFileSync(join(ROOT, path), "utf8");
const PHONE_RULE = ":global(:where(html:not([data-desk])))";

/** The selectors of a block that opens with `head` (an at-rule's line), to its closing brace at the start of a line. */
function selectorsIn(css, head) {
  const at = css.lastIndexOf(head);
  assert.ok(at >= 0, head);
  const body = css.slice(at + head.length, css.indexOf("\n}", at));
  return body.split("\n").filter((line) => /^ {2}[^ /*}][^{]*[,{]$/.test(line)).map((line) => line.trim());
}

test("a running grid keeps its Stop at 390, 720 and 1440: the start of «Algo» goes on a phone alone", () => {
  // 390: a phone — «Algo» starts nothing there, and the grid that runs stands in the ticket out of it.
  assert.equal(phoneSized({ width: 390, height: 844 }), true);
  // 720 and 1440: «Algo» whole, the grid's panel and its Stop under Algo → Grid, as on main.
  assert.equal(phoneSized({ width: 720, height: 900 }), false);
  assert.equal(phoneSized({ width: 1440, height: 900 }), false);

  const ticket = read("components/trading/Ticket.tsx");
  assert.match(ticket, /const phone = usePhone\(\);/);
  assert.match(ticket, /const kinds = phone \? KINDS\.filter\(\(id\) => id !== 'algo'\) : KINDS;/, "«Algo» leaves the tabs on a phone only");
  assert.doesNotMatch(ticket, /!desk && isAlgo|kinds = desk/, "never by the desk's 900 px");
  assert.match(ticket, /if \(phone && isAlgo\(form\.kind\)\) set\(\{ kind: 'market' \}\);/);
  // On a phone, out of «Algo»: the grid (its code brought once the device keeps one here), the chase, the TWAPs.
  const block = ticket.slice(ticket.indexOf("{phone && ("), ticket.indexOf("{algo && !phone && algoSeg}"));
  assert.match(block, /ticket\.algoDesk/);
  assert.match(block, /\{gridHere && RunningGrid && <RunningGrid coin=\{coin\} send=\{send\} \/>\}/);
  assert.match(block, /<ChaseLine chase=\{chasing\} px=\{px\} \/>/);
  assert.match(block, /<TwapRunLines coin=\{coin\} \/>/);
  assert.match(ticket, /if \(phone && RunningGrid && !gridHere && gridKeptOn\(coin\)\) setGridHere\(true\);/);
});

test("the grid's panel out of «Algo» is the same panel with the same Stop, and it brings the grid's store with it", () => {
  const live = read("components/trading/LiveGrid.tsx");
  assert.match(live, /import \{ (setGridRules, )?useGrids \} from '@\/lib\/trading\/algo\/grid-store';/, "the store comes with the module: a kept grid is made true and driven on");
  assert.match(live, /export function RunningGrid\(\{ coin, send \}[^)]*\) \{\n {2}const here = useGrids\(\(st\) => st\.grids\.some\(\(g\) => g\.coin === coin\)\);\n {2}return here \? <LiveGrid coin=\{coin\} send=\{send\} \/> : null;/);
  assert.match(live, /onStop=\{\(\) => void useGrids\.getState\(\)\.stop\(coin, 'HAND'\)\}/);
  const panel = read("components/grid/GridPanel.tsx");
  assert.match(panel, /onClick=\{props\.onStop\} data-testid="grid-stop"/);
  const lines = read("components/trading/ticket/lines.tsx");
  assert.match(lines, /useAlgos\.getState\(\)\.stop\(chase\.id\)/, "the chase's line keeps its Stop");
  assert.match(lines, /export function TwapRunLines[\s\S]*?useTrading\.getState\(\)\.stopTwap\(x\.coin, x\.twapId\)/, "a TWAP's line, its Stop");
  assert.match(read("lib/trading/algo/grid-store.ts"), /const STORE = GRID_STORE;/, "one key, read by the phone's ticket before the grid's code");
});

test("Demo's ticket on a phone: its shape while it loads, «Algo» started on the desk, what runs here in sight with its Stop", () => {
  const ticket = read("components/practice/PracticeTicket.tsx");
  assert.match(ticket, /if \(!market\) return <TicketSkeleton \/>;/);
  assert.match(ticket, /\{!phone && \(\n\s+<button type="button" role="tab" aria-selected=\{gridShown\}/, "the «Algo» tab leaves a phone");
  assert.match(ticket, /if \(gridShown && !phone\)/);
  assert.match(ticket, /\{phone && !closed && <p className=\{s\.deskOnly\}>\{tp\('ticket\.algoDesk'/);
  assert.match(ticket, /\{phone && <PracticeRunning \/>\}/);
  const bots = read("components/practice/PracticeBots.tsx");
  const running = bots.slice(bots.indexOf("export function PracticeRunning()"), bots.indexOf("function PracticeBot("));
  for (const panel of ["<PracticeGrid />", "<PracticeBot kind=", "<PracticeNext kind=", "<PracticePaperAlgo kind="]) assert.ok(running.includes(panel), panel);
  assert.doesNotMatch(running, /<Seg/, "no choice that starts one");
});

test("a phone's style never stands on the desk's page: a ticket out on its own (~340 px) and a narrow chart block keep the desk's look", () => {
  const store = read("lib/window/store.ts");
  assert.match(store, /document\.documentElement\?\.toggleAttribute\?\.\('data-desk', desk\)/);
  const blocks = [
    ["components/trading/trading.module.css", "@media (max-width: 480px) {"],
    ["components/blocks/blocks.module.css", "@media (max-width: 480px) {"],
    ["components/lever-pick.module.css", "@media (max-width: 480px) {"],
    ["components/chart/chart.module.css", "@container superchart (max-width: 480px) {"],
  ];
  for (const [file, head] of blocks) {
    const selectors = selectorsIn(read(file), head);
    assert.ok(selectors.length > 0, file);
    for (const selector of selectors) assert.ok(selector.startsWith(PHONE_RULE), `${file}: ${selector}`);
  }
  // The quiet line under the order types is drawn on a phone only: its style needs no width.
  assert.doesNotMatch(read("components/trading/trading.module.css"), /\.deskOnly \{\n {2}display: none;/);
});

test("the phone's strip of the position: Positions' P/L at the mark now, and «$0.00» neither green nor red", () => {
  const strip = read("components/trading/PhonePosition.tsx");
  assert.match(strip, /const h = p \? holdingOf\(p, mark\) : null;/);
  assert.match(strip, /pnlText: signedSum\(h\.pnl, \(v\) => usd\(v\)\)/);
  assert.match(read("components/phone/PositionStrip.tsx"), /const tone = pnlTone\(held\.pnl\);/);
  assert.match(read("components/trading/Positions.tsx"), /const way = pnlTone\(value\);/, "one threshold for both");
});
