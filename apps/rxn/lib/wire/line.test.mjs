/**
 * The line beside the chart leads only with what is fresh: a day-old article was the terminal's first line —
 * «How to trade from the keyboard…, 30 hours ago» — while nothing on the market was new. Now the line says a fact that
 * happened within `LINE_FRESH_MS` or is due within the wire's window, else a calm «nothing new»; the feed keeps the rest.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import { freshForLine, lineItemOf, lineStateOf, LINE_FRESH_MS, nextOf } from "./line.ts";

const HOUR = 3_600_000;
const NOW = Date.UTC(2026, 10, 18, 12);
const item = (id, at, kind = "news") => ({ id, kind, coin: "BTC", at, timed: "event", ahead: at > NOW, title: id, say: { key: "news", title: id }, source: { name: "x", url: null } });
const answer = (items) => ({ coin: "BTC", at: NOW, items, line: null, unread: [], asked: [] });

test("a fact older than the line's freshness never leads it: the line says nothing new, the feed keeps the fact", () => {
  assert.equal(LINE_FRESH_MS, 6 * HOUR);
  const stale = answer([item("keyboard", NOW - 30 * HOUR)]);
  assert.equal(lineItemOf(stale, NOW), null);
  assert.deepEqual(lineStateOf({ at: NOW, status: "ready", answer: stale }, NOW), { kind: "nothing", partly: false });
});

test("what happened within six hours, or is due within the wire's window, leads the line — the newest, the soonest first", () => {
  assert.equal(lineItemOf(answer([item("old", NOW - 30 * HOUR), item("fresh", NOW - 2 * HOUR)]), NOW).id, "fresh");
  assert.equal(lineItemOf(answer([item("fresh", NOW - 2 * HOUR), item("soon", NOW + 3 * HOUR, "earnings")]), NOW).id, "soon");
  assert.equal(lineItemOf(answer([item("far", NOW + 4 * 24 * HOUR, "earnings")]), NOW), null, "a report four days off is no line yet");
  assert.equal(freshForLine(item("edge", NOW - 6 * HOUR), NOW), true);
  assert.equal(freshForLine(item("past", NOW - 6 * HOUR - 1), NOW), false);
});

test("nothing fresh: the line calmly offers the soonest fact still ahead in the feed's window, else none — the feed's door", () => {
  const far = item("far", NOW + 4 * 24 * HOUR, "earnings");
  const later = item("later", NOW + 6 * 24 * HOUR, "earnings");
  const old = item("old", NOW - 30 * HOUR);
  assert.equal(nextOf(answer([old, later, far]), NOW).id, "far", "the soonest ahead, not the newest past");
  assert.equal(lineItemOf(answer([old, far]), NOW), null, "it is no fact for the line itself");
  assert.equal(nextOf(answer([old]), NOW), null, "only the past: the door, with its count");
  assert.equal(nextOf(answer([item("beyond", NOW + 8 * 24 * HOUR, "earnings")]), NOW), null, "past the feed's own window: not offered");
  assert.equal(nextOf(null, NOW), null);
});

test("the line's slot never folds and never stands empty: the chart keeps its height, the feed stays a tap away", async () => {
  const { readFileSync } = await import("node:fs");
  const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
  const css = read("../../components/wire/wire.module.css");
  const line = read("../../components/wire/WireLine.tsx");
  const door = read("../../components/wire/door.tsx");
  assert.doesNotMatch(css, /data-wire-slot\]\)?:has/, "no rule reaches back to fold the slot");
  assert.doesNotMatch(css, /height:\s*0\s*!important/);
  assert.doesNotMatch(css, /\.line\[data-state='(nothing|unread)'\]\s*\{[^}]*visibility:\s*hidden/);
  /* The button — the one way into the feed — is drawn in every state: a fact, the soonest ahead, or the door. */
  assert.doesNotMatch(line, /\{state && \(/);
  assert.match(line, /const view = fact \? 'fact' : next \? 'next' : 'door';/);
  assert.match(line, /const sentence = item \? sayOf\(item, t, f, now\) : t\('feed\.title'\);/);
  /* The room is the page's, the same in every state. */
  assert.match(door, /desk: \{ position: 'relative', flex: 'none', height: 28,/);
  assert.match(door, /phone: \{ position: 'relative', flex: 'none', height: 44,/);
});
