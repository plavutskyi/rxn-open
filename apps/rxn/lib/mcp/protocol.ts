/**
 * The Model Context Protocol, as much of it as RXN's servers speak: JSON-RPC 2.0 messages, the handshake
 * (`initialize`, `notifications/initialized`), `ping`, and tools (`tools/list`, `tools/call`). One handler for every
 * transport — the MCP package's stdio and Streamable HTTP (`apps/rxn-mcp/src/stdio.ts`, `http.ts`) and the hosted server
 * at rxn.gg/mcp (`serve.ts`) — with no dependency: every message is plain JSON.
 *
 * - **Versions:** the client's version is answered with itself when this server speaks it, else with the newest one it
 *   speaks (spec, «Lifecycle»).
 * - **Errors:** a malformed message or an unknown method is a JSON-RPC error; a tool that ran and could not do what was
 *   asked answers `isError: true` with the reason in words, so the model can read it and try otherwise (spec, «Tools»).
 * - **Arguments** are checked against the tool's own schema before it runs (`lib/reads/schema.ts`): a tool never sees a
 *   field it did not declare.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { ReadError as ToolError } from '../reads/error.ts';
import { createLimiter } from './rate.ts';
import { checkArgs, type JsonSchema } from '../reads/schema.ts';

/** The protocol versions this server speaks, newest first. */
export const PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'] as const;
export type ProtocolVersion = (typeof PROTOCOL_VERSIONS)[number];

export const isProtocolVersion = (value: unknown): value is ProtocolVersion => typeof value === 'string' && (PROTOCOL_VERSIONS as readonly string[]).includes(value);

/** JSON-RPC's own error codes. */
export const PARSE_ERROR = -32700;
export const INVALID_REQUEST = -32600;
export const METHOD_NOT_FOUND = -32601;
export const INVALID_PARAMS = -32602;
export const INTERNAL_ERROR = -32603;

export type JsonRpcId = string | number;
export type JsonRpcRequest = Readonly<{ jsonrpc: '2.0'; id: JsonRpcId; method: string; params?: Record<string, unknown> }>;
export type JsonRpcNotification = Readonly<{ jsonrpc: '2.0'; method: string; params?: Record<string, unknown> }>;
export type JsonRpcResponse = Readonly<{ jsonrpc: '2.0'; id: JsonRpcId | null; result?: unknown; error?: Readonly<{ code: number; message: string; data?: unknown }> }>;

/** What a tool says it does, for the client to decide how much to ask the person (spec, «Tool annotations»). */
export type ToolAnnotations = Readonly<{ title?: string; readOnlyHint?: boolean; destructiveHint?: boolean; idempotentHint?: boolean; openWorldHint?: boolean }>;

/** Where a call runs: its session's memory (previews), what it may spend, and what the client attached. */
export type CallContext = Readonly<{
  session: Session;
  /** `_meta` of the call — x402 payments ride here (`x402.ts`). */
  meta: Readonly<Record<string, unknown>>;
  signal?: AbortSignal;
  /** Who the call comes from, over HTTP: the network address the transport's pace keys (`http.ts`). None over stdio — one person's own server. */
  caller?: string;
}>;

/** One client's memory on this server: previews of actions it may execute, by id. */
export type Session = {
  readonly id: string;
  protocolVersion: ProtocolVersion | null;
  readonly memory: Map<string, unknown>;
};

export function newSession(id: string): Session {
  return { id, protocolVersion: null, memory: new Map() };
}

/** A tool's answer: data for the model, and — when it must not be taken for a success — `error` with words. */
export type ToolResult = Readonly<{ data: unknown; error?: boolean; meta?: Readonly<Record<string, unknown>> }>;

export type Tool = Readonly<{
  name: string;
  title: string;
  /** Plain English: what it does, what it needs, what it gives back. */
  description: string;
  inputSchema: JsonSchema;
  annotations: ToolAnnotations;
  run(args: Readonly<Record<string, unknown>>, context: CallContext): Promise<ToolResult>;
}>;

/**
 * A failure the tool can say in words (a market not found, a limit of the mandate): `isError` with that text. It is RXN's
 * one such error (`apps/rxn/lib/reads/error.ts`), so a read shared with the public REST fails here in the same words.
 */
export { ReadError as ToolError } from '../reads/error.ts';

