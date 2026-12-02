/**
 * The market wire — read only: one tool, `get_market_wire`, over the same function rxn.gg's terminal draws its
 * line beside the chart from and the public REST answers `/v1/markets/{coin}/wire` with (`apps/rxn/lib/reads/wire.ts`):
 * what is new on one market, each fact with its time and its source — earnings and US releases from RXN's calendar, a
 * listing in its first week, a funding record of the week, the day's move of a HIP-3 market that is not crypto. The
 * articles of rxn.gg/news and the SEC filings RXN's editor read live on rxn.gg's server: here the answer says where they are.
 *
 * Nothing signs, nothing sends, no key is read. Only when the server was started with `RXN_WIRE` on — in any build, the
 * catalog's too, since it only reads.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { WIRE_READS, wireInputs } from '../../../rxn/lib/reads/wire.ts';
import type { ReadDeps } from '../../../rxn/lib/reads/read.ts';
import type { Tool, ToolResult } from '../protocol.ts';

export { WIRE_NAMES } from '../../../rxn/lib/reads/wire.ts';

const READ = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true } as const;

export function wireTools(deps: ReadDeps): readonly Tool[] {
  const inputs = wireInputs();
  return [
    {
      name: 'get_market_wire',
      title: 'What is new on a market',
      description:
        'What is new on one market, each fact with its time and source, the most pressing first in `line`: the company’s earnings, US CPI, jobs and Fed decisions, oil’s EIA and OPEC+ dates and US holidays (RXN’s calendar — none for crypto), a listing in its first week, funding past the highest or below the lowest of the settled week, and the day’s move of a HIP-3 market that is not crypto past 5% on $1M traded. Recent items go back up to 7 days, scheduled ones up to 7 days ahead. Use it before trading a market you have not followed, instead of reading the calendar, candles and funding apart. Facts, not advice.',
      inputSchema: inputs.get_market_wire,
      annotations: READ,
      run: (args): Promise<ToolResult> => WIRE_READS.get_market_wire(deps, args),
    },
  ];
}
