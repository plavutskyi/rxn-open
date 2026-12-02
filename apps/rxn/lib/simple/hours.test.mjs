import { test } from "node:test";
import assert from "node:assert/strict";

import { EARNINGS } from "../calendar/earnings.ts";
import { nyMoment } from "../calendar/sessions.ts";
import { hoursOf } from "./hours.ts";

/**
 * The simple ticket's third line stands only on fresh hours: a US-listed stock or index, a read of the
 * calendar younger than its limit, a day New York's calendars cover. Anything else — no line.
 */

const READ = { ...EARNINGS, fetchedAt: "2026-11-02T00:00:00.000Z", us: ["NVDA", "SPX"] };

test("a Tuesday afternoon in New York: NVDA's exchange is open until 4 p.m.", () => {
  const now = nyMoment("2026-11-03", "14:00");
  assert.deepEqual(hoursOf("xyz:NVDA", "stocks", now, READ), { open: true, until: nyMoment("2026-11-03", "16:00") });
});

test("a Saturday: shut for the weekend until Monday's open", () => {
  const now = nyMoment("2026-11-07", "12:00");
  assert.deepEqual(hoursOf("xyz:NVDA", "stocks", now, READ), { open: false, until: nyMoment("2026-11-09", "09:30"), why: "weekend", holiday: null });
});

test("a night: shut until the morning's open", () => {
  const now = nyMoment("2026-11-04", "20:00");
  assert.deepEqual(hoursOf("xyz:SPX", "indices", now, READ), { open: false, until: nyMoment("2026-11-05", "09:30"), why: "night", holiday: null });
});

test("no fresh hours, no line: an old read, a symbol not listed in the US, a class without an exchange, past the calendars", () => {
  const now = nyMoment("2026-11-03", "14:00");
  assert.equal(hoursOf("xyz:NVDA", "stocks", now, { ...READ, fetchedAt: "2026-09-01T00:00:00.000Z" }), null, "a read past its 30 days");
  assert.equal(hoursOf("xyz:NVDA", "stocks", now, { ...READ, fetchedAt: "not a date" }), null);
  assert.equal(hoursOf("xyz:TSM", "stocks", now, READ), null, "not on the US list");
  for (const cls of ["crypto", "commodities", "preipo", "fx", "rates", null]) assert.equal(hoursOf("xyz:NVDA", cls, now, READ), null, String(cls));
  const far = Date.parse("2040-03-06T15:00:00Z");
  assert.equal(hoursOf("xyz:NVDA", "stocks", far, { ...READ, fetchedAt: "2040-03-01T00:00:00.000Z" }), null, "past the calendars");
});
