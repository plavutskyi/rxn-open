/**
 * RXN's MCP server, started and spoken to over stdio: one JSON-RPC message a line each way (MCP, «Transports — stdio»).
 * The server is RXN's own (`apps/rxn-mcp`), started by the command you name — `command` and `args`, or `RXN_MCP_COMMAND`.
 * It is not on npm yet, so the SDK starts nothing by itself: no command named, and it refuses in words, never `npx`.
 * One of the server's modes:
 *
 * - `paper` (`--paper`): the six trade tools against a paper account on this computer — $10,000 of imaginary money on
 *   Hyperliquid's live prices, nothing signed or sent, never counted as live. The default here.
 * - `read-only` (`--read-only`): the twelve read tools only.
 * - `default`: what the server's own environment turns on — read only unless the person set up trading with their own key
 *   and signed mandate (the server's own `connect` command). This SDK never holds, reads or passes a key.
 *
 * The client adds nothing: every answer is the server's `structuredContent` (or its text), and every number in it RXN's.
 * A tool that refused answers `isError: true` with the reason in words — given back as it is, never thrown.
 */

import { spawn, type ChildProcess } from 'node:child_process';
import type { Basis, Candles, Events, Funding, GetCandlesParams, GetEventsParams, GetFundingParams, GetMarketParams, GetOrderBookParams, GetRecentTradesParams, GetSpotBasisParams, ListMarketsParams, Market, MarketList, OrderBook, Screener, ScreenMarketsParams, Size, SizeForRiskParams, Trades } from './openapi.ts';

export type McpMode = 'paper' | 'read-only' | 'default';

/**
 * The npm name RXN's MCP server is meant to be published under — a working name: it is not final, and until
 * the package is published under it nothing runs it implicitly. `serverCommand` never puts it in a command; whoever
 * starts the server names the command (`command`, or `RXN_MCP_COMMAND`).
 */
export const MCP_PACKAGE = '@rxn/mcp';
export const PROTOCOL_VERSION = '2025-06-18';

export const READ_TOOLS = ['list_markets', 'screen_markets', 'get_market', 'get_order_book', 'get_recent_trades', 'get_candles', 'get_funding', 'get_spot_basis', 'get_account', 'size_for_risk', 'quote_order', 'get_events'] as const;
export const TRADE_TOOLS = ['get_mandate', 'preview_order', 'preview_close', 'preview_cancel', 'preview_protection', 'execute_preview'] as const;
export type ReadTool = (typeof READ_TOOLS)[number];
export type TradeTool = (typeof TRADE_TOOLS)[number];
export type ToolName = ReadTool | TradeTool;

/** A preview's arguments, as the trade tools take them (the server's `tools/list` says each in words). */
export type PreviewOrderArgs = Readonly<{
  coin: string;
  side: 'long' | 'short';
  type?: 'market' | 'limit' | 'stop';
  marginUsd?: number;
  coins?: number;
  riskUsd?: number;
  price?: number;
  trigger?: number;
  tp?: number;
  sl?: number;
  leverage?: number;
  margin?: 'isolated' | 'cross';
  postOnly?: boolean;
  reduceOnly?: boolean;
}>;

/** What each tool takes. The read tools take what the REST route of the same read takes (`openapi.ts`). */
export type ToolArgs = {
  list_markets: ListMarketsParams;
  screen_markets: ScreenMarketsParams;
  get_market: GetMarketParams;
  get_order_book: GetOrderBookParams;
  get_recent_trades: GetRecentTradesParams;
  get_candles: GetCandlesParams;
  get_funding: GetFundingParams;
  get_spot_basis: GetSpotBasisParams;
  get_account: Readonly<{ address: string; [field: string]: unknown }>;
  size_for_risk: SizeForRiskParams;
  quote_order: PreviewOrderArgs & Readonly<{ address?: string }>;
  get_events: GetEventsParams;
  get_mandate: Record<string, never>;
  preview_order: PreviewOrderArgs;
  preview_close: Readonly<{ coin: string; share?: number }>;
  preview_cancel: Readonly<{ coin: string; oid: number }>;
  preview_protection: Readonly<{ coin: string; tp?: number; sl?: number; guard?: boolean }>;
  execute_preview: Readonly<{ previewId: string }>;
};

