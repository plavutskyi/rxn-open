/**
 * An agent under a mandate on paper — Claude Agent SDK. Claude Code starts RXN's MCP server itself (`--paper`, the
 * command `RXN_MCP_COMMAND` names — README.md) and talks to it directly; the paper mandate stands in two hooks:
 * `PreToolUse` refuses a call past the limits before it reaches RXN, `PostToolUse` reads RXN's preview and puts a refusal
 * in its place when RXN's own numbers are past them. No other tool: no shell, no files — RXN's tools only.
 *
 *   ANTHROPIC_API_KEY=… node claude-agent-sdk.ts                         Claude Code's default model
 *   RXN_EXAMPLE_MODEL=claude-sonnet-5-5 ANTHROPIC_API_KEY=… node claude-agent-sdk.ts
 */

import { query, type HookCallback, type Options } from '@anthropic-ai/claude-agent-sdk';
import { AGENT_TOOLS, paperFence, READ_TOOLS, serverCommand, TRADE_TOOLS, type McpOptions, type ToolAnswer } from '@rxn/sdk';
import { exampleMandate, instructionsFor, isMain, modelFromEnv, report, TASK, type ExampleResult } from './shared.ts';

const PREFIX = 'mcp__rxn__';
const rxnName = (name: string) => (name.startsWith(PREFIX) ? name.slice(PREFIX.length) : name);

/** An MCP tool's answer as the hook sees it, read the way the SDK reads one. */
function answerOf(response: unknown): ToolAnswer {
  const r = (Array.isArray(response) ? { content: response } : (response ?? {})) as { content?: { type: string; text?: string }[]; structuredContent?: unknown; isError?: boolean };
  const text = typeof response === 'string' ? response : (r.content ?? []).filter((c) => c?.type === 'text').map((c) => c.text ?? '').join('\n');
  let data = r.structuredContent;
  if (data === undefined) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  return { isError: r.isError === true, data, text };
}

export async function run(
  options: Readonly<{ model?: string; /** Claude Code's whole environment, in place of this process's. */ env?: Readonly<Record<string, string | undefined>>; mcp?: Pick<McpOptions, 'command' | 'args' | 'env'> }> = {},
): Promise<ExampleResult> {
  const mandate = exampleMandate();
  const fence = paperFence(mandate);
  const server = serverCommand({ mode: 'paper', ...options.mcp });

  const before: HookCallback = async (input) => {
    if (input.hook_event_name !== 'PreToolUse') return {};
    const refused = fence.before(rxnName(input.tool_name), (input.tool_input ?? {}) as Record<string, unknown>);
    return { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: refused ? 'deny' : 'allow', ...(refused ? { permissionDecisionReason: refused } : {}) } };
  };
  const after: HookCallback = async (input) => {
    if (input.hook_event_name !== 'PostToolUse') return {};
    const refused = fence.after(rxnName(input.tool_name), (input.tool_input ?? {}) as Record<string, unknown>, answerOf(input.tool_response));
    return refused ? { hookSpecificOutput: { hookEventName: 'PostToolUse', updatedMCPToolOutput: { content: [{ type: 'text', text: refused }], isError: true } } } : {};
  };

  const model = options.model ?? modelFromEnv();
  const settings: Options = {
    ...(model ? { model } : {}),
    systemPrompt: instructionsFor(mandate),
    mcpServers: { rxn: { type: 'stdio', command: server.command, args: [...server.args], ...(options.mcp?.env ? { env: { ...options.mcp.env } as Record<string, string> } : {}) } },
    tools: [],
    allowedTools: AGENT_TOOLS.map((name) => PREFIX + name),
    // The same tools the other examples give their model: RXN's other tools are not shown.
    disallowedTools: [...READ_TOOLS, ...TRADE_TOOLS].filter((name) => !AGENT_TOOLS.includes(name)).map((name) => PREFIX + name),
    hooks: { PreToolUse: [{ matcher: '.*', hooks: [before] }], PostToolUse: [{ matcher: '.*', hooks: [after] }] },
    settingSources: [],
    persistSession: false,
    maxTurns: 20,
    // Claude Code's environment: this process's, or — when one is given — that one alone.
    env: { ...(options.env ?? process.env), CLAUDE_AGENT_SDK_CLIENT_APP: 'rxn-sdk-examples/0.1.0' },
  };

  let text = '';
  for await (const message of query({ prompt: TASK, options: settings })) {
    if (message.type === 'result') text = message.subtype === 'success' ? message.result : `stopped: ${message.subtype}`;
  }
  return { text, fence: fence.state() };
}

if (isMain(import.meta.url)) report('Claude Agent SDK', await run());
