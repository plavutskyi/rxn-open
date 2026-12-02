import { test } from 'node:test';
import assert from 'node:assert/strict';

import { CANDLE_MS } from './movers.ts';
import { marketPulseOf } from './screener-pro.ts';
import {
  DAY_LIST_MAX,
  dayListRoom,
  edgeMinPct,
  edgeOf,
  eventDayOf,
  eventOfMarket,
  EVENT_POINTS,
  fourHoursOf,
  markInView,
  readyToPick,
  todayEventsOf,
  todayMoodOf,
  todayPicksOf,
  todayRowOf,
  whyOf,
} from './today.ts';

const NOW = Date.UTC(2026, 11, 1, 8, 0, 0);
const HOUR = 3_600_000;

function market(coin, over = {}) {
  const symbol = coin.includes(':') ? coin.split(':')[1] : coin;
  return {
    coin,
    symbol,
    name: symbol,
    cls: 'crypto',
    price: 100,
    szDecimals: 2,
    maxLeverage: 10,
    change: 0,
    change1h: null,
    volume: 5_000_000,
    openInterest: 2_000_000,
    oiChange: null,
    funding: 0.00001,
    fundingYear: null,
    listedAt: null,
    fresh: false,
    ...over,
  };
}

const row = (coin, over = {}, x = {}) =>
  todayRowOf(market(coin, over), { candles: null, btcCandles: null, btcChange: 0, figures: null, nearLevel: null, pinned: false, ...x });

/** Four hours and a bit of 5-minute candles ending at NOW, every close given, highs and lows 0.5% around it. */
function candles(closes) {
  const start = NOW - closes.length * CANDLE_MS;
  return closes.map((c, i) => [start + i * CANDLE_MS, c, c * 1.005, c * 0.995, c, 10, 5]);
}

test('the day list holds three at most; a market in it can only come out', () => {
  assert.equal(DAY_LIST_MAX, 3);
  assert.equal(dayListRoom([], 'BTC'), 'room');
  assert.equal(dayListRoom(['BTC', 'ETH'], 'SOL'), 'room');
  assert.equal(dayListRoom(['BTC', 'ETH', 'SOL'], 'HYPE'), 'full');
  assert.equal(dayListRoom(['BTC', 'ETH', 'SOL'], 'eth'), 'in');
  // A longer list kept from the screener's own plan is honoured, never cut: it is simply full.
  assert.equal(dayListRoom(['A', 'B', 'C', 'D'], 'E'), 'full');
});

test('the mood: one way only when breadth leans and BTC does not go against it; mixed says be selective', () => {
  const rows = (ups, downs, btc) => [
    { coin: 'BTC', symbol: 'BTC', cls: 'crypto', price: 97_000, change: btc, volume: 1e9, openInterest: 1e9, funding: 0.00001 },
    ...Array.from({ length: ups }, (_, i) => ({ coin: `U${i}`, symbol: `U${i}`, cls: 'crypto', price: 1, change: 2, volume: 2e6, openInterest: 2e6, funding: 0.00001 })),
    ...Array.from({ length: downs }, (_, i) => ({ coin: `D${i}`, symbol: `D${i}`, cls: 'crypto', price: 1, change: -2, volume: 2e6, openInterest: 2e6, funding: -0.0004 })),
  ];
  const up = todayMoodOf(marketPulseOf(rows(30, 10, 1.2)));
  assert.equal(up.tone, 'up');
  assert.equal(up.selective, false);
  assert.equal(up.btcPrice, 97_000);
  const down = todayMoodOf(marketPulseOf(rows(8, 30, -2)));
  assert.equal(down.tone, 'down');
  // Breadth up but BTC down: no common way.
  const split = todayMoodOf(marketPulseOf(rows(30, 10, -1.5)));
  assert.equal(split.tone, 'mixed');
  assert.equal(split.selective, true);
  const even = todayMoodOf(marketPulseOf(rows(20, 20, 0.2)));
  assert.equal(even.tone, 'mixed');
  // The most extreme funding with $1M open: negative — shorts pay.
  assert.equal(down.funding?.pays, 'shorts');
  assert.ok(down.funding && down.funding.funding < 0);
});

