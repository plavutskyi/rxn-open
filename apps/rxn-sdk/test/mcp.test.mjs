/**
 * The MCP client against RXN's real MCP server — the package people run — with Hyperliquid answered from the record
 * (`fixtures/paper-server.mjs`): the handshake, the tools each mode offers, a read whose answer is the REST route's own,
 * a whole paper order (preview → execute) marked paper and nothing sent, and a server that refuses to start said in its
 * own words. No server named, nothing starts: RXN's MCP server is not on npm yet, and the SDK never runs `npx` by itself.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import childProcess from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { check, DOC, offlineServer, SKIP_PAPER, SKIP_REPO } from './helpers.mjs';

const { connectMcp, McpError, NO_SERVER, paper, readOnly, READ_TOOLS, serverCommand, TRADE_TOOLS, MCP_PACKAGE } = await import('../src/index.ts');

const refusal = (e) => e instanceof McpError && e.message === NO_SERVER;

test('no command named: refused in words that say how to name one — never npx, never the package’s name', () => {
  for (const env of [{}, { RXN_MCP_COMMAND: '' }, { RXN_MCP_COMMAND: '   ' }]) {
    for (const mode of ['paper', 'read-only', 'default']) assert.throws(() => serverCommand({ mode, env }), refusal, `${mode} ${JSON.stringify(env)}`);
    assert.throws(() => serverCommand({ env, args: ['-y', MCP_PACKAGE] }), refusal, 'args alone name no command');
  }
  assert.match(NO_SERVER, /not on npm yet/);
  assert.match(NO_SERVER, /RXN_MCP_COMMAND="node \/path\/to\/apps\/rxn-mcp\/dist\/rxn-mcp\.js"/);
  assert.match(NO_SERVER, /npm ci && npm run build` in apps\/rxn-mcp/);
  assert.ok(!NO_SERVER.includes(MCP_PACKAGE), 'the refusal does not hand a person the unpublished name to run');
});

/**
 * An `npx` first on the PATH that leaves a mark if anything runs it, as each system runs one: a batch file for Windows'
 * `npx.cmd` (and `.bat`), a shell script elsewhere (with `cmd` beside it, the old Windows route through `cmd /c npx`).
 */
function trapNpx(bin, mark) {
  if (process.platform === 'win32') {
    for (const name of ['npx.cmd', 'npx.bat']) writeFileSync(join(bin, name), `@echo off\r\necho %~nx0 %*>> "${mark}"\r\n`);
    return;
  }
  for (const name of ['npx', 'cmd']) {
    writeFileSync(join(bin, name), `#!/bin/sh\necho "$0 $*" >> '${mark}'\n`);
    chmodSync(join(bin, name), 0o755);
  }
}

/** Every `spawn` this process makes while `run` runs — the SDK's own included (`syncBuiltinESMExports` reaches its import). */
async function spawnsDuring(run) {
  const real = childProcess.spawn;
  const spawned = [];
  childProcess.spawn = (...args) => (spawned.push(args[0]), real(...args));
  syncBuiltinESMExports();
  try {
    await run();
  } finally {
    childProcess.spawn = real;
    syncBuiltinESMExports();
  }
  return spawned;
}

test('paper(), readOnly() and connectMcp() with no command start nothing: no spawn at all, no npx on the PATH run', async (t) => {
  const bin = mkdtempSync(join(tmpdir(), 'rxn-sdk-npx-'));
  t.after(() => rmSync(bin, { recursive: true, force: true }));
  const mark = join(bin, 'ran');
  trapNpx(bin, mark);
  const env = { PATH: bin, HOME: bin };
  const spawned = await spawnsDuring(async () => {
    await assert.rejects(paper({ env, timeoutMs: 2_000 }), refusal);
    await assert.rejects(readOnly({ env, timeoutMs: 2_000 }), refusal);
    await assert.rejects(connectMcp({ mode: 'default', env, timeoutMs: 2_000 }), refusal);
    // The same in this process's own environment, when no `env` is given.
    const said = process.env.RXN_MCP_COMMAND;
    const path = process.env.PATH;
    delete process.env.RXN_MCP_COMMAND;
    process.env.PATH = bin;
    try {
      await assert.rejects(paper({ timeoutMs: 2_000 }), refusal);
    } finally {
      process.env.PATH = path;
      if (said !== undefined) process.env.RXN_MCP_COMMAND = said;
    }
  });
  assert.deepEqual(spawned, [], 'nothing was started');
  assert.equal(existsSync(mark), false, 'nothing ran the npx on the PATH');
  // The spy sees the SDK's own spawn: a command named is started, through it.
  const named = await spawnsDuring(() => assert.rejects(connectMcp({ command: 'rxn-sdk-no-such-command', env: { PATH: '' }, timeoutMs: 5_000 }), McpError));
  assert.deepEqual(named, ['rxn-sdk-no-such-command']);
});

