/**
 * The bots in practice: what is kept of Earnings Guard and two legs is read back only when it is one (its limits the
 * engine's, its markets the ones its limits and parameters name — two for a pair); a leg's paper fills count where the
 * unit sent them, and a fill the unit did not ask for ends it.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { guardStart } from '../../engine/bots/earnings-guard.ts';
import { legsStart } from '../../engine/bots/legs.ts';
import { draftMandate, paramsHash } from '../../engine/mandate.ts';
import { parseBot, withLine } from './bot-store.ts';
import { legsAfterTrades } from './bot-trades.ts';

const NOW = Date.UTC(2026, 10, 8, 12);
const GUARD = { coin: 'xyz:NVDA', szDecimals: 3, action: 'reduce', cap: 2, stopShare: 0.03, leadHours: 24 };
const LEGS = { mode: 'pair', a: { coin: 'BTC', szDecimals: 5, growth: false }, b: { coin: 'ETH', szDecimals: 4, growth: false }, sideA: 'long', usd: 100, leverage: 1, thin: 'b', slipBps: 10, spreadStopBps: 300, horizonHours: 72 };

const mandate = (id, params, markets) =>
  draftMandate({
    account: '0x0000000000000000000000000000000000000001',
    agent: '0x0000000000000000000000000000000000000002',
    network: 'testnet',
    chainId: 1,
    runId: '0x00112233445566aa',
    strategy: { id, version: 1, paramsHash: paramsHash(params) },
    maxLossUsd: 20,
    stopLine: null,
    markets,
    now: NOW,
    keyValidUntil: NOW + 7 * 86_400_000,
  });

const common = (m, coin) => ({ id: 'x', runId: m.runId, coin, mandate: m, leverage: 1, startedAt: NOW, status: 'running', end: null, endedAt: null, rows: [], fees: 0, funding: 0, realised: 0, fills: 0, opens: [], final: null, journal: [], head: '', expect: null, pausedAt: null });

const guardBot = () => withLine({ ...common(mandate('earnings', GUARD, ['xyz:NVDA']), 'xyz:NVDA'), kind: 'earnings', params: GUARD, state: guardStart(), rehearsal: { side: 'long', usd: 200, leverage: 5, size: 1, entry: 200, backing: 40, stop: null, mark: 200, markAt: NOW } }, NOW, 'start', {});
const legsBot = (over = {}) => withLine({ ...common(mandate('legs', LEGS, ['BTC', 'ETH']), 'BTC'), kind: 'legs', params: LEGS, state: legsStart(NOW), other: 'ETH', sentAt: null, ...over }, NOW, 'start', {});

test('kept Earnings Guard and two legs are read back whole — and a pair whose second market is not its limits’ is not', () => {
  assert.ok(parseBot(JSON.parse(JSON.stringify(guardBot()))), 'a guard on a HIP-3 stock');
  assert.ok(parseBot(JSON.parse(JSON.stringify(legsBot()))), 'a pair on two markets');
  assert.equal(parseBot(JSON.parse(JSON.stringify(legsBot({ other: 'SOL' })))), null, 'its second leg is not its limits’ market');
  const noRehearsal = { ...guardBot() };
  delete noRehearsal.rehearsal;
  assert.equal(parseBot(JSON.parse(JSON.stringify(noRehearsal))), null);
});

const trade = (over) => ({ id: 't1', t: NOW + 1_000, cause: 'limit', side: 'buy', price: '4000', size: '0.025', fee: '0.01', realised: '0', order: 'o1', position_after: '0.025', ...over });

test('a leg’s paper fills: the thin leg’s rest, the liquid leg’s IOC — counted where the unit sent them; anything else breaks the pair', () => {
  const rest = { key: 'r1', leg: 'b', side: 'sell', kind: 'alo', price: '4000', size: '0.025', reduce: false, at: NOW };
  let bot = legsBot({ state: { ...legsStart(NOW), phase: 'first', resting: rest } });
  const seen = new Set();
  let out = legsAfterTrades(bot, 'ETH', [trade({ side: 'sell' })], { generation: 1, seen, isMarket: () => false });
  assert.equal(out.end, null);
  assert.equal(out.bot.state.held.b, 0.025);
  assert.equal(out.bot.state.resting, null);
  assert.equal(out.bot.fees, 0.01);
  /* The same trade read again is not counted twice. */
  assert.equal(legsAfterTrades(out.bot, 'ETH', [trade({ side: 'sell' })], { generation: 1, seen, isMarket: () => false }).changed, false);
  const ioc = { key: 'i1', leg: 'a', side: 'buy', kind: 'ioc', price: '100100', size: '0.001', reduce: false, at: NOW };
  bot = { ...out.bot, state: { ...out.bot.state, phase: 'second', ioc: [ioc] } };
  out = legsAfterTrades(bot, 'BTC', [trade({ id: 't2', cause: 'market', side: 'buy', price: '100000', size: '0.001', order: 'm1' })], { generation: 1, seen: new Set(), isMarket: () => true });
  assert.equal(out.bot.state.held.a, 0.001);
  assert.equal(out.end, null);
  /* A close by hand on a leg — the unit did not ask for it. */
  out = legsAfterTrades({ ...out.bot, state: { ...out.bot.state, ioc: [] } }, 'BTC', [trade({ id: 't3', cause: 'close', side: 'sell', price: '99000', size: '0.001', order: 'c1' })], { generation: 1, seen: new Set(), isMarket: () => false });
  assert.equal(out.end, 'CLOSED');
  assert.equal(legsAfterTrades(bot, 'SOL', [trade({})], { generation: 1, seen: new Set(), isMarket: () => false }).changed, false, 'a market not its own');
});