test('the day’s events: today and tomorrow in the person’s own calendar; a time only where the calendar has one', () => {
  // NOW is 08:00 UTC on 1 December: 10:00 in Kyiv (offset −120), 03:00 in New York (offset 300).
  const lines = [
    { id: 'macro:cpi:2026-12-01', at: Date.UTC(2026, 11, 1, 13, 30), market: null, href: 'https://bls.gov', timing: 'exact' },
    { id: 'energy:eia:2026-12-02', at: Date.UTC(2026, 11, 2, 15, 30), market: 'CL', href: 'https://eia.gov', timing: 'exact' },
    { id: 'earn:NVDA:2026-12-01', at: Date.UTC(2026, 11, 1, 21, 0), market: 'NVDA', href: 'https://nasdaq.com', timing: 'post' },
    { id: 'earn:COST:2026-12-01', at: Date.UTC(2026, 11, 1, 5, 0), market: 'COST', href: 'https://nasdaq.com', timing: 'day' },
    { id: 'some-article', at: NOW - HOUR, market: 'BTC', href: '/news/some-article', kind: 'news' },
    { id: 'macro:fomc:2026-12-09', at: Date.UTC(2026, 11, 9, 19, 0), market: null, href: 'https://fed.gov', timing: 'exact' },
    { id: 'macro:jobs:2026-11-30', at: Date.UTC(2026, 10, 30, 13, 30), market: null, href: 'https://bls.gov', timing: 'exact' },
    { id: 'macro:what:2026-12-01', at: NOW + HOUR, market: null, href: 'x' },
  ];
  const kyiv = todayEventsOf(lines, NOW, -120);
  assert.deepEqual(
    kyiv.map((e) => [e.kind, e.market, e.timing, e.day]),
    [
      ['earnings', 'COST', 'day', 0],
      ['cpi', null, 'exact', 0],
      ['earnings', 'NVDA', 'post', 0],
      ['eia', 'CL', 'exact', 1],
    ],
    'today first — the date-only report of today stays all day — then tomorrow; news, next week and yesterday are not here',
  );
  // A report filed under 1 December belongs to 1 December wherever the person is; a timed release by its own minute.
  assert.equal(eventDayOf('earn:NVDA:2026-12-01', Date.UTC(2026, 11, 1, 21, 0), 'post', NOW, 300), 0);
  assert.equal(eventDayOf('macro:cpi:2026-12-01', Date.UTC(2026, 11, 1, 13, 30), 'exact', Date.UTC(2026, 11, 1, 12, 0), 300), 0, 'New York at 07:00: today');
  assert.equal(eventDayOf('macro:cpi:2026-12-01', Date.UTC(2026, 11, 1, 13, 30), 'exact', Date.UTC(2026, 10, 30, 20, 0), -600), 0, 'Sydney: 13:30 UTC is late that same evening');
  assert.equal(eventDayOf('macro:cpi:2026-12-01', Date.UTC(2026, 11, 1, 13, 30), 'exact', Date.UTC(2026, 10, 30, 12, 0), 0), 1, 'the day before: tomorrow');
  // A line that does not say how sure its hour is: a report has its date alone, a release its minute.
  const bare = todayEventsOf([{ id: 'earn:AVGO:2026-12-01', at: Date.UTC(2026, 11, 1, 5, 0), market: 'AVGO', href: '' }], NOW, -120);
  assert.equal(bare[0].timing, 'day');
  // A timed release that has been more than three hours is no longer the morning's.
  assert.equal(todayEventsOf([{ id: 'macro:cpi:2026-12-01', at: NOW - 4 * HOUR, market: null, href: '', timing: 'exact' }], NOW, -120).length, 0);
  assert.equal(eventOfMarket(kyiv, 'xyz:NVDA', 'NVDA')?.kind, 'earnings');
  assert.equal(eventOfMarket(kyiv, 'xyz:CL', 'CL'), null, 'tomorrow’s crude report is not today’s');
  assert.equal(eventOfMarket(kyiv, 'BTC', 'BTC'), null);
});

