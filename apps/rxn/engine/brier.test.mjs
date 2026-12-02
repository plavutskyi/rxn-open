import assert from 'node:assert/strict';
import test from 'node:test';

import {
  COIN_FLIP,
  CROWD_MIN,
  CROWD_SUM_MIN,
  DAY_MS,
  EDGE_LEAD_MS,
  EDGE_MIN_USD,
  EDGE_OPEN,
  LEAGUE_MIN_MARKETS,
  LEAGUE_MIN_SPAN_MS,
  LEAGUE_WINDOW_MS,
  accuracyOf,
  beatOf,
  brierOf,
  crowdOf,
  crowdSumOf,
  edgeScoreOf,
  edgesOf,
  judgeOf,
  meanOf,
  namedFits,
  progressOf,
  qualifies,
  rankEdgeOf,
  rankOf,
  scoreOf,
  settlementsOf,
  statusOf,
} from './brier.ts';
import { OUTCOME_OPEN } from './daily-call.ts';

const NOW = Date.parse('2026-11-18T12:00:00Z');
const HOUR = 3_600_000;
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-12, `${a} ≠ ${b}`);

/** `n` forecasts a day apart ending yesterday, each on its own market, and their results. */
function record(n, p, o, { gapMs = DAY_MS, marketP = null, from = 1 } = {}) {
  const forecasts = [];
  const results = [];
  for (let i = 0; i < n; i++) {
    const at = NOW - DAY_MS - i * gapMs;
    forecasts.push({ market: from + i, p: typeof p === 'function' ? p(i) : p, at, marketP: typeof marketP === 'function' ? marketP(i) : marketP });
    results.push({ market: from + i, o: typeof o === 'function' ? o(i) : o, at: at + HOUR });
  }
  return { forecasts, results };
}

/* ------------------------------------------------------------------ the free league */

test('a forecast sure and right scores 0 — perfect', () => {
  assert.equal(brierOf(1, 1), 0);
  assert.equal(brierOf(0, 0), 0);
  const { forecasts, results } = record(12, 1, 1, { gapMs: 2 * DAY_MS });
  assert.equal(scoreOf(forecasts, results, NOW).brier, 0);
});

test('always 50 % scores 0.25 — a coin flip — whatever happens', () => {
  assert.equal(COIN_FLIP, 0.25);
  assert.equal(brierOf(0.5, 1), 0.25);
  assert.equal(brierOf(0.5, 0), 0.25);
  const { forecasts, results } = record(12, 0.5, (i) => i % 2, { gapMs: 2 * DAY_MS });
  close(scoreOf(forecasts, results, NOW).brier, 0.25);
});

test('sure and wrong scores 1; the square of the distance in between', () => {
  assert.equal(brierOf(1, 0), 1);
  close(brierOf(0.7, 1), 0.09);
  close(brierOf(0.7, 0), 0.49);
  assert.equal(brierOf(1.2, 1), null);
  assert.equal(brierOf(0.5, Number.NaN), null);
  assert.equal(meanOf([]), null);
});

test('the league opens at 10 settled markets over at least 3 weeks', () => {
  assert.equal(LEAGUE_MIN_MARKETS, 10);
  assert.equal(LEAGUE_MIN_SPAN_MS, 21 * DAY_MS);
  assert.equal(qualifies(10, 21 * DAY_MS), true);
  assert.equal(qualifies(9, 60 * DAY_MS), false);
  assert.equal(qualifies(40, 21 * DAY_MS - 1), false);

  // 10 markets, a forecast every 2 days: 18 days from the first to the last — not yet.
  const short = record(10, 0.8, 1, { gapMs: 2 * DAY_MS, marketP: 0.6 });
  const s1 = scoreOf(short.forecasts, short.results, NOW);
  assert.equal(s1.n, 10);
  assert.equal(s1.spanMs, 18 * DAY_MS);
  assert.equal(s1.qualifies, false);
  assert.deepEqual(progressOf(s1), { markets: 0, days: 3 });

  // 10 markets, 7 days apart: 63 days — in.
  const long = record(10, 0.8, 1, { gapMs: 7 * DAY_MS, marketP: 0.6 });
  assert.equal(scoreOf(long.forecasts, long.results, NOW).qualifies, true);

  // 9 settled and 1 still pending over 9 weeks — not yet: a pending market is no market.
  const nine = record(10, 0.8, 1, { gapMs: 7 * DAY_MS, marketP: 0.6 });
  const s3 = scoreOf(nine.forecasts, nine.results.slice(1), NOW);
  assert.equal(s3.n, 9);
  assert.equal(s3.pending, 1);
  assert.equal(s3.qualifies, false);
  assert.deepEqual(progressOf(s3), { markets: 1, days: 0 });

  // Twenty markets in one day: many, but not three weeks.
  const burst = record(20, 0.8, 1, { gapMs: 60_000, marketP: 0.6 });
  assert.equal(scoreOf(burst.forecasts, burst.results, NOW).qualifies, false);
});

