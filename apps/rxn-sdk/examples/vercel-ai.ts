/**
 * An agent under a mandate on paper — Vercel AI SDK. RXN's tools come from RXN's MCP server through the SDK, each behind
 * the paper mandate, as AI SDK `dynamicTool`s with the server's own JSON Schema; `generateText` runs the loop. RXN's MCP
 * server is the command `RXN_MCP_COMMAND` names (README.md).
 *
 *   RXN_EXAMPLE_MODEL=anthropic:claude-sonnet-5-5 ANTHROPIC_API_KEY=… node vercel-ai.ts
 *   RXN_EXAMPLE_MODEL=openai:<model> OPENAI_API_KEY=… node vercel-ai.ts
 */

import { anthropic } from '@ai-sdk/anthropic';
import { openai } from '@ai-sdk/openai';
import { dynamicTool, generateText, jsonSchema, stepCountIs, type LanguageModel, type ToolSet } from 'ai';
import { agentTools, paper, paperFence, type McpOptions } from '@rxn/sdk';
import { exampleMandate, instructionsFor, isMain, modelFromEnv, report, TASK, type ExampleResult } from './shared.ts';

/** `anthropic:<model>` or `openai:<model>`, as `RXN_EXAMPLE_MODEL` says it. */
export function modelOf(id = modelFromEnv('anthropic:claude-sonnet-5-5')!): LanguageModel {
  const [provider, ...rest] = id.split(':');
  const name = rest.join(':');
  if (provider === 'anthropic') return anthropic(name);
  if (provider === 'openai') return openai(name);
  throw new Error(`RXN_EXAMPLE_MODEL: anthropic:<model> or openai:<model>, not ${id}`);
}

export async function run(options: Readonly<{ model?: LanguageModel; mcp?: Omit<McpOptions, 'mode'> }> = {}): Promise<ExampleResult> {
  const mandate = exampleMandate();
  const fence = paperFence(mandate);
  const mcp = await paper(options.mcp);
  try {
    const tools: ToolSet = {};
    for (const t of await agentTools(mcp, { fence })) {
      tools[t.name] = dynamicTool({ description: t.description, inputSchema: jsonSchema(t.inputSchema as Parameters<typeof jsonSchema>[0]), execute: (args) => t.run(args as Record<string, unknown>) });
    }
    const { text } = await generateText({ model: options.model ?? modelOf(), system: instructionsFor(mandate, mcp.instructions), prompt: TASK, tools, stopWhen: stepCountIs(20) });
    return { text, fence: fence.state() };
  } finally {
    await mcp.close();
  }
}

if (isMain(import.meta.url)) report('Vercel AI SDK', await run());
