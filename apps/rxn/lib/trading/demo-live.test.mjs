// Demo's ticket is the live ticket. For the same order typed — its kind, its amount three ways, Reduce-only,
// the position held — Demo's count (`quotePractice`) and the live ticket's own (`buildOrderTicket`, the engine) come to
// the same size and the same margin, at Demo's rates: Hyperliquid's base fees and RXN's rate on an order.
import { test } from 'node:test';
import { existsSync } from 'node:fs';
import assert from 'node:assert/strict';

import { instrumentOf } from '../chart/hyperliquid.ts';
import { HYPERLIQUID_BASE_TAKER_RATE } from '../../engine/market.ts';
import { buildOrderTicket, HYPERLIQUID_BASE_MAKER_RATE, ryntraTenthsFor } from '../../engine/ticket.ts';
/* Demo's ticket counts on the chart core (`@ryntra/core`), installed with the app where the tree has it; a tree without it skips. */
const NO_CORE = existsSync(new URL('../../node_modules/@ryntra/core/package.json', import.meta.url)) ? false : 'reads the chart core (@ryntra/core), which is not in this tree';
const { EMPTY_FORM, quotePractice } = NO_CORE ? {} : await import('../practice/form.ts');
import { practiceFees, RXN_PRACTICE_POST_ONLY_RATE } from '../practice/rules.ts';

const NOW = 77_600;
const BTC = instrumentOf({ coin: 'BTC', szDecimals: 5, symbol: 'BTC-USD' }, NOW);
const market = { coin: 'BTC', szDecimals: 5, marketMax: 40, onlyIsolated: false };
const UNIT_WAY = { margin: 'margin', coins: 'size', risk: 'risk' };

/** The same order, typed in Demo and in the live ticket: what each counts. */
function both(form, { side = 'long', leverage = 10, margin = 'isolated', held = null } = {}) {
  const f = { ...EMPTY_FORM, ...form };
  const demo = quotePractice({ form: f, side, market, instrument: BTC, now: NOW, leverage, margin, available: 1_000_000, cash: 1_000_000, held });
  /* The live ticket's default for a limit rests it (Gtc); a stop fills at the market unless it places a limit. */
  const type = f.kind;
  const tif = type === 'limit' ? 'Gtc' : 'Ioc';
  const exits = f.tpsl || f.unit === 'risk';
  const live = buildOrderTicket({
    coin: 'BTC',
    side,
    type,
    tif,
    stopMarket: !f.stopLimit,
    sizeMode: UNIT_WAY[f.unit],
    amount: Number(f.amount),
    limitPrice: type === 'limit' || (type === 'stop' && f.stopLimit) ? Number(f.price) : null,
    triggerPrice: type === 'stop' ? Number(f.trigger) : null,
    trailPercent: null,
    tp: exits && f.tp ? Number(f.tp) : null,
    sl: exits && f.sl ? Number(f.sl) : null,
    reduceOnly: f.reduceOnly,
    leverage,
    marginMode: margin,
    mid: NOW,
    szDecimals: market.szDecimals,
    marketMax: market.marketMax,
    takerRate: HYPERLIQUID_BASE_TAKER_RATE,
    makerRate: HYPERLIQUID_BASE_MAKER_RATE,
    ryntraTenths: ryntraTenthsFor(type, tif),
    available: 1_000_000,
    holding: held === null ? null : { size: held, entry: 76_000, margin: (Math.abs(held) * 76_000) / leverage, marginMode: margin, leverage },
  });
  return { demo, live };
}

function same(form, terms, what) {
  const { demo, live } = both(form, terms);
  assert.equal(demo.problem, null, `${what}: Demo counts it (${demo.problem})`);
  assert.equal(live.problem, null, `${what}: the live ticket counts it (${live.problem})`);
  assert.ok(Number(demo.size) > 0, `${what}: a size`);
  assert.equal(Number(demo.size), live.sizeNumber, `${what}: the same size`);
  assert.ok(Math.abs(demo.margin - live.margin) < 1e-9, `${what}: the same margin (${demo.margin} in Demo, ${live.margin} live)`);
}

