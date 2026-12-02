import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { getT } from "../i18n/server.ts";
import { LOCALES } from "../i18n/config.ts";

/**
 * The bots on a phone and the notes before a start. A phone's Bots tab opens the bots' own page where it is
 * served, and nothing of the terminal's Bots is lost — its Bots | Agents, Demo's algorithms; every Demo panel says one
 * line in sight before its start and the rest behind Details, in plain words; the new grid says honestly where real
 * money starts on a phone.
 */

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

/** The words people should not have to know: basis points, a venue's «dex», Hyperliquid's builder perps by their number. */
const JARGON = /\bbps\b|\bdex(es)?\b|HIP-3|декс/i;
/** One line in sight: at most 140 characters, one sentence or one row of facts. */
const LINE = 140;

test("the line in sight before each start: at most 140 characters, no jargon, in every language", () => {
  for (const locale of LOCALES) {
    const bots = getT(locale, "bots");
    const next = getT(locale, "botsNext");
    const where = getT(locale, "botsWhere");
    const grid = getT(locale, "grid");
    const lines = {
      "bots.notesLine": bots("notesLine", { loss: "$1,250.00" }),
      "bots.notesLine (none)": bots("notesLine", { loss: "none" }),
      "botsNext.guardLine": next("guardLine"),
      "botsNext.legsLine": next("legsLine"),
      "botsWhere.stopAllLine": where("stopAllLine"),
      "botsWhere.stopAllLineShadow": where("stopAllLineShadow"),
      "grid.new.livePhone": grid("new.livePhone"),
      "bots.page.demoAlgosLine": bots("page.demoAlgosLine"),
    };
    for (const [key, text] of Object.entries(lines)) {
      assert.ok(text.trim().length > 0 && !text.includes("{"), `${locale} ${key}: written whole — «${text}»`);
      assert.ok(text.length <= LINE, `${locale} ${key}: ${text.length} characters — «${text}»`);
      assert.doesNotMatch(text, JARGON, `${locale} ${key}`);
    }
    assert.ok(lines["bots.notesLine"].includes("$1,250.00"), `${locale}: the loss limit in the line`);
    assert.ok(!lines["bots.notesLine (none)"].includes("none"), `${locale}: no limit yet — no «none» on screen`);
    /* The notes behind Details are said whole — rewritten in plain words, not dropped. */
    for (const key of ["rehearsalNote", "guardLive", "legsRule", "legsPractice", "legsLive", "gapNote"]) {
      const text = next(key);
      assert.ok(text.length > 20, `${locale} botsNext.${key}: said whole`);
      assert.doesNotMatch(text, JARGON, `${locale} botsNext.${key}: «${text}»`);
    }
    for (const code of ["SLIPPAGE", "FUNDING_ASSET"]) assert.doesNotMatch(next("why", { code, min: "$10" }), JARGON, `${locale} why.${code}`);
    assert.match(next("why", { code: "SLIPPAGE", min: "$10" }), /0[.,]02 ?%|%0,02/, `${locale}: the second leg's cap in percent`);
    assert.match(where("stopAllNote"), /TWAP/, `${locale}: the whole note behind Details keeps what it said`);
    assert.match(grid("problems.LOSS_MIN", { least: "$1.00", min: "$10", free: "$0", floor: "$0" }), /\$1\.00/, `${locale}: the least loss said`);
  }
});

