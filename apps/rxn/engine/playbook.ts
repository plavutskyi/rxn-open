/**
 * The numbers of a playbook: what an event ahead — earnings, a US release, the stock exchange shut for the
 * weekend — means for one position held, and what each of the card's actions would leave. Nothing here opens or adds:
 * every action it sizes only makes the position smaller or its stop nearer.
 *
 * - **Risk now** (`positionRisk`): the position's value at the mark, its leverage on the money holding it, the move that
 *   reaches Hyperliquid's liquidation price, and how far the Guard and the person's stop stand.
 * - **Reduce to N×** (`reduceTo`, `reduceOffer`): the part to close so that the value left is N times the margin behind
 *   it now — cut to the market's lot, rounded so the value left is never above N times it; the whole position when less
 *   than a lot would stay. The leverage is always the value now over the margin now, rounded up: the card never says less
 *   than it is. A margin can come down with the part closed (a cross position's is its value over its leverage; strict
 *   isolated gives it back as the position closes, Hyperliquid's «Margining»), and then closing more cannot lower the
 *   figure: `Reduced` says the person has done it for this event, so the card does not ask for the same cut again.
 *   Hyperliquid's own rules decide the liquidation price after: the card says the value left, never a new one.
 * - **A nearer stop** (`stopCheck`): only between the price and the stop (or the liquidation) it replaces — never looser,
 *   never past the liquidation, never where it would fire at once — with what the position makes or loses if it fills
 *   there, the exit fee in.
 * - **After the event** (`moveAcross`, `biggestMove`): how far the price moved across the event — from the last minute
 *   before a moment to the end of a short window after it, or across a whole report — the gap, measured, not guessed.
 *
 * A stop or the Guard fires on Hyperliquid's mark as a market order with a limit 10 % past its trigger (`triggerLimit`):
 * when the price jumps past them, it can fill far from the trigger, and past that limit it may not fill at all. These
 * numbers never say otherwise.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { wireSize } from "./market.ts";

export type PlaybookSide = "long" | "short";

const positive = (value: number | null | undefined): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;

/** How far a level stands from the mark, against the position, as a share of the mark; null without one. */
function againstMove(side: PlaybookSide, mark: number, level: number | null): number | null {
  if (!positive(level)) return null;
  return side === "long" ? (mark - level) / mark : (level - mark) / mark;
}

export type PositionRiskInput = Readonly<{
  side: PlaybookSide;
  /** Coins held, never signed. */
  size: number;
  mark: number;
  /** Hyperliquid's liquidation price; null when it has none. */
  liquidation: number | null;
  /** The margin holding the position now, dollars: an isolated position's own with its P/L, a cross one's share. */
  backing: number | null;
  /** The Guard's trigger and the person's own stop, where they stand. */
  guard: number | null;
  stop: number | null;
}>;

export type PositionRisk = Readonly<{
  /** Its value at the mark, dollars. */
  value: number;
  /** Its value over the margin holding it; null without a margin. */
  leverage: number | null;
  /** The move against it that reaches the liquidation price, a share of the mark; null without one. */
  liquidationMove: number | null;
  /** The move against it that fires the Guard, and the person's stop; null without one. */
  guardMove: number | null;
  stopMove: number | null;
}>;

/** A position's risk at the mark now. Null when the mark or the size is not known. */
export function positionRisk(input: PositionRiskInput): PositionRisk | null {
  if (!positive(input.mark) || !positive(input.size)) return null;
  const value = input.size * input.mark;
  return {
    value,
    leverage: positive(input.backing) ? value / input.backing : null,
    liquidationMove: againstMove(input.side, input.mark, input.liquidation),
    guardMove: againstMove(input.side, input.mark, input.guard),
    stopMove: againstMove(input.side, input.mark, input.stop),
  };
}

export type ReduceInput = Readonly<{
  size: number;
  mark: number;
  backing: number | null;
  /** The leverage to come down to. */
  cap: number;
  szDecimals: number;
}>;

export type Reduce = Readonly<{
  /** The coins to close, as Hyperliquid takes a size. */
  closeSize: string;
  /** The same as a share of the position, for a close by share: cut to the lot, it gives `closeSize` exactly. */
  share: number;
  /** The whole position goes: less than a lot would stay. */
  whole: boolean;
  /** What stays: coins, its value at the mark, and that value over today's margin. */
  leftSize: number;
  leftValue: number;
  leverageAfter: number;
}>;

