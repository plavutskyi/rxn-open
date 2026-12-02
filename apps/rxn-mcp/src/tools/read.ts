/**
 * Stage 1 — read only. The twelve read tools — RXN's one set, shared with the hosted server at rxn.gg/mcp
 * (`apps/rxn/lib/mcp/read-tools.ts`): each one of RXN's shared reads (`apps/rxn/lib/reads/read.ts` — the same functions
 * the public REST at rxn.gg/v1 runs) under the name, title, words and schema a model reads in `tools/list`. Nothing
 * signs, nothing sends, no key is read. Paid calls (history, the screener's depth) go through x402 only when the server
 * was started with it (`x402.ts`).
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import type { ReadDeps as SharedReadDeps } from '../../../rxn/lib/reads/read.ts';
import { readTools as sharedReadTools } from '../../../rxn/lib/mcp/read-tools.ts';
import type { CallContext, Tool } from '../protocol.ts';
import type { Paywall } from '../x402.ts';

export { depthOf, FREE, MAX_LIST, orderRequestOf, PAID, QUOTE_WORDS, quoteView } from '../../../rxn/lib/reads/read.ts';

export type ReadDeps = SharedReadDeps &
  Readonly<{
    /** x402 paid calls (history, screener with depth) — off unless the server was started with them (`x402.ts`). */
    paywall: Paywall | null;
  }>;

export function readTools(deps: ReadDeps): readonly Tool[] {
  const paywall = deps.paywall;
  /* A paid call is paid in the call's own context — its `_meta` carries the payment. */
  return sharedReadTools(deps, { paid: paywall !== null, payIn: (context: CallContext) => (paywall ? (call, work) => paywall.gate(call, context, work) : null) });
}
