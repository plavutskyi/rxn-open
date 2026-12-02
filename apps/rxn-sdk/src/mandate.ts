/**
 * A mandate on paper: the limits an agent keeps while it practises — the markets, the highest leverage, the most one
 * order may stand to lose at its stop, the paper loss at which nothing new opens, and until when. Live, the person signs
 * a mandate in their wallet and RXN's MCP server holds the agent to it before every signature; on paper there is no
 * signature and no mandate on the server, so this fence stands in for it, between the agent and the tools.
 *
 * **The fence works nothing out.** Every number it weighs is RXN's: the leverage and the dollars at risk come from the
 * server's own preview, the paper account's P/L from `get_mandate` or the last receipt. It compares them with your limits
 * and says no in words — the same words go back to the model, which can then do better. It never sums a budget, sizes an
 * order or prices anything; a number the server did not give is never taken as zero — the order is refused.
 *
 * What it holds:
 * - **Paper only:** it executes only a preview that says `paper: true`. Pointed at a live server, it executes nothing.
 * - **Markets:** an order, a close, a cancel or a protection only on the mandate's markets (`'*'` — any).
 * - **Opening an order:** `leverage` said, at most `maxLeverage`; a stop-loss (`sl`) on it; `riskUsd`, if given, at most
 *   `maxRiskUsd`; the paper account read since the last fill (`get_mandate`), its P/L above `-maxLossUsd`. Then the
 *   server's preview: its leverage at most `maxLeverage`, its dollars at risk at most `maxRiskUsd` — else that preview is
 *   never executed.
 * - **A way out** — an order that only reduces, a close, a cancel, a take-profit or a stop — goes whatever the P/L.
 * - **Execute** only a preview the fence let through, once, and nothing at all past `validUntil`.
 */

import type { PaperAccount, Preview, Quote, ToolAnswer } from './mcp.ts';
import { READ_TOOLS, TRADE_TOOLS } from './mcp.ts';

export type PaperMandate = Readonly<{
  /** The markets as Hyperliquid names them (`BTC`, `ETH`); `'*'` — any. */
  markets: readonly string[] | '*';
  /** The highest leverage an order may open with. */
  maxLeverage: number;
  /** The most one order may stand to lose at its stop-loss, fees included — as RXN's preview counts it. */
  maxRiskUsd: number;
  /** The paper loss at which nothing new opens: the account's P/L at or below minus this. */
  maxLossUsd: number;
  /** Until when: a time, a date or an ISO string. */
  validUntil: number | Date | string;
}>;

export type FenceState = Readonly<{
  /** The paper account as RXN last said it; null — not read yet, or a fill since. */
  account: PaperAccount | null;
  /** Previews the fence let through and not yet executed. */
  approved: readonly string[];
  /** What the fence refused, in order. */
  refusals: readonly Readonly<{ tool: string; words: string }>[];
  /** Receipts of what was executed through the fence. */
  executed: number;
}>;

export type Fence = Readonly<{
  mandate: PaperMandate;
  /** Before a call: null — it may go; else the words of the refusal, for the model. */
  before(tool: string, args: Readonly<Record<string, unknown>>): string | null;
  /** After a call, with its answer: null — nothing to add; else the words of a refusal that stands in for the answer. */
  after(tool: string, args: Readonly<Record<string, unknown>>, answer: ToolAnswer): string | null;
  state(): FenceState;
}>;

const KNOWN = new Set<string>([...READ_TOOLS, ...TRADE_TOOLS]);
const WAY_OUT = new Set(['preview_close', 'preview_cancel', 'preview_protection']);
const timeOf = (value: PaperMandate['validUntil']) => (value instanceof Date ? value.getTime() : typeof value === 'string' ? Date.parse(value) : value);
const usd = (value: number) => `$${value.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;

/** The mandate in words: for the agent's instructions, and for a person reading the log. */
export function describeMandate(mandate: PaperMandate): string {
  const markets = mandate.markets === '*' ? 'any market' : mandate.markets.join(', ');
  return [
    `Paper only — RXN Practice, imaginary money; nothing is signed or sent.`,
    `Markets: ${markets}.`,
    `Leverage: at most ${mandate.maxLeverage}×, said on every order.`,
    `Every order that opens carries a stop-loss (sl); RXN's preview of it may stand to lose at most ${usd(mandate.maxRiskUsd)}.`,
    `Nothing new opens once the paper account's P/L is at or below −${usd(mandate.maxLossUsd)}; closing, cancelling and stops always go.`,
    `Until ${new Date(timeOf(mandate.validUntil)).toISOString()}.`,
  ].join(' ');
}

