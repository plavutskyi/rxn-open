import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { compareTerms, perpChance, STALE_MS, verdict } from '../../engine/radar.ts';
import { aggToEvent } from './agg-event.ts';
import { eventsOf, parseOutcomeMeta, templatesOf } from './hip4.ts';
import { aggCheck, aggPairs, aggStaleAt, clockSkew, sharedSites, canonWords, crossTwins, hip4Fees, hip4Listings, hip4Pairs, hip4Venue, perpRows, radarRows, watched } from './radar.ts';
import { settleRate } from './paper.ts';

/*
 * The odds radar on the stand's own fixtures: the HIP-4 list of `outcomes.json` with the radar's outcomes beside
 * it — one question listed word for word by two venues, and twins a word apart — and AGG's matched markets as RXN's own
 * route answers them. The acceptance: no pair of events with different settlement terms, ever; no figure after
 * fees without both sides' fees; no gap on a thin market.
 */

const BASE = JSON.parse(readFileSync(new URL('./fixtures/outcomes.json', import.meta.url), 'utf8'));
const RADAR = JSON.parse(readFileSync(new URL('./fixtures/radar.json', import.meta.url), 'utf8'));
const NOW = Date.UTC(2026, 10, 7, 12);

/** `{{+Nh}}` → the venue's `YYYYMMDD-HHMM`, `{{+Nh:iso}}` → an ISO time: N hours after NOW. */
function dated(value, now = NOW) {
  return JSON.parse(
    JSON.stringify(value).replace(/\{\{\+(\d+)h(:iso)?\}\}/g, (_, h, iso) => {
      const d = new Date(now + Number(h) * 3_600_000);
      if (iso) return d.toISOString();
      const p = (n) => String(n).padStart(2, '0');
      return `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}-${p(d.getUTCHours())}${p(d.getUTCMinutes())}`;
    }),
  );
}

const fixture = dated(RADAR);
const meta = parseOutcomeMeta({ ...BASE.outcomeMeta, outcomes: [...BASE.outcomeMeta.outcomes, ...fixture.outcomes] });
const events = eventsOf(meta, new Map(), {}, templatesOf(BASE.outcomeTemplates));
const coin = (outcome, side = 0) => `#${outcome * 10 + side}`;

/** Each side's top as the stand quotes it: a point either side of its chance, a thin market twenty. */
const tops = {};
const books = {};
for (const [o, p] of Object.entries(fixture.chance)) {
  const half = fixture.thin.includes(Number(o)) ? 0.1 : 0.005;
  tops[coin(Number(o))] = { bid: p - half, ask: p + half };
  books[coin(Number(o))] = { bids: [{ price: p - half, size: 1000 }], asks: [{ price: p + half, size: 800 }] };
}
const held = { tops, books };

/** AGG's events of the fixture as the tab's cards (`aggToEvent`). */
const AGG_EVENTS = fixture.pairs.map((p) =>
  aggToEvent({
    event: { id: p.eventId, adapter: 'agg', providers: p.venues.map((v) => v.venue), title: p.title, subtitle: null, category: p.category, image: null, status: 'open', startsAt: null, closesAt: p.closesAt, volumeUsd: 1000, tiers: ['X'], markets: [{ kind: 'binary', id: p.marketId, eventId: p.eventId, adapter: 'agg', providerId: p.venues[0].venue, title: p.question, status: 'open', outcomes: p.outcomes.map((o) => ({ ...o, price: { buy: null, sell: null }, winner: null, mint: null })), tier: 'X', settleChain: 'polygon', fillChain: null, marketKey: null, resolution: { source: null, rules: { primary: null, secondary: null }, oracle: null, dispute: 'unknown', timeline: { opensAt: null, closesAt: p.closesAt, resolvesAt: null, resolvedAt: null }, result: null }, tradable: true, volumeUsd: 1000, image: null }] },
    marketCount: 1,
    leadingQuestion: null,
    chances: {},
    recurrence: null,
    sport: p.category === 'Sports' ? 'football' : null,
    gameStartsAt: null,
  }),
);

const pairKeys = (rows) => rows.map((r) => r.key).sort();

/* ------------------------------------------------------------- Hyperliquid's venues */