test('one forecast a market — the first named; outside the window or in the future counts for nothing', () => {
  const forecasts = [
    { market: 1, p: 0.9, at: NOW - 3 * DAY_MS, marketP: 0.5 },
    { market: 1, p: 0.1, at: NOW - 2 * DAY_MS, marketP: 0.5 },
    { market: 2, p: 0.9, at: NOW - LEAGUE_WINDOW_MS - 1, marketP: 0.5 },
    { market: 3, p: 0.9, at: NOW + 1, marketP: 0.5 },
  ];
  const results = [
    { market: 1, o: 1, at: NOW },
    { market: 2, o: 1, at: NOW },
    { market: 3, o: 1, at: NOW },
  ];
  const s = scoreOf(forecasts, results, NOW);
  assert.equal(s.n, 1);
  close(s.brier, 0.01);
  close(s.marketBrier, 0.25);
  close(s.beat, 0.25 - 0.01);
});

test('a forecast is judged by the engine: outside the 13-week window it is not scored; a void market is said void', () => {
  const f = { market: 9, p: 0.7, at: NOW - 10 * DAY_MS, marketP: 0.5 };
  const won = { market: 9, o: 1, at: NOW - 9 * DAY_MS };
  const j = judgeOf(f, won, NOW);
  close(j.brier, 0.09);
  close(j.marketBrier, 0.25);
  assert.equal(j.void, false);
  // The same forecast fourteen weeks on: its result stands, its score no longer does.
  const late = judgeOf(f, won, f.at + LEAGUE_WINDOW_MS + 1);
  assert.equal(late.o, 1);
  assert.equal(late.brier, null);
  assert.deepEqual(judgeOf(f, null, NOW), { o: null, brier: null, marketBrier: null, void: false });
  assert.deepEqual(judgeOf(f, { market: 9, o: null, at: NOW }, NOW), { o: null, brier: null, marketBrier: null, void: true });
});

test('a void market — settled at a fraction, or never — counts for nothing: neither scored nor pending', () => {
  const { forecasts, results } = record(12, 0.8, 1, { gapMs: 2 * DAY_MS, marketP: 0.6 });
  results[0] = { ...results[0], o: null };
  const s = scoreOf(forecasts, results, NOW);
  assert.equal(s.n, 11);
  assert.equal(s.voided, 1);
  assert.equal(s.pending, 0);
  // The venue paying the first side half a share is no result: void.
  assert.deepEqual(settlementsOf([{ market: 5, side: 0, dir: 'Settlement', px: 0.5, sz: 4, time: NOW }]), [{ market: 5, o: null, at: NOW }]);
  assert.equal(crowdOf(Array.from({ length: 12 }, (_, i) => ({ market: 5, p: 0.5, at: NOW - i, marketP: 0.5 })), { market: 5, o: null, at: NOW }), null);
});

test('the beat of the market: the market’s Brier minus one’s own on the same markets; nothing without the market’s', () => {
  close(beatOf(0.16, 0.25), 0.09);
  assert.equal(beatOf(0.0025, 0.0025), 0);
  assert.ok(beatOf(0.3, 0.25) < 0);
  assert.equal(beatOf(0.1, null), null);
  // The market perfect and the forecaster not: behind it, never undefined.
  close(beatOf(0.01, 0), -0.01);
  const stamped = record(12, 0.8, 1, { gapMs: 2 * DAY_MS, marketP: 0.6 });
  const s = scoreOf(stamped.forecasts, stamped.results, NOW);
  close(s.brier, 0.04);
  close(s.marketBrier, 0.16);
  close(s.beat, 0.12);
  const mixed = record(12, 0.8, 1, { gapMs: 2 * DAY_MS, marketP: (i) => (i === 0 ? null : 0.6) });
  const m = scoreOf(mixed.forecasts, mixed.results, NOW);
  assert.equal(m.marketBrier, null);
  assert.equal(m.beat, null);
});