test('serverCommand: the command named — said or RXN_MCP_COMMAND — the mode’s flag added once, a contradiction refused', () => {
  assert.deepEqual(serverCommand({ command: 'node', args: ['cli.js'], env: {} }), { command: 'node', args: ['cli.js', '--paper'] });
  assert.deepEqual(serverCommand({ command: 'node', args: ['cli.js'], env: { RXN_MCP_COMMAND: 'other' } }), { command: 'node', args: ['cli.js', '--paper'] }, 'the option wins');
  assert.deepEqual(serverCommand({ mode: 'read-only', command: 'node', args: ['cli.js'], env: {} }), { command: 'node', args: ['cli.js', '--read-only'] });
  assert.deepEqual(serverCommand({ mode: 'default', command: 'node', args: ['cli.js'], env: {} }), { command: 'node', args: ['cli.js'] });
  assert.deepEqual(serverCommand({ env: { RXN_MCP_COMMAND: 'node /opt/rxn/cli.js --paper' } }), { command: 'node', args: ['/opt/rxn/cli.js', '--paper'] });
  assert.deepEqual(serverCommand({ env: { RXN_MCP_COMMAND: '["/path with space/node","cli.js"]' } }), { command: '/path with space/node', args: ['cli.js', '--paper'] });
  assert.throws(() => serverCommand({ mode: 'read-only', command: 'node', args: ['cli.js', '--paper'], env: {} }), /mode is read-only/);
});

test('a command that does not start is McpError, not a hang', async () => {
  await assert.rejects(connectMcp({ command: 'rxn-sdk-no-such-command', env: { PATH: '' }, timeoutMs: 5_000 }), (e) => e instanceof McpError && /did not start|ended/.test(e.message));
});

test('paper: the handshake, RXN’s instructions, the 12 read tools and the 6 trade tools', { skip: SKIP_REPO }, async () => {
  const server = offlineServer();
  const mcp = await paper({ command: server.command, args: server.args, env: server.env, onStderr: server.onStderr });
  try {
    assert.equal(mcp.serverInfo.name, 'rxn');
    assert.match(mcp.instructions, /Hyperliquid/);
    const names = (await mcp.listTools()).map((t) => t.name);
    assert.deepEqual([...names].sort(), [...READ_TOOLS, ...TRADE_TOOLS].sort());
    for (const tool of await mcp.listTools()) assert.equal(tool.inputSchema.type, 'object', tool.name);
  } finally {
    await mcp.close();
    server.done();
  }
  assert.deepEqual(server.refused, []);
});

test('read-only: the 12 read tools and no trade tool at all', { skip: SKIP_REPO }, async () => {
  const server = offlineServer();
  const mcp = await readOnly({ command: server.command, args: server.args, env: server.env, onStderr: server.onStderr });
  try {
    assert.deepEqual((await mcp.listTools()).map((t) => t.name).sort(), [...READ_TOOLS].sort());
    // Not a refusal of the tool — there is no such tool: the server answers with a JSON-RPC error.
    await assert.rejects(mcp.call('preview_order', { coin: 'BTC', side: 'long' }), (e) => e instanceof McpError && /Unknown tool: preview_order/.test(e.message));
  } finally {
    await mcp.close();
    server.done();
  }
});

test('a read answers as the REST route of the same read: the same schema, RXN’s numbers', { skip: SKIP_REPO }, async () => {
  const server = offlineServer();
  const mcp = await paper({ command: server.command, args: server.args, env: server.env, onStderr: server.onStderr });
  try {
    const market = await mcp.call('get_market', { coin: 'BTC' });
    assert.equal(market.isError, false);
    assert.equal(check(DOC.components.schemas.Market, market.data), null);
    assert.deepEqual(JSON.parse(market.text), market.data, 'the text a model reads is the same JSON');
    const size = await mcp.call('size_for_risk', { coin: 'BTC', side: 'long', stop: 107000, riskUsd: 25, leverage: 3 });
    assert.equal(check(DOC.components.schemas.Size, size.data), null);
    const missing = await mcp.call('get_market', { coin: 'NOPE' });
    assert.equal(missing.isError, true);
    assert.match(missing.text, /list_markets/);
  } finally {
    await mcp.close();
    server.done();
  }
});

test('a paper order: preview, then execute — marked paper, kept in the paper file, nothing sent anywhere', { skip: SKIP_PAPER }, async () => {
  const server = offlineServer();
  const mcp = await paper({ command: server.command, args: server.args, env: server.env, onStderr: server.onStderr });
  try {
    const preview = await mcp.call('preview_order', { coin: 'BTC', side: 'long', riskUsd: 20, sl: 107000, leverage: 3 });
    assert.equal(preview.isError, false, preview.text);
    assert.equal(preview.data.paper, true);
    assert.match(preview.data.previewId, /^[0-9a-f-]{36}$/);
    assert.equal(preview.data.quote.leverage, 3);
    assert.equal(typeof preview.data.quote.atRisk.usd, 'number');
    const receipt = await mcp.call('execute_preview', { previewId: preview.data.previewId });
    assert.equal(receipt.isError, false, receipt.text);
    assert.equal(receipt.data.paper, true);
    assert.equal(receipt.data.state, 'filled');
    const again = await mcp.call('execute_preview', { previewId: preview.data.previewId });
    assert.equal(again.isError, true, 'a preview is executed once');
    const kept = JSON.parse(readFileSync(join(server.home, 'paper.json'), 'utf8'));
    assert.ok(JSON.stringify(kept).includes('BTC'));
  } finally {
    await mcp.close();
    server.done();
  }
  assert.deepEqual(server.refused, [], 'no request but Hyperliquid’s public info');
});

test('a paper server beside a live switch refuses to start, and the client says why', { skip: SKIP_REPO }, async () => {
  const server = offlineServer();
  try {
    await assert.rejects(paper({ command: server.command, args: server.args, env: { ...server.env, RXN_MCP_TRADING: '1' } }), (e) => e instanceof McpError && /--paper trades a paper account only/.test(e.message));
  } finally {
    server.done();
  }
});
