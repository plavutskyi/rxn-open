/**
 * The calendar: New York's clock with its change, NYSE's holidays and early closes, the events of a market and
 * the advice through them — and nothing for what is not known.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { nyMoment, nyParts, usClosures, usDay, usSession } from './sessions.ts';
import { CALENDAR, adviceFor, earningsFresh, eventsFor, hasCalendar, warningsOf } from './events.ts';
import { MACRO, SOURCES, US_HOLIDAYS } from './schedule.ts';
import { EARNINGS } from './earnings.ts';

const utc = (iso) => Date.parse(iso);

test('New York’s clock: daylight time until 1 November 2026, standard time after', () => {
  assert.equal(nyMoment('2026-10-30', '09:30'), utc('2026-10-30T13:30:00Z'));
  assert.equal(nyMoment('2026-11-10', '08:30'), utc('2026-11-10T13:30:00Z'));
  assert.equal(nyMoment('2027-03-15', '09:30'), utc('2027-03-15T13:30:00Z'), 'daylight time again from 14 March 2027');
  assert.deepEqual(nyParts(utc('2026-11-06T22:00:00Z')), { date: '2026-11-06', minutes: 17 * 60, weekday: 5 });
});

test('the session: open, overnight, the weekend, a holiday, an early close — and nothing past the calendars', () => {
  const open = usSession(utc('2026-11-10T15:00:00Z'));
  assert.deepEqual(open, { open: true, closesAt: utc('2026-11-10T21:00:00Z'), early: null });
  const night = usSession(utc('2026-11-10T23:00:00Z'));
  assert.deepEqual(night, { open: false, opensAt: utc('2026-11-11T14:30:00Z'), why: 'night', holiday: null });
  const weekend = usSession(utc('2026-11-06T22:00:00Z'));
  assert.deepEqual(weekend, { open: false, opensAt: utc('2026-11-09T14:30:00Z'), why: 'weekend', holiday: null });
  /* Wednesday's close, then Thanksgiving: the market opens on Friday — and closes at 1 p.m. */
  const thanksgiving = usSession(utc('2026-11-25T22:00:00Z'));
  assert.deepEqual(thanksgiving, { open: false, opensAt: utc('2026-11-27T14:30:00Z'), why: 'holiday', holiday: 'Thanksgiving Day' });
  assert.deepEqual(usDay('2026-11-27'), { opensAt: utc('2026-11-27T14:30:00Z'), closesAt: utc('2026-11-27T18:00:00Z'), early: 'Day after Thanksgiving' });
  assert.equal(usSession(utc('2029-01-10T15:00:00Z')), null);
});

test('closures over a week: four nights, a weekend, from a close to the next open', () => {
  const list = usClosures(utc('2026-11-09T15:00:00Z'), utc('2026-11-16T15:00:00Z'));
  assert.deepEqual(
    list.map((c) => c.why),
    ['night', 'night', 'night', 'night', 'weekend'],
  );
  assert.equal(list[0].from, utc('2026-11-09T21:00:00Z'));
  assert.equal(list[4].until, utc('2026-11-16T14:30:00Z'));
});

const READ = {
  fetchedAt: '2026-11-01T00:00:00.000Z',
  us: ['NVDA', 'SPY'],
  earnings: { NVDA: { date: '2026-11-17', time: 'post' } },
};

test('a US stock: its earnings after the close, the macro, its exchange’s closures — soonest first', () => {
  const now = utc('2026-11-16T15:00:00Z');
  const events = eventsFor({ coin: 'xyz:NVDA', cls: 'stocks', now, days: 3 }, READ);
  const earnings = events.find((e) => e.kind === 'earnings');
  assert.deepEqual(earnings, { kind: 'earnings', at: utc('2026-11-17T21:00:00Z'), until: null, title: 'NVDA earnings', when: 'post', source: 'nasdaq' });
  assert.ok(events.some((e) => e.kind === 'closed' && e.why === undefined && e.title === 'US market closed · overnight'));
  assert.deepEqual(
    events.map((e) => e.at),
    [...events.map((e) => e.at)].sort((a, b) => a - b),
  );
});

test('the macro for every class but crypto; a stock not listed in the US gets no hours; a stale read no earnings', () => {
  const now = utc('2026-11-09T12:00:00Z');
  const cpi = eventsFor({ coin: 'xyz:GOLD', cls: 'commodities', now, days: 2 }, READ);
  assert.deepEqual(cpi.map((e) => [e.kind, e.at]), [['cpi', utc('2026-11-10T13:30:00Z')]]);
  assert.deepEqual(eventsFor({ coin: 'BTC', cls: 'crypto', now }, READ), []);
  assert.deepEqual(eventsFor({ coin: 'xyz:FOO', cls: null, now }, READ), []);
  assert.ok(!hasCalendar('crypto') && !hasCalendar(null) && hasCalendar('fx'));
  const korean = eventsFor({ coin: 'xyz:SMSN', cls: 'stocks', now, days: 2 }, READ);
  assert.ok(korean.every((e) => e.kind !== 'closed' && e.kind !== 'earnings'));
  const late = utc('2026-12-15T15:00:00Z');
  assert.equal(earningsFresh(late, READ), false);
  assert.equal(eventsFor({ coin: 'xyz:NVDA', cls: 'stocks', now: utc('2026-11-16T15:00:00Z'), days: 3 }, { ...READ, fetchedAt: '2026-10-01T00:00:00.000Z' }).some((e) => e.kind === 'earnings'), false);
});