/** An order before anyone signs it, as RXN quotes it (`quote_order`, and every order preview). */
export type Quote = Readonly<{
  coin: string;
  ok: boolean;
  problem: Readonly<{ code: string; words: string }> | null;
  size: string;
  entry: number;
  valueUsd: number | null;
  leverage: number;
  rxnMaxLeverage: number;
  marginUsd: number | null;
  fees: Readonly<{ hyperliquidUsd: number; rxnUsd: number; rxnBps: number }>;
  liquidation: number | null;
  /** What the order stands to lose, as RXN counts it: at the stop-loss with both fees, or the margin, or the account. */
  atRisk: Readonly<{ usd: number | null; basis: string }>;
  [field: string]: unknown;
}>;

/** The paper account as `get_mandate` and every paper receipt say it. */
export type PaperAccount = Readonly<{ startUsd: number; balanceUsd: number; equityUsd: number; pnlUsd: number; availableUsd: number; feesUsd: number; trades: number; [field: string]: unknown }>;

/** A preview: what would be sent, and the id to execute it with (within 2 minutes, once). */
export type Preview = Readonly<{ ok: boolean; paper?: boolean; previewId?: string; expiresAt?: string; action?: string; quote?: Quote; refused?: string; [field: string]: unknown }>;

/** What `execute_preview` answers: filled, resting or refused, in RXN's words. */
export type Receipt = Readonly<{ ok: boolean; paper?: boolean; state?: string; previewId?: string; action?: string; refused?: string; account?: PaperAccount; [field: string]: unknown }>;

/** What each tool answers when it does what it was asked. The read tools answer as their REST routes do. */
export type ToolData = {
  list_markets: MarketList;
  screen_markets: Screener;
  get_market: Market;
  get_order_book: OrderBook;
  get_recent_trades: Trades;
  get_candles: Candles;
  get_funding: Funding;
  get_spot_basis: Basis;
  get_account: Readonly<Record<string, unknown>>;
  size_for_risk: Size;
  quote_order: Quote;
  get_events: Events;
  get_mandate: Readonly<{ mode?: string; paper?: boolean; account?: PaperAccount; [field: string]: unknown }>;
  preview_order: Preview;
  preview_close: Preview;
  preview_cancel: Preview;
  preview_protection: Preview;
  execute_preview: Receipt;
};

/** One tool's answer: `isError` — it could not do what was asked, and `text` says why. */
export type ToolAnswer<T = unknown> = Readonly<{ isError: boolean; data: T; text: string }>;

/** A tool as the server lists it: its name, its words for a model, its arguments' JSON Schema. */
export type McpTool = Readonly<{ name: string; title?: string; description: string; inputSchema: Readonly<Record<string, unknown>>; annotations?: Readonly<Record<string, unknown>> }>;

export type ServerCommand = Readonly<{ command: string; args: readonly string[] }>;

export type McpOptions = Readonly<{
  mode?: McpMode;
  /** The command that starts the server; else `RXN_MCP_COMMAND` (a JSON array, or words split on spaces). Neither — `NO_SERVER`, refused. */
  command?: string;
  args?: readonly string[];
  /** The server's environment: this process's unless said. A paper server refuses to start beside a key or a mandate. */
  env?: Readonly<Record<string, string | undefined>>;
  cwd?: string;
  /** How long one call may take; 60 s unless said. */
  timeoutMs?: number;
  clientInfo?: Readonly<{ name: string; version: string }>;
  /** The server's own notes (stderr), a line at a time; kept for an error message unless you take them. */
  onStderr?: (line: string) => void;
}>;

const FLAG: Readonly<Record<McpMode, string | null>> = { paper: '--paper', 'read-only': '--read-only', default: null };

/** A call the server could not answer at all — gone, timed out, or a JSON-RPC error (not a tool's refusal) — or no server named. */
export class McpError extends Error {
  readonly code: number | null;
  constructor(message: string, code: number | null = null) {
    super(message);
    this.name = 'McpError';
    this.code = code;
  }
}

/** Why nothing starts when no command is named, and how to name one. */
export const NO_SERVER = [
  'No MCP server named, so none was started.',
  'RXN’s MCP server is not on npm yet, and the SDK does not run npx for you.',
  'Name the command that starts it: connectMcp({ command, args }), or RXN_MCP_COMMAND (words, or a JSON array of them).',
  'From a copy of RXN’s repository: `npm ci` in apps/rxn, then `npm ci && npm run build` in apps/rxn-mcp, and',
  'RXN_MCP_COMMAND="node /path/to/apps/rxn-mcp/dist/rxn-mcp.js".',
].join(' ');

