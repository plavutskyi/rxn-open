/**
 * The playbook: which card a HIP-3 position gets and when — before a report, a release, the Friday close —
 * the moments its price can jump, XYZ's internal session at the weekend, what closed the position after, and the card's
 * memory on the device.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { closedSince, firedOf, internalSession, isHip3, mark, momentsOf, parseCandles, PLAYBOOK, playbookFor, remember, spansOf, startOf, watchesOf } from './playbook.ts';
import { CALENDAR, eventsFor, OIL_SYMBOLS } from './events.ts';
import { ENERGY, SOURCES, XYZ_INTERNAL } from './schedule.ts';
import { readFileSync } from 'node:fs';
import words from '../../i18n/messages/en/playbook.ts';

const utc = (iso) => Date.parse(iso);
const READ = { fetchedAt: '2026-11-10T00:00:00.000Z', us: ['NVDA'], earnings: { NVDA: { date: '2026-11-17', time: 'post' } } };

test('only HIP-3: a market of Hyperliquid’s own, or crypto, gets no card', () => {
  assert.equal(isHip3('xyz:NVDA'), true);
  assert.equal(isHip3('BTC'), false);
  assert.equal(playbookFor({ coin: 'NVDA', cls: 'stocks', now: utc('2026-11-13T15:30:00Z') }, READ), null);
  assert.equal(playbookFor({ coin: 'xyz:BTC', cls: 'crypto', now: utc('2026-11-13T15:30:00Z') }, READ), null);
});

test('the Friday close: the card from the morning, during the weekend, the fact after Monday’s open', () => {
  const at = (iso) => playbookFor({ coin: 'xyz:NVDA', cls: 'stocks', now: utc(iso) }, READ);
  assert.equal(at('2026-11-13T14:59:00Z'), null, 'before 10:00 New York time on Friday');
  const friday = at('2026-11-13T15:30:00Z');
  assert.equal(friday.phase, 'before');
  assert.equal(friday.event.kind, 'closed');
  assert.equal(friday.event.title, 'US market closed · weekend');
  assert.equal(friday.start, utc('2026-11-13T21:00:00Z'));
  assert.equal(friday.cap, CALENDAR.leverage.closed);
  /* XYZ: the stock's own price is frozen from Friday 20:00 to Sunday 20:05 New York time — then the open. */
  assert.deepEqual(friday.internal, { from: utc('2026-11-14T01:00:00Z'), until: utc('2026-11-16T01:05:00Z') });
  assert.deepEqual(friday.moments, [utc('2026-11-16T01:05:00Z'), utc('2026-11-16T14:30:00Z')]);
  assert.equal(at('2026-11-14T12:00:00Z').phase, 'during');
  assert.equal(at('2026-11-16T14:33:00Z').phase, 'during', 'the five minutes after the open are measured');
  const monday = at('2026-11-16T14:36:00Z');
  assert.equal(monday.phase, 'after');
  assert.equal(monday.key, friday.key);
  /* Monday's small hours are no night of its own: the weekend stays the weekend, its fact twelve hours after the open. */
  const noon = at('2026-11-16T18:00:00Z');
  assert.equal(noon.phase, 'after');
  assert.equal(noon.event.title, 'US market closed · weekend');
  assert.equal(noon.key, friday.key);
  /* Without Tuesday's report on the way (it would win, being ahead), the weekend's fact lasts until 02:30 UTC. */
  const quiet = (iso) => playbookFor({ coin: 'xyz:NVDA', cls: 'stocks', now: utc(iso) }, { ...READ, earnings: {} });
  assert.equal(quiet('2026-11-17T02:29:00Z')?.key, friday.key);
  assert.equal(at('2026-11-17T02:29:00Z').event.kind, 'earnings', 'a card ahead wins over a fact');
  assert.equal(quiet('2026-11-17T02:31:00Z'), null, 'twelve hours on, the fact is gone');
});

test('a closure’s own start, whenever it is asked: Thanksgiving from Wednesday’s close, the weekend from Friday’s early close', () => {
  assert.equal(closedSince(utc('2026-11-27T14:30:00Z')), utc('2026-11-25T21:00:00Z'));
  assert.equal(closedSince(utc('2026-11-30T14:30:00Z')), utc('2026-11-27T18:00:00Z'));
  const card = playbookFor({ coin: 'xyz:NVDA', cls: 'stocks', now: utc('2026-11-26T12:00:00Z') }, READ);
  assert.equal(card.phase, 'during');
  assert.equal(card.event.title, 'US market closed · Thanksgiving Day');
  assert.equal(card.start, utc('2026-11-25T21:00:00Z'));
  assert.equal(card.internal, null, 'a holiday in the week: no weekend in it');
});

