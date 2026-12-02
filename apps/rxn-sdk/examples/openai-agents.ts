/**
 * An agent under a mandate on paper — OpenAI Agents SDK. RXN's tools come from RXN's MCP server through the SDK, each
 * behind the paper mandate, as function tools with the server's own JSON Schema (not strict: RXN's arguments are
 * optional where the server says so); `run` drives the agent. RXN's MCP server is the command `RXN_MCP_COMMAND` names
 * (README.md).
 *
 *   OPENAI_API_KEY=… node openai-agents.ts                      the SDK's default model
 *   RXN_EXAMPLE_MODEL=<model> OPENAI_API_KEY=… node openai-agents.ts
 */

import { Agent, run as runAgent, tool, type Model } from '@openai/agents';
import { agentTools, paper, paperFence, type McpOptions } from '@rxn/sdk';
import { exampleMandate, instructionsFor, isMain, modelFromEnv, report, TASK, type ExampleResult } from './shared.ts';

type JsonParameters = Extract<Parameters<typeof tool>[0], { strict: false }>['parameters'];

export async function run(options: Readonly<{ model?: string | Model; mcp?: Omit<McpOptions, 'mode'> }> = {}): Promise<ExampleResult> {
  const mandate = exampleMandate();
  const fence = paperFence(mandate);
  const mcp = await paper(options.mcp);
  try {
    const tools = (await agentTools(mcp, { fence })).map((t) =>
      tool({ name: t.name, description: t.description, parameters: t.inputSchema as JsonParameters, strict: false, execute: (args) => t.run(args as Record<string, unknown>) }),
    );
    const model = options.model ?? modelFromEnv();
    const agent = new Agent({ name: 'RXN paper trader', instructions: instructionsFor(mandate, mcp.instructions), tools, ...(model ? { model } : {}) });
    const result = await runAgent(agent, TASK, { maxTurns: 20 });
    return { text: String(result.finalOutput ?? ''), fence: fence.state() };
  } finally {
    await mcp.close();
  }
}

if (isMain(import.meta.url)) report('OpenAI Agents SDK', await run());
