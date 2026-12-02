/**
 * The four examples as they are, each with its framework's real loop, on fixtures: the model is a script
 * (`policy.mjs`) in the framework's own model interface — Claude Code itself talks to a stand-in of Anthropic's API on
 * this machine — and RXN's real MCP server runs on paper with Hyperliquid's recorded answers
 * (`../../test/fixtures/paper-server.mjs`). No network, no key. Each run must: see RXN's tools, read the market and the
 * paper account, size from risk with RXN's tool, have its 10× order refused by the mandate, execute the one within it on
 * paper — and send nothing anywhere but Hyperliquid's (recorded) public info.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { offlineServer, SKIP_REPO } from '../../test/helpers.mjs';
import { callsOf, fakeAnthropic } from './fake-anthropic.mjs';
import { nextStep, STEPS } from './policy.mjs';

const { AGENT_TOOLS } = await import('@rxn/sdk');
const { exampleMandate } = await import('../shared.ts');
const MANDATE = exampleMandate();

/** With `RXN_SDK_EVIDENCE=<folder>`, each run's answer, the mandate's account of it and the steps are written there. */
function keep(name, result, seen) {
  if (!process.env.RXN_SDK_EVIDENCE) return;
  writeFileSync(join(process.env.RXN_SDK_EVIDENCE, `example-${name}.json`), `${JSON.stringify({ framework: name, text: result.text, steps: seen.steps, tools: [...seen.tools].sort(), fence: result.fence }, null, 2)}\n`);
}

/** What every run must show, whatever the framework. */
function holds(result, server, seen) {
  assert.deepEqual([...seen.tools].sort(), [...AGENT_TOOLS].sort(), 'the model was shown RXN’s tools');
  assert.deepEqual(seen.steps, STEPS, 'the steps, in order');
  assert.match(result.text, /^Opened on paper: paper: open long [\d.]+ BTC \(market\) \(filled\), stop-loss [\d.]+\. RXN’s preview put \$[\d.]+ at risk, within the mandate’s \$25\.$/);
  assert.equal(result.fence.executed, 1);
  assert.equal(result.fence.refusals.length, 1, JSON.stringify(result.fence.refusals));
  assert.match(result.fence.refusals[0].words, /leverage 10× is above its 3×/);
  assert.equal(result.fence.account.trades, 1);
  const kept = server.paperFile();
  assert.ok(JSON.stringify(kept).includes('"BTC"'), 'the paper file holds the trade');
  assert.deepEqual(server.sent(), [], 'nothing sent anywhere');
}

const mcpOf = (server) => ({ command: server.command, args: server.args, env: server.env, onStderr: server.onStderr });

test('Vercel AI SDK', { skip: SKIP_REPO, timeout: 120_000 }, async () => {
  const { MockLanguageModelV4 } = await import('ai/test');
  const { run } = await import('../vercel-ai.ts');
  const server = offlineServer();
  const seen = { tools: new Set(), steps: [] };
  let n = 0;
  const model = new MockLanguageModelV4({
    doGenerate: async (options) => {
      for (const t of options.tools ?? []) seen.tools.add(t.name);
      const uses = new Map();
      const calls = [];
      for (const m of options.prompt) {
        if (!Array.isArray(m.content)) continue;
        for (const part of m.content) {
          if (part.type === 'tool-call') uses.set(part.toolCallId, { name: part.toolName, args: typeof part.input === 'string' ? JSON.parse(part.input) : part.input });
          if (part.type === 'tool-result') calls.push({ ...uses.get(part.toolCallId), result: typeof part.output.value === 'string' ? part.output.value : JSON.stringify(part.output.value) });
        }
      }
      const next = nextStep(calls, MANDATE);
      if (next.tool) seen.steps.push(next.tool);
      const content = next.tool ? [{ type: 'tool-call', toolCallId: `call_${++n}`, toolName: next.tool, input: JSON.stringify(next.args) }] : [{ type: 'text', text: next.text }];
      return { content, finishReason: { unified: next.tool ? 'tool-calls' : 'stop', raw: undefined }, usage: { inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: 1, text: 1, reasoning: 0 } }, warnings: [] };
    },
  });
  try {
    const result = await run({ model, mcp: mcpOf(server) });
    keep('vercel-ai', result, seen);
    holds(result, server, seen);
  } finally {
    server.done();
  }
});

