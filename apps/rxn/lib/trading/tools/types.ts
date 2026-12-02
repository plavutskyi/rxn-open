/**
 * The contract of RXN's trade tools — what a person's ticket, the chart, the book and an agent through
 * MCP all ask for in the same words, and what they get back. Plain data only: every request and every answer is JSON
 * as it stands, so the page calls the tools directly and a server will hand them to an agent unchanged.
 *
 * - A request names a market by Hyperliquid's coin («BTC»), a side by «long» or «short», prices and sizes as numbers.
 * - An answer says whether it went (`ok`), where it stopped (`state` — refused before any signature, or the engine's
 *   last state of the intent), what stopped it (`problems`, codes), and Hyperliquid's own word on each order (`legs`).
 * - A tool never sends an action twice and never guesses: an action Hyperliquid did not answer is asked about by its id
 *   (`engine/intent.ts`); one it cannot ask about (a TWAP) says «unknown» and is never sent again by itself.
 *
 * Types only. Relative imports only: `node --test` imports these modules directly.
 */

import type { LegOutcome, IntentState, PriorityNote } from '../../../engine/intent.ts';
import type { VenueNote } from '../../../engine/venue-rules.ts';
import type { BookClose } from '../../../engine/book-close.ts';
import type { GuardStep, GuardView } from './guard.ts';

export type Side = 'long' | 'short';
export type OrderType = 'market' | 'limit' | 'stop';
/** Good till cancelled, immediate-or-cancel, post-only (Hyperliquid's «Alo» — adds liquidity only, never takes). */
export type Tif = 'Gtc' | 'Ioc' | 'Alo';
export type MarginMode = 'isolated' | 'cross';

/**
 * How big an order is: the dollars it may take from the free balance (its margin and both fees), a size in coins, or
 * the dollars lost if its stop-loss is hit — then `sl` is required and the size follows from the distance to it.
 */
export type SizeSpec = Readonly<{ margin: number }> | Readonly<{ coins: number }> | Readonly<{ risk: number }>;

export type OrderRequest = Readonly<{
  coin: string;
  side: Side;
  type: OrderType;
  /** A limit's time in force; «Gtc» when not said. A market order is always immediate-or-cancel. */
  tif?: Tif;
  size: SizeSpec;
  /** A limit's price; a stop-limit's limit. */
  price?: number | null;
  /** A stop's trigger. */
  trigger?: number | null;
  /** A stop fills at the market once it fires (true when not said); false — at `price`. */
  stopMarket?: boolean;
  /** Take-profit and stop-loss on what the order opens: legs that only reduce, at the market once they fire. */
  tp?: number | null;
  sl?: number | null;
  reduceOnly?: boolean;
  leverage: number;
  margin: MarginMode;
  /**
   * Sent by an algorithm of RXN's (a chase, a scale): its post-only orders pay RXN's algorithm rate, 1 bp;
   * without it a post-only order pays RXN nothing.
   */
  algo?: boolean;
  /**
   * Hyperliquid's order priority, in its own units (`engine/priority.ts`): set only by the Scalp desk's switch,
   * on an immediate order placed by hand without TP or SL. On any other order the engine leaves it out.
   */
  priority?: number;
}>;

/** A ladder of post-only limits between two prices: `count` rungs, the same size on each or more further out. */
export type ScaleRequest = Readonly<{
  coin: string;
  side: Side;
  /** Coins in all, or the margin it may take from the free balance (its margin and both fees). */
  size: Readonly<{ coins: number }> | Readonly<{ margin: number }>;
  from: number;
  to: number;
  count: number;
  shape?: 'even' | 'rising';
  /** Each rung the one before times this — the ticket's DCA orders; none — the shape's weights. */
  growth?: number | null;
  /**
   * A take-profit and a stop on every rung (the ticket's DCA orders): each rung goes with its own, sized to it, in
   * an action of its own (`normalTpsl`) — what a rung fills is guarded on Hyperliquid whatever becomes of the rest. None — bare rungs in one action.
   */
  exits?: Readonly<{ tp: number | null; sl: number | null }> | null;
  reduceOnly?: boolean;
  leverage: number;
  margin: MarginMode;
}>;

/**
 * One order of an algorithm, as it goes: post-only to rest (`Alo`), or immediate-or-cancel to take what is left.
 * `step` — a step of an algorithm whose start went (a chase's next order, a TWAP's slice): not weighed by the page's gate
 * as a new order, but stopped by what stops the day — its loss reached, the day not read.
 */
