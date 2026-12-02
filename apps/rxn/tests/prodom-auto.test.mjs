import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * The order book's automatic exits are the engine's and the marks' — the window only wires them: the
 * breakeven takes back the stop-losses the engine names (`breakevenAgainst`: never a take-profit) and leaves a stop
 * already at it or better; the watch marks it done only once a hand placed it, once a position in this browser
 * (`lib/prodom/auto-marks.ts`); the fresh entry's stop-loss and take-profit come from one book that trades, never from a
 * watch-only one; a question asked before the book turned watch-only sends nothing.
 */

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const book = readFileSync(join(ROOT, "components/prodom/ProDom.tsx"), "utf8");

test("the breakeven takes back only what the engine names — never a take-profit — and stands down when covered", () => {
  assert.match(book, /const against = breakevenAgainst\(\{ position: holdingRef\.current\.position, stops: holdingRef\.current\.stops, triggerPrice: res\.triggerPrice \}\);/);
  assert.match(book, /if \(ans\?\.ok && against\.replace\.length > 0\) void hand\.cancel\(target\(\), against\.replace\);/);
  assert.doesNotMatch(book, /s\.kind === 'sl' \|\| \(s\.reduceOnly && s\.side === res\.side\)/, "the old filter took a take-profit back too");
  assert.match(book, /if \(against\.covered\) \{/);
  assert.match(book, /return ans\?\.ok === true;/, "placed is the venue's (or the paper's) yes, not the call");
});

test("the auto-breakeven is once a position in this browser, marked when placed, given back when not", () => {
  assert.doesNotMatch(book, /autoBeFiredEntryRef/, "a mark in the window's memory alone came back with every reload and every coin");
  assert.match(book, /if \(!autoMarks\(\)\.claim\('be', mode, market\.coin, entry\)\) return;/);
  assert.match(book, /if \(!ok\) autoMarks\(\)\.release\('be', mode, market\.coin, entry\);/);
  assert.match(book, /shouldAutoBreakeven\(pos, book\(\), settingsRef\.current\.autoBePct, roundTrip\(\)\)/, "the watch waits for the round trip of fees");
  assert.match(book, /if \(a !== 0 && b === 0\) autoMarks\(\)\.clear\(demo \? 'paper' : 'live', market\.coin\);/, "a closed position clears its own market's marks alone");
});

test("watch-only sets no automatic exits and answers no question asked before it", () => {
  const fresh = book.slice(book.indexOf("/* Auto-SL / Auto-TP on fresh perpetual entry"), book.indexOf("const plans = autoBracketPlans("));
  assert.match(fresh, /!s\.watchOnly &&/);
  assert.match(fresh, /autoMarks\(\)\.claim\('bracket', demo \? 'paper' : 'live', market\.coin, entryNow\)/, "two books of one market place one set");
  const go = book.slice(book.indexOf("  const go = (now: Pending) => {"), book.indexOf("  const go = (now: Pending) => {") + 600);
  assert.match(go, /if \(settingsRef\.current\.watchOnly\) return say\(t\('watch\.blocked'\), 'info'\);/);
});