test('a question two venues list word for word is one event; twins a word apart never are', () => {
  const { pairs, similar } = hip4Pairs(hip4Listings(meta, events), held);
  assert.deepEqual(pairKeys(pairs), [`hl:${coin(3101)}|${coin(3102)}`, `hl:${coin(3301)}|${coin(3302)}`]);
  for (const p of pairs) for (const [a, b] of [[p.open[0].coin, p.open[1].coin]]) assert.notEqual(a, b);
  const why = Object.fromEntries(similar.map((s) => [s.key, [...s.differ, ...s.unknown]]));
  /* One second of averaging instead of sixty: the same title, other rules. */
  assert.deepEqual(why[`hl:${coin(3101)}|${coin(3103)}`], ['rules']);
  assert.deepEqual(why[`hl:${coin(3102)}|${coin(3103)}`], ['rules']);
  /* Hyperliquid's recurring market against a venue's template: another source, other rules. */
  assert.deepEqual(why[`hl:${coin(3201)}|${coin(3202)}`], ['source', 'rules']);
  /* Regulation time only, against overtime counted: the same game, other rules. */
  assert.deepEqual(why[`hl:${coin(3401)}|${coin(3402)}`], ['rules']);
  /* One venue listing a question twice is not two venues. */
  assert.ok(!similar.some((s) => s.key.includes(coin(3601))));
  assert.ok(!pairs.some((s) => s.key.includes(coin(3601))));
});

test('every pair is one event by every term: question, outcome, time, source and rules', () => {
  const listings = hip4Listings(meta, events);
  const { pairs } = hip4Pairs(listings, held);
  for (const p of pairs) {
    const [a, b] = p.open.map((o) => listings.find((l) => l.event.markets[l.leg].yes.coin === o.coin));
    assert.deepEqual(compareTerms(a.terms, b.terms), { question: true, outcome: true, time: true, source: true, rules: true }, p.key);
  }
});

