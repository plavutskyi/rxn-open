import { domVerdict, type DomPlace } from '../../engine/dom.ts';
import type { DomAnswer } from '../scalp/dom-hand.ts';
import type { MarginMode, OrderRequest, ToolOutcome } from '../../lib/trading/tools/types.ts';

/**
 * The live hand of the desk's ladders (`ScalpDom.tsx`) between a ladder's plan and the trading code: the request a plan is
 * for the account, and what the trading code's outcome says back to the ladder. Pure but for what it is handed, so the
 * page and `node --test` go the same way — the test drives a plan of the engine through this request into the trade tools
 * on a made-up Hyperliquid (a silence, a 429, a part filled) and back to the ladder's line
 * (`lib/trading/scalp-dom-path.test.mjs`).
 *
 * Relative imports only: `node --test` imports this module directly.
 */

/** The terms an order of the ladder's goes at: the ticket's leverage and margin, a held position's own where there is one. */
export type DomTerms = Readonly<{ leverage: number; margin: MarginMode }>;

/**
 * The request a plan of the ladder's is: a post-only limit at the row (`Alo`: no RXN fee on a manual post-only order), an
 * order at the market, or a stop entry at the market once its trigger is crossed — of the ladder's size in coins, never
 * reduce-only. The ticket speaks of long and short: a buy opens or adds to a long, a sell to a short.
 */
export function domRequest(coin: string, plan: DomPlace, terms: DomTerms): OrderRequest {
  const base = { coin, side: plan.side === 'buy' ? ('long' as const) : ('short' as const), size: { coins: Number(plan.size) }, leverage: terms.leverage, margin: terms.margin, reduceOnly: false };
  if (plan.kind === 'stop') return { ...base, type: 'stop', trigger: plan.price, stopMarket: true };
  return plan.kind === 'limit' ? { ...base, type: 'limit', tif: 'Alo', price: plan.price } : { ...base, type: 'market' };
}

export type DomAnswerDeps = Readonly<{
  /** The trading code's last note: why an action stopped before anything was signed. */
  note: () => Readonly<{ ok: boolean; text: string }> | null;
  /** A problem's code in the page's words. */
  problem: (code: string) => string;
  /** The account read again — at once after a silence, before anything else is said. */
  reread: () => void;
}>;

/**
 * What an outcome says to the ladder, honestly (`domVerdict`): held before signing — the trading code's own note; a
 * silence — «may have gone», and the account is read again at once, never «not sent»; a 429 past its order's expiry —
 * never placed; a part filled — how much of `requested`. The time to Hyperliquid's answer is the latency meter's, taken
 * where the order leaves (the ladder reads it): what comes back here includes the page's reads after it.
 */
export function domAnswerOf(outcome: ToolOutcome | null, requested: number | null, deps: DomAnswerDeps): DomAnswer | null {
  if (!outcome) {
    const note = deps.note();
    return note && !note.ok ? { ok: false, ms: null, said: note.text, verdict: 'held' } : null;
  }
  const { verdict, filled } = domVerdict(outcome, requested);
  if (verdict === 'unknown') deps.reread();
  const why = outcome.ok ? null : outcome.problems[0] ? deps.problem(outcome.problems[0]) : (deps.note()?.text ?? null);
  return { ok: outcome.ok, ms: null, said: why, verdict, filled };
}

/** Several actions of one gesture (a drag of two orders on a row): the first that failed speaks for them, else the first. */
export function domAnswerOfAll(outcomes: readonly (ToolOutcome | null)[], requested: number | null, deps: DomAnswerDeps): DomAnswer | null {
  const failed = outcomes.find((o) => o && !o.ok) ?? null;
  return domAnswerOf(failed ?? outcomes[0] ?? null, requested, deps);
}
