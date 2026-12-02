/**
 * Hyperliquid's own rules for one market and one order, from the venue's answers as they came — the one function
 * a ticket, a page or a bot calls. The reading and the verdict are the engine's (`engine/venue-rules.ts`,
 * `margin-rule.ts`, `hyperp.ts`, `dex-permit.ts`); here only which answer feeds which.
 *
 * - `meta` — `metaAndAssetCtxs` of the market's own dex: its margin rule, and on Hyperliquid's own dex whether it is a hyperp.
 * - `starState` — `userStarState` of the account: where a dex keeps a list, whether the account is on it or set to
 *   reduce-only. Null — not read (no wallet yet, or the read failed): nothing is refused on an unread state.
 * - `perpDexs` — the list of dexes: which of them are shown to keep a list. Null — not read.
 *
 * Null when the market is not in the answer: no verdict is made up for a market that was not read.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { parseUserStarState, permissionedDexes } from '../../engine/dex-permit.ts';
import { hyperpMarkets } from '../../engine/hyperp.ts';
import { marketMargins } from '../../engine/margin-rule.ts';
import { venueVerdict, type VenueOrder, type VenueVerdict } from '../../engine/venue-rules.ts';

export type VenueAnswers = Readonly<{ meta: unknown; starState?: unknown | null; perpDexs?: unknown | null }>;

/** A market's verdict with the leverage its meta allows, for the words of its mark. */
export type MarketVerdict = VenueVerdict & Readonly<{ maxLeverage: number | null }>;

export function marketVerdict(coin: string, answers: VenueAnswers, order?: VenueOrder | null): MarketVerdict | null {
  const market = marketMargins(answers.meta)?.find((m) => m.coin === coin && !m.delisted);
  if (!market) return null;
  const hyperp = hyperpMarkets(answers.meta)?.find((m) => m.coin === coin)?.hyperp ?? false;
  const states = answers.starState === null || answers.starState === undefined ? null : parseUserStarState(answers.starState);
  const verdict = venueVerdict({ coin, rule: market.rule, hyperp, states, permissioned: permissionedDexes(answers.perpDexs ?? null), order: order ?? null });
  return { ...verdict, maxLeverage: market.maxLeverage };
}
