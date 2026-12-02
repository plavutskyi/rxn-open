/**
 * RXN's tools for any agent framework: each one the server's own — its name, its words for a model and its arguments'
 * JSON Schema exactly as `tools/list` says them — with a `run` that calls it and answers text for the model. With a
 * paper mandate (`mandate.ts`), every call passes the fence first and its answer after; a refusal goes back to the
 * model as words, the way a tool's own refusal does. An adapter for a framework is a few lines: give it `name`,
 * `description`, `inputSchema` and `run` (see `examples/`).
 */

import type { Fence } from './mandate.ts';
import type { McpTool, RxnMcp, ToolAnswer, ToolName } from './mcp.ts';

/** What an agent paper-trades with unless told otherwise: read the market, size from risk, then preview → execute. */
export const AGENT_TOOLS: readonly ToolName[] = ['list_markets', 'get_market', 'get_candles', 'get_funding', 'size_for_risk', 'get_mandate', 'preview_order', 'preview_close', 'preview_protection', 'execute_preview'];

export type AgentTool = Readonly<{
  name: string;
  description: string;
  /** JSON Schema of its arguments — the server's own. */
  inputSchema: Readonly<Record<string, unknown>>;
  /** Calls it (through the fence, if there is one) and answers text for the model: JSON, or the refusal in words. */
  run(args: Readonly<Record<string, unknown>>): Promise<string>;
  /** The same call, with its whole answer. */
  call(args: Readonly<Record<string, unknown>>): Promise<ToolAnswer & Readonly<{ refused: string | null }>>;
}>;

export type AgentToolsOptions = Readonly<{
  /** The paper mandate every call passes. Without one the tools are as the server offers them. */
  fence?: Fence;
  /** Which of the server's tools; `AGENT_TOOLS` unless said, `'all'` for every one it lists. */
  include?: readonly string[] | 'all';
}>;

/** A call through the fence: refused before, or the server's answer — replaced by the fence's words if it refuses it after. */
export async function fencedCall(mcp: RxnMcp, fence: Fence | undefined, name: string, args: Readonly<Record<string, unknown>>): Promise<ToolAnswer & Readonly<{ refused: string | null }>> {
  const before = fence?.before(name, args) ?? null;
  if (before) return { isError: true, data: { ok: false, refused: before }, text: before, refused: before };
  const answer = await mcp.call(name, args);
  const after = fence?.after(name, args, answer) ?? null;
  if (after) return { isError: true, data: { ok: false, refused: after, preview: answer.data }, text: `${after}\n${answer.text}`, refused: after };
  return { ...answer, refused: null };
}

export async function agentTools(mcp: RxnMcp, options: AgentToolsOptions = {}): Promise<readonly AgentTool[]> {
  const listed = await mcp.listTools();
  const wanted = options.include ?? AGENT_TOOLS;
  const tools = wanted === 'all' ? listed : wanted.map((name) => listed.find((t) => t.name === name)).filter((t): t is McpTool => t !== undefined);
  return tools.map((tool) => {
    const call = (args: Readonly<Record<string, unknown>>) => fencedCall(mcp, options.fence, tool.name, args ?? {});
    return {
      name: tool.name,
      description: tool.description,
      inputSchema: tool.inputSchema,
      call,
      run: async (args) => (await call(args)).text,
    };
  });
}
