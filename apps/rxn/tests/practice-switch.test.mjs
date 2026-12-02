import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { keepPracticeInTab, practiceInTab, practiceTab, PRACTICE_TAB_KEY } from "../lib/practice/tab.ts";
import { pctOf } from "../components/practice/percent.ts";
import en from "../i18n/messages/en/index.ts";
import { DICTIONARIES } from "../i18n/messages/index.ts";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
/** A function's body as written: from its head to the next top-level declaration. */
const body = (text, head) => {
  const at = text.indexOf(head);
  assert.ok(at >= 0, head);
  const next = text.slice(at + head.length).search(/\n(export )?(async )?(function|const|let) /);
  return text.slice(at, next < 0 ? undefined : at + head.length + next);
};

/** A tab's own storage, as a browser keeps it: per tab, gone with the visit. */
function tabStorage() {
  const kept = new Map();
  return { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k) };
}

test("a tab keeps its own mode, Demo or Live: the switch writes it, a reload reads it, a new tab has none", () => {
  globalThis.sessionStorage = tabStorage();
  assert.equal(practiceInTab(), false, "a new tab opens live");
  assert.equal(practiceTab(), null, "a new tab has no mode of its own");
  keepPracticeInTab(true);
  assert.equal(globalThis.sessionStorage.getItem(PRACTICE_TAB_KEY), "on");
  assert.equal(practiceInTab(), true, "a reload of the same tab comes back on Demo");
  keepPracticeInTab(false);
  assert.equal(practiceInTab(), false, "Live: the tab opens live");
  assert.equal(practiceTab(), "off", "and remembers Live, so «Start in Demo» does not turn it back on a reload");
  globalThis.sessionStorage = tabStorage();
  assert.equal(practiceTab(), null, "another visit: nothing of the last one");
  globalThis.sessionStorage = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); }, removeItem: () => {} };
  assert.equal(practiceInTab(), false, "a tab that keeps nothing opens live");
  assert.equal(practiceTab(), null);
  assert.doesNotThrow(() => keepPracticeInTab(true));
  delete globalThis.sessionStorage;
});

test("practice never turns itself on: only a link, the gear's «Start in Demo» or this tab's own Demo open it", () => {
  const frame = read("components/practice/PracticeFrame.tsx");
  const wanted = body(frame, "function wanted(");
  assert.doesNotMatch(wanted, /PRACTICE_STORE_KEY|\.on\b/, "the page does not open on practice because the paper account was left on");
  assert.match(wanted, /has\('practice'\)/);
  // The tab's own mode before the gear's: a tab that chose Live opens live on a reload, «Start in Demo» or not.
  assert.match(wanted, /const kept = practiceTab\(\);\s*if \(kept\) return kept === 'on';[\s\S]*practiceFirst/);
  const load = body(read("lib/practice/engine.ts"), "export function loadPractice(");
  assert.doesNotMatch(load, /stored\??\.on/, "the engine does not start practice from what the last visit left");
  assert.match(load, /const kept = practiceTab\(\);/);
  assert.match(load, /const asked = inLink \|\| \(kept === null && practiceFirst\(\)\);/, "the gear opens only a tab with no mode of its own");
  assert.match(load, /const again = kept === 'on';/);
  assert.match(load, /keepPracticeInTab\(now\.on\)/, "the tab keeps the mode it is in, Live as well as Demo");
});