test('the free table ranks by the beat: copying the market on one-sided markets stands below beating it on 50/50 ones', () => {
  // A copier names the market's 95 % on markets that went the favourite's way: Brier 0.0025 — and nothing beaten.
  const copier = record(12, 0.95, 1, { gapMs: 2 * DAY_MS, marketP: 0.95 });
  // A forecaster who beat 50/50 markets: 60 % on each, every one went their way. Brier 0.16 — far worse raw, far better than the market.
  const sharp = record(12, 0.6, 1, { gapMs: 2 * DAY_MS, marketP: 0.5, from: 100 });
  // One worse than the market.
  const worse = record(12, 0.4, 1, { gapMs: 2 * DAY_MS, marketP: 0.5, from: 200 });
  // Too few markets.
  const few = record(3, 0.99, 1, { gapMs: 2 * DAY_MS, marketP: 0.5, from: 300 });
  // No market stamped: nothing to beat, no place.
  const blind = record(12, 0.9, 1, { gapMs: 2 * DAY_MS, from: 400 });
  const rows = [
    { id: 'copier', score: scoreOf(copier.forecasts, copier.results, NOW) },
    { id: 'worse', score: scoreOf(worse.forecasts, worse.results, NOW) },
    { id: 'few', score: scoreOf(few.forecasts, few.results, NOW) },
    { id: 'sharp', score: scoreOf(sharp.forecasts, sharp.results, NOW) },
    { id: 'blind', score: scoreOf(blind.forecasts, blind.results, NOW) },
  ];
  const copierScore = rows[0].score;
  close(copierScore.brier, 0.0025);
  close(copierScore.beat, 0);
  const ranked = rankOf(rows);
  assert.deepEqual(
    ranked.map((r) => r.id),
    ['sharp', 'copier', 'worse'],
  );
  close(ranked[0].score.beat, 0.09);
  // The raw Brier stands beside the beat: the copier's is the lowest.
  assert.ok(ranked[1].score.brier < ranked[0].score.brier);
});

test('picking easy markets lifts nothing: 99 % on ten favourites at 95 % that all came in stays below a real beat on 50/50 ones', () => {
  // By the market's own odds all ten come in six times in ten (0.95¹⁰ ≈ 0.60): the luckiest pick of easy markets.
  const picker = record(10, 0.99, 1, { gapMs: 3 * DAY_MS, marketP: 0.95 });
  const sharp = record(10, 0.6, 1, { gapMs: 3 * DAY_MS, marketP: 0.5, from: 100 });
  const p = scoreOf(picker.forecasts, picker.results, NOW);
  const s = scoreOf(sharp.forecasts, sharp.results, NOW);
  assert.ok(p.qualifies && s.qualifies);
  // A ratio of the two Briers would read the picker as +96 % against the sharp one's +36 %; the difference does not.
  close(1 - p.brier / p.marketBrier, 0.96);
  close(p.beat, 0.0025 - 0.0001);
  close(s.beat, 0.09);
  assert.deepEqual(rankOf([{ id: 'picker', score: p }, { id: 'sharp', score: s }]).map((r) => r.id), ['sharp', 'picker']);
  // And the one favourite in twenty that does not come in costs the picker far more than all the others won.
  const missed = record(10, 0.99, (i) => (i === 4 ? 0 : 1), { gapMs: 3 * DAY_MS, marketP: 0.95 });
  assert.ok(scoreOf(missed.forecasts, missed.results, NOW).beat < 0);
});

/* ------------------------------------------------------------------ the crowd */

