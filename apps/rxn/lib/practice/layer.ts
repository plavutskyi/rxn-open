import type { Instrument, NewOrderTerms, TradingLayerState } from '../chart/contract.ts';
import { LAST_BASIS } from '../chart/hyperliquid.ts';
import { practiceFees, plain } from './rules.ts';

/**
 * The chart's trading layer in practice: the market's terms — the ticket's size, the kinds a paper account takes, the
 * price triggers wake on, the fee — with the lines and the position left to the paper account (the chart draws the
 * account's own). The chart wears the practice sign and sends every draft to the account, never to a venue.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

/** What the paper account takes from the chart: every kind the core's executor fills. */
export const PRACTICE_KINDS: NewOrderTerms['kinds'] = ['limit', 'stop', 'stop_limit', 'bracket', 'take_profit', 'stop_loss', 'oco', 'close'];

export function practiceLayer(
  args: Readonly<{
    instrument: Instrument;
    /** The prices of now, fresh — the mark a trigger wakes on, the middle a limit must not cross; none on a replay. */
    prices: Readonly<{ mark?: number | null; mid?: number | null }> | null;
    /** The ticket's size in coins, on the lot; without one, the position's size, else the market's lot. */
    size: string;
    tradable: boolean;
    reason: string | null;
    /** Triggers wake on the mark live, on the last price on a replay. */
    triggerKind: 'mark' | 'last';
  }>,
): TradingLayerState {
  const prices: Record<string, string> = {};
  if (args.prices?.mark) prices.mark = plain(args.prices.mark, 10);
  if (args.prices?.mid) prices.mid = plain(args.prices.mid, 10);
  return {
    instrument: args.instrument,
    view: LAST_BASIS,
    lines: [],
    position: null,
    tradable: args.tradable,
    not_tradable_reason: args.tradable ? null : args.reason,
    armed: false,
    prices,
    fee_rate: plain(practiceFees().taker),
    new_orders: { size: Number(args.size) > 0 ? args.size : args.instrument.lot, trigger_kind: args.triggerKind, kinds: PRACTICE_KINDS },
    practice: true,
  };
}