test("one Live / Demo switch in the header, the same on a computer and a phone, and no other way out of practice", () => {
  const frame = read("components/practice/PracticeFrame.tsx");
  assert.match(frame, /export function PracticeSwitch\(/);
  assert.doesNotMatch(frame, /PracticePill|aria-haspopup/, "no pill and no menu repeating the account's figures");
  assert.match(read("components/desk/Desk.tsx"), /practice=\{<PracticeSwitch \/>\}/);
  assert.match(read("components/phone/Phone.tsx"), /practice=\{<PracticeSwitch \/>\}/);
  const account = read("components/practice/PracticeAccount.tsx");
  assert.doesNotMatch(account, /stopPractice|goLiveHere|pill\.leave|account\.goLive/, "no «Leave practice», no «Go live» beside the switch");
  for (const file of ["components/blocks/Blocks.tsx", "components/predictions/Predictions.tsx"]) assert.doesNotMatch(read(file), /<PracticeEnter quiet/, file);
  // A finger's 44 px on a phone, and on a wide screen under a finger: each half of the switch is as tall.
  const css = read("components/practice/practice.module.css");
  assert.match(css, /@media \(max-width: 899px\) \{\s*\.mode \{\s*height: 44px;/);
  assert.match(css, /@media \(min-width: 900px\) and \(pointer: coarse\) \{\s*\.mode \{\s*height: 44px;/);
  // The switch takes no room from the mark: the wallet's button steps down instead (tests/bar-room.test.mjs).
  assert.doesNotMatch(css, /rb-brand|data-tight/);
  assert.doesNotMatch(frame, /useRoom|data-tight|rb-brand/);
  assert.deepEqual(Object.keys(en.demo).slice(0, 3), ["label", "live", "demo"]);
  assert.equal(en.demo.live, "Live");
  assert.equal(en.demo.demo, "Demo");
});

test("a result since the start reads as it is: never «0.00%» for a loss or a gain", () => {
  assert.equal(pctOf(-0.18, 10_000), "−0.0018%");
  assert.equal(pctOf(0.38, 10_000), "+0.0038%");
  assert.equal(pctOf(-0.0004, 10_000), "−0.0000040%");
  assert.equal(pctOf(0, 10_000), "0.00%");
  assert.equal(pctOf(-31.05, 10_000), "−0.31%");
  assert.equal(pctOf(240.12, 10_000), "+2.40%");
  assert.equal(pctOf(1, 0), "", "no start, no percent");
});

test("a paper position's TP and SL in the ticket: two fields in one row, Set under them, the line never broken", () => {
  const css = read("components/practice/practice.module.css");
  const edit = css.slice(css.indexOf(".heldExitsEdit {"));
  assert.match(edit, /grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
  assert.match(css, /\.heldExitsEdit \.ghost \{\s*grid-column: 1 \/ -1;/);
  assert.match(css, /\.heldExitsLine \{\s*white-space: nowrap;/);
  const exits = read("components/practice/PracticeExits.tsx");
  assert.match(exits, /onBlur=\{\(\) => setTp\(onGrid\(tp, szDecimals\)\)\}/, "the price as Hyperliquid takes it, shown in the field");
  assert.match(exits, /offGrid\(tp, szDecimals\) \|\| offGrid\(sl, szDecimals\)/, "a price that would move is shown moved before it is set");
});

test("en names the mode once — Demo — in the header's switch, the menu, the gear, the account and what it says", () => {
  assert.equal(en.demo.demo, "Demo");
  assert.equal(en.practice.pill.word, en.demo.demo);
  assert.equal(en.chrome.nav.practice, en.demo.demo, "More's row");
  assert.equal(en.phone.first.steps.practice, en.demo.demo, "the phone's first steps");
  assert.equal(en.chrome.set.practiceFirst, "Start in Demo");
  assert.match(en.practice.pill.elsewhereLine, /^Demo is open in another tab/);
  assert.equal(en.practice.pill.here, "Demo here");
  assert.equal(en.practice.account.label, "Demo account");
  // No «Practice» left as the mode's name in the words of the terminal and its cards.
  const words = (o) => (typeof o === "string" ? [o] : Object.values(o).flatMap(words));
  for (const part of ["practice", "demo", "chrome", "phone", "predictions", "bots", "grid", "algos", "botsNext", "scalp", "trade", "receipt", "pilot", "results", "share", "agents", "arena", "docs"])
    for (const line of words(en[part])) assert.doesNotMatch(line.replace(/\{practice\b[^}]*\}?|\bpractice \{/g, ""), /\bPractice\b/, `en.${part}: «${line.slice(0, 80)}»`);
  // The other eleven already say it in one word, the switch's own.
  for (const [locale, words] of Object.entries(DICTIONARIES)) assert.ok(words.demo.demo && words.practice.pill.word, locale);
});

test("every way into Demo from a market it does not trade lands on Bitcoin, and says so in one line", async () => {
  const { PRACTICE_MARKET, practiceOpens } = await import("../lib/practice/rules.ts");
  assert.equal(PRACTICE_MARKET, "BTC");
  assert.equal(practiceOpens(PRACTICE_MARKET), true, "Demo's own market is one it trades");
  assert.equal(practiceOpens("xyz:NVDA"), false);
  const frame = read("components/practice/PracticeFrame.tsx");
  const enter = frame.slice(frame.indexOf("export function enterPractice"), frame.indexOf("/** Practice off"));
  // The market moves before the engine loads, so the ticket never draws «opens soon» on the way in.
  assert.ok(enter.indexOf("select(PRACTICE_MARKET)") > -1 && enter.indexOf("select(PRACTICE_MARKET)") < enter.indexOf("engine()"));
  assert.match(enter, /const moved = !practiceOpens\(from\);/);
  assert.match(enter, /if \(moved && usePractice\.getState\(\)\.on\) m\.tell\('movedTo', \{ from: from\.slice\(from\.indexOf\(':'\) \+ 1\), coin: PRACTICE_MARKET \}\);/);
  // The line names both markets in every language.
  for (const [locale, words] of Object.entries(DICTIONARIES)) {
    const line = words.practice.said.movedTo;
    assert.ok(line.includes("{coin}") && line.includes("{from}"), `${locale}: «${line}»`);
    assert.doesNotMatch(line, /\bPractice\b/, `${locale}: the mode is Demo`);
  }
});