test("before each Demo start: one line, then Details with the limits, RXN's fee, Demo's rules — the same things, out of the way", () => {
  const panels = read("components/bots/BotPanels.tsx");
  const next = read("components/bots/NextPanels.tsx");
  /* Between the figures and the start nothing but the one line and its Details. */
  for (const [kind, text] of [["dca", panels], ["trend", panels], ["guard", next], ["legs", next]]) {
    const at = text.indexOf(`testId="${kind}-preview"`);
    const start = text.indexOf(kind === "guard" || kind === "legs" ? "<Start problem=" : "<StartButton", at);
    const between = text.slice(text.indexOf("\n", at), start);
    assert.ok(at > 0 && start > at, kind);
    assert.match(between, new RegExp(`^\\s*<Notes line=\\{t\\('[a-zA-Z]+'[^\\n]*testId="${kind}-notes">`), `${kind}: the one line first`);
    assert.match(between, /<\/Notes>\s*$/, `${kind}: and nothing after Details but the start`);
  }
  assert.equal((panels.match(/<p className=\{g\.note\}>\{t\('rxnEarns'\)\}<\/p>/g) ?? []).length, 2, "RXN's fee, win or lose, still said for DCA and Trend");
  assert.equal((panels.match(/\{mandate && <MandateLine mandate=\{mandate\} name=\{name\} \/>\}/g) ?? []).length, 2, "the limits a live run would sign, still said");
  for (const key of ["gapNote", "guardLive", "rehearsalNote", "legsRule", "legsPractice", "legsLive"]) assert.ok(next.includes(`{t('${key}')}`), `${key} still said`);
  /* The Demo position's own Details stays open with its fields, without the long note in sight. */
  assert.match(next, /<details className=\{g\.stops\} open>\s*<summary>\{t\('rehearsal'\)\}<\/summary>\s*<div className=\{g\.line\}>/);
  assert.match(panels, /<details className=\{`\$\{g\.details\} \$\{s\.notesMore\}`\} data-testid="bot-notes">\s*<summary>\{t\('notesMore'\)\}<\/summary>/);
  /* The second leg's cap is typed in percent; the engine still reads basis points. */
  assert.match(next, /slipBps: Math\.round\(\(typedShare\(form\.slip\) \?\? 0\) \* 100\),/);
  assert.match(next, /unit="%" placeholder="0\.1" testId="legs-slip"/);
  assert.doesNotMatch(next, /unit="bps"/);
  /* «Stop all»: one line in sight; the whole note — as the build says it — behind Details. */
  const pilot = read("components/pilot/Pilot.tsx");
  assert.match(pilot, /<p className=\{p\.barNote\} data-testid="pilot-stop-all-line">\s*\{SHADOW \? tw\('stopAllLineShadow'\) : tw\('stopAllLine'\)\}/);
  assert.match(pilot, /<details className=\{p\.barMore\} data-testid="pilot-stop-all-more">\s*<summary>\{tw\('details'\)\}<\/summary>\s*<p className=\{p\.barNote\} data-testid="pilot-stop-all-note">/);
});

