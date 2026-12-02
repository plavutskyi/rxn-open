// The positions band: what the row says of its Guard,
// where Close stands, the TP/SL window that never opens by itself, the widths the row's ways keep inside, signs in any
// number format, the refund's line out of Hyperliquid, and the one Escape that closes the window.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { inFormat } from "../bar/settings.ts";
import { guardChipOf, signedPercent, signedSum } from "../../components/trading/positions-view.ts";
import en from "../../i18n/messages/en/index.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const POSITIONS = read("components/trading/Positions.tsx");
const CSS = read("components/trading/positions.module.css");

const view = (over = {}) => ({ on: true, trigger: 99_000, problem: null, stale: false, beforeLiquidation: 0.012, ...over });
const chip = (input) => guardChipOf({ wanted: true, kept: true, said: false, view: view(), ...input });

test("1 · the row's Guard is green only while its stop stands where it should and this browser keeps it", () => {
  assert.deepEqual(chip({}), { word: "on", tone: "on", at: 99_000 });
  // A stop that stands, but trading is off in this browser: nothing moves it — never green.
  assert.equal(chip({ kept: false }).tone, "warn");
  assert.equal(chip({ kept: false }).word, "notKept");
  // Wanted, nothing stands yet: amber «placing», not silence.
  assert.deepEqual(chip({ view: view({ on: false, trigger: null }) }), { word: "placing", tone: "warn", at: null });
  // Wanted, trading off here, nothing stands: paused.
  assert.equal(chip({ kept: false, view: view({ on: false, trigger: null }) }).word, "paused");
  assert.equal(chip({ view: view({ stale: true }) }).word, "moving");
  assert.equal(chip({ wanted: false }).word, "turningOff");
  assert.equal(chip({ said: true }).tone, "warn");
  // Where it cannot protect: red.
  assert.equal(chip({ view: view({ problem: "INSIDE" }) }).tone, "bad");
  assert.equal(chip({ view: view({ beforeLiquidation: -0.001 }) }).word, "past");
  assert.equal(chip({ view: view({ on: false, trigger: null, problem: "NO_MARKET" }) }).tone, "bad");
  // Nothing to guard (no liquidation price) and turned off: quiet, not alarming.
  assert.equal(chip({ view: view({ on: false, trigger: null, problem: "NO_LIQUIDATION" }) }).tone, "off");
  assert.deepEqual(chip({ wanted: false, view: view({ on: false, trigger: null }) }), { word: "off", tone: "off", at: null });
  // Every word the chip can say is a word of the dictionary.
  for (const word of ["on", "moving", "placing", "turningOff", "off", "paused", "notKept", "inside", "past", "waiting", "blocked", "idle", "said"]) assert.equal(typeof en.trade.positions.guardChip[word], "string", word);
});

test("1 · the chip stands in every row, on a phone too: no bare shield, nothing hides it on a card", () => {
  assert.match(POSITIONS, /<GuardChip position=\{x\} market=\{market\} onOpen=\{\(\) => setOpen\(x\.coin\)\} \/>/);
  assert.doesNotMatch(POSITIONS, /guardMark/);
  assert.doesNotMatch(CSS, /\.guardChip\s*\{[^}]*display:\s*none/);
  assert.match(CSS, /\.chipOn \{[^}]*var\(--long\)/);
  assert.match(CSS, /\.chipWarn \{[^}]*var\(--amber\)/);
});

