/**
 * The bots' engine (`bot-engine.ts`) under Hyperliquid's own rules (`RXN_VENUE_RULES`): on a dex whose approval
 * was removed, a bot's way out reaches the autopilot's gate carrying reduce-only and an entry never reaches it; without
 * the rules — and on a market they do not touch — the gate is handed the very same action as always.
 */

import assert from 'node:assert/strict';
import test from 'node:test';

import { IGNP_ASSET, rulesInfo, STAR } from '../../engine/fixtures/venue-rules-kit.mjs';
import { botEngine } from './bot-engine.ts';

const OP = '0x72786e70696c6f740000000000000a00';
const order = (coin, isBuy, size) => ({ asset: coin === 'BTC' ? 0 : IGNP_ASSET[coin], coin, szDecimals: 4, isBuy, price: isBuy ? '101000' : '99000', size: String(size), reduceOnly: false, kind: { limit: { tif: 'Ioc' } } });
const place = (o) => ({ kind: 'place', orders: [o], grouping: 'na', builder: null });

/** A bot's engine whose gate only looks: every action it is handed is kept, and nothing signs. */
async function handed(spec, { venueRules, star = STAR.removed, held = {} }) {
  const seen = [];
  const io = { user: '0x00000000000000000000000000000000000000aa', sign: async () => ({ nonce: 1, signature: { r: '0x1', s: '0x2', v: 27 } }), post: async () => null, info: rulesInfo({ star, held }).info, now: () => 1_800_000_000_000, sleep: async () => {} };
  const engine = botEngine(io, (action) => (seen.push(JSON.stringify(action)), null), venueRules);
  const intent = await engine.run(spec, {}, undefined, OP).catch((error) => ({ thrown: error.refusal?.code ?? String(error) }));
  return { seen, intent };
}

test('a bot on a dex closed to the account: its way out reaches the gate reduce-only, its entry never reaches it — with the rules only', async () => {
  const close = place(order('ignp:BTC', false, 0.5));
  const off = await handed(close, { venueRules: false, held: { 'ignp:BTC': 0.5 } });
  const on = await handed(close, { venueRules: true, held: { 'ignp:BTC': 0.5 } });
  assert.equal(JSON.parse(off.seen[0]).orders[0].r, false);
  assert.equal(JSON.parse(on.seen[0]).orders[0].r, true);
  assert.deepEqual({ ...JSON.parse(on.seen[0]).orders[0], r: false }, JSON.parse(off.seen[0]).orders[0], 'only the flag differs');
  const entry = await handed(place(order('ignp:BTC', true, 0.1)), { venueRules: true });
  assert.deepEqual([entry.seen.length, entry.intent.problems, entry.intent.detail], [0, ['VENUE_RULE'], 'NOT_PERMITTED']);
  const plain = await handed(place(order('ignp:BTC', true, 0.1)), { venueRules: false });
  assert.equal(plain.seen.length, 1, 'without the rules the gate is asked as always');
});

test('a market the rules do not touch: the gate is handed the very same action with the rules and without', async () => {
  for (const star of [STAR.approved, STAR.none]) {
    const spec = place(order('BTC', true, 0.01));
    const off = await handed(spec, { venueRules: false, star });
    const on = await handed(spec, { venueRules: true, star });
    assert.deepEqual(on.seen, off.seen);
    const hip3 = place(order('ignp:BTC', true, 0.01));
    assert.deepEqual((await handed(hip3, { venueRules: true, star: STAR.approved })).seen, (await handed(hip3, { venueRules: false, star: STAR.approved })).seen);
  }
});
