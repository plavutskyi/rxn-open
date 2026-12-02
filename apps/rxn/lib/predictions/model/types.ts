/**
 * Prediction model v2 — one shape for every venue, whatever chain it
 * settles on.
 *
 * RXN's copy of the earlier `lib/predictions/model/types.ts`, as it is but
 * for one word each: the adapter `hyperliquid` (HIP-4 outcome markets read by
 * RXN) and the chain `hyperliquid` (HyperCore, where such a market fills and
 * settles — tier `X`, off Solana). Jupiter and AGG stay in the vocabulary;
 * RXN reads neither.
 *
 * `Event → Market → Outcome`, with every market carrying where it lives:
 *
 * - `providerId` — the venue's own name for the book the market trades on
 *   (`polymarket`, `bisonfi`, `limitless`…), as the source writes it;
 * - `adapter` — which adapter read it (`jupiter`, `agg`, `hyperliquid`);
 * - `tier` — how close to Solana the trade is, recorded on every market and
 *   every position:
 *   - `S` native — the market and the person's claim live on Solana
 *     (Jupiter Forecast);
 *   - `I` interface — the person signs on Solana and their USDC sits in a
 *     Solana program, the fill happens on another venue (Jupiter Prediction →
 *     Polymarket);
 *   - `X` breadth — the fill and the claim live off Solana (AGG);
 * - `settleChain` — where the person's claim is settled and paid;
 *   `fillChain` — where the liquidity behind it fills, when that differs;
 * - `marketKey` — display-only grouping: the same Polymarket market read
 *   through two adapters carries the same key. Nothing else is merged, and a
 *   key never moves money.
 *
 * Prices are 0–1 per share in USD (a share pays $1 if its outcome wins). A
 * figure the source leaves out is `null`, never zero.
 *
 * Types only; nothing here reads the network or a store.
 */

/* ------------------------------------------------------------- vocabulary */

export const TIERS = ["S", "I", "X"] as const;
export type Tier = (typeof TIERS)[number];

export const MARKET_KINDS = ["binary", "multi", "scalar", "round", "combo"] as const;
export type MarketKind = (typeof MARKET_KINDS)[number];

export type AdapterId = "jupiter" | "agg" | "hyperliquid";

/** The chains a claim or a fill is known to sit on; `offchain` is a venue's own ledger, `unknown` an honest gap. */
export type ChainId = "solana" | "polygon" | "base" | "bnb" | "ethereum" | "hyperliquid" | "offchain" | "unknown";

export type MarketStatusV2 = "open" | "closed" | "resolving" | "resolved" | "cancelled" | "unknown";

/* ------------------------------------------------------------- resolution */

export type DisputeState = "none" | "open" | "resolved" | "unknown";

export type ResolutionTimeline = Readonly<{
  /** ISO times; null where the source states none. */
  opensAt: string | null;
  closesAt: string | null;
  /** When the source expects the result. */
  resolvesAt: string | null;
  /** When the result was set. */
  resolvedAt: string | null;
}>;

export type Resolution = Readonly<{
  /** What decides the market, as the source names it (a body, a feed, a document link). */
  source: string | null;
  /** The venue's own rules, verbatim. */
  rules: Readonly<{ primary: string | null; secondary: string | null }>;
  /** The oracle or the account that writes the result, when the source names one (`chainlink:BTC/USD`, a result pubkey, `uma`). */
  oracle: string | null;
  dispute: DisputeState;
  timeline: ResolutionTimeline;
  /** The winning outcome's label once known; null before. */
  result: string | null;
}>;

/* ------------------------------------------------------------- outcomes */

export type OutcomePrice = Readonly<{
  /** What one share costs to buy now, 0–1. */
  buy: number | null;
  /** What one share sells for now, 0–1 — the price a position is marked at. */
  sell: number | null;
}>;

export type OutcomeV2 = Readonly<{
  id: string;
  label: string;
  price: OutcomePrice;
  /** True once the source names this outcome the winner; null before. */
  winner: boolean | null;
  /** The outcome's own token on Solana when it has one (Forecast's Token-2022 mint). */
  mint: string | null;
}>;

/* ------------------------------------------------------------- markets */

/** A strike round (Forecast's 15-minute BTC up/down): opened, locked, closed and read from an oracle. */
export type Round = Readonly<{
  /** The level the round is decided against; null until the source states it (Forecast fixes it at the open). */
  strike: number | null;
  open: string | null;
  lock: string | null;
  close: string | null;
  oracle: string | null;
  /** How a round trades: against a pool or a swap route, or on a book. */
  poolOrBook: "pool" | "book" | "swap" | "unknown";
}>;

export type ScalarRange = Readonly<{ lower: number | null; upper: number | null; unit: string | null }>;

export type ComboLeg = Readonly<{ marketId: string; outcomeId: string; label: string }>;

type MarketBase = Readonly<{
  id: string;
  eventId: string | null;
  adapter: AdapterId;
  providerId: string;
  title: string;
  status: MarketStatusV2;
  outcomes: readonly OutcomeV2[];
  tier: Tier;
  settleChain: ChainId;
  /** The chain the liquidity fills on, when it is not `settleChain`; null when the same. */
  fillChain: ChainId | null;
  marketKey: string | null;
  resolution: Resolution;
  /** Can a buy be built for it right now, as the source says; null when the source does not say. */
  tradable: boolean | null;
  volumeUsd: number | null;
  image: string | null;
}>;

export type MarketV2 =
  | (MarketBase & Readonly<{ kind: "binary" }>)
  | (MarketBase & Readonly<{ kind: "multi" }>)
  | (MarketBase & Readonly<{ kind: "scalar"; scalar: ScalarRange }>)
  | (MarketBase & Readonly<{ kind: "round"; round: Round }>)
  | (MarketBase & Readonly<{ kind: "combo"; legs: readonly ComboLeg[] }>);

/* ------------------------------------------------------------- events */

export type EventV2 = Readonly<{
  id: string;
  adapter: AdapterId;
  /** Every provider the event's markets come from. */
  providers: readonly string[];
  title: string;
  subtitle: string | null;
  category: string | null;
  image: string | null;
  status: MarketStatusV2;
  startsAt: string | null;
  closesAt: string | null;
  volumeUsd: number | null;
  /** Every tier among its markets, S first. */
  tiers: readonly Tier[];
  markets: readonly MarketV2[];
}>;

/* ------------------------------------------------------------- books and history */

export type BookLevelV2 = Readonly<{ price: number; size: number }>;

export type BookV2 = Readonly<{
  marketId: string;
  /** The book of the outcome the market calls Yes (or Up); `no` is its complement. */
  yes: Readonly<{ bids: readonly BookLevelV2[]; asks: readonly BookLevelV2[] }>;
  no: Readonly<{ bids: readonly BookLevelV2[]; asks: readonly BookLevelV2[] }>;
  readAt: string;
}>;

export type HistoryPointV2 = Readonly<{ t: number; value: number; label: string | null }>;
export type HistoryV2 = Readonly<{ marketId: string; kind: "price" | "forecast"; points: readonly HistoryPointV2[]; readAt: string }>;