test('a HIP-4 market’s terms are its own words: the template, every word, sorted', () => {
  assert.equal(canonWords('time:20261109-1400|threshold:188|perp:SOL'), 'perp:SOL|threshold:188|time:20261109-1400');
  const listing = hip4Listings(meta, events).find((l) => l.event.markets[l.leg].outcome === 3101);
  assert.equal(listing.venue, 'out');
  assert.match(listing.terms.rules, /^binaryPrice#perp:SOL\|priceDescription:SOL-USDC perp mark\|seconds:60\|threshold:188\|time:/);
  assert.equal(listing.terms.source, 'SOL-USDC perp mark');
  assert.equal(hip4Venue('out'), 'Hyperliquid · out');
  assert.equal(hip4Venue(null), 'Hyperliquid');
});

test('both sides on Hyperliquid: fees known, the figure after them shown — none on the buy, Hyperliquid’s on a win', () => {
  const fees = hip4Fees(1);
  assert.equal(fees.buy, 0, 'a buy pays no builder: Hyperliquid pays builders on outcome sales only');
  assert.equal(fees.settle, settleRate(1));
  const { pairs } = hip4Pairs(hip4Listings(meta, events), held);
  const sol = pairs.find((p) => p.key.includes(coin(3101)));
  assert.equal(sol.div.kind, 'gap');
  assert.ok(Math.abs(sol.gap - 0.08) < 1e-9);
  assert.equal(typeof sol.div.net, 'number');
  assert.ok(sol.div.net < sol.div.across, 'fees take from the books’ room');
  assert.equal(sol.alertable, true);
  /* A thin side: no gap. */
  const eth = pairs.find((p) => p.key.includes(coin(3301)));
  assert.deepEqual(eth.div, { kind: 'thin', thin: [1], stale: [] });
  assert.equal(eth.gap, null);
});

/* ------------------------------------------------------------- AGG's matched markets */

test('AGG’s pairs: one event only where AGG states the settlement alike, names the sibling’s Yes, and the figures agree', () => {
  const { pairs, similar } = aggPairs(fixture.pairs, NOW, NOW);
  assert.deepEqual(pairKeys(pairs), ['agg:pm-fed-hold|k-fed-hold', 'agg:pm-film-x|l-film-x', 'agg:pm-lol|hl-lol']);
  const why = Object.fromEntries(similar.map((s) => [s.key, { differ: s.differ, unknown: s.unknown, notes: s.notes }]));
  /* A different price source, in AGG's own words. */
  assert.deepEqual(why['agg:pm-btc-110|k-btc-110'], { differ: ['source', 'rules'], unknown: [], notes: ['Different price sources — Polymarket: Binance BTC/USDT 1-minute candle close · Kalshi: CF Benchmarks BRTI 60-second average'] });
  /* AGG says alike, but one venue asks whether Bitcoin reaches a level by a day and the other whether it is above it at 5pm. */
  assert.deepEqual(why['agg:pm-btc-dec|k-btc-dec'].differ, ['question']);
  /* AGG says alike, but the venues ask about different levels: the figures catch it. */
  assert.deepEqual(why['agg:pm-cpi-30|k-cpi-31'].differ, ['question']);
  /* AGG states no settlement and names no sibling outcome: not known, not compared. */
  assert.deepEqual(why['agg:pm-mayor-a|k-mayor-a'], { differ: [], unknown: ['outcome', 'time', 'source', 'rules'], notes: [] });
  /* The sibling's Eagles is its second outcome: never turned round into a match. */
  assert.deepEqual(why['agg:pm-nfl|k-nfl'].differ, ['outcome']);
});

test('an AGG pair has no figure after fees: a venue states its fees only in a quote', () => {
  const { pairs } = aggPairs(fixture.pairs, NOW, NOW);
  const fed = pairs.find((p) => p.key === 'agg:pm-fed-hold|k-fed-hold');
  assert.equal(fed.div.kind, 'gap');
  assert.equal(fed.div.net, null);
  assert.ok(Math.abs(fed.gap - 0.045) < 1e-9);
  assert.equal(fed.shared, fixture.pairs[0].settlement.shared);
  assert.deepEqual(fed.venues, ['Polymarket', 'Kalshi']);
  assert.equal(fed.cls, 'economics');
  assert.equal(fed.alertable, false, 'a rate decision is not an asset’s price');
  const film = pairs.find((p) => p.key === 'agg:pm-film-x|l-film-x');
  assert.deepEqual(film.div, { kind: 'thin', thin: [1], stale: [] });
});

test('the first twins: reach against above at a time, above against below, a year apart, months in words', () => {
  const [fed] = fixture.pairs;
  const asking = (a, b) => ({ ...fed, venues: [{ ...fed.venues[0], question: a }, { ...fed.venues[1], question: b }] });
  const q = (a, b) => aggCheck(asking(a, b)).question;
  assert.equal(q('Will Bitcoin reach $110k by Dec 31?', 'Bitcoin above $110k on Dec 31 at 5pm?'), false);
  assert.equal(q('Bitcoin above $110,000 on December 31?', 'Bitcoin below $110,000 on December 31?'), false);
  assert.equal(q('Bitcoin above $110,000 on December 31?', 'BTC above 110k on Dec 31, 2026?'), true, 'a year one side leaves out');
  assert.equal(q('Bitcoin above $110,000 on December 31, 2025?', 'BTC above 110k on Dec 31, 2026?'), false);
  assert.equal(q('Bitcoin above $110,000 in December?', 'Bitcoin above $110,000 in November?'), false, 'months in words are figures');
});

test('the second twins: «cut in March» against «by March», 12:00 PM ET against 12pm UTC — with AGG saying nothing differs', () => {
  const [fed] = fixture.pairs;
  const asking = (a, b) => ({ ...fed, settlement: { shared: 'Both settle on the same statement.', differences: [] }, venues: [{ ...fed.venues[0], question: a }, { ...fed.venues[1], question: b }] });
  const same = (a, b) => verdict(aggCheck(asking(a, b))).same;
  assert.equal(same('Will the Fed cut in March?', 'Will the Fed cut by March?'), false);
  assert.equal(same('Bitcoin above $100k at 12:00 PM ET?', 'Bitcoin above $100k at 12pm UTC?'), false);
  assert.equal(same('Bitcoin above $100k at 12:00 PM EST?', 'Bitcoin above $100k at 12pm Eastern Time?'), true);
  assert.equal(same('Will the Fed cut in March?', 'Fed rate cut during March 2027?'), true);
});

test('settlement read venue by venue: what AGG says of each of the two, and rules a venue does not state', () => {
  const [fed] = fixture.pairs;
  const differing = (perVenue) => ({ ...fed, settlement: { shared: 'x', differences: [{ type: 'resolution_source', title: 'Sources', summary: null, perVenue }] } });
  /* Both venues named with the same words: no difference between these two. */
  assert.deepEqual(aggCheck(differing({ polymarket: 'FOMC statement', kalshi: ' fomc  statement ' })), { question: true, outcome: true, time: true, source: true, rules: true });
  /* Named with different words: a difference of its kind. */
  assert.equal(aggCheck(differing({ polymarket: 'FOMC statement', kalshi: 'Fed press release' })).source, false);
  /* The difference is about a third venue and one of these two: not known for this pair. */
  const third = aggCheck(differing({ polymarket: 'FOMC statement', limitless: 'Reuters' }));
  assert.deepEqual([third.source, third.rules], [null, null]);
  assert.equal(verdict(third).same, false);
  /* A difference that names no venue stands for all. */
  assert.equal(aggCheck(differing({})).source, false);
  /* One venue states no rules: the rules are not known. */
  const noRules = { ...fed, venues: [fed.venues[0], { ...fed.venues[1], rules: null }] };
  assert.equal(aggCheck(noRules).rules, null);
  assert.equal(verdict(aggCheck(noRules)).same, false);
});

test('AGG’s tops as of when the venues stated them: older than a minute, not read; the read gone stale is never watched', () => {
  const [fed] = fixture.pairs;
  const now = NOW;
  const fresh = { ...fed, venues: [{ ...fed.venues[0], at: now - 10_000 }, { ...fed.venues[1], at: now - 20_000 }] };
  const row = aggPairs([fresh], now).pairs[0];
  assert.equal(row.div.kind, 'gap');
  assert.equal(row.asOf, now - 20_000);
  const old = aggPairs([{ ...fresh, venues: [fresh.venues[0], { ...fresh.venues[1], at: now - STALE_MS - 1_000 }] }], now).pairs[0];
  assert.deepEqual(old.div, { kind: 'thin', thin: [1], stale: [1] });
  /* No time of AGG's own: as old as the read. */
  assert.equal(aggPairs([fed], now, now - STALE_MS - 1_000).pairs[0].div.kind, 'thin');
  /* A read as old as the radar's own delays allow — cache, edge, a hidden page's minute — is still read. */
  assert.equal(aggPairs([fed], now, now - 80_000).pairs[0].div.kind, 'gap');
  assert.equal(aggPairs([fed], now, now - 5_000).pairs[0].div.kind, 'gap');
});

test('AGG’s check, term by term', () => {
  const [fed, btc] = fixture.pairs;
  assert.deepEqual(aggCheck(fed), { question: true, outcome: true, time: true, source: true, rules: true });
  assert.deepEqual(aggCheck(btc), { question: true, outcome: true, time: true, source: false, rules: false });
  assert.deepEqual(aggCheck({ ...fed, settlement: { shared: 'x', differences: [{ type: 'deadline', title: 'Different closing times', summary: null }] } }), { question: true, outcome: true, time: false, source: true, rules: false });
  assert.equal(aggCheck({ ...fed, venues: [fed.venues[0], { ...fed.venues[1], question: null }] }).question, null);
  assert.equal(verdict(aggCheck({ ...fed, venues: [fed.venues[0], { ...fed.venues[1], yes: { ...fed.venues[1].yes, label: 'No' } }] })).same, false);
});

/* ------------------------------------------------------------- Hyperliquid against AGG */

test('Hyperliquid’s event beside AGG’s look-alike: named as similar, never compared', () => {
  const twins = crossTwins(events, AGG_EVENTS);
  const by = Object.fromEntries(twins.map((t) => [t.key, t]));
  const btc = twins.filter((t) => t.key.endsWith('|agg:ev-btc'));
  assert.equal(btc.length, 2, 'both of Hyperliquid’s BTC above $110,000 tomorrow');
  for (const t of btc) assert.deepEqual([t.differ, t.unknown], [[], ['source', 'rules']]);
  const nfl = twins.find((t) => t.key.endsWith('|agg:ev-nfl'));
  assert.ok(nfl, 'the same game on Hyperliquid and through AGG');
  assert.deepEqual(nfl.differ, ['time']);
  assert.ok(!Object.keys(by).some((k) => k.includes('ev-fed') || k.includes('ev-film')));
});

/* ------------------------------------------------------------- event against perp */

test('a price event against its perp: the model at the perp’s price and volatility; a thin event book, no gap', () => {
  const prices = { SOL: 186.4, BTC: 109_250, ETH: 3_871, 'xyz:SP500': 6_845, HYPE: 47.3 };
  const vols = { SOL: { vol: 0.7, at: NOW }, BTC: { vol: 0.45, at: NOW }, ETH: { vol: 0.6, at: NOW }, 'xyz:SP500': { vol: 0.18, at: NOW } };
  const rows = perpRows(events, tops, prices, vols, NOW);
  const sol = rows.find((r) => r.key === `perp:${coin(3101)}`);
  assert.equal(sol.perp, 'SOL');
  assert.equal(sol.level, 188);
  assert.equal(sol.model, perpChance({ price: 186.4, level: 188, msLeft: 50 * 3_600_000, vol: 0.7 }));
  assert.ok(Math.abs(sol.gap - Math.abs(0.42 - sol.model)) < 1e-9);
  assert.equal(sol.alertable, true);
  const spx = rows.find((r) => r.key === `perp:${coin(3501)}`);
  assert.equal(spx.cls, 'markets');
  assert.equal(spx.alertable, true);
  /* A perp whose volatility is not read yet: no model, no gap. */
  const hype = rows.find((r) => r.key === `perp:${coin(3601)}`);
  assert.equal(hype.model, null);
  assert.equal(hype.gap, null);
  /* Thin: the ETH event on its second venue. */
  assert.equal(rows.find((r) => r.key === `perp:${coin(3302)}`).reading, null);
  /* Past events are not modelled: the fixture's own of 2 November. */
  assert.ok(!rows.some((r) => r.key === `perp:${coin(6297)}`));
});

/* ------------------------------------------------------------- all of it */

test('the radar in one: pairs by gap, thin last; a watch sees pairs of venues on an asset’s price, the model only when asked', () => {
  const rows = radarRows({ meta, events: [...events, ...AGG_EVENTS], held, agg: fixture.pairs, aggAt: NOW, prices: { SOL: 186.4 }, vols: { SOL: { vol: 0.7, at: NOW } }, now: NOW });
  const gaps = rows.pairs.map((p) => p.gap);
  assert.deepEqual(gaps.slice(0, 3).map((g) => Math.round(g * 1000)), [80, 45, 30]);
  assert.deepEqual(gaps.slice(3), [null, null]);
  assert.equal(rows.aggStale, false);
  const keys = watched(rows, NOW).map((w) => w.key);
  assert.deepEqual(keys.sort(), [`hl:${coin(3101)}|${coin(3102)}`, `hl:${coin(3301)}|${coin(3302)}`], 'the pairs of venues on an asset’s price (a thin one with no gap), not the model');
  const withModel = watched(rows, NOW, true).map((w) => w.key);
  assert.ok(withModel.includes(`perp:${coin(3101)}`), 'the model, when asked');
  assert.ok(!withModel.some((k) => k.startsWith('agg:')), 'the rate decision and the film are no asset’s price');
  /* Within 15 minutes of its end a row is not watched. */
  const late = watched(rows, NOW + 50 * 3_600_000 - 10 * 60_000).map((w) => w.key);
  assert.ok(!late.includes(`hl:${coin(3101)}|${coin(3102)}`), 'SOL ends in ten minutes: left out');
  assert.ok(late.includes(`hl:${coin(3301)}|${coin(3302)}`), 'ETH ends in a day: still watched');
  assert.ok(rows.similar.length >= 9);
  /* A look-alike across Hyperliquid and AGG names Hyperliquid's own venue. */
  assert.deepEqual(rows.similar.filter((r) => r.key.endsWith('|agg:ev-btc')).map((r) => r.venues[0]).sort(), ['Hyperliquid', 'Hyperliquid · out']);
});

test('AGG read over a minute ago: its pairs shown, never watched', () => {
  const btcPair = { ...fixture.pairs[0], category: 'Crypto', title: 'Bitcoin hold', closesAt: new Date(NOW + 86_400_000).toISOString() };
  const fresh = radarRows({ meta: null, events: [], held: { tops: {}, books: {} }, agg: [btcPair], aggAt: NOW, prices: {}, vols: {}, now: NOW });
  assert.deepEqual(watched(fresh, NOW).map((w) => w.key), ['agg:pm-fed-hold|k-fed-hold']);
  const stale = radarRows({ meta: null, events: [], held: { tops: {}, books: {} }, agg: [btcPair], aggAt: NOW - STALE_MS - 1_000, prices: {}, vols: {}, now: NOW });
  assert.equal(stale.aggStale, true);
  assert.equal(stale.pairs.length, 1);
  assert.deepEqual(watched(stale, NOW), []);
});

test('a device’s clock minutes off the server’s: the skew from the answer’s own Date and Age', () => {
  const server = Date.parse('2026-11-07T12:00:00.000Z');
  /* The device three minutes fast: the server's clock is three minutes behind it. */
  assert.equal(clockSkew('Sat, 07 Nov 2026 12:00:00 GMT', null, server + 180_000), -180_000 + 500);
  /* An answer a cache held for 8 s was made 8 s before the Date it carries says it was sent… plus those 8 s. */
  assert.equal(clockSkew('Sat, 07 Nov 2026 12:00:00 GMT', '8', server + 8_000), 500);
  assert.equal(clockSkew(null, null, server), 0);
  assert.equal(clockSkew('not a date', '3', server), 0);
});

test('every age by the server’s clock: a phone three minutes fast keeps AGG fresh, one three minutes slow sees it stale', () => {
  const server = NOW;
  const [fed] = fixture.pairs;
  const fresh = { ...fed, venues: [{ ...fed.venues[0], at: server - 20_000 }, { ...fed.venues[1], at: server - 30_000 }] };
  const input = (deviceNow, skew, aggAt) => ({ meta: null, events: [], held: { tops: {}, books: {} }, agg: [fresh], aggAt, skew, prices: {}, vols: {}, now: deviceNow });
  /* Read 30 s ago by the server; the device three minutes fast. Without the skew it would read 3½ minutes: stale. */
  const fast = radarRows(input(server + 180_000, -180_000, server - 30_000));
  assert.equal(fast.aggStale, false);
  assert.equal(fast.pairs[0].div.kind, 'gap');
  assert.equal(radarRows(input(server + 180_000, 0, server - 30_000)).aggStale, true, 'the device’s own clock alone would call it stale');
  /* Read four minutes ago by the server, its prices as old; the device three minutes slow. Without the skew: one minute, fresh. */
  const old = { ...fed, venues: [{ ...fed.venues[0], at: server - 240_000 }, { ...fed.venues[1], at: server - 240_000 }] };
  const slow = radarRows({ ...input(server - 180_000, 180_000, server - 240_000), agg: [old] });
  assert.equal(slow.aggStale, true);
  assert.equal(slow.pairs[0].div.kind, 'thin');
  assert.deepEqual(watched(slow, server - 180_000), []);
  assert.equal(radarRows({ ...input(server - 180_000, 0, server - 240_000), agg: [old] }).pairs[0].div.kind, 'gap', 'the device’s own clock alone would call it fresh');
  /* The same reading for the board's notice. */
  assert.equal(aggStaleAt(server - 30_000, server + 180_000, -180_000), false);
  assert.equal(aggStaleAt(server - 240_000, server - 180_000, 180_000), true);
  assert.equal(aggStaleAt(null, server, 0), false);
});

test('«cut by 25 bps» and «as reported by Binance» are no deadline: AGG’s pair stands as one event', () => {
  const [fed] = fixture.pairs;
  const asking = (a, b) => ({ ...fed, settlement: { shared: 'Both settle alike.', differences: [] }, venues: [{ ...fed.venues[0], question: a }, { ...fed.venues[1], question: b }] });
  const same = (a, b) => verdict(aggCheck(asking(a, b))).same;
  assert.equal(same('Will the Fed cut by 25 bps in March?', 'Will the Fed cut 25 bps in March?'), true);
  assert.equal(same('Bitcoin above $100k at 12pm ET, as reported by Binance?', 'Bitcoin above $100k at 12pm ET per Binance?'), true);
  assert.equal(same('Will the Fed cut by March?', 'Will the Fed cut in March?'), false);
});

test('the same site named by both venues as where the result is read: one event — but never for a price, nor for any other difference', () => {
  const lol = fixture.pairs.find((p) => p.eventId === 'agg:ev-lol');
  /* As live AGG answered on rxn.gg: Polymarket and Hyperliquid name gol.gg in their own words. */
  assert.equal(verdict(aggCheck(lol)).same, true);
  const row = aggPairs([lol], NOW, NOW).pairs[0];
  assert.deepEqual(row.sites, ['gol.gg']);
  assert.deepEqual(row.venues, ['Polymarket', 'Hyperliquid']);
  assert.equal(row.alertable, false, 'a game is no asset’s price');
  const differing = (perVenue, extra = []) => ({ ...lol, settlement: { ...lol.settlement, differences: [{ ...lol.settlement.differences[0], perVenue }, ...extra] } });
  /* Different sites: a different source. */
  const other = aggCheck(differing({ polymarket: 'Official info from https://gol.gg', hyperliquid: 'lolesports.com official record' }));
  assert.deepEqual([other.source, other.rules], [false, false]);
  /* No site named on one side: the words alone decide, and they differ. */
  assert.equal(aggCheck(differing({ polymarket: 'gol.gg', hyperliquid: 'the official league record' })).source, false);
  /* One of the two venues not named: not known. */
  assert.equal(aggCheck(differing({ polymarket: 'gol.gg' })).source, null);
  /* The same site, but another difference besides: that one still stands. */
  const late = aggCheck(differing(lol.settlement.differences[0].perVenue, [{ type: 'resolution_deadline', title: 'Different deadlines', summary: null, perVenue: { polymarket: 'Dec 31', hyperliquid: 'Jan 7' } }]));
  assert.deepEqual([late.source, late.time, late.rules], [true, false, false]);
  /* A price's level: the same exchange's site is no proof of the same candle, pair or average. */
  const price = { ...lol, venues: [{ ...lol.venues[0], question: 'Bitcoin above $110,000 at noon?' }, { ...lol.venues[1], question: 'Bitcoin above $110,000 at noon?' }], settlement: { shared: 'x', differences: [{ type: 'resolution_source', title: 'Source', summary: null, perVenue: { polymarket: 'binance.com BTC/USDT 1-minute candle close', hyperliquid: 'binance.com BTC/USDT spot price' } }] } };
  assert.equal(aggCheck(price).source, false);
  assert.deepEqual(sharedSites(price), []);
});

test('the narrowing: a condition one venue adds, another result, a price whatever its words — never the same source', () => {
  const lol = fixture.pairs.find((p) => p.eventId === 'agg:ev-lol');
  const withSources = (polymarket, hyperliquid, extra = {}) => ({ ...lol, ...extra, settlement: { ...lol.settlement, differences: [{ ...lol.settlement.differences[0], perVenue: { polymarket, hyperliquid } }] } });
  /* The live pair stays one event. */
  assert.equal(verdict(aggCheck(lol)).same, true);
  /* «if the series is postponed past 7 days, resolves 50-50» is a rule the other venue does not state. */
  assert.equal(aggCheck(withSources('Per gol.gg; if the series is postponed past 7 days, resolves 50-50', 'gol.gg official record')).source, false);
  /* A map's result is not the series'. */
  assert.equal(aggCheck(withSources('gol.gg result of map 1', 'gol.gg series result')).source, false);
  /* Crypto: «Bitcoin price on Dec 31?» names no level, yet one exchange's site reads by different candles. */
  const btc = withSources('binance.com BTC/USDT 1-minute candle close', 'binance.com BTC/USDT 1-minute candle close', {
    category: 'Crypto',
    venues: [{ ...lol.venues[0], question: 'Bitcoin price on Dec 31?' }, { ...lol.venues[1], question: 'Bitcoin price on Dec 31?' }],
  });
  const crypto = aggCheck(withSources('Per binance.com, the 1-minute candle close', 'binance.com daily close', btc));
  assert.equal(crypto.source, false);
  /* The same words on both — no difference at all, as before, whatever the class. */
  assert.equal(aggCheck(btc).source, true);
  /* Markets too. */
  assert.equal(aggCheck(withSources('Official info from https://nasdaq.com', 'nasdaq.com official record', { category: 'Stocks' })).source, false);
  assert.deepEqual(sharedSites(withSources('Official info from https://gol.gg', 'gol.gg official record', { category: 'Stocks' })), []);
});