test('why: the first that holds — event, level, crowded side, move, own move, burst, else busy', () => {
  const ev = { id: 'earn:NVDA:x', kind: 'earnings', market: 'NVDA', at: NOW, timing: 'post', day: 0, href: '' };
  assert.equal(whyOf(row('xyz:NVDA', { cls: 'stocks', change: 6 }), ev).key, 'event');
  const level = { pct: 0.4, side: 'below', price: 99.4, low: 99.2, high: 99.6, touches: 3 };
  assert.equal(whyOf(row('ETH', { change: 6 }, { nearLevel: level }), null).key, 'level');
  // A distance that rounds to nothing is being at the level.
  assert.equal(whyOf(row('ETH', { change: 6 }, { nearLevel: { ...level, pct: 0.004 } }), null).side, 'at');
  // One touch is not a level worth the reason.
  assert.equal(whyOf(row('ETH', { change: 6 }, { nearLevel: { ...level, touches: 1 } }), null).key, 'move');
  assert.equal(whyOf(row('SOL', { funding: -0.0004, change: 6 }), null).key, 'crowded');
  assert.equal(whyOf(row('SOL', { change: -4.2 }), null).key, 'move');
  assert.equal(whyOf(row('SOL', { change: 2.5 }, { btcChange: -2 }), null).key, 'own');
  assert.equal(whyOf(row('SOL', { change: 0.5 }, { figures: { natr: 0.3, burst: 3.1, trades: 10 } }), null).key, 'burst');
  assert.equal(whyOf(row('SOL', { change: 0.5 }), null).key, 'busy');
});

test('where the picture breaks: the direction comes from the reason, never nearer than the market’s noise', () => {
  const up = Array.from({ length: 60 }, (_, i) => 90 + i * 0.2);
  const priceUp = up[up.length - 1];
  const four = fourHoursOf(candles(up));
  // The lowest low and the highest high of the last four hours (48 candles), not of the whole day.
  assert.equal(four.low, Math.min(...candles(up).slice(-48).map((c) => c[3])));
  assert.equal(four.high, Math.max(...candles(up).slice(-48).map((c) => c[2])));
  assert.equal(fourHoursOf(candles([100, 101, 102])), null, 'under an hour of candles: no four hours, never a made-up one');

  // A big move up: the rise breaks under the four hours' low.
  const rUp = row('ETH', { change: 5, price: priceUp });
  const eUp = edgeOf(rUp, whyOf(rUp, null), candles(up));
  assert.equal(eUp.kind, 'rise');
  assert.equal(eUp.basis, 'four');
  assert.equal(eUp.px, four.low);
  assert.ok(eUp.pct < 0);
  // A big move down: the fall breaks over the four hours' high.
  const down = up.slice().reverse();
  const rDown = row('ETH', { change: -5, price: down[down.length - 1] });
  const eDown = edgeOf(rDown, whyOf(rDown, null), candles(down));
  assert.equal(eDown.kind, 'fall');
  assert.ok(eDown.pct > 0);

  // Over a level: it gives way under the band — when that is farther than the market's noise.
  const level = { pct: 0.3, side: 'below', price: 99.2, low: 99.0, high: 99.4, touches: 4 };
  const rLvl = row('ETH', { change: -1, price: 100 }, { nearLevel: level });
  assert.deepEqual(edgeOf(rLvl, whyOf(rLvl, null), null), { kind: 'support', px: 99, pct: -1, basis: 'level' });
  // The same band hugging the price (0.05% away) is no boundary: still the level's situation, at the four hours' low.
  const tight = { pct: 0.05, side: 'below', price: 99.97, low: 99.95, high: 99.99, touches: 4 };
  const flat = Array.from({ length: 60 }, (_, i) => 100 + Math.sin(i / 3) * 0.6);
  const rTight = row('ETH', { change: -1, price: 100 }, { nearLevel: tight });
  const eTight = edgeOf(rTight, whyOf(rTight, null), candles(flat));
  assert.equal(eTight.kind, 'support', 'a level stays a level: never «the rise», whatever the day did');
  assert.equal(eTight.basis, 'four');
  assert.ok(Math.abs(eTight.pct) >= edgeMinPct(null));
  // Under a level hugging the price, on a day that rose: the level gives way above the four hours' high — never «the fall».
  const lid = { pct: 0.05, side: 'above', price: 100.03, low: 100.01, high: 100.05, touches: 5 };
  const rLid = row('XTEN', { change: 13, price: 100 }, { nearLevel: lid });
  const eLid = edgeOf(rLid, whyOf(rLid, null), candles(flat));
  assert.equal(eLid.kind, 'resistance');
  assert.equal(eLid.basis, 'four');
  assert.ok(eLid.pct > 0);
  // A volatile market needs more room: three times its usual 5-minute range.
  assert.equal(edgeMinPct(0.5), 1.5);
  assert.equal(edgeMinPct(0.02), 0.3);
  assert.equal(edgeMinPct(null), 0.3);

  // No direction in the reason — a crowded side, an event, a move against BTC, a busy market: the range, no side taken.
  const rCrowd = row('SOL', { funding: 0.0004, change: 6, price: priceUp });
  assert.equal(whyOf(rCrowd, null).key, 'crowded');
  assert.deepEqual(edgeOf(rCrowd, whyOf(rCrowd, null), candles(up)), { kind: 'range', low: four.low, high: four.high });
  const rBusy = row('SOL', { change: 0.5, price: priceUp });
  assert.equal(edgeOf(rBusy, whyOf(rBusy, null), candles(up)).kind, 'range');
  assert.equal(edgeOf(rBusy, whyOf(rBusy, null), null), null, 'no candles yet: nothing said');

  // Marks on the day’s chart: only near the price.
  assert.equal(markInView(103, 100), true);
  assert.equal(markInView(110, 100), false);
  assert.equal(markInView(null, 100), false);
});