export type AlgoOrderRequest = Readonly<{ coin: string; side: Side; size: string; price: string; tif: 'Alo' | 'Ioc'; reduceOnly: boolean; step?: boolean }>;

/** A trailing stop on the whole position, on Hyperliquid: it follows the price by `percent` from `activation` or at once. */
export type TrailingRequest = Readonly<{
  coin: string;
  percent: number;
  activation?: number | null;
  /** Coins it closes — a trade's own fill, never more than is held; none — the whole position. */
  coins?: number | null;
}>;

/** TP or SL in parts: each rung closes its share of the position at its trigger (the shares add up to 1). */
export type ExitLadderRequest = Readonly<{
  coin: string;
  kind: 'tp' | 'sl';
  rungs: readonly Readonly<{ price: number; share: number }>[];
  /**
   * Coins the rungs cut — a trade's own fill, never more than is held — and set beside what stands: nothing of
   * the position's own exits, nor the person's, is taken off. None — the whole position, in place of its exits of that kind.
   */
  coins?: number | null;
}>;

/** A trade's own stop moved to the breakeven of the trade's own average entry: that one order, nothing else. */
export type BreakevenOrderRequest = Readonly<{ coin: string; oid: number; entry: number }>;

export type CancelRequest = Readonly<{ coin: string; oid: number }>;
/** Move a resting order to a new price — a limit to its new limit, a TP or SL to its new trigger. */
export type ModifyRequest = Readonly<{ coin: string; oid: number; price: number }>;
/**
 * A close of a position at the market: whole (`share` 1, when not said), a share of it (0 < share ≤ 1) — and never more
 * than `coins`, and only of a position on `side` (a grid closes its own and no more, a position the other way,
 * read now, is someone else's and refused, `SIDE`).
 */
export type CloseRequest = Readonly<{ coin: string; share?: number; coins?: number; side?: Side }>;
export type LeverageRequest = Readonly<{ coin: string; leverage: number; margin: MarginMode }>;
/** TP and SL on a whole position, as it is when they fire (Hyperliquid's position TP/SL). */
export type PositionTpslRequest = Readonly<{ coin: string; tp?: number | null; sl?: number | null }>;

/**
 * Hyperliquid's own TWAP: the size spread over whole minutes (5 to 10 080), a slice every 30 seconds, each at the market
 * within 3 % — it runs on Hyperliquid, with this page closed too. At least $100 in all (Hyperliquid's minimum). RXN takes
 * no fee on it: Hyperliquid's TWAP has no field for a builder.
 */
export type TwapRequest = Readonly<{
  coin: string;
  side: Side;
  size: Readonly<{ coins: number }> | Readonly<{ usd: number }>;
  minutes: number;
  randomize?: boolean;
  reduceOnly?: boolean;
  /** For a TWAP that opens: the market's leverage and margin, set before it starts. */
  leverage?: number;
  margin?: MarginMode;
}>;
export type TwapCancelRequest = Readonly<{ coin: string; twapId: number }>;

/** Dollars into (above zero) or out of (below zero) an isolated position's margin, to the cent. */
export type MarginRequest = Readonly<{ coin: string; usd: number }>;

/** One market's Guard on or off: a stop of Hyperliquid's own ahead of the liquidation price that moves with it. */
export type GuardRequest = Readonly<{ coin: string; on: boolean }>;

/** A position as the tools say it. */
export type PositionView = Readonly<{
  coin: string;
  side: Side;
  /** Coins, unsigned. */
  size: number;
  entry: number | null;
  mark: number | null;
  /** Dollars of value at the mark. */
  value: number | null;
  pnl: number | null;
  /** Return on the margin, a fraction. */
  roe: number | null;
  liquidation: number | null;
  /** How far the mark may move against the position before it is liquidated, a fraction of the mark. */
  liquidationDistance: number | null;
  margin: number | null;
  leverage: number | null;
  marginMode: MarginMode | null;
  /** Funding since the position opened: above zero — paid by it. */
  fundingPaid: number | null;
}>;

/** An open order as the tools say it. */
export type OrderView = Readonly<{
  oid: number;
  /** The id RXN gave the order before Hyperliquid answered; null for an order placed elsewhere. */
  cloid: string | null;
  coin: string;
  side: 'buy' | 'sell';
  type: 'limit' | 'stopMarket' | 'stopLimit' | 'takeProfitMarket' | 'takeProfitLimit' | 'trailing' | 'market' | 'unknown';
  price: number;
  trigger: number | null;
  size: number;
  reduceOnly: boolean;
  tif: string | null;
  /** A TP or SL on the whole position. */
  positionTpsl: boolean;
}>;

