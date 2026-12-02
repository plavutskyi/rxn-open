import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { levelOf, LEVELS, UNLOCKS } from "../engine/missions.ts";
import { barOf, dropIntent, faceOf, INTENT_KEY, INTENT_LASTS_MS, keepIntent, readIntent, shutWithoutWallet } from "../components/missions/sign-state.ts";

/**
 * The missions' sign-in: the signature is always a press — a connected wallet turns the one button into
 * «Continue — sign in»; what the press before the sign-in asked for outlives a page the phone dropped; the wallet window
 * closed with no wallet ends the sign-in; the level bar is the engine's share.
 */

const ROOT = new URL("..", import.meta.url);
const read = (path) => readFileSync(fileURLToPath(new URL(path, ROOT)), "utf8");

/** A tab's session storage, as the browser's: strings in, strings out. */
function memory() {
  const kept = new Map();
  return {
    kept,
    getItem: (k) => (kept.has(k) ? kept.get(k) : null),
    setItem: (k, v) => void kept.set(k, String(v)),
    removeItem: (k) => void kept.delete(k),
  };
}

const T0 = Date.UTC(2026, 10, 19, 12);
const FRIEND = "0x1111111111111111111111111111111111111111";

test("a connected wallet without a sign-in — the button says «Continue — sign in»; signing — «Check your wallet…»", () => {
  assert.equal(faceOf({ signing: false, connected: false }), "sign");
  assert.equal(faceOf({ signing: false, connected: true }), "continue");
  assert.equal(faceOf({ signing: true, connected: true }), "checking");
});

test("the intent outlives the page — a reload in the same tab reads what the press asked for", () => {
  const tab = memory();
  keepIntent(tab, { id: "lesson-stops", extra: { answers: [0, 2, 1] } }, T0);
  // The phone dropped the page while the person was in the wallet app; the page is drawn again 3 minutes on.
  assert.deepEqual(readIntent(tab, T0 + 3 * 60_000), { at: T0, then: { id: "lesson-stops", extra: { answers: [0, 2, 1] } } });
  keepIntent(tab, { id: `invite:${FRIEND}`, extra: { friend: FRIEND } }, T0);
  assert.deepEqual(readIntent(tab, T0 + 1)?.then, { id: `invite:${FRIEND}`, extra: { friend: FRIEND } });
  keepIntent(tab, null, T0);
  assert.deepEqual(readIntent(tab, T0 + 1), { at: T0, then: null });
});

test("the intent keeps no key, signature or login — only a mission's id, a lesson's picks and a public address", () => {
  const tab = memory();
  keepIntent(tab, { id: "telegram", extra: { login: { id: 1, hash: "ab".repeat(32) }, signature: "0x" + "cd".repeat(65), key: "secret", answers: [1, 1, 1] } }, T0);
  const raw = tab.kept.get(INTENT_KEY);
  assert.ok(raw);
  assert.doesNotMatch(raw, /hash|signature|secret|login|key/i);
  assert.deepEqual(JSON.parse(raw), { at: T0, then: { id: "telegram", extra: { answers: [1, 1, 1] } } });
});

test("an old, broken or future intent is dropped, and a storage that throws is no intent", () => {
  const tab = memory();
  keepIntent(tab, { id: "first-stop" }, T0);
  assert.equal(readIntent(tab, T0 + INTENT_LASTS_MS + 1), null);
  assert.equal(tab.kept.has(INTENT_KEY), false);
  tab.setItem(INTENT_KEY, "{not json");
  assert.equal(readIntent(tab, T0), null);
  assert.equal(tab.kept.has(INTENT_KEY), false);
  keepIntent(tab, { id: "first-stop" }, T0 + 60_000);
  assert.equal(readIntent(tab, T0), null);
  const blocked = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); }, removeItem: () => { throw new Error("blocked"); } };
  assert.doesNotThrow(() => keepIntent(blocked, { id: "first-stop" }, T0));
  assert.equal(readIntent(blocked, T0), null);
  assert.equal(readIntent(null, T0), null);
});