export function paperFence(mandate: PaperMandate, options: Readonly<{ now?: () => number }> = {}): Fence {
  const now = options.now ?? Date.now;
  const until = timeOf(mandate.validUntil);
  if (!Number.isFinite(until)) throw new TypeError('mandate: validUntil is not a time');
  if (!(mandate.maxLeverage >= 1) || !(mandate.maxRiskUsd > 0) || !(mandate.maxLossUsd > 0)) throw new TypeError('mandate: maxLeverage at least 1, maxRiskUsd and maxLossUsd above 0');
  if (mandate.markets !== '*' && (!Array.isArray(mandate.markets) || mandate.markets.length === 0)) throw new TypeError('mandate: markets — a list of names, or "*"');
  let account: PaperAccount | null = null;
  const approved = new Map<string, number>();
  const refusals: { tool: string; words: string }[] = [];
  let executed = 0;

  const refuse = (tool: string, words: string) => {
    const said = `Refused by the paper mandate: ${words}`;
    refusals.push({ tool, words: said });
    return said;
  };
  const onMarkets = (coin: unknown) => mandate.markets === '*' || (typeof coin === 'string' && mandate.markets.includes(coin));
  const marketsWords = () => (mandate.markets === '*' ? 'any market' : mandate.markets.join(', '));

  function before(tool: string, args: Readonly<Record<string, unknown>>): string | null {
    if (!KNOWN.has(tool)) return refuse(tool, `${tool} is not one of RXN's tools.`);
    if ((READ_TOOLS as readonly string[]).includes(tool) || tool === 'get_mandate') return null;
    if (now() > until) return refuse(tool, `it ended at ${new Date(until).toISOString()}; nothing more is executed.`);
    if (tool === 'execute_preview') {
      const id = String(args.previewId ?? '');
      return approved.has(id) ? null : refuse(tool, 'that preview was not let through by the mandate (or it was executed already). Preview again within the limits.');
    }
    if (tool === 'preview_close' && args.coin === 'all') return null;
    if (!onMarkets(args.coin)) return refuse(tool, `${String(args.coin)} is not one of its markets (${marketsWords()}).`);
    if (WAY_OUT.has(tool) || args.reduceOnly === true) return null;
    // An order that may open.
    if (typeof args.leverage !== 'number') return refuse(tool, `say the leverage (at most ${mandate.maxLeverage}×) — RXN's default for the market may be higher.`);
    if (args.leverage > mandate.maxLeverage) return refuse(tool, `leverage ${args.leverage}× is above its ${mandate.maxLeverage}×.`);
    if (typeof args.sl !== 'number') return refuse(tool, 'an order that opens carries a stop-loss (sl).');
    if (typeof args.riskUsd === 'number' && args.riskUsd > mandate.maxRiskUsd) return refuse(tool, `riskUsd ${usd(args.riskUsd)} is above its ${usd(mandate.maxRiskUsd)} an order.`);
    if (!account) return refuse(tool, 'read the paper account first (get_mandate): the mandate weighs its P/L before anything opens.');
    if (typeof account.pnlUsd !== 'number') return refuse(tool, 'the paper account did not say its P/L: nothing opens on a number not read.');
    if (account.pnlUsd <= -mandate.maxLossUsd) return refuse(tool, `the paper P/L ${usd(account.pnlUsd)} has reached its −${usd(mandate.maxLossUsd)}: nothing new opens. Closing, cancelling and stops still go.`);
    return null;
  }

  function after(tool: string, args: Readonly<Record<string, unknown>>, answer: ToolAnswer): string | null {
    const data = (answer.data ?? {}) as Readonly<Record<string, unknown>>;
    if (tool === 'get_mandate') {
      if (data.paper !== true) {
        account = null;
        return refuse(tool, 'this server is not on paper: the paper mandate executes nothing here.');
      }
      account = (data.account as PaperAccount | undefined) ?? null;
      return null;
    }
    if (tool === 'execute_preview') {
      approved.delete(String(args.previewId ?? ''));
      if (!answer.isError) executed += 1;
      // A fill changes the account: the receipt says it as it is now, or it must be read again.
      account = data.paper === true && data.account && typeof data.account === 'object' ? (data.account as PaperAccount) : null;
      return null;
    }
    if (!tool.startsWith('preview_') || answer.isError) return null;
    const preview = data as Preview;
    if (preview.ok !== true || typeof preview.previewId !== 'string') return null;
    if (preview.paper !== true) return refuse(tool, 'that preview is not paper: the paper mandate never executes it.');
    if (tool === 'preview_order' && args.reduceOnly !== true) {
      const quote = preview.quote as Quote | undefined;
      const leverage = quote?.leverage;
      const atRisk = quote?.atRisk?.usd;
      if (typeof leverage !== 'number' || typeof atRisk !== 'number') return refuse(tool, 'RXN’s preview did not say its leverage and the dollars at risk; it will not be executed.');
      if (leverage > mandate.maxLeverage) return refuse(tool, `RXN’s preview opens at ${leverage}×, above its ${mandate.maxLeverage}×; it will not be executed.`);
      if (atRisk > mandate.maxRiskUsd) return refuse(tool, `RXN’s preview stands to lose ${usd(atRisk)} (${quote?.atRisk?.basis ?? 'at risk'}), above its ${usd(mandate.maxRiskUsd)} an order; it will not be executed. A smaller riskUsd or a nearer stop-loss fits.`);
    }
    approved.set(preview.previewId, now());
    return null;
  }

  return {
    mandate,
    before,
    after,
    state: () => ({ account, approved: [...approved.keys()], refusals: refusals.map((r) => ({ ...r })), executed }),
  };
}