test('OpenAI Agents SDK', { skip: SKIP_REPO, timeout: 120_000 }, async () => {
  const { Usage, setTracingDisabled } = await import('@openai/agents');
  const { run } = await import('../openai-agents.ts');
  setTracingDisabled(true);
  const server = offlineServer();
  const seen = { tools: new Set(), steps: [] };
  let n = 0;
  const model = {
    async getResponse(request) {
      for (const t of request.tools) seen.tools.add(t.name);
      const uses = new Map();
      const calls = [];
      for (const item of Array.isArray(request.input) ? request.input : []) {
        if (item.type === 'function_call') uses.set(item.callId, { name: item.name, args: JSON.parse(item.arguments) });
        if (item.type === 'function_call_result') calls.push({ ...uses.get(item.callId), result: typeof item.output === 'string' ? item.output : item.output.text });
      }
      const next = nextStep(calls, MANDATE);
      if (next.tool) seen.steps.push(next.tool);
      const output = next.tool
        ? [{ type: 'function_call', callId: `call_${++n}`, name: next.tool, arguments: JSON.stringify(next.args), status: 'completed' }]
        : [{ type: 'message', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: next.text }] }];
      return { usage: new Usage(), output };
    },
    // eslint-disable-next-line require-yield
    async *getStreamedResponse() {
      throw new Error('the examples do not stream');
    },
  };
  try {
    const result = await run({ model, mcp: mcpOf(server) });
    keep('openai-agents', result, seen);
    holds(result, server, seen);
  } finally {
    server.done();
  }
});

test('LangGraph', { skip: SKIP_REPO, timeout: 120_000 }, async () => {
  const { BaseChatModel } = await import('@langchain/core/language_models/chat_models');
  const { AIMessage } = await import('@langchain/core/messages');
  const { run } = await import('../langgraph.ts');
  const server = offlineServer();
  const seen = { tools: new Set(), steps: [] };
  let n = 0;
  class ScriptedChat extends BaseChatModel {
    _llmType() {
      return 'scripted';
    }
    bindTools(tools) {
      for (const t of tools) seen.tools.add(t.name);
      return this;
    }
    async _generate(messages) {
      const uses = new Map();
      const calls = [];
      for (const m of messages) {
        for (const c of m.tool_calls ?? []) uses.set(c.id, { name: c.name, args: c.args });
        if (m.tool_call_id && uses.has(m.tool_call_id)) calls.push({ ...uses.get(m.tool_call_id), result: typeof m.content === 'string' ? m.content : JSON.stringify(m.content) });
      }
      const next = nextStep(calls, MANDATE);
      if (next.tool) seen.steps.push(next.tool);
      const message = next.tool ? new AIMessage({ content: '', tool_calls: [{ id: `call_${++n}`, name: next.tool, args: next.args, type: 'tool_call' }] }) : new AIMessage({ content: next.text });
      return { generations: [{ text: next.text ?? '', message }] };
    }
  }
  try {
    const result = await run({ model: new ScriptedChat({}), mcp: mcpOf(server) });
    keep('langgraph', result, seen);
    holds(result, server, seen);
  } finally {
    server.done();
  }
});

test('Claude Agent SDK — Claude Code itself, against a stand-in of Anthropic’s API', { skip: SKIP_REPO, timeout: 180_000 }, async () => {
  const { run } = await import('../claude-agent-sdk.ts');
  const server = offlineServer();
  const seen = { tools: new Set(), steps: [] };
  let n = 0;
  const api = await fakeAnthropic((body) => {
    // Claude Code's own placeholders aside (it has no other tool here: `tools: []`), the tools are RXN's.
    for (const t of body.tools ?? []) if (t.name.startsWith('mcp__rxn__')) seen.tools.add(t.name.slice('mcp__rxn__'.length));
    const next = nextStep(callsOf(body.messages), MANDATE);
    if (next.tool) seen.steps.push(next.tool);
    return next.tool ? [{ type: 'tool_use', id: `toolu_${String(++n).padStart(4, '0')}`, name: `mcp__rxn__${next.tool}`, input: next.args }] : [{ type: 'text', text: next.text }];
  });
  try {
    const result = await run({
      model: 'claude-sonnet-5-5',
      // Claude Code's whole environment: nothing of the machine's but PATH, the stand-in for the API, no traffic else.
      env: { PATH: process.env.PATH, HOME: server.home, USERPROFILE: server.home, TMPDIR: server.home, ANTHROPIC_BASE_URL: api.url, ANTHROPIC_API_KEY: 'stand-in-no-network', CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1', DISABLE_TELEMETRY: '1', DISABLE_AUTOUPDATER: '1', DISABLE_ERROR_REPORTING: '1' },
      mcp: { command: server.command, args: server.args, env: server.env },
    });
    keep('claude-agent-sdk', result, seen);
    holds(result, server, seen);
    assert.ok(api.requests.length >= STEPS.length + 1);
    assert.deepEqual(api.requests.filter((r) => !/^\/v1\/messages/.test(r.url)), [], 'Claude Code asked the stand-in for nothing but messages');
  } finally {
    await api.close();
    server.done();
  }
});