test('the crowd against the market: from 10 forecasts a market, the n said; the tally from 5 markets', () => {
  assert.equal(CROWD_MIN, 10);
  assert.equal(CROWD_SUM_MIN, 5);
  const result = { market: 7, o: 1, at: NOW };
  const forecasts = Array.from({ length: 10 }, (_, i) => ({ market: 7, p: [0.6, 0.7, 0.8][i % 3], at: NOW - (i + 1) * HOUR, marketP: [0.5, 0.55, 0.6][i % 3] }));
  forecasts.push({ market: 8, p: 0.1, at: NOW - DAY_MS, marketP: 0.6 });
  const c = crowdOf(forecasts, result);
  assert.equal(c.n, 10);
  close(c.crowdP, (4 * 0.6 + 3 * 0.7 + 3 * 0.8) / 10);
  close(c.marketP, (4 * 0.5 + 3 * 0.55 + 3 * 0.6) / 10);
  assert.equal(c.closer, 'crowd');
  assert.equal(crowdOf(forecasts, { market: 7, o: 0, at: NOW }).closer, 'market');
  // Nine forecasts say nothing.
  assert.equal(crowdOf(forecasts.slice(1), result), null);
  // The tally: four markets are too few to say who comes closer more often; five are enough.
  const crowds = Array.from({ length: 5 }, (_, i) => ({ ...c, market: i }));
  assert.equal(crowdSumOf(crowds.slice(0, 4)), null);
  assert.deepEqual(crowdSumOf(crowds), { markets: 5, crowd: 5, market: 0 });
});

/* ------------------------------------------------------------------ the money league */

const T0 = NOW - 30 * DAY_MS;
const buy = (market, side, px, sz, time) => ({ market, side, dir: 'Buy', px, sz, time });
const sell = (market, side, px, sz, time) => ({ market, side, dir: 'Sell', px, sz, time });
const settle = (market, side, px, sz, time) => ({ market, side, dir: 'Settlement', px, sz, time });

test('the edge of a buy: what its side paid minus what was paid — a winning Yes at 0.30 is +0.70, a losing one −0.30', () => {
  const won = edgesOf([buy(200, 0, 0.3, 20, T0), settle(200, 0, 1, 20, T0 + DAY_MS)], [], NOW);
  close(won.edges[0].edge, 0.7);
  const lost = edgesOf([buy(200, 0, 0.3, 20, T0), settle(200, 0, 0, 20, T0 + DAY_MS)], [], NOW);
  close(lost.edges[0].edge, -0.3);
  // A No bought at 0.30 (Yes at 70 %), the market settled No: No paid 1 a share.
  const no = edgesOf([buy(201, 1, 0.3, 20, T0), settle(201, 1, 1, 20, T0 + DAY_MS)], [], NOW);
  close(no.edges[0].edge, 0.7);
  assert.equal(no.edges[0].o, 0);
  // A favourite that won pays little: Yes at 0.80, +0.20 — less than the long shot, never more.
  close(edgesOf([buy(202, 0, 0.8, 20, T0), settle(202, 0, 1, 20, T0 + DAY_MS)], [], NOW).edges[0].edge, 0.2);
  // Both sides bought at fair prices: no view, no edge.
  const both = edgesOf([buy(203, 0, 0.6, 20, T0), buy(203, 1, 0.4, 20, T0), settle(203, 0, 1, 20, T0 + DAY_MS), settle(203, 1, 0, 20, T0 + DAY_MS)], [], NOW);
  close(both.edges[0].edge, 0);
  // Two buys of one side: the mean a share.
  const two = edgesOf([buy(204, 0, 0.6, 10, T0), buy(204, 0, 0.7, 10, T0 + 1000), settle(204, 0, 1, 20, T0 + DAY_MS)], [], NOW);
  close(two.edges[0].edge, 0.35);
  assert.equal(two.edges[0].at, T0);
  close(two.edges[0].usd, 13);
});