/**
 * What to close so the position's value is at most `cap` times the margin holding it now — null when it already is, or
 * when its margin or mark is not known. The part is rounded up to the lot: the leverage left is never above `cap`.
 */
export function reduceTo(input: ReduceInput): Reduce | null {
  const { size, mark, backing, cap, szDecimals } = input;
  if (!positive(size) || !positive(mark) || !positive(backing) || !positive(cap) || !(szDecimals >= 0)) return null;
  const value = size * mark;
  if (value <= cap * backing * (1 + 1e-9)) return null;
  /* Counted in lots, as Hyperliquid counts a size: the coins kept are cut down to the lot, so the part closed is rounded
     up and the leverage left stays at or under the cap. */
  const factor = 10 ** szDecimals;
  const sizeLots = Math.round(size * factor);
  const keptLots = Math.min(sizeLots, Math.floor(((cap * backing) / mark) * factor + 1e-9));
  const whole = keptLots < 1;
  const closeLots = whole ? sizeLots : sizeLots - keptLots;
  const leftSize = whole ? 0 : keptLots / factor;
  return {
    closeSize: wireSize(closeLots / factor + 0.5 / factor, szDecimals),
    /* Half a lot over the part: a close by share cuts it back to exactly `closeSize`. */
    share: whole ? 1 : Math.min(1, (closeLots + 0.5) / sizeLots),
    whole,
    leftSize,
    leftValue: leftSize * mark,
    leverageAfter: (leftSize * mark) / backing,
  };
}

/** The fee of closing `reduce` at the mark, as an order that takes the book pays it. */
export const reduceFee = (reduce: Pick<Reduce, "closeSize">, mark: number, exitRate: number): number => Number(reduce.closeSize) * mark * Math.max(0, exitRate);

/** A leverage as the card says it: to a tenth, rounded up, so «3.0×» is never a 3.04× and the figure agrees with the cap. */
export const shownLeverage = (leverage: number): number => Math.ceil(leverage * 10 - 1e-9) / 10;

/** What a close through the card was to leave, for one event. */
export type Reduced = Readonly<{
  /** The position's entry then: a new position, or one added to, has another. */
  entry: number;
  /** The coins it was to leave: above them, the close has not gone through. */
  size: number;
  /** Its value over its margin then. */
  leverage: number;
}>;

export type ReduceOfferInput = Omit<ReduceInput, "szDecimals"> &
  Readonly<{
    /** Null until the market is known: the leverage is still said, the part is not. */
    szDecimals: number | null;
    entry: number | null;
    reduced: Reduced | null;
  }>;

export type ReduceOffer = Readonly<{
  /** The value now over the margin now, as the card says it; null without a margin. */
  leverage: number | null;
  /** The part to close; null within the cap, or when closing more would not help. */
  reduce: Reduce | null;
  /** Over the cap, and reduced for this event already: its margin came down with its value. */
  reduced: boolean;
  /** What to remember once the person goes through with `reduce`. */
  memo: Reduced | null;
}>;

/** Two entries this close are one position: Hyperliquid's own rounding may move it a little as a part is closed. */
const SAME_ENTRY = 1e-4;
/** Risk grown this much since the last cut — a loss eating the margin — and the card asks again. */
const WORSE_BY = 1.1;

/**
 * What the card says of the leverage, and whether it asks for a cut: always from the value and the margin of this moment.
 * Over the cap it asks, unless `reduced` is this same position, cut as far as was asked, and no riskier than it was.
 */
export function reduceOffer(input: ReduceOfferInput): ReduceOffer {
  const { size, mark, backing, cap, szDecimals, entry, reduced } = input;
  if (!positive(size) || !positive(mark) || !positive(backing)) return { leverage: null, reduce: null, reduced: false, memo: null };
  const exact = (size * mark) / backing;
  const leverage = shownLeverage(exact);
  if (leverage <= cap) return { leverage, reduce: null, reduced: false, memo: null };
  const same = reduced !== null && positive(entry) && Math.abs(entry - reduced.entry) <= reduced.entry * SAME_ENTRY;
  if (same && size <= reduced.size * (1 + 1e-9) && exact <= reduced.leverage * WORSE_BY) return { leverage, reduce: null, reduced: true, memo: null };
  const reduce = szDecimals === null ? null : reduceTo({ size, mark, backing, cap, szDecimals });
  return { leverage, reduce, reduced: false, memo: reduce && positive(entry) ? { entry, size: reduce.leftSize, leverage: exact } : null };
}

