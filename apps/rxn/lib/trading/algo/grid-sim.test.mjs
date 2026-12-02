/** The grid on history — its own arithmetic on the engine's test, its loss inside the mandate's worst case. */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { backtest, DEFAULT_COSTS } from '../../../engine/backtest.ts';
import { entriesRisk, gridEntries } from '../../../engine/mandate.ts';
import { gridPlan } from './grid.ts';
import { gridSimBot } from './grid-sim.ts';

const H = 3_600_000;
const plan = gridPlan({ side: 'long', lower: 95_000, upper: 105_000, lines: 11, spacing: 'arithmetic', perOrderUsd: 20, cap: null, szDecimals: 5 }, 100_000).plan;

test('a grid in a range turns its pairs, every fill a maker, and keeps its stop line covering what it holds', () => {
  const bars = [];
  for (let i = 0; i < 200; i += 1) {
    const mid = 100_000 + 3_000 * Math.sin(i / 6);
    bars.push({ t: i * H, o: mid, h: mid + 900, l: mid - 900, c: mid + 300 * Math.cos(i) });
  }
  const bot = gridSimBot(plan);
  const r = backtest({ bars, funding: [], bot, step: H });
  assert.ok(bot.state().pairs > 10, `pairs ${bot.state().pairs}`);
  assert.equal(r.makerFills, r.fills, 'post-only only');
  assert.equal(r.ended, null);
  assert.ok(r.fees.rxn > 0 && Math.abs(r.fees.rxn / r.fees.hyperliquid - DEFAULT_COSTS.rxnMaker / DEFAULT_COSTS.hyperliquidMaker) < 1e-9);
});

test('a grid in a fall: its stop line closes all it holds and it ends — inside the worst case the mandate counted', () => {
  const bars = [];
  let p = 100_000;
  for (let i = 0; i < 120; i += 1) {
    const o = p;
    p *= 0.9985;
    bars.push({ t: i * H, o, h: o * 1.001, l: p * 0.999, c: p });
  }
  const r = backtest({ bars, funding: [], bot: gridSimBot(plan), step: H });
  assert.equal(r.ended, 'STOP_LINE');
  assert.equal(r.endCoins, 0);
  const worst = entriesRisk({ side: 'long', entries: gridEntries({ side: 'long', lines: plan.lines, size: plan.size, cap: plan.cap }), stopLine: plan.stopBelow, entryRate: 0.00025, exitRate: 0.00065, fundingUsd: 0 });
  assert.ok(-r.net <= worst.usd, `lost ${-r.net}, worst ${worst.usd}`);
});