test('no cherry-picking: buys past 5–95 %, within an hour of the due time or under $5 a market count for nothing', () => {
  assert.equal(EDGE_OPEN, OUTCOME_OPEN);
  assert.equal(EDGE_OPEN, 0.05);
  assert.equal(EDGE_LEAD_MS, HOUR);
  assert.equal(EDGE_MIN_USD, 5);
  // Ten buys at 0.97 just before the settle over 22 days: a «0.0009 and sharp» before — now nothing at all.
  const cherries = [];
  for (let i = 0; i < 10; i++) {
    const settledAt = NOW - (i * 22 * DAY_MS) / 9 - DAY_MS;
    cherries.push(buy(300 + i, 0, 0.97, 100, settledAt - 2 * HOUR), settle(300 + i, 0, 1, 100, settledAt));
  }
  const c = edgesOf(cherries, [], NOW);
  assert.equal(c.edges.length, 0);
  const cs = edgeScoreOf(c.edges, c.pending, NOW);
  assert.equal(cs.n, 0);
  assert.equal(statusOf(cs), null);
  assert.equal(rankEdgeOf([{ id: 'cherries', score: cs }]).length, 0);

  // At the bounds a buy counts; past them it does not.
  assert.equal(edgesOf([buy(310, 0, 0.95, 10, T0), settle(310, 0, 1, 10, T0 + DAY_MS)], [], NOW).edges.length, 1);
  assert.equal(edgesOf([buy(311, 1, 0.04, 200, T0), settle(311, 1, 1, 200, T0 + DAY_MS)], [], NOW).edges.length, 0);

  // Within the last hour before the market was due: not counted, though the settle came later.
  const due = T0 + DAY_MS;
  const late = edgesOf([buy(320, 0, 0.5, 20, due - 30 * 60_000), settle(320, 0, 1, 20, due + 10_000)], [], NOW, new Map([[320, due]]));
  assert.equal(late.edges.length, 0);
  // Without the due time, the settle stands for it.
  assert.equal(edgesOf([buy(321, 0, 0.5, 20, due - 30 * 60_000), settle(321, 0, 1, 20, due)], [], NOW).edges.length, 0);
  assert.equal(edgesOf([buy(322, 0, 0.5, 20, due - 2 * HOUR), settle(322, 0, 1, 20, due)], [], NOW).edges.length, 1);

  // Under $5 of counted buys on a market: nothing; the late buy does not make up the sum.
  assert.equal(edgesOf([buy(330, 0, 0.5, 9, T0), settle(330, 0, 1, 9, T0 + DAY_MS)], [], NOW).edges.length, 0);
  assert.equal(edgesOf([buy(331, 0, 0.5, 9, T0), buy(331, 0, 0.98, 100, T0 + DAY_MS - 2 * HOUR), settle(331, 0, 1, 109, T0 + DAY_MS)], [], NOW).edges.length, 0);
  assert.equal(edgesOf([buy(332, 0, 0.5, 10, T0), settle(332, 0, 1, 10, T0 + DAY_MS)], [], NOW).edges.length, 1);
});

test('a market sold out of before the settle counts by the result read elsewhere; without one it waits; void counts nothing', () => {
  const fills = [buy(400, 0, 0.6, 20, T0), sell(400, 0, 0.4, 20, T0 + HOUR)];
  const waiting = edgesOf(fills, [], NOW);
  assert.equal(waiting.edges.length, 0);
  assert.equal(waiting.pending, 1);
  // The league read the venue's settle in another wallet's fills: the buy is judged as if held.
  const judged = edgesOf(fills, [{ market: 400, o: 0, at: T0 + DAY_MS }], NOW);
  close(judged.edges[0].edge, -0.6);
  assert.equal(judged.pending, 0);
  assert.equal(edgesOf(fills, [{ market: 400, o: null, at: T0 + DAY_MS }], NOW).edges.length, 0);
  assert.equal(edgesOf(fills, [{ market: 400, o: null, at: T0 + DAY_MS }], NOW).pending, 0);
  // A settled market with no buys read (out of reach): a result, no edge.
  assert.deepEqual(settlementsOf([settle(401, 0, 0, 7, T0)]), [{ market: 401, o: 0, at: T0 }]);
  assert.equal(edgesOf([settle(401, 0, 0, 7, T0)], [], NOW).edges.length, 0);
});

