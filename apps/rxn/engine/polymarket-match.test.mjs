import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findCrossVenuePairs, matchScore } from './polymarket-match.ts';

const NOW = Date.UTC(2026, 10, 30, 18, 0, 0);

test('cross-venue matcher pairs identical sports league winners and computes net edge after fees', () => {
  const hl = [
    {
      id: 'q198',
      coin: '#1000',
      venue: 'hl',
      title: '2026/2027 English Premier League winner',
      outcomeLabel: 'Arsenal',
      cls: 'sports',
      chance: 0.73,
      bestAsk: 0.732,
      bestBid: 0.728,
      volumeUsd: 1_070_000,
      closesAt: NOW + 180 * 86_400_000,
    },
  ];
  const pm = [
    {
      id: 'pm:epl-2026-2027',
      coin: 'pm:9911',
      venue: 'pm',
      title: 'English Premier League 2026/2027 Winner',
      outcomeLabel: 'Arsenal',
      cls: 'sports',
      chance: 0.67,
      bestAsk: 0.675,
      bestBid: 0.665,
      volumeUsd: 8_400_000,
      closesAt: NOW + 181 * 86_400_000,
      protocolFeeRate: 0.05,
    },
  ];

  const pairs = findCrossVenuePairs(hl, pm, { hlFeeBps: 5, pmBuilderTakerBps: 50 });
  assert.equal(pairs.length, 1);
  assert.equal(pairs[0].gapPts, 6);
  assert.equal(pairs[0].cheaperVenue, 'pm');
  assert.ok(pairs[0].feeDragPts > 0.5 && pairs[0].feeDragPts < 2.5);
  assert.ok(pairs[0].netEdgePts > 3.5);
});

test('matcher rejects opposite directions (above vs below) and different price thresholds', () => {
  const a = {
    id: 'h1',
    coin: '#1',
    venue: 'hl',
    title: 'BTC above $100,000 on Dec 1',
    outcomeLabel: 'Yes',
    cls: 'crypto',
    chance: 0.52,
    bestAsk: 0.53,
    bestBid: 0.51,
    volumeUsd: 50_000,
    closesAt: NOW + 86_400_000,
  };
  const opposite = { ...a, id: 'pm:1', coin: 'pm:1', venue: 'pm', title: 'BTC below $100,000 on Dec 1' };
  const diffStrike = { ...a, id: 'pm:2', coin: 'pm:2', venue: 'pm', title: 'BTC above $120,000 on Dec 1' };
  const diffOutcome = { ...a, id: 'pm:3', coin: 'pm:3', venue: 'pm', title: '2026/2027 English Premier League winner', outcomeLabel: 'Liverpool' };

  assert.equal(matchScore(a, opposite), 0);
  assert.equal(matchScore(a, diffStrike), 0);
  assert.equal(matchScore({ ...a, title: '2026/2027 English Premier League winner', outcomeLabel: 'Arsenal' }, diffOutcome), 0);
});