test("2 · Close is the rightmost of the row, «⋯» before it at a distance — a click where «More» stood never closes", () => {
  const cell = POSITIONS.slice(POSITIONS.indexOf("p.positionActions"), POSITIONS.indexOf("</td>", POSITIONS.indexOf("p.positionActions")));
  assert.ok(cell.indexOf('data-act="more"') > 0 && cell.indexOf('data-act="more"') < cell.indexOf('data-act="close"'), "«⋯» first, Close last");
  assert.match(CSS, /\.positionActions > \[data-act='close'\] \{\s*margin-left: 14px;/);
});

test("3 · a position gone from the account takes its TP/SL window and «⋯» with it: the next one does not reopen them", () => {
  assert.match(POSITIONS, /if \(editing !== null && !coins\.includes\(editing\)\) setEditing\(null\);/);
  assert.match(POSITIONS, /if \(open !== null && !coins\.includes\(open\)\) setOpen\(null\);/);
  // The reset is a hook before the early returns: it runs while the band says «No open positions» too.
  assert.ok(POSITIONS.indexOf("setEditing(null);\n    if (open") < POSITIONS.indexOf("if (account.positions.length === 0) return"));
});

test("4 · a middle block keeps the row's ways inside: Value and Mark under «⋯» below 1000px, cards below 860px", () => {
  assert.match(CSS, /@container positionsband \(min-width: 860px\) and \(max-width: 999px\) \{\s*\.positionsTable \.value,\s*\.positionsTable \.markCell \{\s*display: none;/);
  assert.match(CSS, /@container positionsband \(max-width: 859px\)/);
  assert.match(POSITIONS, /className=\{`\$\{p\.narrowOnly\} \$\{p\.middleToo\}`\}>\s*<dt>\{t\('positions\.cols\.value'\)\}/);
  assert.match(POSITIONS, /<Head className=\{p\.markCell\}>/);
  // A long language: the Guard's chip and the leverage take a second line rather than push Close out of the band.
  assert.match(CSS, /\.positionsTable \.market,\s*\.positionsTable \.tpsl \{[^}]*white-space: normal;/);
});

test("5 · a sign is decided on the cents, never on the written text: «1.234,56» writes zero without a plus", () => {
  const dots = (value) => inFormat(`${value < 0 ? "−" : ""}$${Math.abs(value).toFixed(2)}`, "1.234,56");
  assert.equal(signedSum(0.004, dots), "$0.00".replace(".", ","));
  assert.equal(signedSum(0.006, dots), "+$0,01");
  assert.equal(signedSum(-12, dots), "−$12,00");
  assert.equal(signedSum(1234.5, (v) => inFormat(`$${v.toLocaleString("en-US", { minimumFractionDigits: 2 })}`, "1.234,56")), "+$1.234,50");
  assert.equal(signedSum(null, dots), "—");
  assert.equal(signedPercent(15.034), "+15.03%");
  assert.equal(signedPercent(-0.001), "0.00%");
  assert.equal(inFormat(signedPercent(-2.1), "1.234,56"), "−2,10%");
  assert.doesNotMatch(POSITIONS, /'\$0\.00'/, "no figure compared as text");
  assert.match(POSITIONS, /const signedPct = \(value: number\) => figure\(signedPercent\(value\)\);/);
});

test("6 · out of Hyperliquid the line under the button says where a refund goes; the rest behind «i»", () => {
  const bridge = read("components/trading/Bridge.tsx");
  assert.match(bridge, /<span>\{from\.chain\.id === HYPERCORE \? t\('riskOutLine'\) : t\('riskLabel'\)\}<\/span>/);
  assert.match(en.bridge.riskOutLine, /Hyperliquid account/);
});

test("7 · one Escape closes the TP/SL window: before the ticket's editor, and before a whole-screen block gives the screen back", () => {
  const window = POSITIONS.slice(POSITIONS.indexOf("function SmallWindow"), POSITIONS.indexOf("function GuardChip"));
  assert.match(window, /onKeyDown=\{\(event\) => \{[\s\S]*?event\.key !== 'Escape'[\s\S]*?event\.preventDefault\(\);\s*event\.stopPropagation\(\);\s*onClose\(\);/);
  const layer = read("components/window/WindowLayer.tsx");
  assert.match(layer, /if \(modalOpen\(\)\) return;/);
  assert.match(layer, /document\.querySelector\('dialog:modal'\)/);
});