test('a real settle in the venue’s shape (testnet): No bought at 0.88994, 6 of 13 sold, settled at 0 — edge −0.88994', () => {
  // `#258951`: outcome 25895, side 1 — the fills of a settle recorded on Hyperliquid's testnet.
  const fills = [
    { market: 25895, side: 1, dir: 'Settlement', px: 0, sz: 7, time: 1793588407600 },
    { market: 25895, side: 1, dir: 'Sell', px: 0.82994, sz: 6, time: 1793554816035 },
    { market: 25895, side: 1, dir: 'Buy', px: 0.88994, sz: 13, time: 1793554801055 },
  ];
  const at = 1793588407600 + DAY_MS;
  assert.deepEqual(settlementsOf(fills), [{ market: 25895, o: 1, at: 1793588407600 }]);
  const { edges } = edgesOf(fills, [], at);
  assert.equal(edges.length, 1);
  close(edges[0].edge, -0.88994);
  assert.equal(edges[0].shares, 13);
  assert.equal(edges[0].o, 1);
});

test('the money table: by the mean edge a market from 10 markets over 3 weeks; status by the edge, never by the price paid', () => {
  // A wallet buying favourites at 0.80 that win 80 % of the time: no edge, however often it is right.
  const fav = [];
  // A wallet buying 50/50 sides that win 60 % of the time: +0.10.
  const sharp = [];
  for (let i = 0; i < 20; i++) {
    const at = NOW - 60 * DAY_MS + i * 3 * DAY_MS;
    fav.push(buy(500 + i, 0, 0.8, 20, at), settle(500 + i, 0, i % 5 === 0 ? 0 : 1, 20, at + DAY_MS));
    sharp.push(buy(600 + i, 0, 0.5, 20, at), settle(600 + i, 0, i % 5 < 3 ? 1 : 0, 20, at + DAY_MS));
  }
  const favScore = (() => {
    const e = edgesOf(fav, [], NOW);
    return edgeScoreOf(e.edges, e.pending, NOW);
  })();
  const sharpScore = (() => {
    const e = edgesOf(sharp, [], NOW);
    return edgeScoreOf(e.edges, e.pending, NOW);
  })();
  assert.equal(favScore.n, 20);
  assert.ok(Math.abs(favScore.edge) < 1e-12);
  close(sharpScore.edge, 0.1);
  assert.equal(statusOf(favScore), null);
  assert.equal(statusOf(sharpScore), 'sharp');
  assert.deepEqual(
    rankEdgeOf([
      { id: 'fav', score: favScore },
      { id: 'sharp', score: sharpScore },
    ]).map((r) => r.id),
    ['sharp', 'fav'],
  );
  const at = (edge, q = true) => statusOf({ qualifies: q, edge });
  assert.equal(at(0.12), 'sharp');
  assert.equal(at(0.07), 'sound');
  assert.equal(at(0.01), 'fair');
  assert.equal(at(0), null);
  assert.equal(at(-0.2), null);
  assert.equal(at(0.3, false), null);
});

test('the money window: a market counts by its first counted buy within 13 weeks', () => {
  const old = edgesOf([buy(700, 0, 0.5, 20, NOW - LEAGUE_WINDOW_MS - DAY_MS), settle(700, 0, 1, 20, NOW - LEAGUE_WINDOW_MS)], [], NOW);
  assert.equal(old.edges.length, 0);
  const kept = edgesOf([buy(701, 0, 0.5, 20, NOW - 80 * DAY_MS), settle(701, 0, 1, 20, NOW - 79 * DAY_MS)], [], NOW);
  assert.equal(edgeScoreOf(kept.edges, 0, NOW).n, 1);
  // The same record read three weeks later: out of the window.
  assert.equal(edgeScoreOf(kept.edges, 0, NOW + 21 * DAY_MS).n, 0);
});

/* ------------------------------------------------------------------ the rest */

test('a named chance: a whole percent from 1 to 99', () => {
  assert.equal(namedFits(0.62), true);
  assert.equal(namedFits(0.01), true);
  assert.equal(namedFits(0.99), true);
  assert.equal(namedFits(0), false);
  assert.equal(namedFits(1), false);
  assert.equal(namedFits(0.625), false);
  assert.equal(namedFits('0.5'), false);
});

test('Daily Call apart: accuracy among the judged days, a flat day neither', () => {
  assert.deepEqual(accuracyOf(['hit', 'hit', 'miss', 'flat']), { hits: 2, misses: 1, flats: 1, share: 2 / 3 });
  assert.equal(accuracyOf(['flat']).share, null);
});
