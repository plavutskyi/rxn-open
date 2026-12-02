import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_STRATEGIES } from './strategies.ts';
import { parseStrategyBotParams, strategyToBotDraft, strategyToBotHref } from './strategy-bot-bridge.ts';

test('strategyToBotDraft maps range/bots strategy to Grid bot with channel bounds and risk limit', () => {
  const gridStrat = DEFAULT_STRATEGIES.find((s) => s.style === 'bots') ?? DEFAULT_STRATEGIES[0];
  const draft = strategyToBotDraft({
    coin: 'ETH',
    strategy: gridStrat,
    strategyName: 'Grid Channel v1.2',
    riskUsd: 150,
    channelLow: 3100,
    channelHigh: 3450,
  });

  assert.equal(draft.kind, 'grid');
  assert.equal(draft.path, '/bots/new/grid');
  assert.equal(draft.coin, 'ETH');
  assert.equal(draft.lower, 3100);
  assert.equal(draft.upper, 3450);
  assert.equal(draft.follow, false);
  assert.equal(draft.maxLossUsd, 150);
  assert.equal(draft.investmentUsd, 600);

  const href = strategyToBotHref(draft);
  assert.ok(href.startsWith('/bots/new/grid?'));
  const qs = new URLSearchParams(href.split('?')[1]);
  assert.equal(qs.get('coin'), 'ETH');
  assert.equal(qs.get('lower'), '3100');
  assert.equal(qs.get('upper'), '3450');
  assert.equal(qs.get('maxLoss'), '150');
  assert.equal(qs.get('fromStrategy'), 'Grid Channel v1.2');

  const parsed = parseStrategyBotParams(qs);
  assert.equal(parsed.fromStrategy, 'Grid Channel v1.2');
  assert.equal(parsed.maxLoss, '150');
});

test('strategyToBotDraft maps plan trend strategy to DCA bot and short-only strategy to short Grid', () => {
  const planStrat = {
    ...DEFAULT_STRATEGIES[0],
    name: 'Swing Dip Buyer',
    version: 'v1.1',
    style: 'plan',
    entry: {
      ...DEFAULT_STRATEGIES[0].entry,
      allowedRegimes: ['trend_up'],
      requiredFormations: ['level_retest'],
    },
  };
  const dcaDraft = strategyToBotDraft({ coin: 'SOL', strategy: planStrat, riskUsd: 80 });
  assert.equal(dcaDraft.kind, 'dca');
  assert.equal(dcaDraft.path, '/bots/new/dca');
  assert.equal(dcaDraft.dcaPreset, 'dips');
  assert.equal(dcaDraft.dcaAmountUsd, 40);

  const dcaHref = strategyToBotHref(dcaDraft);
  const parsed = parseStrategyBotParams(new URLSearchParams(dcaHref.split('?')[1]));
  assert.equal(parsed.dcaPreset, 'dips');
  assert.equal(parsed.dcaAmount, '40');
  assert.equal(parsed.fromStrategy, 'Swing Dip Buyer v1.1');

  const shortStrat = {
    ...planStrat,
    style: 'smart_money',
    entry: { ...planStrat.entry, allowedRegimes: ['trend_down'], requiredFormations: [] },
  };
  const shortDraft = strategyToBotDraft({ coin: 'BTC', strategy: shortStrat, riskUsd: 100 });
  assert.equal(shortDraft.kind, 'grid');
  assert.equal(shortDraft.side, 'short');
  assert.equal(shortDraft.follow, true);
});
