/**
 * Hyperliquid as the MCP server talks to it: the public info API (`/info`) on one network, read within a budget of its
 * weight by RXN's one reader (`apps/rxn/lib/reads/hl.ts` — the same reader the public REST at rxn.gg/v1 runs on), and —
 * for the trading stage only — signed actions to `/exchange`. No key here: a signed action comes in whole
 * (`trading/signer.ts`).
 *
 * - **Weight, shared reads, three levels of weight** — the reader's (`apps/rxn/lib/reads/hl.ts`): 600 of Hyperliquid's
 *   1 200 a minute for the agent's own reads, a reserve above it for a way out and the Guard, lists kept a few seconds.
 * - **Sending** follows the page's rule (`apps/rxn/lib/trading/venue.ts`): a gateway's error page, a timeout or a
 *   throttle is not Hyperliquid's word on an action — it may have arrived — so it is never sent again by itself.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { createHlReader, type HlOptions, type HlReader } from '../../rxn/lib/reads/hl.ts';

export { API, APP, createHlReader, weightOf, WeightSpentError } from '../../rxn/lib/reads/hl.ts';
export type { Fetch, HlOptions, HlReader, Network, Protective } from '../../rxn/lib/reads/hl.ts';

/** Hyperliquid did not answer a signed action: it may or may not have arrived. Never sent again by itself. */
export class VenueSilentError extends Error {
  readonly code = 'VENUE_SILENT';
  constructor() {
    super('Hyperliquid did not answer.');
  }
}

export type Hl = HlReader &
  Readonly<{
    exchange(body: unknown): Promise<unknown>;
  }>;

export function createHl(options: HlOptions): Hl {
  const reader = createHlReader(options);
  const fetchImpl = options.fetch ?? fetch;
  return {
    ...reader,
    async exchange(body) {
      let response: Response;
      try {
        response = await fetchImpl(`${reader.api}/exchange`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(20_000) });
      } catch {
        throw new VenueSilentError();
      }
      if (response.status >= 500 || response.status === 408 || response.status === 429) throw new VenueSilentError();
      const text = await response.text().catch(() => null);
      if (text === null) throw new VenueSilentError();
      try {
        const parsed: unknown = JSON.parse(text);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new VenueSilentError();
        return parsed;
      } catch (error) {
        if (error instanceof VenueSilentError) throw error;
        /* Hyperliquid refuses a malformed request in plain words with a 4xx; anything else unreadable is silence. */
        if (response.status >= 400 && text.trim()) return { status: 'err', response: text.slice(0, 200) };
        throw new VenueSilentError();
      }
    },
  };
}
