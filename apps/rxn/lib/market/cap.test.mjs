/**
 * Market cap: only for the tokens Hyperliquid keeps as its own, read from the venue's own answer of 5.11.2026.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { capAt, CAP_TOKENS, mergeSupplies, parseSupplies, supplyFor } from './cap.ts';

const spot = JSON.parse(readFileSync(new URL('./fixtures/spot-2026-11-05.json', import.meta.url), 'utf8'));
const AT = Date.parse('2026-11-05T03:00:00Z');

test('HYPE and PURR: the circulating supply the venue keeps; a bridged copy and a namesake never', () => {
  const s = parseSupplies(spot, AT);
  assert.deepEqual(Object.keys(s).sort(), ['HYPE', 'PURR']);
  assert.equal(s.HYPE.token, 'HYPE');
  assert.ok(Math.abs(s.HYPE.circulating - 301_672_114.81) < 1);
  // $25.3B at $83.90: what HYPE's market cap was that night.
  assert.ok(Math.abs(capAt(supplyFor(s, 'HYPE', 83.8), 83.8) / 1e9 - 25.28) < 0.01);
  assert.equal(s.BTC, undefined, 'Unit Bitcoin carries the bridge’s 21M, not Bitcoin’s supply');
  assert.equal(s.TRUMP, undefined, 'a spot token of the same name is another coin');
  assert.deepEqual(Object.keys(CAP_TOKENS).sort(), ['HYPE', 'PURR']);
});

test('the busiest USDC pair of the token is read, and its price must stand with the perp’s mark', () => {
  const [meta, ctxs] = spot;
  // A thin pair of the same token at a wild price, with a wild supply: the busy pair holds.
  const thin = { ...meta, universe: [...meta.universe, { tokens: [150, 0], name: '@999', index: 999, isCanonical: false }] };
  const s = parseSupplies([thin, [...ctxs, { coin: '@999', markPx: '2.95', circulatingSupply: '3000000000', dayNtlVlm: '0' }]], AT);
  assert.equal(s.HYPE.spotPrice, 83.897);
  assert.equal(supplyFor(s, 'HYPE', 83.8)?.token, 'HYPE');
  assert.equal(supplyFor(s, 'HYPE', 60), null, 'a spot price 40% off the mark is not the same coin');
  assert.equal(supplyFor(s, 'HYPE', null), null);
  assert.equal(supplyFor(s, 'ETH', 2400), null);
  assert.equal(capAt(null, 10), null);
});

test('an answer that is not one gives no supply at all', () => {
  for (const bad of [null, {}, [], [{}], [{ tokens: 1 }, []], 'x']) assert.deepEqual(parseSupplies(bad, AT), {});
  const [meta, ctxs] = spot;
  const none = ctxs.map((c) => ({ ...c, circulatingSupply: '0' }));
  assert.deepEqual(parseSupplies([meta, none], AT), {});
});

test('every coin as CoinGecko counts it, HYPE too; Hyperliquid’s ledger only where the server has none', () => {
  const own = parseSupplies(spot, AT);
  const read = (token, source = 'coingecko') => ({ token, circulating: 239_406_814, total: null, spotPrice: null, at: AT, source, asOf: null });
  const merged = mergeSupplies(own, { HYPE: read('HYPE'), 'hyna:HYPE': read('HYPE'), BTC: { ...read('BTC'), circulating: 20_109_081 } });
  assert.equal(merged.HYPE.source, 'coingecko', 'HYPE: one method for every coin, the figure other sites show');
  assert.equal(merged.HYPE.circulating, 239_406_814);
  assert.equal(merged['hyna:HYPE'], merged.HYPE, 'one HYPE, one cap, on whichever venue');
  assert.equal(merged.BTC.source, 'coingecko');
  assert.equal(merged.PURR, own.PURR, 'PURR: no supply on the server, so the ledger stands');
  // The server has none of HYPE (down, or not matched): the ledger, on every venue of the token.
  const alone = mergeSupplies(own, { BTC: read('BTC') });
  assert.equal(alone.HYPE, own.HYPE);
  assert.equal(alone.HYPE.source, 'hyperliquid');
  // Only another venue's market of HYPE was matched: the perp takes that same cap, never the ledger beside it.
  const other = mergeSupplies(own, { 'hyna:HYPE': read('HYPE') });
  assert.equal(other.HYPE, other['hyna:HYPE']);
  assert.equal(other.HYPE.source, 'coingecko');
  // A supply matched on the server carries no spot price to check: it stands at any mark.
  assert.equal(supplyFor(merged, 'BTC', 75_970)?.circulating, 20_109_081);
  assert.equal(supplyFor(merged, 'BTC', null), null);
  assert.equal(own.HYPE.source, 'hyperliquid');
});
