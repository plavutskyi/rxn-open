/**
 * Verdicts — read only. Four tools, each one of RXN's verdicts (`apps/rxn/lib/reads/verdicts.ts` — the same
 * functions the public REST at rxn.gg/v1 runs): a ready answer in one call instead of a dozen raw reads, over every dex
 * at once, HIP-3 included — what holding a position costs for a number of days, an order checked before anyone signs it,
 * the cheapest venue to enter the same asset on, and every position of a public account against its liquidation with
 * funding's pull. Each answer has its `verdict` in a sentence, its figures, `asOf` and `source`.
 *
 * Nothing signs, nothing sends, no key is read. Only when the server was started with `RXN_VERDICTS` on — in any build,
 * the catalog's too, since they only read and check.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { HOLD, VERDICTS, verdictInputs, type VerdictName } from '../../../rxn/lib/reads/verdicts.ts';
import type { ReadDeps } from '../../../rxn/lib/reads/read.ts';
import type { Tool, ToolResult } from '../protocol.ts';

export { VERDICT_NAMES } from '../../../rxn/lib/reads/verdicts.ts';

const READ = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true } as const;

export function verdictTools(deps: ReadDeps): readonly Tool[] {
  const inputs = verdictInputs();
  const tool = (name: VerdictName, title: string, description: string): Tool => ({
    name,
    title,
    description,
    inputSchema: inputs[name],
    annotations: READ,
    run: (args): Promise<ToolResult> => VERDICTS[name](deps, args),
  });
  return [
    tool(
      'cost_to_hold',
      'Cost to hold a position',
      `What holding a position costs for a number of days (default ${HOLD.days}, at most ${HOLD.maxDays}), on any dex: a market order in and one out on the book now — Hyperliquid’s fee there, RXN’s builder fee, the slippage — and funding at this hour’s rate, at the rate Hyperliquid predicts (its own perps) and as the past week ran, in dollars and as a percent of the position’s value, with the total. Use it before holding a position for days, instead of reading funding, fees and the book apart.`,
    ),
    tool(
      'pretrade_check',
      'Check an order before signing',
      'An order checked before anyone signs it — a market order on isolated margin, read only: its full price with Hyperliquid’s fee and RXN’s builder fee, the margin, where it would be liquidated and how far that is, the round trip RXN’s ticket guards (it does not open one dearer than a tenth of the margin), this hour’s funding, the oracle and who sets it, a HIP-3 market’s deployer, growth mode and open-interest cap, the calendar’s events with RXN’s leverage through them — and `ok` with what would block it and warnings as facts with numbers. Use it right before deciding on an order; then quote_order or preview_order.',
    ),
    tool(
      'best_venue',
      'Cheapest venue for an asset',
      'The cheapest dex to enter the same asset on — a stock, an index, gold, a pre-IPO company that trades on several HIP-3 dexes — for the same dollars: each venue’s entry at the market now (fees, the book’s slippage and how far its price stands from one reference), the cheapest, by how much and why (price, book, fees, growth mode), funding this hour and the depth on each. Another contract or a margin in another token is said, never compared. Give a market ("xyz:TSLA") to compare from it, or a symbol or name ("TSLA") to compare from its busiest venue. Use it before entering an asset that trades on several dexes.',
    ),
    tool(
      'position_risk',
      'Position risk of an account',
      'Every position of a public account on every dex, read only: how far its liquidation stands from the mark, what funding takes from the money behind it an hour and a day, how long funding alone would take to bring its liquidation to the mark if the price stood still, and where its liquidation would be after a day and a week of funding — then the account together: value, funding a day, the nearest to liquidation, the soonest. Use it when someone asks how close a wallet’s positions are to liquidation; get_account gives the positions themselves.',
    ),
  ];
}
