/**
 * An agent under a mandate on paper — LangGraph. RXN's tools come from RXN's MCP server through the SDK, each behind the
 * paper mandate, as LangChain tools with the server's own JSON Schema; the graph is the usual loop — the model, then the
 * tools it asked for, until it answers. RXN's MCP server is the command `RXN_MCP_COMMAND` names (README.md).
 *
 *   RXN_EXAMPLE_MODEL=anthropic:claude-sonnet-5-5 ANTHROPIC_API_KEY=… node langgraph.ts
 *   RXN_EXAMPLE_MODEL=openai:<model> OPENAI_API_KEY=… node langgraph.ts
 */

import { ChatAnthropic } from '@langchain/anthropic';
import type { BaseChatModel } from '@langchain/core/language_models/chat_models';
import { HumanMessage, SystemMessage } from '@langchain/core/messages';
import { tool } from '@langchain/core/tools';
import { END, MessagesAnnotation, START, StateGraph } from '@langchain/langgraph';
import { ToolNode, toolsCondition } from '@langchain/langgraph/prebuilt';
import { ChatOpenAI } from '@langchain/openai';
import { agentTools, paper, paperFence, type McpOptions } from '@rxn/sdk';
import { exampleMandate, instructionsFor, isMain, modelFromEnv, report, TASK, type ExampleResult } from './shared.ts';

/** `anthropic:<model>` or `openai:<model>`, as `RXN_EXAMPLE_MODEL` says it. */
export function modelOf(id = modelFromEnv('anthropic:claude-sonnet-5-5')!): BaseChatModel {
  const [provider, ...rest] = id.split(':');
  const model = rest.join(':');
  if (provider === 'anthropic') return new ChatAnthropic({ model });
  if (provider === 'openai') return new ChatOpenAI({ model });
  throw new Error(`RXN_EXAMPLE_MODEL: anthropic:<model> or openai:<model>, not ${id}`);
}

export async function run(options: Readonly<{ model?: BaseChatModel; mcp?: Omit<McpOptions, 'mode'> }> = {}): Promise<ExampleResult> {
  const mandate = exampleMandate();
  const fence = paperFence(mandate);
  const mcp = await paper(options.mcp);
  try {
    const tools = (await agentTools(mcp, { fence })).map((t) => tool(async (args: Record<string, unknown>) => t.run(args), { name: t.name, description: t.description, schema: t.inputSchema as Record<string, unknown> }));
    const chat = options.model ?? modelOf();
    if (!chat.bindTools) throw new Error('this model cannot call tools');
    const model = chat.bindTools(tools);
    const graph = new StateGraph(MessagesAnnotation)
      .addNode('agent', async (state) => ({ messages: [await model.invoke(state.messages)] }))
      .addNode('tools', new ToolNode(tools))
      .addEdge(START, 'agent')
      .addConditionalEdges('agent', toolsCondition, ['tools', END])
      .addEdge('tools', 'agent')
      .compile();
    const out = await graph.invoke({ messages: [new SystemMessage(instructionsFor(mandate, mcp.instructions)), new HumanMessage(TASK)] }, { recursionLimit: 40 });
    const last = out.messages.at(-1);
    return { text: typeof last?.content === 'string' ? last.content : JSON.stringify(last?.content ?? ''), fence: fence.state() };
  } finally {
    await mcp.close();
  }
}

if (isMain(import.meta.url)) report('LangGraph', await run());
