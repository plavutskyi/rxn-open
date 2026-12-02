// Demo's Max is all a new order may take — the margin typed already holds its fee, so no second room is kept for
// it; a market order keeps only the room its margin is held at until it fills (the market bound). One lot more is more
// than there is.
import { test } from 'node:test';
import { existsSync } from 'node:fs';
import assert from 'node:assert/strict';

import { instrumentOf } from '../chart/hyperliquid.ts';
/* Demo's ticket counts on the chart core (`@ryntra/core`), installed with the app where the tree has it; a tree without it skips. */
const NO_CORE = existsSync(new URL('../../node_modules/@ryntra/core/package.json', import.meta.url)) ? false : 'reads the chart core (@ryntra/core), which is not in this tree';
const { EMPTY_FORM, quotePractice, shareAmount } = NO_CORE ? {} : await import('./form.ts');
import { MARKET_SLIPPAGE } from './rules.ts';

const NOW = 77_600;
const BTC = instrumentOf({ coin: 'BTC', szDecimals: 5, symbol: 'BTC-USD' }, NOW);
const market = { coin: 'BTC', szDecimals: 5, marketMax: 40, onlyIsolated: false };
const AVAILABLE = 10_000;

const quote = (form, leverage) => quotePractice({ form: { ...EMPTY_FORM, ...form }, side: 'long', market, instrument: BTC, now: NOW, leverage, margin: 'isolated', available: AVAILABLE, cash: AVAILABLE });
const max = (unit, kind, leverage) => shareAmount({ share: 1, unit, kind, available: AVAILABLE, leverage, entry: kind === 'limit' ? 77_000 : NOW, szDecimals: 5 });
const priced = (kind) => (kind === 'limit' ? { price: '77000' } : {});

test('Max as margin: all that is free — a market order keeps only its bound’s room, no second room for the fee', { skip: NO_CORE }, () => {
  for (const leverage of [1, 10, 40]) {
    const atMarket = max('margin', 'market', leverage);
    assert.equal(atMarket, String(Math.floor((AVAILABLE / (1 + MARKET_SLIPPAGE)) * 100) / 100));
    assert.equal(quote({ amount: atMarket }, leverage).problem, null, `${leverage}×: Max goes`);
    /* The size goes down to the lot: what a lot's margin and fee more would take is more than there is. */
    const lot = NOW * 0.00001 * (1 / leverage + 0.001);
    assert.equal(quote({ amount: String(Math.ceil((Number(atMarket) + lot + 0.01) * 100) / 100) }, leverage).problem, 'NOT_ENOUGH', `${leverage}×: a lot more is more than there is`);
    /* A limit holds no bound: Max is the whole of it. */
    const onLimit = max('margin', 'limit', leverage);
    assert.equal(onLimit, String(AVAILABLE));
    assert.equal(quote({ kind: 'limit', price: '77000', amount: onLimit }, leverage).problem, null);
  }
});

test('Max as coins: what that margin buys, and one lot more is more than there is', { skip: NO_CORE }, () => {
  for (const kind of ['market', 'limit']) {
    for (const leverage of [1, 10, 40]) {
      const coins = max('coins', kind, leverage);
      const q = quote({ kind, ...priced(kind), unit: 'coins', amount: coins }, leverage);
      assert.equal(q.problem, null, `${kind} ${leverage}×: Max goes`);
      const more = (Number(coins) + 0.00002).toFixed(5);
      assert.equal(quote({ kind, ...priced(kind), unit: 'coins', amount: more }, leverage).problem, 'NOT_ENOUGH', `${kind} ${leverage}×: two lots more is more than there is`);
    }
  }
});

test('Max leaves no more than a cent and the market bound unused', { skip: NO_CORE }, () => {
  const leverage = 10;
  const q = quote({ amount: max('margin', 'market', leverage) }, leverage);
  /* What the order holds until it fills — its margin and fee at the bound — is all that is free, to the cent. */
  const held = (q.margin + q.fee) * (1 + MARKET_SLIPPAGE);
  assert.ok(held <= AVAILABLE + 1e-9);
  assert.ok(AVAILABLE - held < 0.01 * (1 + MARKET_SLIPPAGE) + q.notional / Number(q.size) / 1e5, `${(AVAILABLE - held).toFixed(4)} left unused`);
});

test('the quick shares are shares of Max', { skip: NO_CORE }, () => {
  const leverage = 10;
  const whole = Number(max('margin', 'market', leverage));
  for (const share of [0.25, 0.5, 0.75]) {
    const part = Number(shareAmount({ share, unit: 'margin', kind: 'market', available: AVAILABLE, leverage, entry: NOW, szDecimals: 5 }));
    assert.ok(Math.abs(part - whole * share) <= 0.01, `${share}: ${part}`);
  }
  assert.equal(shareAmount({ share: 1, unit: 'coins', kind: 'market', available: AVAILABLE, leverage, entry: null, szDecimals: 5 }), '', 'no price, no coins');
  assert.equal(shareAmount({ share: 1, unit: 'margin', kind: 'market', available: 0, leverage, entry: NOW, szDecimals: 5 }), '0');
});
