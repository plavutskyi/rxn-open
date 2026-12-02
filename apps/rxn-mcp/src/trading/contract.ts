/**
 * What the trade tools are to an agent, apart from what they do: their arguments, how long a preview stands, and when an
 * order goes as a way out. The live tools (`tools.ts`, behind a key and a mandate) and the paper ones (`../paper/tools.ts`)
 * take exactly these — and this module brings neither a signer, nor a mandate, nor a key with it.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { goesOut, PREVIEW_ORDER_SCHEMA } from '../../../rxn/lib/mcp/preview.ts';
import { bool, coin, int, num, obj, str } from '../schema.ts';

/** How long a preview may be executed. */
export const PREVIEW_MS = 120_000;

/** Whether an order goes as a way out: reduce-only, or a market order that only reduces now — one rule with the hosted server's. */
export { goesOut };

/** The six trade tools' arguments, as `tools/list` says them. */
export const TRADE_SCHEMAS = {
  get_mandate: obj({}),
  /* One schema with the hosted server's preview (`apps/rxn/lib/mcp/preview.ts`). */
  preview_order: PREVIEW_ORDER_SCHEMA,
  preview_close: obj({ coin: str('The market, or "all" for every position on the mandate’s markets.', { pattern: `^(all|[A-Za-z0-9][A-Za-z0-9._-]{0,23}(:[A-Za-z0-9][A-Za-z0-9._-]{0,23})?)$` }), share: num('The share to close, above 0 and at most 1 (default 1 — all of it).', { exclusiveMinimum: 0, maximum: 1 }) }, ['coin']),
  preview_cancel: obj({ coin: coin(), oid: int('The order’s id on Hyperliquid (oid).', { minimum: 0 }) }, ['coin', 'oid']),
  preview_protection: obj({ coin: coin(), tp: num('Take-profit price for the whole position.', { exclusiveMinimum: 0 }), sl: num('Stop-loss price for the whole position.', { exclusiveMinimum: 0 }), guard: bool('Turn RXN’s Guard on for this position.') }, ['coin']),
  execute_preview: obj({ previewId: str('The previewId a preview returned.', { pattern: '^[0-9a-f-]{36}$' }) }, ['previewId']),
} as const;