test('picks: In-play first, an event adds points, a stock or an index keeps a place when in play', () => {
  const rows = [
    row('BTC', { volume: 2e9, change: 1 }),
    row('ETH', { volume: 1e9, change: 4 }),
    row('SOL', { volume: 4e8, change: 6 }),
    row('HYPE', { volume: 3e8, change: 7 }),
    row('DOGE', { volume: 2e8, change: 5 }),
    row('PEPE', { volume: 1.5e8, change: 9 }),
    row('xyz:NVDA', { cls: 'stocks', volume: 3e7, change: 3 }),
    row('xyz:SP500', { cls: 'indices', volume: 2e7, change: 1.5 }),
    row('THIN', { volume: 400_000, change: 25 }),
  ];
  const events = [{ id: 'earn:NVDA:x', kind: 'earnings', market: 'NVDA', at: NOW, timing: 'post', day: 0, href: '' }];
  const picks = todayPicksOf(rows, events);
  assert.equal(picks.length, 5);
  const coins = picks.map((p) => p.coin);
  assert.ok(coins.includes('xyz:NVDA'), 'the stock with its report today is in');
  assert.ok(!coins.includes('THIN'), 'under $1M of volume a coin is not picked');
  const nvda = picks.find((p) => p.coin === 'xyz:NVDA');
  assert.equal(nvda.event?.kind, 'earnings');
  assert.equal(nvda.score, rows.find((r) => r.coin === 'xyz:NVDA').inPlay + EVENT_POINTS);
  // Ordered by score.
  for (let i = 1; i < picks.length; i += 1) assert.ok(picks[i - 1].score >= picks[i].score);
  // Deterministic.
  assert.deepEqual(todayPicksOf(rows, events), picks);
});

test('ready to pick once BTC is priced and enough liquid markets are read', () => {
  assert.equal(readyToPick([row('ETH')]), false);
  const many = [row('BTC'), ...Array.from({ length: 12 }, (_, i) => row(`C${i}`))];
  assert.equal(readyToPick(many), true);
});