export type TwapView = Readonly<{
  /** Hyperliquid's id of the TWAP — said when it starts and on its slices' fills, not in its history: null until known. */
  twapId: number | null;
  coin: string;
  side: Side;
  size: number;
  executed: number;
  executedUsd: number;
  minutes: number;
  reduceOnly: boolean;
  startedAt: number;
  /** Hyperliquid's word: «activated» while it runs; «waitingForTrigger» before its trigger; «finished», «terminated», … after. */
  status: string;
  running: boolean;
  /**
   * Not ended: running, or waiting for its trigger — a TWAP that waits is in no list of open orders, yet its slices go
   * once the trigger fires. Any word Hyperliquid has not named as an end counts as live: unknown is never «nothing there».
   */
  live: boolean;
  /** Its price bound: a buy's slices never fill above it, a sell's never below — past it the TWAP is held. Left out — none. */
  stopPx?: number;
}>;

/** How a tool ended. */
export type ToolOutcome = Readonly<{
  ok: boolean;
  /** «refused» — stopped before anything was signed; else the engine's last state of the intent. */
  state: 'refused' | 'unknown' | IntentState;
  /** The operation id (the order's `cloid`); null for what carries none (a TWAP, a leverage change). */
  id: string | null;
  /** Codes of what stopped it before signing: the quote's, the engine's preflight, the tool's own. */
  problems: readonly string[];
  /** Hyperliquid's word on each order of the action, in order. */
  legs: readonly LegOutcome[];
  /** Hyperliquid's own words when it refused, or how the result was learned. */
  detail: string | null;
  /** How the engine knows: Hyperliquid's answer, or asked after a silence — a leg not found then is only «waiting». */
  settledBy?: 'answer' | 'status' | null;
  /** What Hyperliquid's own rules on the market did to it: sent reduce-only, or refused. Absent — nothing. */
  rules?: readonly VenueNote[];
  /**
   * Closes Hyperliquid refused at the market for its oracle, sent again as reduce-only limits on the book (`engine/book-close.ts`): what each filled at once and what waits on the book. Absent — no such refusal.
   */
  onBook?: readonly BookClose[];
  /** The priority the order asked for and what became of it: taken, or why the order went without. Absent — none asked. */
  priority?: PriorityNote;
  /**
   * The expiry the action was signed with, on Hyperliquid's clock (null — it went without one, or was never signed): said
   * only to a run of RXN's own algorithms that asked for it (`OwnRunGate`), which settles a lost answer by it.
   */
  expiresAfter?: number | null;
}>;

/** A TWAP's answer: its id while it runs, and the size it was sent with (coins, as the wire wrote it). */
export type TwapOutcome = ToolOutcome & Readonly<{ twapId: number | null; size?: string }>;

/** What keeping the Guards did: each position's Guard as it was read, and every step taken, with how it went. */
export type GuardKeepOutcome = Readonly<{
  views: readonly GuardView[];
  steps: readonly Readonly<{ step: GuardStep; outcome: ToolOutcome }>[];
  /** The dexes that did not answer: their markets were left as they stand («» — Hyperliquid's own). */
  unanswered: readonly string[];
}>;

/** What «Panic» did: every order cancelled, every position closed at the market, every TWAP stopped — or what it could not. */
export type PanicOutcome = Readonly<{
  ok: boolean;
  cancelled: number;
  closed: readonly string[];
  /** Positions still open after the panic: their TP and SL stay. */
  open: readonly string[];
  twapsStopped: number;
  /** Markets whose market data or price was not known, running TWAPs whose id is not known, dexes that did not answer: said, never skipped silently. */
  missing: readonly string[];
  /** The dexes it went through: Hyperliquid's own («»), the HIP-3 dexes traded, and every dex holding money where the venue lists few enough to look at all. */
  dexes: readonly string[];
  steps: readonly Readonly<{ step: 'cancel' | 'close' | 'twap' | 'guards'; outcome: ToolOutcome }>[];
  /**
   * Positions still open whose close Hyperliquid refused at the market for its oracle and that wait on the book as
   * reduce-only limits. Absent or empty — none.
   */
  onBook?: readonly BookClose[];
}>;
