/**
 * The template's agent as it is, on fixtures: RXN's real MCP server on paper with Hyperliquid's recorded answers (the
 * SDK's `test/fixtures/paper-server.mjs`) — no network, no key, no money. It must read the market, decide by its rule,
 * read the paper account, size from risk with RXN's tool, preview, execute on paper — and send nothing anywhere but
 * Hyperliquid's (recorded) public info. A copy of the template outside RXN's repository skips the run.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { offlineServer, SKIP_PAPER, SKIP_REPO } from '../../rxn-sdk/test/helpers.mjs';

const { decide, mandateOf, run, COIN } = await import('../agent.ts');

const mcpOf = (server) => ({ command: server.command, args: server.args, env: server.env, onStderr: server.onStderr });

test('the rule: the way the day went, the stop past its range on the other side; no direction, no trade', () => {
  const up = [{ open: 100, high: 104, low: 97, close: 103 }, { open: 103, high: 110, low: 101, close: 108 }];
  assert.deepEqual(decide(up), { side: 'long', stop: 97 });
  const down = [{ open: 108, high: 111, low: 101, close: 103 }, { open: 103, high: 105, low: 95, close: 96 }];
  assert.deepEqual(decide(down), { side: 'short', stop: 111 });
  assert.equal(decide([{ open: 100, high: 101, low: 99, close: 100 }, { open: 100, high: 101, low: 99, close: 100 }]), null);
  assert.equal(decide([]), null);
});

test('one pass on paper: read, decide, size, preview, execute — within the mandate, nothing sent', { skip: SKIP_PAPER, timeout: 120_000 }, async () => {
  const server = offlineServer();
  try {
    const result = await run({ mcp: mcpOf(server), mandate: mandateOf() });
    assert.deepEqual(result.steps, ['get_market', 'get_candles', 'get_mandate', 'size_for_risk', 'preview_order', 'execute_preview'], result.said);
    assert.equal(result.executed, 1, result.said);
    assert.deepEqual(result.refusals, []);
    assert.match(result.said, /^Opened on paper: paper: open (long|short) [\d.]+ BTC \(market\) \(filled\), stop-loss [\d.]+\. RXN’s preview put \$[\d.]+ at risk, within the mandate’s \$25\.$/);
    assert.ok(JSON.stringify(server.paperFile()).includes(`"${COIN}"`), 'the paper file holds the trade');
    assert.deepEqual(server.sent(), [], 'nothing sent anywhere');
  } finally {
    server.done();
  }
});

test('a mandate without its market: the order is refused before RXN previews it, and nothing is executed', { skip: SKIP_REPO, timeout: 120_000 }, async () => {
  const server = offlineServer();
  try {
    const result = await run({ mcp: mcpOf(server), mandate: { ...mandateOf(), markets: ['ETH'] } });
    assert.equal(result.executed, 0);
    assert.match(result.refusals[0] ?? '', /BTC is not one of its markets \(ETH\)/);
    assert.match(result.said, /^RXN would not preview it: Refused by the paper mandate/);
  } finally {
    server.done();
  }
});

test('rxn-agent.json: the file RXN reads at a commit to tie the repository to an agent and its wallet', () => {
  const file = JSON.parse(readFileSync(new URL('../rxn-agent.json', import.meta.url), 'utf8'));
  assert.deepEqual(Object.keys(file).sort(), ['agent', 'creator']);
  assert.match(file.agent, /^[a-z0-9-]{3,20}$/, 'an agent id as rxn.gg/agents/<id> takes it');
  assert.match(file.creator, /^0x[0-9a-fA-F]{40}$/, 'the wallet that published it');
});
