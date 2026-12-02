import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * A build with «My rules» (`RXN_PLAN`) and without the safety catch (`RXN_SAFETY`) does no new work: the desk
 * and the journal load nothing of «My rules» and read no rules; the ticket counts nothing of the safety catch and its card
 * counts again no more often than without it; the desk's books send as they did, with no step after the answer.
 */

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => readFileSync(join(ROOT, path), "utf8");

test("the desk and the journal: «My rules» behind the safety catch's flag, before the door is even opened", () => {
  assert.match(read("components/workspace/Desk.tsx"), /\{SAFETY && RulesDoor && <RulesDoor at="desk" \/>\}/);
  assert.match(read("components/portfolio/JournalBody.tsx"), /\{SAFETY && shown === 'live' && own && address && RulesDoor && <RulesDoor at="journal" owner=\{address\} trades=\{inPeriod\} \/>\}/, "the period's trades unfiltered");
  for (const path of ["components/plan/RulesDesk.tsx", "components/plan/MakeRule.tsx"]) assert.match(read(path), /useEffect\(\(\) => \{\n\s+if \(SAFETY\) useRules\.getState\(\)\.read\(owner\);\n\s+\}, \[owner\]\);/, `${path}: no rules read without the flag`);
});

test("the ticket: nothing of the safety catch counted, and the card's count keyed as without it", () => {
  const state = read("components/plan/plan-state.ts");
  assert.match(state, /if \(!SAFETY\) return \{ side, draft, result, verdict, checks, guard, safety: null \};\n\s+const safe = sideSafety\(/, "the order's worst case, the Guard's place and the check only with the flag");
  assert.match(state, /const sent = SAFETY && asked && input\.safety\?\.atOnce \?/);
  const ticket = read("components/plan/PlanTicket.tsx");
  assert.match(ticket, /return o \? `\$\{o\.opens\}:\$\{o\.size\}:\$\{o\.leverage\}\$\{SAFETY \? /, "the order's key: its risk only with the flag");
  assert.match(ticket, /tick\(props\.quote\.ticket\.liquidationPrice\)\}\$\{SAFETY \? /, "the quote's key: its risk only with the flag");
  assert.match(ticket, /const positionKey = !SAFETY \? '' :/);
  assert.match(ticket, /\.\.\.\(SAFETY \? \{ fills, owner, positions: positionsNow \} : \{\}\)/, "no fills handed to the count");
  assert.match(ticket, /trend\?\.hours, inputs\.rows, funding, counted\],/, "the count's keys: the trades counted (none without the flag), not each list of fills");
  assert.match(ticket, /const counted = useSafetyCounted\(\(st\) => \(SAFETY \? st\.fills : null\)\);/);
  assert.match(read("components/plan/keeper.ts"), /\.\.\.\(SAFETY \? \{ fills: trading\.fills, owner, positions: positionsNow \} : \{\}\)/);
  assert.match(read("lib/plan/safety-warm.ts"), /if \(!SAFETY \|\| started \|\| typeof window === 'undefined'\) return;/, "nothing counted when idle either");
});

test("the desk's books: without the flag an order and a flip go as they did, with nothing after the answer", () => {
  const hand = read("components/trading/ProDomHand.tsx");
  const sends = hand.match(/if \(!SAFETY\) return send\(\);/g) ?? [];
  assert.equal(sends.length, 2, "a press and Reverse");
  assert.match(hand, /const send = \(\) => asked\(target\.coin, \(\) => useTrading\.getState\(\)\.place\(request, \{ book: bookOf\(target\.coin\), alone: true \}\)\);\n\s+if \(!SAFETY\) return send\(\);/);
  assert.match(hand, /if \(safe\.sent === null && !safe\.note\) return send\(\);/, "nothing to count or say: the answer as it is");
});

test("a warning is not a refusal: kept when the fields change, said in its own colour", () => {
  const root = read("components/trading/Root.tsx");
  assert.match(root, /useTrading\.getState\(\)\.note\?\.ok === false\) useTrading\.setState\(\{ note: null \}\)/, "only a refusal goes when the fields change");
  assert.match(root, /said\.warn \? WARN_NOTE_MS : GOOD_NOTE_MS/);
  assert.match(read("components/trading/TradePanel.tsx"), /className=\{note\.warn \? s\.warn : note\.ok \? s\.good : s\.bad\}/);
  assert.match(read("components/trading/Positions.tsx"), /said\.warn \? s\.warn : said\.ok \? s\.good : s\.bad/);
  assert.match(read("components/prodom/ProDom.tsx"), /return answer\.warn \? say\(`\$\{went\} · \$\{answer\.warn\}`, 'info'\) : say\(went, 'good'\);/);
});