export type StopProblem = "NO_PRICE" | "SIDE" | "LOOSER" | "PAST_LIQUIDATION";

export type StopInput = Readonly<{
  side: PlaybookSide;
  size: number;
  entry: number | null;
  /** Every price known now — the mark, the book's middle: a stop on the wrong side of any fires at once. */
  prices: readonly (number | null)[];
  liquidation: number | null;
  /** The person's stop now, if any: the new one must stand nearer the price. */
  current: number | null;
  /** The new stop. */
  stop: number | null;
  /** The fee a fill at the market pays to close, a share of its value. */
  exitRate: number;
  /** A stop this close to a price is refused: a tick would fire it. */
  clear?: number;
}>;

export type StopCheck = Readonly<{
  problem: StopProblem | null;
  /** The move against the position that fires it, a share of the first price known. */
  move: number | null;
  /** What the position makes (above zero) or loses at the stop, if it fills there, the exit fee in; null without an entry. */
  result: number | null;
}>;

/**
 * Whether a stop may replace the one a position has, as the playbook allows it: only nearer — between the price and the
 * stop it replaces, or the liquidation price without one — so the card never makes a position riskier.
 */
export function stopCheck(input: StopInput): StopCheck {
  const { side, size, stop } = input;
  const clear = input.clear ?? 0.002;
  const prices = input.prices.filter(positive);
  if (!positive(stop) || prices.length === 0 || !positive(size)) return { problem: "NO_PRICE", move: null, result: null };
  const long = side === "long";
  const move = againstMove(side, prices[0]!, stop);
  const result = positive(input.entry) ? size * (long ? stop - input.entry : input.entry - stop) - size * stop * Math.max(0, input.exitRate) : null;
  let problem: StopProblem | null = null;
  if (prices.some((p) => (long ? stop >= p * (1 - clear) : stop <= p * (1 + clear)))) problem = "SIDE";
  else if (positive(input.liquidation) && (long ? stop <= input.liquidation : stop >= input.liquidation)) problem = "PAST_LIQUIDATION";
  else if (positive(input.current) && (long ? stop <= input.current : stop >= input.current)) problem = "LOOSER";
  return { problem, move, result };
}

/** The average price of a set of fills and their coins; null with none. */
export function averageFill(fills: readonly Readonly<{ price: number; size: number }>[]): Readonly<{ price: number; size: number }> | null {
  let value = 0;
  let size = 0;
  for (const fill of fills) {
    value += fill.price * fill.size;
    size += fill.size;
  }
  return size > 0 ? { price: value / size, size } : null;
}

/** One candle of the market: when it opened, and its first and last price. */
export type PlaybookCandle = Readonly<{ t: number; o: number; c: number }>;

/** A span the price is measured across: from the last price before `from` to the last price before `to`. */
export type MoveSpan = Readonly<{ from: number; to: number }>;

export type Move = Readonly<{
  from: number;
  to: number;
  /** The last price before `from`, and the last price before `to`. */
  before: number;
  after: number;
  /** After over before, less one: above zero the price went up. */
  move: number;
}>;

/**
 * How far the price moved across a span: from the close of the last candle that opened before `from` to the close of the
 * last candle that opened at or after `from` and before `to`. Null when the candles do not reach both sides.
 */
export function moveAcross(candles: readonly PlaybookCandle[], span: MoveSpan): Move | null {
  const sorted = [...candles].filter((k) => Number.isFinite(k.t) && positive(k.c)).sort((a, b) => a.t - b.t);
  const before = sorted.filter((k) => k.t < span.from).at(-1);
  const after = sorted.filter((k) => k.t >= span.from && k.t < span.to).at(-1);
  if (!before || !after) return null;
  return { from: span.from, to: span.to, before: before.c, after: after.c, move: after.c / before.c - 1 };
}

/** The biggest move of several spans (a weekend: when the stock's own price comes back, and the open). */
export function biggestMove(candles: readonly PlaybookCandle[], spans: readonly MoveSpan[]): Move | null {
  let best: Move | null = null;
  for (const span of spans) {
    const found = moveAcross(candles, span);
    if (found && (!best || Math.abs(found.move) > Math.abs(best.move))) best = found;
  }
  return best;
}

/** Whether a move went against the position. */
export const moveAgainst = (side: PlaybookSide, found: Pick<Move, "move">): boolean => (side === "long" ? found.move < 0 : found.move > 0);
