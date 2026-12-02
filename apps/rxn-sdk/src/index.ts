/**
 * RXN's SDK — a thin client, nothing more: the read-only REST at rxn.gg/v1 (`createRest`), its webhooks' signatures
 * (`verifyWebhook`, `webhookHandler`, ids shared across instances with `redisIds`), RXN's MCP server over stdio, paper first (`paper`, `connectMcp`), and RXN's tools
 * for any agent framework under a paper mandate (`agentTools`, `paperFence`). Every number is worked out by RXN's server;
 * the SDK carries it and compares it with your limits, and never computes one of its own.
 */

export { createRest, DEFAULT_BASE_URL, RxnApiError, type RateLimit, type RestOptions, type RxnRest } from './rest.ts';
export { ID_HEADER, readWebhook, recentIds, SIGNATURE_HEADER, signWebhook, TIMESTAMP_HEADER, TOLERANCE_S, verifyWebhook, WebhookError, webhookHandler, type Reserved, type SeenIds, type VerifyInput, type WebhookHandlerOptions } from './webhooks.ts';
export { RELEASE_SCRIPT, redisIds, upstashCommand, type RedisCommand, type RedisIdsOptions, type UpstashOptions } from './webhook-ids.ts';
export {
  connectMcp,
  MCP_PACKAGE,
  McpError,
  NO_SERVER,
  paper,
  PROTOCOL_VERSION,
  READ_TOOLS,
  readOnly,
  RxnMcp,
  serverCommand,
  TRADE_TOOLS,
  type McpMode,
  type McpOptions,
  type McpTool,
  type PaperAccount,
  type Preview,
  type PreviewOrderArgs,
  type Quote,
  type ReadTool,
  type Receipt,
  type ServerCommand,
  type ToolAnswer,
  type ToolArgs,
  type ToolData,
  type ToolName,
  type TradeTool,
} from './mcp.ts';
export { describeMandate, paperFence, type Fence, type FenceState, type PaperMandate } from './mandate.ts';
export { AGENT_TOOLS, agentTools, fencedCall, type AgentTool, type AgentToolsOptions } from './tools.ts';
export * from './openapi.ts';