test('a holiday that runs into the weekend keeps its own name from its close to the open after it', () => {
  const at = (iso) => playbookFor({ coin: 'xyz:NVDA', cls: 'stocks', now: utc(iso) }, { ...READ, earnings: {} });
  const keys = ['2026-12-24T19:00:00Z', '2026-12-26T12:00:00Z', '2026-12-28T06:00:00Z', '2026-12-28T15:00:00Z'].map((iso) => at(iso));
  assert.deepEqual(keys.map((c) => c.phase), ['during', 'during', 'during', 'after']);
  assert.ok(keys.every((c) => c.event.title === 'US market closed · Christmas Day' && c.key === keys[0].key && c.start === utc('2026-12-24T18:00:00Z')));
});

test('another dex: the same closure, its open the one moment — no internal session no source names', () => {
  const card = playbookFor({ coin: 'km:NVDA', cls: 'stocks', now: utc('2026-11-13T15:30:00Z') }, { ...READ, us: ['NVDA'] });
  assert.equal(card.internal, null);
  assert.deepEqual(card.moments, [utc('2026-11-16T14:30:00Z')]);
  assert.equal(internalSession('xyz:GOLD', 'commodities', card.event), null, 'stocks only');
});

test('a report after the close: a day ahead, during the night until the open, and the open is the moment; it wins over a closure', () => {
  const at = (iso) => playbookFor({ coin: 'xyz:NVDA', cls: 'stocks', now: utc(iso) }, READ);
  const before = at('2026-11-16T21:30:00Z');
  assert.equal(before.event.kind, 'earnings', 'over the night’s closure and the weekend’s fact');
  assert.equal(before.phase, 'before');
  assert.equal(before.cap, CALENDAR.leverage.earnings);
  assert.deepEqual(before.moments, [utc('2026-11-18T14:30:00Z')]);
  assert.equal(at('2026-11-18T02:00:00Z').phase, 'during');
  assert.equal(at('2026-11-18T14:40:00Z').phase, 'after');
});

test('a report without a time: that day’s open and the next — either can jump; it starts at the close before', () => {
  const e = { kind: 'earnings', at: utc('2026-11-10T05:00:00Z'), until: null, title: 'X earnings', when: 'day', source: 'nasdaq' };
  const moments = momentsOf(e, null);
  assert.deepEqual(moments, [utc('2026-11-10T14:30:00Z'), utc('2026-11-11T14:30:00Z')]);
  assert.equal(startOf(e, moments), utc('2026-11-09T21:00:00Z'));
  assert.deepEqual(spansOf({ kind: 'earnings', start: startOf(e, moments), moments }), [{ from: utc('2026-11-09T21:00:00Z'), to: utc('2026-11-11T14:35:00Z') }]);
});

test('a report before the open: risky from the close the night before — a stop that fires at 7:05 is its fact', () => {
  const read = { ...READ, earnings: { NVDA: { date: '2026-11-18', time: 'pre' } } };
  const at = (iso) => playbookFor({ coin: 'xyz:NVDA', cls: 'stocks', now: utc(iso) }, read);
  const card = at('2026-11-17T15:00:00Z');
  assert.equal(card.phase, 'before');
  assert.equal(card.start, utc('2026-11-17T21:00:00Z'), 'Tuesday’s close');
  assert.equal(at('2026-11-18T12:30:00Z').phase, 'during', '7:30 New York: the report may be out');
  assert.equal(at('2026-11-18T14:40:00Z').phase, 'after');
  const fill = { coin: 'xyz:NVDA', time: utc('2026-11-18T12:05:00Z'), price: 170, size: 1, orderId: 9, direction: 'Close Long', liquidated: false, guard: false };
  assert.equal(firedOf([fill], { coin: 'xyz:NVDA', start: card.start, guard: null, stop: { trigger: 176, oid: 9 } }, utc('2026-11-18T15:00:00Z')).by, 'stop');
  /* The move across the whole report: from Tuesday's close to five minutes after Wednesday's open. */
  assert.deepEqual(spansOf({ kind: 'earnings', start: card.start, moments: card.moments }), [{ from: utc('2026-11-17T21:00:00Z'), to: utc('2026-11-18T14:35:00Z') }]);
});

test('an earnings read stale now gives no card, though it was fresh twelve hours back', () => {
  const read = { fetchedAt: '2026-10-02T00:00:00.000Z', us: ['NVDA'], earnings: { NVDA: { date: '2026-11-02', time: 'post' } } };
  assert.equal(playbookFor({ coin: 'xyz:NVDA', cls: 'stocks', now: utc('2026-11-01T10:00:00Z') }, read)?.event.kind === 'earnings', false);
});

