/**
 * Wallets taken out of a season's prizes of the RXN Cup once its table is checked by hand, each with why —
 * trades between linked wallets, a restricted region. A line here, added by hand; the board lists such a wallet as out,
 * never hides it. There is no page and no request that adds one.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

export type Excluded = Readonly<{ season: string; address: string; why: string }>;

export const EXCLUDED: readonly Excluded[] = [];

/** The wallets taken out of the season that starts on `season`. */
export const excludedOf = (season: string, list: readonly Excluded[] = EXCLUDED): ReadonlySet<string> => new Set(list.filter((e) => e.season === season).map((e) => e.address.toLowerCase()));
