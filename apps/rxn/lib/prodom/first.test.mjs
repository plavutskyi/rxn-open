import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { FIRST_STORE, asksNow, firstSeen, markFirstSeen } from "./first.ts";
import { DEFAULT_SETTINGS } from "./settings.ts";

/**
 * A scalper presses and the order is out: nothing asks — but for a device's very first order, which asks once and says
 * so, and for a person who turned the asking on.
 */

const store = () => {
  const kept = new Map();
  return { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), kept };
};

test("a press sends at once; only the device's first order asks, once", () => {
  assert.equal(DEFAULT_SETTINGS.askFirst, false, "the switch is off unless the person turns it on");
  const s = store();
  assert.equal(firstSeen(s), false);
  assert.equal(asksNow(DEFAULT_SETTINGS.askFirst, firstSeen(s)), "first", "the first order is asked about, with its notice");
  markFirstSeen(s);
  assert.equal(s.kept.get(FIRST_STORE), "1");
  assert.equal(firstSeen(s), true);
  assert.equal(asksNow(false, firstSeen(s)), null, "from then on: the order goes on the press");
  /* The person's own switch asks every time, first order or not. */
  assert.equal(asksNow(true, false), "always");
  assert.equal(asksNow(true, true), "always");
});

test("where nothing can be kept the notice never comes on every press", () => {
  assert.equal(firstSeen(null), true);
  const closed = { getItem: () => { throw new Error("closed"); }, setItem: () => { throw new Error("closed"); } };
  assert.equal(firstSeen(closed), true);
  assert.doesNotThrow(() => markFirstSeen(closed));
  assert.doesNotThrow(() => markFirstSeen(null));
});

test("the book and the chart ask by the same rule, and the first notice offers to keep asking", () => {
  const book = readFileSync(new URL("../../components/prodom/ProDom.tsx", import.meta.url), "utf8");
  assert.equal(book.split("asksNow(settingsRef.current.askFirst, firstSeen())").length - 1, 2, "a placed order, and Close or Reverse");
  assert.match(book, /if \(now\.first\) markFirstSeen\(\);/);
  assert.match(book, /set\(\{ askFirst: true \}\);\n\s+go\(pending\);/, "«Ask every time» turns the switch on and sends this order");
  assert.match(book, /\{pending\.first \? <p className=\{d\.askNote\}>\{t\('confirm\.first'\)\}<\/p> : null\}/);
  const chart = readFileSync(new URL("../../components/workspace/windows/ChartTrade.tsx", import.meta.url), "utf8");
  assert.equal(chart.split("asksNow(books.askFirst, firstSeen())").length - 1, 2);
  assert.doesNotMatch(book + chart, /\.confirm\) return setPending/, "the old switch, on by default, is read nowhere");
});

test("the keys held with a press: V sets a stop at the row, Alt sends the whole position — and the cursor says so", () => {
  const book = readFileSync(new URL("../../components/prodom/ProDom.tsx", import.meta.url), "utf8");
  assert.match(book, /const stopMode = button === 'middle' \|\| mods\.current\.stop;/, "V held: a stop whatever the button");
  assert.match(book, /mods\.current\.alt && holding\.position && holding\.position\.size !== 0 \? \{ value: Math\.abs\(holding\.position\.size\), unit: 'coin' \} : quick\)/, "Alt held: the position's own size, only while one stands");
  assert.match(book, /if \(event\.code === 'KeyV' && !event\.ctrlKey && !event\.metaKey && !event\.altKey && !keyAction\(settings\.keys, \{ code: 'KeyV', ctrl: false, alt: false, meta: false, repeat: false \}\)\) \{\n\s+event\.preventDefault\(\);/, "V is the book's while it owns the keys — never a paste, never the desk's ticker; V bound to an action of the person's own is that action");
  assert.match(book, /window\.addEventListener\('blur', onBlur\);/, "a window left with a key held lets it go");
  assert.match(book, /STOP\$\{whole\}/, "the hint names the stop, and the coins with Alt");
});

test("Demo fills at the market at once: the desk's paper hand does not wait for the market's next bar", () => {
  const paper = readFileSync(new URL("./paper.ts", import.meta.url), "utf8");
  assert.equal(paper.split("fillWaiting(").length - 1, 3, "an order at the market, Close and Reverse");
  const engine = readFileSync(new URL("../practice/engine.ts", import.meta.url), "utf8");
  assert.match(engine, /export function fillWaiting\(coin: string, again = true\): void \{\n  const book = entries\.get\(coin\)\?\.book;\n  if \(!book\?\.pending\) return;/, "nothing while nothing waits");
});
