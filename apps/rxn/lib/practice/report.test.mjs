import assert from 'node:assert/strict';
import test from 'node:test';

import { EARNINGS_GUARD, reportProblem } from '../../engine/bots/earnings-guard.ts';
import { CALENDAR } from '../calendar/events.ts';
import { reportOf } from './report.ts';

const READ = { fetchedAt: '2026-10-31T23:28:58.356Z', us: ['NVDA', 'TSLA'], earnings: { NVDA: { date: '2026-11-17', time: 'post' } } };

test("Earnings Guard's date is the calendar's: its moment after the close, the risk from that close, its source and read", () => {
  const r = reportOf('xyz:NVDA', Date.UTC(2026, 10, 8), READ);
  assert.equal(r.symbol, 'NVDA');
  assert.equal(r.at, Date.UTC(2026, 10, 17, 21), 'after the close: 16:00 in New York');
  assert.equal(r.start, r.at);
  assert.equal(r.moments[0], Date.UTC(2026, 10, 18, 14, 30), 'the open after it');
  assert.equal(r.source, 'nasdaq');
  assert.equal(reportProblem(r, Date.UTC(2026, 10, 8)), null);
});

test('no date in the calendar — none; Hyperliquid’s own perps — none; a read gone stale — the date, called stale', () => {
  assert.equal(reportOf('xyz:TSLA', Date.UTC(2026, 10, 8), READ), null);
  assert.equal(reportOf('NVDA', Date.UTC(2026, 10, 8), READ), null);
  const stale = reportOf('xyz:NVDA', Date.UTC(2026, 11, 5), { ...READ, earnings: { NVDA: { date: '2026-12-20', time: 'pre' } } });
  assert.ok(stale);
  assert.equal(reportProblem(stale, Date.UTC(2026, 11, 5)), 'STALE');
});

test('the guard keeps the calendar’s own rules: dates fresh for as long, at most its leverage through a report', () => {
  assert.equal(EARNINGS_GUARD.freshDays, CALENDAR.earningsFreshDays);
  assert.equal(EARNINGS_GUARD.capMax, CALENDAR.leverage.earnings);
});
