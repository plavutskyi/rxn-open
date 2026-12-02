import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

import { AGG_READ_EVERY_MS, AGG_RETRY_MOST_MS, ALERT_PAUSE_MS, ALERTS_MOST, aggReadDue, aggReadWait, alertChance, alertDropped, alertPaused, alertStep, alertTag, alertsWith, movePoints, newAlert, reachLevel, sanitizeAlerts } from "./alerts.ts";

const base = { id: "a1b2c3d4e5", event: "o123", title: "BTC above $100,000 at Nov 20, 08:00 UTC", outcome: null, yes: "#1230", no: "#1231", closesAt: 2_000_000, now: 1_000 };

test("a move and a level as a person types them — 1 to 50 points, 1 to 99 %", () => {
  assert.equal(movePoints(5), 0.05);
  assert.equal(movePoints(2.5), 0.025);
  assert.equal(movePoints(0.5), null);
  assert.equal(movePoints(51), null);
  assert.equal(movePoints(Number.NaN), null);
  assert.equal(reachLevel(70), 0.7);
  assert.equal(reachLevel(12.5), 0.125);
  assert.equal(reachLevel(0), null);
  assert.equal(reachLevel(100), null);
});

test("the chance an alert reads is the tab's own — the outcome's one book, its middle within 10 points; a thin book says nothing", () => {
  const alert = { yes: "#1230", no: "#1231" };
  assert.equal(alertChance({ "#1230": { bid: 0.6, ask: 0.62 } }, alert), 0.61);
  /* No's ask at 0.37 makes Yes bid at 0.63 — better than Yes's own 0.6. */
  assert.ok(Math.abs(alertChance({ "#1230": { bid: 0.6, ask: 0.65 }, "#1231": { bid: 0.3, ask: 0.37 } }, alert) - 0.64) < 1e-9);
  assert.equal(alertChance({ "#1230": { bid: 0.3, ask: 0.6 } }, alert), null, "30 points wide: thin");
  assert.equal(alertChance({ "#1230": { bid: 0.3, ask: null } }, alert), null, "one side only");
  assert.equal(alertChance({}, alert), null, "not read");
});

test("a move is said each N points either way, counted from the last saying; a hair under N is not N", () => {
  const a = newAlert({ ...base, chance: 0.5, rule: { kind: "move", points: 0.05 } });
  assert.deepEqual(a.rule, { kind: "move", points: 0.05, from: 0.5 });
  assert.deepEqual(alertStep(a, 0.549, 2_000), { tell: null, next: a });
  const up = alertStep(a, 0.55, 2_000);
  assert.equal(up.tell, 0.55);
  assert.deepEqual(up.next.rule, { kind: "move", points: 0.05, from: 0.55 });
  assert.equal(up.next.said, 1);
  const later = 2_000 + ALERT_PAUSE_MS;
  assert.equal(alertStep(up.next, 0.52, later).tell, null);
  const down = alertStep(up.next, 0.49, later);
  assert.equal(down.tell, 0.49, "down is said as plainly as up");
  assert.equal(down.next.said, 2);
  assert.notEqual(alertTag(a), alertTag(up.next), "each saying its own notification");
});