/** The command a mode starts — for a framework that starts MCP servers itself (Claude Agent SDK, Codex, Cursor). */
export function serverCommand(options: Pick<McpOptions, 'mode' | 'command' | 'args' | 'env'> = {}): ServerCommand {
  const env = options.env ?? process.env;
  let base: string[];
  if (options.command) base = [options.command, ...(options.args ?? [])];
  else if (env.RXN_MCP_COMMAND?.trim()) {
    const said = env.RXN_MCP_COMMAND.trim();
    base = said.startsWith('[') ? (JSON.parse(said) as string[]) : said.split(/\s+/);
    if (!Array.isArray(base) || base.length === 0 || base.some((part) => typeof part !== 'string' || !part)) throw new TypeError('RXN_MCP_COMMAND: a command, as words or a JSON array of them');
  } else throw new McpError(NO_SERVER);
  const flag = FLAG[options.mode ?? 'paper'];
  const others = Object.values(FLAG).filter((f): f is string => f !== null && f !== flag);
  if (base.some((part) => others.includes(part))) throw new TypeError(`the command names ${others.filter((f) => base.includes(f)).join(', ')}, but the mode is ${options.mode ?? 'paper'}`);
  const args = flag && !base.includes(flag) ? [...base.slice(1), flag] : base.slice(1);
  return { command: base[0]!, args };
}

type Pending = { resolve: (value: unknown) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> };

export class RxnMcp {
  readonly mode: McpMode;
  readonly command: ServerCommand;
  serverInfo: Readonly<{ name?: string; version?: string; [field: string]: unknown }> = {};
  /** The server's own instructions for a model: what its tools are for and in what order. */
  instructions = '';
  protocolVersion = '';
  readonly #child: ChildProcess;
  readonly #timeoutMs: number;
  readonly #pending = new Map<number, Pending>();
  readonly #stderr: string[] = [];
  #next = 1;
  #buffer = '';
  #gone: Error | null = null;
  #tools: readonly McpTool[] | null = null;