test('a night’s closure is not a playbook; a stale earnings read gives no report card', () => {
  assert.equal(playbookFor({ coin: 'xyz:NVDA', cls: 'stocks', now: utc('2026-11-11T22:00:00Z') }, READ), null);
  const stale = { ...READ, fetchedAt: '2026-10-01T00:00:00.000Z' };
  assert.notEqual(playbookFor({ coin: 'xyz:NVDA', cls: 'stocks', now: utc('2026-11-16T21:30:00Z') }, stale)?.event.kind, 'earnings');
});

test('a US release for every HIP-3 class but crypto: CPI in the morning, the release itself the moment', () => {
  const card = playbookFor({ coin: 'xyz:GOLD', cls: 'commodities', now: utc('2026-11-10T09:00:00Z') }, READ);
  assert.equal(card.event.kind, 'cpi');
  assert.equal(card.phase, 'before');
  assert.equal(card.cap, CALENDAR.leverage.macro);
  assert.deepEqual(card.moments, [utc('2026-11-10T13:30:00Z')]);
});

test('oil’s own sources: the EIA and OPEC+ on an oil market only, each from its own row — only what was read', () => {
  assert.ok(SOURCES.eia.url.startsWith('https://www.eia.gov/') && SOURCES.opec.url.startsWith('https://www.opec.org/'));
  assert.ok(ENERGY.length > 0 && ENERGY.every((d) => d.kind === 'eia' && d.source === 'eia'), 'no OPEC+ date until its page is read');
  /* The EIA's schedule: Wednesday 10:30, but for the weeks it lists. */
  for (const d of ENERGY) {
    if (d.date === '2026-11-12') assert.equal(d.time, '12:00', 'Veterans Day');
    else assert.deepEqual([new Date(`${d.date}T12:00:00Z`).getUTCDay(), d.time], [3, '10:30'], d.date);
  }
  const energy = [{ kind: 'eia', date: '2026-11-18', time: '10:30', title: 'EIA crude stocks', source: 'eia' }];
  const oil = playbookFor({ coin: 'xyz:CL', cls: 'commodities', now: utc('2026-11-18T12:00:00Z') }, READ, energy);
  assert.equal(oil.event.kind, 'eia');
  assert.equal(oil.event.at, utc('2026-11-18T15:30:00Z'));
  assert.equal(oil.event.source, 'eia');
  assert.ok(OIL_SYMBOLS.has('BRENTOIL') && !OIL_SYMBOLS.has('GOLD'));
  assert.equal(eventsFor({ coin: 'xyz:GOLD', cls: 'commodities', now: utc('2026-11-18T12:00:00Z'), days: 1 }, READ, energy).some((e) => e.kind === 'eia'), false);
  assert.equal(playbookFor({ coin: 'xyz:CL', cls: 'commodities', now: utc('2026-11-18T12:00:00Z') }, READ).event.kind, 'eia', 'the card has the dates read');
  assert.equal(playbookFor({ coin: 'xyz:CL', cls: 'commodities', now: utc('2026-11-18T12:00:00Z') }, READ, []), null, 'without the read, nothing');
  assert.equal(eventsFor({ coin: 'xyz:CL', cls: 'commodities', now: utc('2026-11-18T12:00:00Z'), days: 1 }, READ).some((e) => e.kind === 'eia'), false, 'the calendar’s own line stays as it is: oil’s dates are the flag’s');
});