export type ServerInfo = Readonly<{ name: string; title: string; version: string; instructions: string; description?: string; websiteUrl?: string }>;

/** How a server holds its answers to a chat's size and its calls to a pace (the connector directory's rules). */
export type ServerLimits = Readonly<{
  /** The longest answer a tool may give, in characters of its JSON; past it the call says so and what to ask instead. Null — none. */
  maxResultChars?: number | null;
  /** Tool calls a minute on one session (one connection); past it the call says when to ask again. Null — none. */
  callsPerMinute?: number | null;
  now?: () => number;
}>;

const record = (value: unknown): Record<string, unknown> | null => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null);

const fail = (id: JsonRpcId | null, code: number, message: string, data?: unknown): JsonRpcResponse => ({ jsonrpc: '2.0', id, error: data === undefined ? { code, message } : { code, message, data } });

/** An answer's length as the limit counts it: the characters of its text — its compact JSON, or its words. */
export const answerChars = (data: unknown): number => (typeof data === 'string' ? data : JSON.stringify(data)).length;

/** What a tool gives in place of an answer longer than `maxChars`: how long it was, and what to ask for instead. */
export function tooLong(chars: number, maxChars: number): ToolResult {
  return { data: { error: `The answer is ${chars.toLocaleString('en-US')} characters — more than this server puts into a chat (${maxChars.toLocaleString('en-US')}). Ask for less: a smaller limit, count, hours or levels.`, answerChars: chars, maxChars }, error: true };
}

/** The text a model reads for a tool's answer: compact JSON, or the words of a failure — never longer than `maxChars`. */
export function toolContent(result: ToolResult, maxChars: number | null = null): Record<string, unknown> {
  const structured = record(result.data);
  const text = typeof result.data === 'string' ? result.data : JSON.stringify(result.data);
  if (maxChars !== null && text.length > maxChars && !result.error) return toolContent(tooLong(text.length, maxChars));
  return {
    content: [{ type: 'text', text }],
    ...(structured ? { structuredContent: structured } : {}),
    ...(result.error ? { isError: true } : {}),
    ...(result.meta ? { _meta: result.meta } : {}),
  };
}

export type McpServer = Readonly<{
  info: ServerInfo;
  tools: readonly Tool[];
  /** What this server holds its answers and calls to (null — nothing), to say them (`pages.ts`). */
  limits: Readonly<{ maxResultChars: number | null; callsPerMinute: number | null }>;
  /**
   * One message in, its answer out — null for a notification or a response (nothing to answer). A batch (protocol
   * 2025-03-26 and older; refused once a session speaks 2025-06-18 or later) answers with the list of its answers, or
   * null when it held only notifications.
   */
  handle(message: unknown, session: Session, signal?: AbortSignal, caller?: string): Promise<JsonRpcResponse | readonly JsonRpcResponse[] | null>;
}>;

/** A sentence ends once: «… in 12 s.» stays as it is. */
const sentence = (text: string) => (/[.!?…]$/.test(text) ? text : `${text}.`);

/** An unexpected fault in words a model can act on — never its stack: nothing of this machine leaks into a chat. */
function faultOf(error: unknown): unknown {
  const words = sentence(`The tool failed: ${error instanceof Error ? error.message.slice(0, 200) : 'unknown error'}`);
  /* A spent budget says when to ask again (`hl.ts`, WeightSpentError). */
  const retryInMs = error instanceof Error ? (error as { retryInMs?: unknown }).retryInMs : undefined;
  return typeof retryInMs === 'number' && Number.isFinite(retryInMs) ? { error: words, retryInSeconds: Math.ceil(retryInMs / 1000) } : words;
}