test("a 1-point rule checked every 5 s on a busy book: said once, then quiet for the pause — never a dozen a minute; the move still stands after it is said", () => {
  const a = newAlert({ ...base, chance: 0.5, rule: { kind: "move", points: 0.01 } });
  assert.equal(a.last, null);
  /* A book swinging two points every look, for ten minutes of looks every 5 s. */
  let alert = a;
  const told = [];
  for (let at = 5_000; at <= 5_000 + 10 * 60_000; at += 5_000) {
    const chance = (at / 5_000) % 2 === 0 ? 0.52 : 0.5;
    const step = alertStep(alert, chance, at);
    if (step.tell !== null) told.push(at);
    alert = step.next;
  }
  assert.ok(told.length <= 3, `at most once each ${ALERT_PAUSE_MS / 60_000} minutes over ten minutes, not ${told.length}`);
  for (let i = 1; i < told.length; i++) assert.ok(told[i] - told[i - 1] >= ALERT_PAUSE_MS, "each saying a pause after the one before");
  const said = alertStep(a, 0.52, 10_000).next;
  assert.equal(said.last, 10_000);
  assert.ok(alertPaused(said, 10_000 + ALERT_PAUSE_MS - 1));
  assert.ok(!alertPaused(said, 10_000 + ALERT_PAUSE_MS));
  assert.equal(alertStep(said, 0.6, 20_000).tell, null, "in the pause, even a big move waits");
  assert.equal(alertStep(said, 0.6, 10_000 + ALERT_PAUSE_MS).tell, 0.6, "and is said once the pause is over, if it still stands");
  assert.ok(alertPaused(said, 10_000 - 60_000), "a clock set back a minute: still quiet");
  /* A level crossed is said once and gone: no pause needed, none kept. */
  const reach = newAlert({ ...base, chance: 0.5, rule: { kind: "reach", level: 0.6 } });
  assert.deepEqual(alertStep(reach, 0.61, 3_000), { tell: 0.61, next: null });
  /* Kept in this browser with its last saying; an alert kept before the pause existed reads as not said lately. */
  assert.deepEqual(sanitizeAlerts(JSON.parse(JSON.stringify([said]))), [said]);
  const { last: _gone, ...old } = said;
  assert.equal(sanitizeAlerts([old])[0].last, null);
  assert.equal(sanitizeAlerts([{ ...said, last: "soon" }])[0].last, null);
});

test("a level is above or below the chance when set, said once crossed, then gone; none at the chance itself", () => {
  const above = newAlert({ ...base, chance: 0.42, rule: { kind: "reach", level: 0.6 } });
  assert.deepEqual(above.rule, { kind: "reach", level: 0.6, op: "above" });
  assert.deepEqual(alertStep(above, 0.59, 2_000), { tell: null, next: above });
  assert.deepEqual(alertStep(above, 0.61, 2_000), { tell: 0.61, next: null });
  const below = newAlert({ ...base, chance: 0.42, rule: { kind: "reach", level: 0.3 } });
  assert.equal(below.rule.op, "below");
  assert.deepEqual(alertStep(below, 0.3, 2_000), { tell: 0.3, next: null });
  assert.equal(newAlert({ ...base, chance: 0.42, rule: { kind: "reach", level: 0.42 } }), null);
  assert.equal(newAlert({ ...base, chance: null, rule: { kind: "reach", level: 0.6 } }), null, "nothing to set it against");
  assert.equal(newAlert({ ...base, chance: 0.5, rule: { kind: "move", points: 0.6 } }), null);
});

test("no chance changes nothing; an event closed drops its alert unsaid", () => {
  const a = newAlert({ ...base, chance: 0.5, rule: { kind: "move", points: 0.05 } });
  assert.deepEqual(alertStep(a, null, 2_000), { tell: null, next: a });
  assert.deepEqual(alertStep(a, 0.9, base.closesAt), { tell: null, next: null });
  const open = newAlert({ ...base, closesAt: null, chance: 0.5, rule: { kind: "move", points: 0.05 } });
  assert.equal(alertStep(open, 0.9, 10 ** 13).tell, 0.9, "no close said: watched while it is set");
});

test("alerts from this browser's storage are checked; anything else is dropped, at most the device's limit", () => {
  const a = newAlert({ ...base, chance: 0.5, rule: { kind: "move", points: 0.05 } });
  const b = newAlert({ ...base, id: "zz99yy88xx", event: "agg:ev-btc", yes: "agg:pm-btc-yes", no: "agg:pm-btc-no", outcome: "↑ $110,000", chance: 0.2, rule: { kind: "reach", level: 0.3 } });
  assert.deepEqual(sanitizeAlerts([a, b]), [a, b]);
  assert.deepEqual(sanitizeAlerts(JSON.parse(JSON.stringify([a, a]))), [a], "an id once");
  assert.deepEqual(sanitizeAlerts("x"), []);
  for (const bad of [{ id: "A!" }, { yes: "javascript:x" }, { rule: { kind: "move", points: 0.9, from: 0.5 } }, { rule: { kind: "reach", level: 0.5, op: "sideways" } }, { at: "now" }, { title: "" }, { closesAt: "soon" }, { start: 2 }]) assert.deepEqual(sanitizeAlerts([{ ...a, ...bad }]), [], JSON.stringify(bad));
  const many = Array.from({ length: 30 }, (_, i) => ({ ...a, id: `id${String(i).padStart(4, "0")}` }));
  assert.equal(sanitizeAlerts(many).length, ALERTS_MOST);
});