test('the card’s leverage is this moment’s: the margin and the value now, one figure, nothing kept from the past', () => {
  const card = readFileSync(new URL('../../components/trading/Playbook.tsx', import.meta.url), 'utf8');
  assert.match(card, /reduceOffer\(\{ size: h\.size, mark: h\.mark, backing: h\.margin,/);
  assert.match(card, /positionRisk\(\{[^}]*backing: h\.margin,/);
  assert.doesNotMatch(card, /Math\.max\([^)]*backing|watch\?\.backing/, 'no margin from the past');
  assert.match(card, /t\('liquidates', \{ leverage: String\(leverage\)/, 'one figure on the card');
  assert.match(card, /reduceFee\(reduce, h\.mark, rate\)/, 'the fee is the engine’s');
});

test('the card never promises a fill in a gap: a stop’s limit stands 10 % past its trigger, and past that it may not fill', () => {
  for (const line of [words.gap, words.stopReview.note]) {
    assert.doesNotMatch(line, /where (?:it|the price) lands/);
    assert.match(line, /not fill/);
  }
});

test('XYZ’s internal session is the source’s: Friday 20:00 to Sunday 20:05, New York time', () => {
  assert.deepEqual([XYZ_INTERNAL.from, XYZ_INTERNAL.until], [{ weekday: 5, time: '20:00' }, { weekday: 0, time: '20:05' }]);
  assert.ok(SOURCES[XYZ_INTERNAL.source].url.startsWith('https://docs.trade.xyz/'));
});

const fill = (over) => ({ coin: 'xyz:NVDA', time: utc('2026-11-16T14:31:00Z'), price: 174.2, size: 1, orderId: 1, direction: 'Close Long', liquidated: false, guard: false, ...over });
const WATCH = { coin: 'xyz:NVDA', start: utc('2026-11-13T21:00:00Z'), guard: { trigger: 168, oid: 7 }, stop: { trigger: 176, oid: 9 } };

test('what closed it: the stop by its order, at what price, beside where it stood; a liquidation and the Guard say first', () => {
  const now = utc('2026-11-16T15:00:00Z');
  const stop = firedOf([fill({ orderId: 9, size: 0.4, price: 174 }), fill({ orderId: 9, size: 0.6, price: 174.5 })], WATCH, now);
  assert.equal(stop.by, 'stop');
  assert.equal(stop.trigger, 176);
  assert.equal(stop.size, 1);
  assert.ok(Math.abs(stop.price - (0.4 * 174 + 0.6 * 174.5)) < 1e-9);
  assert.equal(firedOf([fill({ orderId: 3, guard: true })], WATCH, now).by, 'guard');
  assert.equal(firedOf([fill({ orderId: 7 })], WATCH, now).trigger, 168, 'the Guard by its order too');
  assert.equal(firedOf([fill({ orderId: 4 }), fill({ orderId: 5, liquidated: true, price: 160 })], WATCH, now).by, 'liquidation');
  assert.equal(firedOf([fill({ orderId: 4 })], WATCH, now).by, 'close');
  assert.equal(firedOf([fill({ direction: 'Open Long' }), fill({ time: utc('2026-11-13T20:00:00Z') }), fill({ coin: 'xyz:AMD' })], WATCH, now), null, 'an opening, a fill before it starts, another market');
});

test('candles as the jump needs them', () => {
  assert.deepEqual(parseCandles([{ t: 1, o: '100', c: '101', h: '102', l: '99' }, { t: 2, o: 'x', c: '1' }]), [{ t: 1, o: 100, c: 101 }]);
  assert.equal(parseCandles({ error: 1 }), null);
});

test('the memory: where the Guard and the stop stood, «Leave as is» and «done» kept, the past forgotten', () => {
  const map = new Map();
  const store = { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v) };
  const now = utc('2026-11-13T15:30:00Z');
  const watch = { coin: 'xyz:NVDA', key: 'closed:1', kind: 'closed', title: 'US market closed · weekend', start: utc('2026-11-13T21:00:00Z'), moments: [utc('2026-11-16T14:30:00Z')], side: 'long', size: 1, guard: { trigger: 168, oid: 7 }, stop: null };
  remember(store, '0xABC', watch, now);
  mark(store, '0xabc', 'xyz:NVDA', 'closed:1', { kept: true }, now);
  remember(store, '0xabc', { ...watch, stop: { trigger: 176, oid: 9 } }, now);
  let [seen] = watchesOf(store, '0xAbc', now);
  assert.equal(seen.kept, true, 'what the person chose stays');
  assert.deepEqual(seen.stop, { trigger: 176, oid: 9 }, 'the stop as it stands now');
  /* The stop leaves the orders the moment it fills: it is not forgotten. */
  remember(store, '0xabc', { ...watch, stop: null, guard: null }, now);
  [seen] = watchesOf(store, '0xabc', now);
  assert.deepEqual(seen.stop, { trigger: 176, oid: 9 });
  assert.deepEqual(seen.guard, { trigger: 168, oid: 7 });
  assert.equal(seen.reduced, null);
  mark(store, '0xabc', 'xyz:NVDA', 'closed:1', { reduced: { entry: 170, size: 0.4, leverage: 8 } }, now);
  remember(store, '0xabc', { ...watch, stop: { trigger: 178, oid: 11 } }, now);
  [seen] = watchesOf(store, '0xabc', now);
  assert.deepEqual(seen.stop, { trigger: 178, oid: 11 }, 'a stop moved nearer is the one that stands');
  assert.deepEqual(seen.reduced, { entry: 170, size: 0.4, leverage: 8 }, 'a cut gone through stays for the event');
  assert.equal('backing' in seen, false, 'the card keeps no margin from the past');
  assert.equal(watchesOf(store, '0xabc', utc('2026-11-16T14:30:00Z') + PLAYBOOK.afterMs).length, 0);
  map.set('rxn:playbook:v1', JSON.stringify({ '0xabc': [{ coin: 'xyz:NVDA' }, null, 7, { ...watch, key: 'closed:2' }] }));
  assert.deepEqual(watchesOf(store, '0xabc', now).map((w) => w.key), ['closed:2'], 'what this code did not write is left out');
  const broken = { getItem: () => '{not json', setItem: () => { throw new Error('full'); } };
  assert.deepEqual(watchesOf(broken, '0xabc', now), []);
  assert.doesNotThrow(() => remember(broken, '0xabc', watch, now));
});