export function createMcpServer(info: ServerInfo, tools: readonly Tool[], limits: ServerLimits = {}): McpServer {
  const byName = new Map(tools.map((tool) => [tool.name, tool]));
  if (byName.size !== tools.length) throw new Error('Two tools share a name.');
  const maxChars = limits.maxResultChars ?? null;
  const pace = limits.callsPerMinute ? { per: limits.callsPerMinute, limiter: createLimiter(limits.callsPerMinute, limits.now) } : null;

  const listed = tools.map((tool) => ({ name: tool.name, title: tool.title, description: tool.description, inputSchema: tool.inputSchema, annotations: { title: tool.title, ...tool.annotations } }));

  async function one(message: unknown, session: Session, signal?: AbortSignal, caller?: string): Promise<JsonRpcResponse | null> {
    const m = record(message);
    if (!m || m.jsonrpc !== '2.0') return fail(null, INVALID_REQUEST, 'Not a JSON-RPC 2.0 message.');
    const hasId = typeof m.id === 'string' || typeof m.id === 'number';
    /* A response from the client (to nothing this server asks) and a notification: nothing to answer. */
    if (typeof m.method !== 'string') return hasId && ('result' in m || 'error' in m) ? null : fail(hasId ? (m.id as JsonRpcId) : null, INVALID_REQUEST, 'No method.');
    if (!hasId) return null;
    const id = m.id as JsonRpcId;
    const params = record(m.params) ?? {};
    try {
      switch (m.method) {
        case 'initialize': {
          const asked = params.protocolVersion;
          const version: ProtocolVersion = isProtocolVersion(asked) ? asked : PROTOCOL_VERSIONS[0];
          session.protocolVersion = version;
          return {
            jsonrpc: '2.0',
            id,
            result: {
              protocolVersion: version,
              capabilities: { tools: { listChanged: false } },
              serverInfo: { name: info.name, title: info.title, version: info.version, ...(info.description ? { description: info.description } : {}), ...(info.websiteUrl ? { websiteUrl: info.websiteUrl } : {}) },
              instructions: info.instructions,
            },
          };
        }
        case 'ping':
          return { jsonrpc: '2.0', id, result: {} };
        case 'tools/list':
          return { jsonrpc: '2.0', id, result: { tools: listed } };
        case 'tools/call': {
          const name = params.name;
          const tool = typeof name === 'string' ? byName.get(name) : undefined;
          if (!tool) return fail(id, INVALID_PARAMS, `Unknown tool: ${String(name)}.`);
          const args = params.arguments === undefined ? {} : record(params.arguments);
          if (!args) return fail(id, INVALID_PARAMS, 'Arguments must be an object.');
          const problem = checkArgs(tool.inputSchema, args);
          if (problem) return { jsonrpc: '2.0', id, result: toolContent({ data: `Invalid arguments: ${problem}`, error: true }) };
          if (pace) {
            const waitMs = pace.limiter.take(session.id);
            if (waitMs > 0) return { jsonrpc: '2.0', id, result: toolContent({ data: { error: `Too many calls on this connection: ${pace.per} a minute. Ask again in ${Math.ceil(waitMs / 1000)} s.`, retryInSeconds: Math.ceil(waitMs / 1000) }, error: true }) };
          }
          const meta = record(params._meta) ?? {};
          try {
            return { jsonrpc: '2.0', id, result: toolContent(await tool.run(args, { session, meta, signal, ...(caller ? { caller } : {}) }), maxChars) };
          } catch (error) {
            if (error instanceof ToolError) return { jsonrpc: '2.0', id, result: toolContent({ data: error.data === undefined ? error.message : { error: error.message, ...(record(error.data) ?? { detail: error.data }) }, error: true }) };
            return { jsonrpc: '2.0', id, result: toolContent({ data: faultOf(error), error: true }) };
          }
        }
        default:
          return fail(id, METHOD_NOT_FOUND, `Method not found: ${m.method}.`);
      }
    } catch (error) {
      return fail(id, INTERNAL_ERROR, error instanceof Error ? error.message.slice(0, 200) : 'Internal error.');
    }
  }

  return {
    info,
    tools,
    limits: { maxResultChars: maxChars, callsPerMinute: pace?.per ?? null },
    async handle(message, session, signal, caller) {
      if (Array.isArray(message)) {
        if (message.length === 0) return fail(null, INVALID_REQUEST, 'An empty batch.');
        /* Batches left the protocol with 2025-06-18: a session on it or later sends one message at a time. */
        if (session.protocolVersion !== null && session.protocolVersion >= '2025-06-18') return fail(null, INVALID_REQUEST, 'Batches are not part of this protocol version.');
        const answers = (await Promise.all(message.map((item) => one(item, session, signal, caller)))).filter((a): a is JsonRpcResponse => a !== null);
        return answers.length > 0 ? answers : null;
      }
      return one(message, session, signal, caller);
    },
  };
}

/** A line or a body that is not JSON: JSON-RPC's own answer. */
export function parseError(): JsonRpcResponse {
  return fail(null, PARSE_ERROR, 'Parse error: not JSON.');
}
