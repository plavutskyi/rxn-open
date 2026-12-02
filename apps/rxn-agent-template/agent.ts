/**
 * Your agent on RXN — a template. It trades on paper: RXN's MCP server with `--paper`, $10,000 of play money on
 * Hyperliquid's live prices, nothing signed or sent, never counted as live. One rule decides; RXN's server works out every
 * number — the size, the fees, the dollars at risk — and the mandate below holds each order before it goes.
 *
 *   RXN_MCP_COMMAND="node /path/to/rxn-mcp.js" npm start
 *
 * Change `decide` — the rule — and `mandateOf` — the limits it keeps. Keep the rest: it reads the market, sizes from risk
 * with RXN's own tool, previews, and executes only a preview the mandate let through. No model, no key, no money: give it
 * a model when you want one, as RXN's SDK examples do.
 *
 * The rule here is an example of the shape, not a strategy to trust: it makes no promise, and neither does RXN.
 */

import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describeMandate, fencedCall, paper, paperFence, type Candles, type McpOptions, type PaperMandate, type Preview, type Receipt } from '@rxn/sdk';

/** The market it trades, as Hyperliquid names it. */
export const COIN = 'BTC';

/** The limits it keeps: one market, 3× at most, $25 at risk an order, nothing new past a $100 paper loss, one day. */
export function mandateOf(now: number = Date.now()): PaperMandate {
  return { markets: [COIN], maxLeverage: 3, maxRiskUsd: 25, maxLossUsd: 100, validUntil: now + 86_400_000 };
}

export type Candle = Readonly<{ open: number; high: number; low: number; close: number }>;
export type Decision = Readonly<{ side: 'long' | 'short'; stop: number }> | null;

/**
 * The rule — yours to change. Here: the way the last 24 hours went, with the stop past their whole range on the other
 * side. No direction, no trade.
 */
export function decide(candles: readonly Candle[]): Decision {
  if (candles.length < 2) return null;
  const first = candles[0]!.open;
  const last = candles[candles.length - 1]!.close;
  if (!(first > 0) || !(last > 0) || last === first) return null;
  const side = last > first ? 'long' : 'short';
  const stop = side === 'long' ? Math.min(...candles.map((c) => c.low)) : Math.max(...candles.map((c) => c.high));
  return { side, stop };
}

/** What a run did, in words, and what the mandate saw. */
export type Run = Readonly<{ said: string; executed: number; refusals: readonly string[]; steps: readonly string[] }>;

export type RunOptions = Readonly<{
  /** How to start RXN's MCP server: its command, or `RXN_MCP_COMMAND` in the environment. */
  mcp?: Omit<McpOptions, 'mode'>;
  mandate?: PaperMandate;
  log?: (line: string) => void;
}>;

/** One pass: read, decide, size, preview, execute — on paper, within the mandate. */
export async function run(options: RunOptions = {}): Promise<Run> {
  const mandate = options.mandate ?? mandateOf();
  const log = options.log ?? (() => {});
  const fence = paperFence(mandate);
  const steps: string[] = [];
  const mcp = await paper(options.mcp ?? {});
  const call = async <T>(name: string, args: Readonly<Record<string, unknown>>) => {
    const answer = await fencedCall(mcp, fence, name, args);
    steps.push(name);
    log(`${answer.isError ? '✗' : '✓'} ${name}${answer.isError ? ` — ${answer.text}` : ''}`);
    return { ...answer, data: answer.data as T };
  };
  const done = (said: string): Run => ({ said, executed: fence.state().executed, refusals: fence.state().refusals.map((r) => r.words), steps });
  try {
    log(describeMandate(mandate));
    const market = await call('get_market', { coin: COIN });
    if (market.isError) return done(`RXN could not read ${COIN}: ${market.text}`);
    const candles = await call<Candles>('get_candles', { coin: COIN, interval: '1h', count: 24 });
    const decision = candles.isError ? null : decide(candles.data.candles ?? []);
    if (!decision) return done('No trade: the rule saw no direction.');
    // The mandate weighs the paper account's P/L before anything opens.
    await call('get_mandate', {});
    const order = { coin: COIN, side: decision.side, riskUsd: mandate.maxRiskUsd, sl: decision.stop, leverage: mandate.maxLeverage };
    const size = await call('size_for_risk', { coin: COIN, side: decision.side, stop: decision.stop, riskUsd: mandate.maxRiskUsd, leverage: mandate.maxLeverage });
    if (size.isError) return done(`No size fits: ${size.text}`);
    const preview = await call<Preview>('preview_order', order);
    if (preview.isError || !preview.data.previewId) return done(`RXN would not preview it: ${preview.text}`);
    const receipt = await call<Receipt>('execute_preview', { previewId: preview.data.previewId });
    if (receipt.isError) return done(`Not executed: ${receipt.text}`);
    return done(`Opened on paper: ${receipt.data.action ?? 'an order'} (${receipt.data.state ?? 'no state'}), stop-loss ${decision.stop}. RXN’s preview put $${preview.data.quote?.atRisk.usd ?? '?'} at risk, within the mandate’s $${mandate.maxRiskUsd}.`);
  } finally {
    await mcp.close();
  }
}

/** Whether this file is the one node was started with. */
function isMain(url: string): boolean {
  try {
    return process.argv[1] !== undefined && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(url));
  } catch {
    return false;
  }
}

if (isMain(import.meta.url)) {
  const result = await run({ log: (line) => process.stdout.write(`${line}\n`) });
  process.stdout.write(`\n${result.said}\nexecuted on paper: ${result.executed} · refused by the mandate: ${result.refusals.length}\n`);
}