test("past the device's limit the oldest alert goes — and is named before the new one is set; one of the same kind on an outcome is replaced", () => {
  const a = newAlert({ ...base, chance: 0.5, rule: { kind: "move", points: 0.05 } });
  const full = Array.from({ length: ALERTS_MOST }, (_, i) => ({ ...a, id: `id${String(i).padStart(4, "0")}`, yes: `#${100 + 2 * i}`, no: `#${101 + 2 * i}` }));
  const next = { ...a, id: "newone0001", yes: "#900", no: "#901" };
  assert.equal(alertDropped(full.slice(1), { yes: next.yes, kind: "move" }), null, "room for one more: nothing goes");
  assert.equal(alertDropped(full, { yes: next.yes, kind: "move" }), full[0], "the twenty-first names the oldest");
  const after = alertsWith(full, next);
  assert.equal(after.length, ALERTS_MOST);
  assert.equal(after[0], full[1]);
  assert.equal(after.at(-1), next);
  /* The same kind on an outcome already watched: it replaces that one, and nothing else goes. */
  assert.equal(alertDropped(full, { yes: full[5].yes, kind: "move" }), null);
  const replaced = alertsWith(full, { ...next, yes: full[5].yes });
  assert.equal(replaced.length, ALERTS_MOST);
  assert.ok(replaced.includes(full[0]));
  assert.ok(!replaced.includes(full[5]));
  assert.equal(alertDropped(full, { yes: full[5].yes, kind: "reach" }), full[0], "another kind on it: one more");
});

test("an AGG event behind an alert is read every minute; after a failure 10 s, then twice as long, at most 10 minutes", () => {
  assert.equal(aggReadWait(0), AGG_READ_EVERY_MS);
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map(aggReadWait), [10_000, 20_000, 40_000, 80_000, 160_000, 320_000, 600_000]);
  assert.equal(aggReadWait(50), AGG_RETRY_MOST_MS);
  assert.equal(aggReadWait(Number.NaN), AGG_READ_EVERY_MS);
  const src = readFileSync(new URL("./alerts-feed.ts", import.meta.url), "utf8");
  assert.doesNotMatch(src, /aggRead\.delete/, "a failed read no longer clears its mark — no read every 5 s");
  assert.match(src, /if \(!aggReadDue\(last, now\)\) continue;/);
});

test("an AGG event behind an alert is read in a tab out of sight too — the line says «while RXN is open», and an open tab out of sight is open", () => {
  assert.equal(aggReadDue(undefined, 1_000), true, "never read: now");
  assert.equal(aggReadDue({ at: 0, failures: 0 }, AGG_READ_EVERY_MS - 1), false);
  assert.equal(aggReadDue({ at: 0, failures: 0 }, AGG_READ_EVERY_MS), true, "a minute on");
  assert.equal(aggReadDue({ at: 0, failures: 2 }, 19_999), false);
  assert.equal(aggReadDue({ at: 0, failures: 2 }, 20_000), true, "after two failures, 20 s");
  assert.equal(aggReadDue({ at: 100_000, failures: 0 }, 50_000), true, "a clock set back: read again rather than wait for it");
  const src = readFileSync(new URL("./alerts-feed.ts", import.meta.url), "utf8");
  const sync = src.slice(src.indexOf("const sync = () => {"), src.indexOf("const check = () => {"));
  assert.doesNotMatch(sync, /visibilityState/, "no tab out of sight skips the reads its alerts need");
  const words = readFileSync(new URL("../../i18n/messages/en/predictEvent.ts", import.meta.url), "utf8");
  assert.match(words, /scope: 'Said only while RXN is open in this browser, each alert at most once in \{minutes\} min\.'/);
});