test('Demo counts at the live ticket’s rates: Hyperliquid’s base fee and RXN’s 0.02 % on an order', { skip: NO_CORE }, () => {
  const fees = practiceFees();
  assert.ok(Math.abs(fees.taker - (HYPERLIQUID_BASE_TAKER_RATE + ryntraTenthsFor('market', 'Ioc') / 100_000)) < 1e-12);
});

test('the desk’s post-only limit in Demo pays the live post-only order’s rates: Hyperliquid’s maker and no RXN fee — the two held together', () => {
  /* Practice keeps its own copy of the rate and does not reach the ticket: this holds the two together. */
  assert.equal(RXN_PRACTICE_POST_ONLY_RATE * 100_000, ryntraTenthsFor('limit', 'Alo'), 'tenths of a basis point');
  assert.equal(practiceFees().hyperliquidMaker, HYPERLIQUID_BASE_MAKER_RATE);
  assert.ok(Math.abs(practiceFees().postOnly - (HYPERLIQUID_BASE_MAKER_RATE + ryntraTenthsFor('limit', 'Alo') / 100_000)) < 1e-12);
  assert.ok(Math.abs(practiceFees().maker - (HYPERLIQUID_BASE_MAKER_RATE + ryntraTenthsFor('limit', 'Gtc') / 100_000)) < 1e-12, 'the ticket’s resting limit: RXN’s 2 bps beside it');
});

test('the margin typed: the same size and margin at the market, on a limit and on a stop, at any leverage', { skip: NO_CORE }, () => {
  for (const leverage of [1, 3, 10, 25, 40]) {
    same({ amount: '500' }, { leverage }, `market ${leverage}×`);
    same({ kind: 'limit', price: '77000', amount: '1234.5' }, { leverage }, `limit ${leverage}×`);
    same({ kind: 'stop', trigger: '78000', amount: '250' }, { leverage }, `stop ${leverage}×`);
    same({ kind: 'stop', trigger: '78000', stopLimit: true, price: '78100', amount: '250' }, { leverage }, `stop-limit ${leverage}×`);
  }
  same({ amount: '500' }, { side: 'short', margin: 'cross' }, 'a short on cross');
});

test('a size in coins and a size by the loss at the stop: the same size and margin', { skip: NO_CORE }, () => {
  same({ unit: 'coins', amount: '0.05' }, {}, 'coins at the market');
  same({ kind: 'limit', price: '77000', unit: 'coins', amount: '0.05' }, {}, 'coins on a limit');
  same({ unit: 'risk', amount: '50', tpsl: true, sl: '76000' }, {}, 'risk at the market');
  same({ kind: 'limit', price: '77000', unit: 'risk', amount: '50', tpsl: true, sl: '76000' }, { side: 'long', leverage: 5 }, 'risk on a limit');
  same({ unit: 'risk', amount: '50', tpsl: true, sl: '79000' }, { side: 'short' }, 'risk on a short');
});

test('with a position held: adding, reducing, flipping and Reduce-only come to the same size and margin', { skip: NO_CORE }, () => {
  same({ amount: '500' }, { held: 0.02 }, 'adding to a long');
  /* $500 at 10× buys about 0.064 BTC: against a short of 0.1 it only reduces — no margin; against 0.02 it flips. */
  same({ amount: '500' }, { held: -0.1 }, 'reducing a short');
  same({ amount: '500' }, { held: -0.02 }, 'flipping a short: margin on what opens past it');
  same({ reduceOnly: true, unit: 'coins', amount: '0.05' }, { side: 'short', held: 0.02 }, 'Reduce-only, never past the position');
  const { demo } = both({ amount: '500' }, { held: -0.1 });
  assert.equal(demo.margin, 0, 'an order that only reduces holds no margin');
  assert.equal(demo.liquidation, null, 'and has no liquidation of its own');
});
