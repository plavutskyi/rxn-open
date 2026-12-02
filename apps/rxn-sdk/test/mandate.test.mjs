/**
 * The paper mandate: an agent paper-trades only within the limits it was given, judged by RXN's own numbers. First
 * on answers made here (what each rule refuses, in words), then on RXN's real MCP server offline: the whole cycle —
 * the account read, an order sized from risk, previewed, executed, closed — and each way past the limits refused.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { offlineServer, SKIP_PAPER } from './helpers.mjs';

const { agentTools, AGENT_TOOLS, describeMandate, fencedCall, paper, paperFence } = await import('../src/index.ts');

const MANDATE = { markets: ['BTC', 'ETH'], maxLeverage: 3, maxRiskUsd: 25, maxLossUsd: 100, validUntil: Date.UTC(2026, 10, 10) };
const NOW = Date.UTC(2026, 10, 8);
const answer = (data, isError = false) => ({ isError, data, text: JSON.stringify(data) });
const account = (pnlUsd) => answer({ mode: 'paper', paper: true, account: { startUsd: 10000, balanceUsd: 10000 + pnlUsd, equityUsd: 10000 + pnlUsd, pnlUsd, availableUsd: 9000, feesUsd: 0, trades: 0 } });
const preview = (quote, extra = {}) => answer({ ok: true, paper: true, previewId: '00000000-0000-4000-8000-000000000001', quote, ...extra });
const ORDER = { coin: 'BTC', side: 'long', riskUsd: 20, sl: 107000, leverage: 3 };

test('the limits are checked as given: a mandate that cannot hold is refused at once', () => {
  assert.throws(() => paperFence({ ...MANDATE, validUntil: 'soon' }), /validUntil/);
  assert.throws(() => paperFence({ ...MANDATE, maxRiskUsd: 0 }), /maxRiskUsd/);
  assert.throws(() => paperFence({ ...MANDATE, markets: [] }), /markets/);
  assert.match(describeMandate(MANDATE), /Markets: BTC, ETH\. Leverage: at most 3×.*\$25.*−\$100.*2026-11-10T00:00:00\.000Z/);
});

test('before an order opens: its market, its leverage said and within, its stop, its risk, the account read and above the floor', () => {
  const fence = paperFence(MANDATE, { now: () => NOW });
  assert.equal(fence.before('get_market', { coin: 'SOL' }), null, 'reading is never fenced');
  assert.match(fence.before('preview_order', { ...ORDER, coin: 'SOL' }), /SOL is not one of its markets \(BTC, ETH\)/);
  assert.match(fence.before('preview_order', { ...ORDER, leverage: undefined }), /say the leverage/);
  assert.match(fence.before('preview_order', { ...ORDER, leverage: 5 }), /5× is above its 3×/);
  assert.match(fence.before('preview_order', { ...ORDER, sl: undefined }), /carries a stop-loss/);
  assert.match(fence.before('preview_order', { ...ORDER, riskUsd: 40 }), /\$40 is above its \$25/);
  assert.match(fence.before('preview_order', ORDER), /read the paper account first/);
  fence.after('get_mandate', {}, account(-100));
  assert.match(fence.before('preview_order', ORDER), /has reached its −\$100/);
  // A way out goes whatever the P/L.
  assert.equal(fence.before('preview_close', { coin: 'BTC' }), null);
  assert.equal(fence.before('preview_order', { coin: 'BTC', side: 'short', coins: 0.01, reduceOnly: true }), null);
  assert.equal(fence.before('preview_protection', { coin: 'BTC', sl: 108000 }), null);
  fence.after('get_mandate', {}, account(-99.99));
  assert.equal(fence.before('preview_order', ORDER), null);
  assert.match(fence.before('not_a_tool', {}), /not one of RXN's tools/);
});

test('after the preview: RXN’s own leverage and dollars at risk decide; only what passed executes, once', () => {
  const fence = paperFence(MANDATE, { now: () => NOW });
  fence.after('get_mandate', {}, account(0));
  const id = '00000000-0000-4000-8000-000000000001';
  assert.match(fence.after('preview_order', ORDER, preview({ leverage: 3, atRisk: { usd: 25.5, basis: 'loss at the stop-loss, fees included' } })), /stands to lose \$25\.5 .*above its \$25/);
  assert.match(fence.before('execute_preview', { previewId: id }), /not let through/);
  assert.match(fence.after('preview_order', ORDER, preview({ leverage: 3, atRisk: { usd: null, basis: '?' } })), /did not say/);
  assert.match(fence.after('preview_order', ORDER, preview({ leverage: 3, atRisk: { usd: 20 } }, { paper: false })), /not paper/);
  assert.equal(fence.after('preview_order', ORDER, preview({ leverage: 3, atRisk: { usd: 20.1, basis: 'loss at the stop-loss, fees included' } })), null);
  assert.equal(fence.before('execute_preview', { previewId: id }), null);
  fence.after('execute_preview', { previewId: id }, answer({ ok: true, paper: true, state: 'filled', account: { pnlUsd: -0.5 } }));
  assert.match(fence.before('execute_preview', { previewId: id }), /executed already/);
  assert.equal(fence.state().account.pnlUsd, -0.5, 'the receipt’s account is the one weighed next');
  assert.equal(fence.state().executed, 1);
});

test('a server that is not on paper: nothing it previews is ever executed', () => {
  const fence = paperFence(MANDATE, { now: () => NOW });
  assert.match(fence.after('get_mandate', {}, answer({ mode: 'mandate', account: '0xabc' })), /not on paper/);
  assert.match(fence.before('preview_order', ORDER), /read the paper account first/);
  assert.match(fence.after('preview_close', { coin: 'BTC' }, answer({ ok: true, previewId: 'x', mode: 'mandate' })), /not paper/);
});

test('past validUntil nothing more is executed, ways out included; reading still goes', () => {
  let at = NOW;
  const fence = paperFence(MANDATE, { now: () => at });
  fence.after('get_mandate', {}, account(0));
  fence.after('preview_close', { coin: 'BTC' }, answer({ ok: true, paper: true, previewId: 'close-1' }));
  at = MANDATE.validUntil + 1;
  assert.match(fence.before('execute_preview', { previewId: 'close-1' }), /it ended at 2026-11-10/);
  assert.match(fence.before('preview_close', { coin: 'BTC' }), /it ended/);
  assert.equal(fence.before('get_market', { coin: 'BTC' }), null);
});

test('on RXN’s real paper server: read, size from risk, preview, execute, close — and every way past the limits refused', { skip: SKIP_PAPER }, async () => {
  const server = offlineServer();
  const mcp = await paper({ command: server.command, args: server.args, env: server.env, onStderr: server.onStderr });
  try {
    const fence = paperFence({ ...MANDATE, validUntil: Date.now() + 3_600_000 });
    const tools = await agentTools(mcp, { fence });
    assert.deepEqual(tools.map((t) => t.name), AGENT_TOOLS, 'the agent’s tools, in their order, each the server’s own');
    const tool = Object.fromEntries(tools.map((t) => [t.name, t]));
    for (const t of tools) assert.ok(t.description.length > 20 && t.inputSchema.type === 'object', t.name);

    assert.match(await tool.preview_order.run(ORDER), /read the paper account first/);
    const before = JSON.parse(await tool.get_mandate.run({}));
    assert.equal(before.paper, true);
    assert.equal(before.account.equityUsd, 10000);

    const size = JSON.parse(await tool.size_for_risk.run({ coin: 'BTC', side: 'long', stop: 107000, riskUsd: 20, leverage: 3 }));
    assert.ok(Number(size.size) > 0, 'RXN sized it');
    assert.match(await tool.preview_order.run({ ...ORDER, coin: 'SOL' }), /SOL is not one of its markets/);
    assert.match(await tool.preview_order.run({ ...ORDER, leverage: 10 }), /10× is above its 3×/);
    // A risk the agent says fits, but the preview’s own count — a stop far off, margin past it — does not.
    const far = await tool.preview_order.call({ coin: 'BTC', side: 'long', marginUsd: 900, sl: 100000, leverage: 3 });
    assert.ok(far.refused && /stands to lose/.test(far.refused), far.text);

    const p = await tool.preview_order.call(ORDER);
    assert.equal(p.refused, null, p.text);
    assert.ok(p.data.quote.atRisk.usd <= MANDATE.maxRiskUsd);
    assert.match(await tool.execute_preview.run({ previewId: far.data.preview.previewId }), /not let through/);
    const receipt = await tool.execute_preview.call({ previewId: p.data.previewId });
    assert.equal(receipt.isError, false, receipt.text);
    assert.equal(receipt.data.state, 'filled');
    assert.equal(receipt.data.paper, true);

    const close = await tool.preview_close.call({ coin: 'BTC' });
    assert.equal(close.refused, null, close.text);
    const closed = await fencedCall(mcp, fence, 'execute_preview', { previewId: close.data.previewId });
    assert.equal(closed.data.state, 'filled', closed.text);
    assert.equal(fence.state().executed, 2);
    assert.ok(fence.state().refusals.length >= 5);
  } finally {
    await mcp.close();
    server.done();
  }
  assert.deepEqual(server.refused, [], 'nothing but Hyperliquid’s public info was asked');
});
