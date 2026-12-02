/**
 * «My rules» behind `RXN_PLAN`, off by default: without it every page is as it was — no line in the ticket, no
 * card on the portfolio, no tile in a phone's Me, none of its words in the browser, none of its marks in a build, nothing
 * kept; with it, one screen through the one door, every rule the engine's (`engine/plan.ts`), the day limit the one the
 * ticket already asks (`lib/trading/day-limit-kept.ts`), never a second.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { browserMessages } from "../i18n/messages/index.ts";
import { buildEnv, PLAN } from "../lib/network.ts";
import { sourceFiles, specifiersOf } from "./guard.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (path) => readFileSync(join(ROOT, path), "utf8");
const rel = (file) => relative(ROOT, file).split(sep).join("/");

test("off by default: rxn.gg's build names nothing, this test's process names nothing", () => {
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: "0x00000000000000000000000000000000000000b1" }).NEXT_PUBLIC_RXN_PLAN, "off");
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_NETWORK: "testnet" }).NEXT_PUBLIC_RXN_PLAN, "off", "a testnet build that trades: still off");
  assert.equal(PLAN, false);
});

test("every way in is the one door, and only while the build trades and names it", () => {
  const door = read("components/trading/door.tsx");
  assert.match(door, /export const RulesDoor = process\.env\.NEXT_PUBLIC_RXN_TRADING === 'on' && process\.env\.NEXT_PUBLIC_RXN_PLAN === 'on' \? dynamic\(\(\) => import\('\.\/Rules'\), \{ ssr: false \}\) : null;/);
  assert.match(read("components/trading/Ticket.tsx"), /\{DAY_LIMIT && <DayLimitLine \/>\}\n\s+\{RulesDoor && <RulesDoor at="ticket" \/>\}/, "the professional ticket: under the day limit's own line");
  assert.match(read("components/trading/SimpleView.tsx"), /\{RulesDoor && <RulesDoor at="ticket" \/>\}/, "the simple ticket: the same line");
  assert.match(read("components/portfolio/Body.tsx"), /\{RulesDoor && account\.whose && account\.whose\.how !== 'lookup' && <RulesDoor at="portfolio" owner=\{account\.whose\.address\} \/>\}/, "the portfolio: one's own account, never one looked up");
  assert.match(read("components/bar/Bar.tsx"), /<SeasonFigures here=\{here\} \/>\n(?:\s+\{\/\*.*\*\/\}\n)?\s+\{RulesDoor && <RulesDoor at="me" \/>\}/, "a phone's Me: beside the person's figures");
  // Nothing else reaches the screen's code: the door's own target and the screen's folder.
  const reaching = [];
  for (const path of sourceFiles(ROOT)) {
    const file = rel(path);
    if (file.startsWith("components/plan/") || file === "components/trading/Rules.tsx" || file.endsWith(".test.mjs")) continue;
    if (specifiersOf(readFileSync(path, "utf8")).some((spec) => /(?:^|\/)plan\/(?:Rules|useRules|glance)/.test(spec))) reaching.push(file);
  }
  assert.deepEqual(reaching, []);
});

test("its words ride only with the flag — and only with the trading code", () => {
  for (const locale of ["en", "uk", "ja"]) {
    assert.deepEqual(browserMessages(locale, true).plan, {}, `${locale}: the default build`);
    assert.deepEqual(browserMessages(locale, true, false, true, false, false, false, false, false).plan, {}, `${locale}: flag off`);
    assert.deepEqual(browserMessages(locale, false, false, true, false, false, false, false, true).plan, {}, `${locale}: no trading code`);
    assert.ok(browserMessages(locale, true, false, true, false, false, false, false, true).plan.title, `${locale}: on`);
  }
});

test("one day limit: the screen reads and saves the ticket's own, and only where the build has it", () => {
  const store = read("components/plan/useRules.ts");
  assert.match(store, /import \{ dayLimitKept, saveDayLimit, type DayLimitKept \} from '@\/lib\/trading\/day-limit-kept';/);
  assert.match(store, /day: DAY_LIMIT \? dayLimitKept\(owner\) : null/);
  assert.match(store, /const dayKept = DAY_LIMIT && day \? saveDayLimit\(owner, day\)/);
  assert.match(store, /return rulesWith\(rulesKept\(owner, now\)\.rules, DAY_LIMIT \? dayLimitKept\(owner, now\)\.limit : DAY_LIMIT_NONE\);/);
  // The rules' own place keeps no day limit (`lib/plan/rules-kept.test.mjs` holds what it writes).
  assert.deepEqual(specifiersOf(read("lib/plan/rules-kept.ts")), ["../../engine/day-limit.ts", "../../engine/plan.ts"], "the engine only: never the day limit's own place");
  assert.doesNotMatch(read("lib/plan/rules-kept.ts").replace(/\/\*[\s\S]*?\*\//g, ""), /rxn\.daylimit/);
  assert.match(read("components/plan/RulesDialog.tsx"), /\{DAY_LIMIT && \(\n\s+<Row label=\{t\('day\.label'\)\}/, "no day limit in this build: no field of it");
});

test("every number of the screen is the engine's: the app reads what was typed through it and does no arithmetic of its own", () => {
  const form = read("lib/plan/rules-form.ts");
  assert.match(form, /import \{ PLAN, sanitizeRules, tradeRisk, type Rules \} from '\.\.\/\.\.\/engine\/plan\.ts';/);
  for (const file of ["components/plan/RulesDialog.tsx", "components/plan/RulesCard.tsx", "components/plan/RulesLine.tsx", "components/plan/RulesMe.tsx", "components/plan/glance.ts", "lib/plan/rules-form.ts", "lib/plan/rules-kept.ts"]) {
    const text = read(file).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
    assert.doesNotMatch(text, /\b0\.0\d|riskShare \*|\* PLAN\.|budget \/|\/ ?risk/, `${file}: a rule's arithmetic is the engine's`);
  }
  // The rules kept are the engine's own reading, and the stricter-now, looser-later rule is the engine's too.
  assert.match(read("lib/plan/rules-kept.ts"), /import \{ RULES_DEFAULT, sameRules, sanitizeRules, tighterRules, tradeRisk, weekBounds, type Rules \} from '\.\.\/\.\.\/engine\/plan\.ts';/);
});

test("the trend's lights and the plan come through the same door, only while the build trades and names RXN_PLAN", () => {
  const door = read("components/trading/door.tsx");
  assert.match(door, /export const LightsDoor = process\.env\.NEXT_PUBLIC_RXN_TRADING === 'on' && process\.env\.NEXT_PUBLIC_RXN_PLAN === 'on' \? dynamic\(\(\) => import\('\.\/PlanLights'\), \{ ssr: false \}\) : null;/);
  assert.match(door, /export const PlanDoor = process\.env\.NEXT_PUBLIC_RXN_TRADING === 'on' && process\.env\.NEXT_PUBLIC_RXN_PLAN === 'on' \? dynamic\(\(\) => import\('\.\/Plan'\), \{ ssr: false \}\) : null;/);
  const ticket = read("components/trading/Ticket.tsx");
  assert.match(ticket, /<ProSwitch \/>\n\s+\{LightsDoor && <LightsDoor coin=\{coin\} \/>\}/, "the professional ticket: the lights under the side, at its top");
  assert.match(ticket, /\{RulesDoor && <RulesDoor at="ticket" \/>\}\n\s+\{PlanDoor && <PlanDoor coin=\{coin\} at="pro" side=\{side\}/, "the plan right before the button, under «My rules»");
  const simple = read("components/trading/SimpleView.tsx");
  assert.match(simple, /\{PlanDoor && !connect && <PlanDoor coin=\{coin\} at="simple"/, "the simple ticket: the plan once a wallet is connected");
  assert.match(simple, /\{LightsDoor && <LightsDoor coin=\{coin\} \/>\}\n\s+\{note\}/, "the lights right above Long and Short, for everyone");
  // Nothing else reaches the plan's code: the door's own target, the plan's folder, the gate the ticket reads.
  const reaching = [];
  for (const path of sourceFiles(ROOT)) {
    const file = rel(path);
    if (file.startsWith("components/plan/") || file === "components/trading/Plan.tsx" || file === "components/trading/PlanLights.tsx" || file === "components/trading/PlanKeeper.tsx" || file.endsWith(".test.mjs")) continue;
    if (specifiersOf(readFileSync(path, "utf8")).some((spec) => /(?:^|\/)plan\/(?:PlanTicket|usePlanTicket|Keeper|keeper|plan-state)/.test(spec))) reaching.push(file);
  }
  assert.deepEqual(reaching, []);
});

test("without the flag every button goes as on main — the gate is never asked, and a way out never waits", () => {
  const gate = read("components/trading/ticket/plan-gate.ts");
  assert.match(gate, /export function planHeld\([^)]*\): boolean \{\n\s+if \(!PLAN\) return false;/);
  assert.match(gate, /export function planLets\([^)]*\): boolean \{\n\s+if \(!PLAN \|\| !order\.opens\) return true;/);
  assert.match(gate, /return PLAN && exits && exits\.coin === coin \? exits : null;/);
  const ticket = read("components/trading/Ticket.tsx");
  assert.match(ticket, /const planWaits = planOrder\.opens && planHeld\(planGate, coin, side\);/, "only an order that opens waits");
  assert.match(ticket, /if \(!planLets\(coin, side, planOrder\)\) return;/, "asked again as the order goes");
  assert.match(read("components/trading/SimpleView.tsx"), /const waits = !connect && planOrders\[way\]\.opens && planHeld\(planGate, coin, way\);/);
  // Only the plan of this moment reaches the rules: made at the press from the book's middle, never one kept.
  const card = read("components/plan/PlanTicket.tsx");
  assert.match(card, /const at = Date\.now\(\);\n\s+const \[state\] = sideStates\([^\n]*\{ \.\.\.l\.inputs, now: at \}\);/);
  assert.match(read("components/plan/keeper.ts"), /const now = Date\.now\(\);[\s\S]*sideStates\([\s\S]*\{ rules, drafts: plans\.drafts, now,/, "an order from outside the ticket: the plan of its press too");
  assert.match(read("components/plan/plan-state.ts"), /planNow\(draft, \{ coin, side, szDecimals: market\.szDecimals, price: market\.mid,/);
  assert.doesNotMatch(read("components/plan/usePlanTicket.ts").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ""), /localStorage|sessionStorage/, "a plan is for the trade at hand: never kept on the device");
});

test("every number of the plan is the engine's — the card does no arithmetic of its own", () => {
  for (const file of ["components/plan/PlanTicket.tsx", "lib/plan/ticket-plan.ts", "lib/plan/trend-read.ts", "lib/plan/week-read.ts"]) {
    const text = read(file).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
    assert.doesNotMatch(text, /riskShare \*|\* PLAN\.|budget \/|\/ ?risk|adxOf|closeMean|lossPerCoin|tallyBetween\(/, `${file}: a plan's arithmetic is the engine's`);
  }
  assert.match(read("lib/plan/ticket-plan.ts"), /import \{ guardExitsOf, makePlan, planChecks, PLAN_WHYS, rulesCheck,/);
  assert.match(read("lib/plan/trend-read.ts"), /trendFrames\(candles, at\)/);
  assert.match(read("lib/plan/week-read.ts"), /weekStanding\(rules, fits \? weekTally\(/);
});

/** Every browser file of a build on disk. */
function files(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...files(path));
    else if (name.endsWith(".js")) out.push(path);
  }
  return out;
}

/** What only «Plan first»'s own code carries: its test ids on «My rules» and its ways in, the lights and the plan card. */
const MARKS = ["plan-rules", "plan-line-open", "plan-card-open", "plan-save", "plan-lights", "plan-ticket-open", "plan-ticket-use", "plan-held"];

test("a build without the flag carries none of «My rules»'s marks; with it, all of them", { skip: !existsSync(join(ROOT, ".next", "static")) && "no build in .next: run npm run build first" }, () => {
  const next = join(ROOT, ".next");
  const texts = files(join(next, "static")).map((file) => readFileSync(file, "utf8"));
  const env = JSON.parse(readFileSync(join(next, "required-server-files.json"), "utf8")).config?.env ?? {};
  const carried = MARKS.filter((mark) => texts.some((text) => text.includes(mark)));
  if (env.NEXT_PUBLIC_RXN_PLAN === "on") assert.deepEqual(carried, MARKS, "the flag on: the whole screen is there");
  else assert.deepEqual(carried, [], `RXN_PLAN → ${env.NEXT_PUBLIC_RXN_PLAN}: not one mark of «My rules»`);
});