test("the page never signs by itself — sign() is reached from a press, not from an effect", () => {
  const board = read("components/missions/Board.tsx");
  // Every effect's body: none of them calls sign(…).
  const effects = [...board.matchAll(/useEffect\(\(\) => \{([\s\S]*?)\n  \}, \[/g)].map((m) => m[1]);
  assert.ok(effects.length >= 2);
  for (const body of effects) assert.doesNotMatch(body, /\bsign\(/);
  // sign(…) is called in one place: startSign, which only presses reach.
  assert.equal([...board.matchAll(/void sign\(/g)].length, 1);
  assert.match(board, /if \(who\) return void sign\(who\);/);
  // The sign-in's words are not this page's to change.
  assert.match(read("lib/missions/sign.ts"), /export/);
});

test("«Continue — sign in» is said in all 12 languages", async () => {
  const langs = ["en", "es", "fr", "id", "ja", "ko", "pt", "ru", "tr", "uk", "vi", "zh"];
  for (const l of langs) {
    const words = (await import(`../i18n/messages/${l}/missions.ts`)).default;
    assert.equal(typeof words.continueSign, "string", l);
    assert.ok(words.continueSign.length > 2, l);
    assert.equal(typeof words.unlockSoon, "string", l);
    if (l !== "en") assert.notEqual(words.continueSign, "Continue — sign in", l);
  }
});

test("the wallet window closed with no wallet ends the sign-in; closed by a connection, it does not", () => {
  assert.equal(shutWithoutWallet(true, false, false), true);
  assert.equal(shutWithoutWallet(true, false, true), false);
  assert.equal(shutWithoutWallet(false, false, false), false);
  assert.equal(shutWithoutWallet(false, true, false), false);
  assert.equal(shutWithoutWallet(true, true, false), false);
  // The page drops the kept intent then: a later Connect from the bar finds nothing waiting.
  const tab = memory();
  keepIntent(tab, { id: "first-stop" }, T0);
  if (shutWithoutWallet(true, false, false)) dropIntent(tab);
  assert.equal(readIntent(tab, T0 + 1), null);
  const board = read("components/missions/Board.tsx");
  assert.match(board, /useWindowShut\(endIntent\)/);
  assert.match(board, /const endIntent = \(\) => \{\s*dropIntent\(sessionStore\(\)\);\s*pending\.current = null;\s*setWantSign\(false\);/);
});

test("the window opened for the missions' sign-in offers no Demo", () => {
  assert.match(read("components/missions/terminal.ts"), /useConnectWindow\.getState\(\)\.show\('sign-in'\)/);
  assert.match(read("components/trading/ConnectWindow.tsx"), /demo=\{!signIn\}/);
  const parts = read("components/trading/parts.tsx");
  assert.match(parts, /<DemoOffered\.Provider value=\{demo\}>/);
  assert.match(parts, /const offered = useContext\(DemoOffered\);[\s\S]*?if \(!offered\) return null;/);
});

test("the bar is the engine's share — 250 XP, just at level 3, is an empty bar, not 56 %", () => {
  const at = (xp) => barOf(levelOf(xp), LEVELS);
  const l3 = LEVELS.find((l) => l.from === 250);
  assert.ok(l3, "a level starts at 250 XP");
  assert.equal(at(250).share, 0);
  assert.equal(at(250).n, l3.n);
  for (const xp of [0, 40, 99, 100, 180, 250, 300, 449, 10_000]) assert.equal(at(xp).share, Math.round(levelOf(xp).share * 100), String(xp));
  assert.equal(at(10_000_000).share, 100);
  assert.equal(at(10_000_000).next, null);
  // A guest: the first level, an empty bar, the next level's threshold.
  assert.deepEqual(barOf(null, LEVELS), { n: LEVELS[0].n, xp: 0, next: LEVELS[1], share: 0 });
});

test("an unlock that does not work yet carries «Soon»; all of them do today", () => {
  const board = read("components/missions/Board.tsx");
  assert.match(board, /\{!u\.on && <span className=\{m\.soonMark\}>\{words\.unlockSoon\}<\/span>\}/);
  assert.match(read("lib/missions/page.ts"), /on: u\.on/);
  assert.ok(UNLOCKS.every((u) => u.on === false));
});