  constructor(options: McpOptions = {}) {
    this.mode = options.mode ?? 'paper';
    this.command = serverCommand(options);
    this.#timeoutMs = options.timeoutMs ?? 60_000;
    this.#child = spawn(this.command.command, [...this.command.args], { cwd: options.cwd, env: { ...(options.env ?? process.env) } as NodeJS.ProcessEnv, stdio: ['pipe', 'pipe', 'pipe'] });
    this.#child.stdout!.setEncoding('utf8');
    this.#child.stdout!.on('data', (chunk: string) => this.#read(chunk));
    this.#child.stderr!.setEncoding('utf8');
    let line = '';
    this.#child.stderr!.on('data', (chunk: string) => {
      line += chunk;
      let at = line.indexOf('\n');
      while (at >= 0) {
        const text = line.slice(0, at).replace(/\r$/, '');
        line = line.slice(at + 1);
        if (options.onStderr) options.onStderr(text);
        else this.#stderr.push(text) > 50 && this.#stderr.shift();
        at = line.indexOf('\n');
      }
    });
    this.#child.stdin!.on('error', () => undefined);
    this.#child.on('error', (error) => this.#end(new McpError(`the MCP server did not start (${this.command.command}): ${error.message}`)));
    this.#child.on('exit', (code, signal) => this.#end(new McpError(`the MCP server ended (${signal ?? `exit ${code}`})${this.#stderr.length ? `: ${this.#stderr.slice(-5).join(' · ')}` : ''}`)));
  }

  #end(error: Error) {
    if (this.#gone) return;
    this.#gone = error;
    for (const [, pending] of this.#pending) {
      clearTimeout(pending.timer);
      pending.reject(error);
    }
    this.#pending.clear();
  }

  #read(chunk: string) {
    this.#buffer += chunk;
    let at = this.#buffer.indexOf('\n');
    while (at >= 0) {
      const text = this.#buffer.slice(0, at).trim();
      this.#buffer = this.#buffer.slice(at + 1);
      at = this.#buffer.indexOf('\n');
      if (!text) continue;
      let message: { id?: unknown; result?: unknown; error?: { code?: number; message?: string } };
      try {
        message = JSON.parse(text);
      } catch {
        continue;
      }
      if (typeof message.id !== 'number') continue;
      const pending = this.#pending.get(message.id);
      if (!pending) continue;
      this.#pending.delete(message.id);
      clearTimeout(pending.timer);
      if (message.error) pending.reject(new McpError(message.error.message ?? 'JSON-RPC error', message.error.code ?? null));
      else pending.resolve(message.result);
    }
  }

  #send(message: Readonly<Record<string, unknown>>) {
    if (this.#gone) throw this.#gone;
    this.#child.stdin!.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`);
  }

  /** One JSON-RPC request and its answer. */
  request(method: string, params: Readonly<Record<string, unknown>> = {}): Promise<unknown> {
    if (this.#gone) return Promise.reject(this.#gone);
    const id = this.#next++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.#pending.delete(id);
        reject(new McpError(`${method}: no answer in ${Math.round(this.#timeoutMs / 1000)} s`));
      }, this.#timeoutMs);
      this.#pending.set(id, { resolve, reject, timer });
      try {
        this.#send({ id, method, params });
      } catch (error) {
        clearTimeout(timer);
        this.#pending.delete(id);
        reject(error as Error);
      }
    });
  }

  /** The handshake: `initialize`, then `notifications/initialized`. `connectMcp` makes it. */
  async initialize(clientInfo: Readonly<{ name: string; version: string }> = { name: 'rxn-sdk', version: '0.1.0' }): Promise<void> {
    const result = (await this.request('initialize', { protocolVersion: PROTOCOL_VERSION, capabilities: {}, clientInfo })) as { protocolVersion?: string; serverInfo?: Record<string, unknown>; instructions?: string };
    this.protocolVersion = result.protocolVersion ?? '';
    this.serverInfo = result.serverInfo ?? {};
    this.instructions = result.instructions ?? '';
    this.#send({ method: 'notifications/initialized' });
  }

  /** The tools the server offers in its mode, with their words and arguments — what a model should be shown. */
  async listTools(): Promise<readonly McpTool[]> {
    if (!this.#tools) this.#tools = ((await this.request('tools/list')) as { tools: McpTool[] }).tools;
    return this.#tools;
  }

  /** One tool call. A refusal is an answer (`isError: true`, the reason in `text`), not an exception. */
  async call<N extends ToolName>(name: N, args: ToolArgs[N]): Promise<ToolAnswer<ToolData[N]>>;
  async call(name: string, args?: Readonly<Record<string, unknown>>): Promise<ToolAnswer>;
  async call(name: string, args: Readonly<Record<string, unknown>> = {}): Promise<ToolAnswer> {
    const result = (await this.request('tools/call', { name, arguments: args })) as { isError?: boolean; structuredContent?: unknown; content?: { type: string; text?: string }[] };
    const text = (result.content ?? []).filter((c) => c.type === 'text').map((c) => c.text ?? '').join('\n');
    let data: unknown = result.structuredContent;
    if (data === undefined) {
      try {
        data = JSON.parse(text);
      } catch {
        data = text;
      }
    }
    return { isError: result.isError === true, data, text: text || JSON.stringify(data) };
  }

  /** Ends the server: closes its stdin, and stops it if it has not ended in `graceMs`. */
  async close(graceMs = 3_000): Promise<void> {
    // Never started (no pid), or already ended: nothing to wait for.
    if (this.#child.pid === undefined || this.#child.exitCode !== null || this.#child.signalCode !== null) return;
    const ended = new Promise<void>((resolve) => this.#child.once('exit', () => resolve()));
    this.#child.stdin!.end();
    const term = setTimeout(() => this.#child.kill('SIGTERM'), graceMs);
    const kill = setTimeout(() => this.#child.kill('SIGKILL'), graceMs * 2);
    await ended;
    clearTimeout(term);
    clearTimeout(kill);
  }
}

/** Starts RXN's MCP server — the command you name — and makes the handshake. Close it with `close()` when done. */
export async function connectMcp(options: McpOptions = {}): Promise<RxnMcp> {
  const mcp = new RxnMcp(options);
  try {
    await mcp.initialize(options.clientInfo);
  } catch (error) {
    await mcp.close(500).catch(() => undefined);
    throw error;
  }
  return mcp;
}

/** RXN's MCP server on paper: the trade tools against $10,000 of imaginary money, nothing signed or sent. No command named — `McpError`, nothing started. */
export const paper = (options: Omit<McpOptions, 'mode'> = {}) => connectMcp({ ...options, mode: 'paper' });

/** RXN's MCP server with the read tools only. */
export const readOnly = (options: Omit<McpOptions, 'mode'> = {}) => connectMcp({ ...options, mode: 'read-only' });
