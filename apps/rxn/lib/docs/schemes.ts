/**
 * The schemes a chapter of rxn.gg/docs may draw: each by its name, with how many words it takes from the
 * chapter — the words in `lib/docs/content/<language>.ts`, the shape in `components/docs/Scheme.tsx`, every figure in
 * it from the code. A translation keeps the name and the count (`lib/docs/docs.test.mjs`). Pure, relative imports only.
 */

export const SCHEMES = {
  /** Entry, Guard and liquidation as lines on a chart, the price falling into Guard: [entry, guard, liquidation]. */
  guard: 3,
  /** The margin and the position it holds, as two bars: [margin, position, leverage]. */
  leverage: 3,
  /** A share's price on its way from nothing to the payout, and the two ends: [price, wins, loses]. */
  outcome: 3,
  /** What a market order costs, Hyperliquid's part beside RXN's: [Hyperliquid, RXN, the whole]. */
  fees: 3,
  /** What the RXN key can do beside what it can never do: [can, what, never, what]. */
  key: 4,
  /** The same two boxes for anything else that can and never does — the Assistant: [does, what, never, what]. */
  can: 4,
  /** How many features stand in each state on this site, from the map's registry: [live, early, practice, building, planned]. */
  states: 5,
  /** The wallet and the Hyperliquid account, money moving each way: [wallet, account, deposit, withdrawal]. */
  money: 4,
  /** A friend's RXN fee on a trade, the referrer's share beside what RXN keeps: [share, RXN, the whole]. */
  share: 3,
  /** The arena's table with no figure in it: [Live, Demo, agent, net, drawdown, fills]. */
  board: 6,
} as const;

export type DocScheme = keyof typeof SCHEMES;

/** The worked example the chapters reason on: a position of this size at this leverage (`{exSize}`, `{exLeverage}`,
 * `{exMargin}`, `{exMove}`), and a prediction share at this price (`{exShare}`, `{exChance}`). */
export const EXAMPLE = { size: 10_000, leverage: 10, share: 0.29 } as const;

export const isScheme = (value: unknown): value is DocScheme => typeof value === 'string' && value in SCHEMES;