test('warnings: within the lead before a release, a closure under way or near; the earnings stay until the next open', () => {
  const events = eventsFor({ coin: 'xyz:NVDA', cls: 'stocks', now: utc('2026-11-16T15:00:00Z'), days: 3 }, READ);
  const at = (iso) => warningsOf(events, utc(iso)).map((e) => e.kind);
  assert.ok(at('2026-11-16T15:00:00Z').every((k) => k !== 'earnings'), 'more than a day ahead: no warning');
  assert.ok(at('2026-11-17T15:00:00Z').includes('earnings'));
  assert.ok(at('2026-11-17T23:00:00Z').includes('earnings'), 'after the report, until the next open');
  assert.ok(at('2026-11-17T23:00:00Z').includes('closed'));
  assert.ok(at('2026-11-17T19:30:00Z').includes('closed'), 'the close an hour and a half away');
});

test('a report without a time keeps its warning the whole day and until the open after it', () => {
  const read = { ...READ, earnings: { NVDA: { date: '2026-11-10', time: null } } };
  const events = eventsFor({ coin: 'xyz:NVDA', cls: 'stocks', now: utc('2026-11-10T11:30:00Z'), days: 3 }, read);
  const at = (iso) => warningsOf(eventsFor({ coin: 'xyz:NVDA', cls: 'stocks', now: utc(iso), days: 3 }, read), utc(iso)).some((e) => e.kind === 'earnings');
  assert.equal(events.find((e) => e.kind === 'earnings')?.when, 'day');
  assert.equal(at('2026-11-10T11:30:00Z'), true, 'the morning of the day');
  assert.equal(at('2026-11-11T14:00:00Z'), true, 'the next morning, before the open');
  assert.equal(at('2026-11-11T15:30:00Z'), false, 'after the open the day after');
});

test('a report on Friday after the close keeps its warning over the weekend — until the first hour after Monday’s open', () => {
  const read = { ...READ, earnings: { NVDA: { date: '2026-11-13', time: 'post' } } };
  const warned = (iso) => warningsOf(eventsFor({ coin: 'xyz:NVDA', cls: 'stocks', now: utc(iso), days: 5 }, read), utc(iso)).some((e) => e.kind === 'earnings');
  assert.equal(warned('2026-11-14T15:00:00Z'), true, 'Saturday');
  assert.equal(warned('2026-11-16T15:00:00Z'), true, 'Monday, half an hour after the open');
  assert.equal(warned('2026-11-16T15:31:00Z'), false, 'an hour after Monday’s open');
});

test('a release stays on the calendar and warns through its first hour — the move is then', () => {
  const at = utc('2026-11-10T13:30:00Z');
  const cpi = (now) => eventsFor({ coin: 'xyz:GOLD', cls: 'commodities', now, days: 1 }, READ).find((e) => e.kind === 'cpi');
  assert.ok(cpi(at), 'at the release itself');
  assert.ok(warningsOf([cpi(at + 30 * 60_000)], at + 30 * 60_000).length === 1, 'half an hour after');
  assert.equal(cpi(at + 61 * 60_000), undefined, 'gone after its hour');
});

test('advice: RXN’s cap through each kind of event, and whether the leverage is over it', () => {
  const earnings = { kind: 'earnings', at: 0, until: null, title: '', when: 'post', source: 'nasdaq' };
  assert.deepEqual(adviceFor(earnings, 10, 0.094), { cap: CALENDAR.leverage.earnings, over: true, liquidationMove: 0.094 });
  assert.equal(adviceFor({ ...earnings, kind: 'cpi' }, 5).over, false);
  assert.equal(adviceFor({ ...earnings, kind: 'closed' }, null).over, false);
});

test('every date has its source; the schedules are in order and in the future of the read; the generated read is well formed', () => {
  for (const m of MACRO) assert.ok(SOURCES[m.source], m.title);
  assert.deepEqual(MACRO.map((m) => m.date), [...MACRO.map((m) => m.date)].sort());
  assert.deepEqual(US_HOLIDAYS.map(([d]) => d), [...US_HOLIDAYS.map(([d]) => d)].sort());
  assert.ok(Number.isFinite(Date.parse(EARNINGS.fetchedAt)));
  for (const [symbol, e] of Object.entries(EARNINGS.earnings)) {
    assert.match(e.date, /^\d{4}-\d{2}-\d{2}$/, symbol);
    assert.ok(e.time === 'pre' || e.time === 'post' || e.time === null, symbol);
    assert.ok(EARNINGS.us.includes(symbol), `${symbol} is a US listing`);
  }
});