test("a phone: the bots' page holds Bots | Agents, Demo's algorithms stay one tap away, the new grid says where real money starts", () => {
  const body = read("components/bots/BotsBody.tsx");
  assert.match(body, /const segments = NAV_GROUPS && phone;/, "Bots | Agents on a phone, with the bar by sections");
  assert.match(body, /\{agents && \(\s*<div className=\{s\.agents\}>\s*<AgentsList \/>/, "the agents' places, the list the terminal's Bots showed");
  assert.match(read("components/phone/bots/Agents.tsx"), /export function AgentsList\(\)/);
  assert.match(read("components/phone/bots/Bots.tsx"), /import \{ AgentsList \} from '\.\/Agents';/, "one list for both");
  /* The terminal's Bots on a phone, where the tab opens the page: Demo's algorithms alone, the way back on top. */
  const section = read("components/phone/bots/Bots.tsx");
  assert.match(section, /return phone && ON_PAGE \? <DemoAlgos \/> : <BotsSection desk=\{desk\} \/>;/);
  assert.match(section, /const ON_PAGE = botsTabHref\(ROUTES\) === BOTS_PAGE_PATH;/);
  assert.match(section, /<a className=\{s\.back\} href=\{href\(BOTS_PAGE_PATH\)\} data-bots-back="">/);
  assert.match(section, /\{demo \? \(\s*<div className=\{`\$\{s\.panel\} \$\{s\.panelAlone\}`\}>[^]*?<PracticeAlgo \/>/, "the practice ticket's «Algo» — every Demo bot a phone's ticket leaves out");
  /* The bots' page sends DCA to its own screen, on a phone and a desk alike. */
  assert.match(read("components/bots/Start.tsx"), /items\.push\(\{ id: 'dca', [^\n]*href: href\(NEW_DCA_PATH\) \}\);/);
  /* The new grid: on a phone no live start that a phone's terminal cannot take; Demo is the one action, one line says why. */
  const grid = read("components/grid/NewGrid.tsx");
  assert.match(grid, /\) : liveStarts && !phone \? \(/);
  assert.match(grid, /liveStarts \? \(phone \? t\('new\.livePhone'\) : t\('new\.liveHow'\)\)/);
  assert.match(read("i18n/messages/en/phone.ts"), /algoDesk: 'Live, \{algo\} and \{grid\} start on a computer\./, "the phone's ticket says the same");
});

test("a share typed with a comma is a decimal — «0,1» is 0.1 %, never 1 % — and the panels read their shares so", async () => {
  const { typedShare } = await import("../components/bots/typed.ts");
  assert.equal(typedShare("0,1"), 0.1);
  assert.equal(typedShare("0.1"), 0.1);
  assert.equal(typedShare(" 3 "), 3);
  assert.equal(typedShare("2,5"), 2.5);
  for (const bad of ["", " ", "1,2,3", "0,1.5", "abc", "1.2.3"]) assert.equal(typedShare(bad), null, JSON.stringify(bad));
  const next = read("components/bots/NextPanels.tsx");
  for (const field of ["stopShare", "slip", "spreadStop"]) {
    assert.match(next, new RegExp(`typedShare\\(form\\.${field}\\)`), field);
    assert.doesNotMatch(next, new RegExp(`typedNumber\\(form\\.${field}\\)`), field);
  }
  const panels = read("components/bots/BotPanels.tsx");
  for (const field of ["dipShare", "dipMultiplier", "atrStop"]) assert.match(panels, new RegExp(`typedShare\\(form\\.${field}\\)`), field);
});

test("the 24/7 panel counts with the person's own stop — under a dollar too — never as if there were none", async () => {
  const { ownStopOf } = await import("../lib/bots/grid-new.ts");
  const { serverGridOf } = await import("../lib/bots/server.ts");
  const { gridPlan, gridPreview } = await import("../lib/trading/algo/grid.ts");
  assert.deepEqual(ownStopOf({ stopLoss: false, maxLoss: "0.5" }), { stop: "none" });
  assert.deepEqual(ownStopOf({ stopLoss: true, maxLoss: "0.5" }), { stop: "own", usd: 0.5 });
  assert.deepEqual(ownStopOf({ stopLoss: true, maxLoss: "12.345" }), { stop: "own", usd: 12.35 });
  assert.deepEqual(ownStopOf({ stopLoss: true, maxLoss: "" }), { stop: "untyped" });
  assert.deepEqual(ownStopOf({ stopLoss: true, maxLoss: "0" }), { stop: "untyped" });
  // The panel's limit is the person's own stop, never the server's default laid over the worst case.
  const { plan } = gridPlan({ side: "long", lower: 95_000, upper: 105_000, lines: 5, spacing: "arithmetic", perOrderUsd: 12, cap: null, szDecimals: 5 }, 100_000);
  const preview = gridPreview(plan, { leverage: 2, makerRate: 0.0001 });
  const base = { coin: "BTC", side: "long", spacing: "arithmetic", plan, perOrderUsd: 12, leverage: 2, worstUsd: preview.worst, notionalUsd: preview.maxValue, accountBots: 0, totalCapUsd: 25_000 };
  const own = ownStopOf({ stopLoss: true, maxLoss: "0.5" });
  const counted = serverGridOf({ ...base, ownLossUsd: own.usd });
  assert.equal(counted.lossUsd, 0.5, "the stop the person typed");
  assert.notEqual(serverGridOf({ ...base, ownLossUsd: null }).lossUsd, 0.5, "without it the server's own limit — what the panel showed before");
  // The screen passes no plan while the switch is on with nothing typed: nothing is counted until a stop is.
  const panel = read("components/grid/NewGrid.tsx");
  assert.match(panel, /plan: ownStop\.stop === 'untyped' \? null : grid\.plan,/);
  assert.match(panel, /ownLossUsd: ownStop\.stop === 'own' \? ownStop\.usd : null,/);
});
