/**
 * Grid: lines between two prices the person sets, an order of the same size resting at each — a long grid buys
 * at a line and sells what it bought one line up; a short grid sells at a line and buys it back one line down. Every
 * fill re-arms the order on the other side, so each closed pair earns one step less both fees. The arithmetic of it,
 * shared by Practice (`lib/practice/grid.ts`) and the live grid (`grid-store.ts`).
 *
 * - **Slots.** Between two neighbouring lines is a slot: it waits to open (a long grid's buy at the lower line), then,
 *   holding what it bought, waits to close (the sell at the upper line), and so again. A slot's order is post-only, at
 *   its own line: every order the grid ever places lies inside the range, and none takes liquidity. The order that
 *   closes is reduce-only — a long grid never shorts, a short one never goes long, whatever happened while the page was
 *   away. A slot whose order would cross the book waits; it arms once the price leaves it room.
 * - **The size** is one size in coins for every order, cut to the market's lot and raised to it so that each opening
 *   order is worth at least Hyperliquid's $10 at its own price; the lines are prices Hyperliquid takes (five significant
 *   figures, `6 − szDecimals` decimals — the engine's `wirePrice`). Lines the tick folds together are refused.
 * - **The cap.** The grid never rests an opening order that would take what it holds, with what its opening orders could
 *   still add, past the cap: so the largest position its orders can build — with the page closed too — is known before
 *   it starts. The slots nearest the price arm first.
 * - **The result, said whole**: what closed pairs realised (a step a coin), what the open inventory is worth at the mark
 *   (every coin against the line it was bought or sold at), the funding, every fee. Never one of them alone.
 * - **Where it stops**: a step past either end of the range, at a loss the person sets, at a floor of free margin.
 * - **The leverage** is the person's: any whole number from 1× to the market's own maximum, isolated — no list
 *   and no ceiling of RXN's. What a high one picks with it is said before the start, not refused: where the position is
 *   liquidated as the price runs through the range and after how many orders — counted again after every fill, not as
 *   the whole position at its average — and when that comes before the stop, that the worst is then the margin of those
 *   orders. Every way the price can run through the range from where it is counts, and the worst is the one that loses
 *   the most (`engine/grid-liquidation.ts`, `gridWorst`).
 *
 * Pure. Two imports, the engine's market rules and its isolated grid (`tests/door.test.mjs` holds it to that): practice
 * reaches this module and no other of the trading code. Relative imports only: `node --test` imports this module directly.
 */

import { gridWorst } from '../../../engine/grid-liquidation.ts';
import { leverageCeiling, MIN_ORDER_USD, wirePrice, wireSize } from '../../../engine/market.ts';

export type GridSide = 'long' | 'short';
export const GRID_SPACINGS = ['arithmetic', 'geometric'] as const;
export type GridSpacing = (typeof GRID_SPACINGS)[number];

/** Lines at least and at most: two lines are one slot; forty-one lines, forty orders resting at most. */
export const GRID_LINES_MIN = 3;
export const GRID_LINES_MAX = 41;
export const GRID_LINES_DEFAULT = 11;
/**
 * What each order of a grid is worth until the person types their own — a starting figure, not a limit: no amount of
 * RXN's caps it, only Hyperliquid's $10 an order and the free margin. The form (`components/grid/form.ts`) and «one
 * sentence → a bot» (`lib/sentence/grid.ts`) read it here.
 */
export const GRID_PER_ORDER_DEFAULT = 20;
/** The leverage a grid starts at until the person picks their own — any whole number up to the market's maximum (`gridLeverage`), isolated. */
export const GRID_LEVERAGE_DEFAULT = 2;

/** The leverage a grid runs at: the person's, whole, from 1× to the market's own maximum — isolated, its margin the most its position can lose. */
export function gridLeverage(asked: number, marketMax: number): number {
  const ceiling = leverageCeiling('', marketMax);
  const whole = Number.isFinite(asked) ? Math.floor(asked) : GRID_LEVERAGE_DEFAULT;
  return Math.max(1, Math.min(ceiling, whole));
}
/** How far each end of the range stands from the price when the person types none: 2 %. */
export const GRID_DEFAULT_WIDTH = 0.02;
/**
 * The loss the grid stops at when the person names none: half the margin its largest position holds — and, where its
 * position is liquidated before its stop, never past half of what it is down at that liquidation, so the limit
 * is one the grid can reach before it.
 */
export const GRID_LOSS_SHARE = 0.5;
/**
 * The least loss a grid stops at: one dollar — the least of the grid's own limit too (`gridPreview`). One rule
 * for every way a grid starts — the ticket's panel, the new grid, the hand-over between them: a limit is kept to the
 * cent as the person sets it, never rounded to whole dollars; one under a dollar is refused before the start, never
 * raised or lowered behind their back — under it the first fees alone would stop the grid, and nought would be no
 * limit at all (`gridStopReason` reads only one above nought).
 */
export const GRID_LOSS_MIN_USD = 1;

/** A loss limit as a grid takes it: dollars to the cent, a dollar at least — null where it is under that, or no number. */
export function gridLossLimit(usd: number | null): number | null {
  if (usd === null || !Number.isFinite(usd)) return null;
  const cents = Math.round(usd * 100) / 100;
  return cents >= GRID_LOSS_MIN_USD ? cents : null;
}
/** The free margin it stops at when the person names none: a tenth of what was free when it began, at least $10. */
export const GRID_FLOOR_SHARE = 0.1;

export type GridInput = Readonly<{
  side: GridSide;
  lower: number;
  upper: number;
  lines: number;
  spacing: GridSpacing;
  /** Dollars each opening order is worth at least, at its own price. */
  perOrderUsd: number;
  /** Coins of position at most; null — what every slot holds together. */
  cap: number | null;
  szDecimals: number;
}>;

export type GridProblem = 'RANGE' | 'LINES' | 'TOO_DENSE' | 'NO_AMOUNT' | 'BELOW_MINIMUM' | 'CAP' | 'NO_PRICE' | 'OUTSIDE' | 'FEES';

export type GridPlan = Readonly<{
  side: GridSide;
  /** The lines, lowest first, as prices Hyperliquid takes. */
  lines: readonly number[];
  /** Coins every order is, on the lot. */
  size: number;
  /** Coins of position at most. */
  cap: number;
  szDecimals: number;
  /** A step past each end: the price there stops the grid. */
  stopBelow: number;
  stopAbove: number;
}>;

/** Where a slot is: waiting to open (`open`) or holding its size and waiting to close (`close`), and what of that order filled. */
export type GridSlot = Readonly<{ phase: 'open' | 'close'; done: number }>;

/** The order a slot wants resting now. */
export type GridOrder = Readonly<{ slot: number; side: 'buy' | 'sell'; price: number; size: number; reduceOnly: boolean }>;

/** Why a slot rests nothing now: the book is past its line, or the cap is reached. */
export type GridWait = Readonly<{ slot: number; why: 'PAST' | 'CAP' }>;

const positive = (value: number | null | undefined): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0;
const lotOf = (szDecimals: number) => 10 ** -szDecimals;
/** Two prices the same line: within a billionth of it. */
const same = (a: number, b: number) => Math.abs(a - b) <= Math.max(Math.abs(a), Math.abs(b)) * 1e-9;

/** The lines between two prices, both ends included, on the venue's tick; null when the tick folds two of them into one. */
export function gridLines(lower: number, upper: number, count: number, spacing: GridSpacing, szDecimals: number): readonly number[] | null {
  const out: number[] = [];
  for (let at = 0; at < count; at += 1) {
    const share = at / (count - 1);
    const raw = spacing === 'geometric' ? lower * (upper / lower) ** share : lower + (upper - lower) * share;
    const price = Number(wirePrice(raw, szDecimals));
    if (out.length > 0 && !(price > out[out.length - 1]!)) return null;
    out.push(price);
  }
  return out;
}

/** One size for every order: the dollars asked at the lowest line, raised to the lot — every opening order at least $10. */
export function gridSize(perOrderUsd: number, lowest: number, szDecimals: number): number {
  const lot = 10 ** szDecimals;
  const lots = Math.ceil((perOrderUsd / lowest) * lot - 1e-9);
  return Number(wireSize(lots / lot, szDecimals));
}

/** The grid as it would stand: its lines, its size and its cap — or why it cannot. `price` — the price now, inside the range. */
export function gridPlan(input: GridInput, price: number | null): Readonly<{ plan: GridPlan | null; problem: GridProblem | null }> {
  const none = (problem: GridProblem) => ({ plan: null, problem });
  if (!positive(input.lower) || !positive(input.upper) || input.lower >= input.upper) return none('RANGE');
  if (!Number.isInteger(input.lines) || input.lines < GRID_LINES_MIN || input.lines > GRID_LINES_MAX) return none('LINES');
  const lines = gridLines(input.lower, input.upper, input.lines, input.spacing, input.szDecimals);
  if (!lines) return none('TOO_DENSE');
  if (!positive(input.perOrderUsd)) return none('NO_AMOUNT');
  if (input.perOrderUsd < MIN_ORDER_USD - 1e-9) return none('BELOW_MINIMUM');
  const size = gridSize(input.perOrderUsd, lines[0]!, input.szDecimals);
  if (!positive(size) || size * lines[0]! < MIN_ORDER_USD - 1e-9) return none('BELOW_MINIMUM');
  const slots = lines.length - 1;
  const cap = input.cap === null ? size * slots : Math.min(input.cap, size * slots);
  if (!(cap >= size - lotOf(input.szDecimals) / 2)) return none('CAP');
  if (!positive(price)) return none('NO_PRICE');
  if (price < lines[0]! || price > lines[slots]!) return none('OUTSIDE');
  const below = lines[0]! - (lines[1]! - lines[0]!);
  const plan: GridPlan = {
    side: input.side,
    lines,
    size,
    cap,
    szDecimals: input.szDecimals,
    stopBelow: below > 0 ? below : lines[0]! / 2,
    stopAbove: lines[slots]! + (lines[slots]! - lines[slots - 1]!),
  };
  return { plan, problem: null };
}

/**
 * How many orders the grid holds filled at once, at most: as many whole orders as its cap takes — counted as `gridSync`
 * counts them, which rests an opening order while what it holds with it stays within the cap and half a lot.
 */
export function gridHeld(plan: GridPlan): number {
  const slots = plan.lines.length - 1;
  return Math.max(1, Math.min(slots, Math.floor((plan.cap + lotOf(plan.szDecimals) / 2) / plan.size + 1e-9)));
}

/** Every slot waiting to open: how a grid begins. */
export function gridStart(plan: GridPlan): readonly GridSlot[] {
  return Array.from({ length: plan.lines.length - 1 }, () => ({ phase: 'open' as const, done: 0 }));
}

/** The order a slot's phase is: its side, its line, what is left of it, and whether it only reduces. */
export function slotOrder(plan: GridPlan, index: number, slot: GridSlot): GridOrder {
  const low = plan.lines[index]!;
  const high = plan.lines[index + 1]!;
  const buys = plan.side === 'long' ? slot.phase === 'open' : slot.phase === 'close';
  const size = Number(wireSize(plan.size - slot.done, plan.szDecimals));
  return { slot: index, side: buys ? 'buy' : 'sell', price: buys ? low : high, size, reduceOnly: slot.phase === 'close' };
}

/** What a slot holds, in coins, signed: above zero — long. */
function heldBy(plan: GridPlan, slot: GridSlot): number {
  const coins = slot.phase === 'open' ? slot.done : plan.size - slot.done;
  return plan.side === 'long' ? coins : -coins;
}

/** What the grid holds, in coins, signed. */
export function gridInventory(plan: GridPlan, slots: readonly GridSlot[]): number {
  return Number(slots.reduce((sum, slot) => sum + heldBy(plan, slot), 0).toFixed(plan.szDecimals + 2));
}

/** The slot an order of the grid at this side and price belongs to; null when none does. */
export function slotOf(plan: GridPlan, side: 'buy' | 'sell', price: number): number | null {
  const at = plan.lines.findIndex((line) => same(line, price));
  if (at < 0) return null;
  /* Either grid buys at a slot's lower line and sells at its upper: a long one to open, a short one to close. */
  const slot = side === 'buy' ? at : at - 1;
  return slot >= 0 && slot < plan.lines.length - 1 ? slot : null;
}

/**
 * The slot whose order a fill was: the order at that side and line — or, for a fill better than any line (a paper book
 * fills a resting limit at the price a gap opened at), the nearest slot whose order it improved on: a buy at or above
 * the fill, a sell at or below it. Null when no slot's order is on that side there.
 */
export function slotOfFill(plan: GridPlan, slots: readonly GridSlot[], side: 'buy' | 'sell', price: number): Readonly<{ slot: number; line: number }> | null {
  let best: Readonly<{ slot: number; line: number }> | null = null;
  slots.forEach((slot, at) => {
    const o = slotOrder(plan, at, slot);
    if (o.side !== side || !(o.size > 0)) return;
    if (!(same(o.price, price) || (side === 'buy' ? o.price > price : o.price < price))) return;
    if (!best || Math.abs(o.price - price) < Math.abs(best.line - price)) best = { slot: at, line: o.price };
  });
  return best;
}

export type GridFill = Readonly<{ slots: readonly GridSlot[]; realised: number; pair: boolean; coins: number }>;

/**
 * A fill of a slot's own order: what it filled counts against what is left of that order — never more — and once the
 * whole of it filled the slot turns, its other order wanted next. What a closing order fills realises a step a coin.
 * Null when the fill is not this slot's order now (another side or another line).
 */
export function applyFill(plan: GridPlan, slots: readonly GridSlot[], index: number, side: 'buy' | 'sell', price: number, coins: number): GridFill | null {
  const slot = slots[index];
  if (!slot || !positive(coins)) return null;
  const order = slotOrder(plan, index, slot);
  if (order.side !== side || !same(order.price, price)) return null;
  const lot = lotOf(plan.szDecimals);
  const took = Math.min(coins, plan.size - slot.done);
  const done = Number((slot.done + took).toFixed(plan.szDecimals + 2));
  const step = plan.lines[index + 1]! - plan.lines[index]!;
  const realised = slot.phase === 'close' ? took * step : 0;
  const whole = done >= plan.size - lot / 2;
  const next: GridSlot = whole ? { phase: slot.phase === 'open' ? 'close' : 'open', done: 0 } : { phase: slot.phase, done };
  return { slots: slots.map((s, at) => (at === index ? next : s)), realised, pair: whole && slot.phase === 'close', coins: took };
}

/** An order resting on the venue (or a paper book), as the grid matches it: its own key, side, price and what is left of it. */
export type RestingOrder = Readonly<{ key: string; side: 'buy' | 'sell'; price: number; size: number }>;

export type GridSyncPlan = Readonly<{
  /** What to place: each a slot's order that rests nowhere and can rest post-only now, within the cap. */
  place: readonly GridOrder[];
  /** What to take off: resting orders that are no slot's order now, and a second order at one line and side. */
  cancel: readonly string[];
  /** The slots resting nothing, and why. */
  waits: readonly GridWait[];
  /** How many slots' orders rest now. */
  resting: number;
}>;

/**
 * The grid made true against what rests, by the book's best prices. An order that is a slot's order now stays where it
 * rests — though the price has gone past it: it is about to fill; only a new order must rest post-only (a buy below the
 * best ask, a sell above the best bid). What rests that is no slot's order goes. A slot resting nothing places its order
 * if it can rest, and, for an order that opens, while what the grid holds with what its opening orders could still add
 * stays within the cap — the slots nearest the price first. The rest wait, and say why. Orders match by side and line.
 */
export function gridSync(plan: GridPlan, slots: readonly GridSlot[], bestBid: number | null, bestAsk: number | null, resting: readonly RestingOrder[]): GridSyncPlan {
  const left = [...resting];
  const kept = new Map<number, RestingOrder>();
  slots.forEach((slot, at) => {
    const o = slotOrder(plan, at, slot);
    if (!(o.size > 0)) return;
    const found = left.findIndex((r) => r.side === o.side && same(r.price, o.price));
    if (found < 0) return;
    kept.set(at, left[found]!);
    left.splice(found, 1);
  });
  const lot = lotOf(plan.szDecimals);
  let committed = Math.abs(gridInventory(plan, slots));
  for (const [at, r] of kept) if (slots[at]!.phase === 'open') committed += r.size;
  const place: GridOrder[] = [];
  const waits: GridWait[] = [];
  const sees = positive(bestBid) && positive(bestAsk);
  /* Nearest the price first: a long grid's highest slots, a short grid's lowest. */
  const order = slots.map((_, at) => at);
  if (plan.side === 'long') order.reverse();
  for (const at of order) {
    if (kept.has(at)) continue;
    const o = slotOrder(plan, at, slots[at]!);
    if (!(o.size > 0)) continue;
    if (!sees || !(o.side === 'buy' ? o.price < bestAsk! : o.price > bestBid!)) {
      waits.push({ slot: at, why: 'PAST' });
      continue;
    }
    if (!o.reduceOnly) {
      if (committed + o.size > plan.cap + lot / 2) {
        waits.push({ slot: at, why: 'CAP' });
        continue;
      }
      committed += o.size;
    }
    place.push(o);
  }
  return { place: place.sort((a, b) => a.slot - b.slot), cancel: left.map((r) => r.key), waits: waits.sort((a, b) => a.slot - b.slot), resting: kept.size };
}

/** What a grid places first, with nothing resting yet. */
export function gridWanted(plan: GridPlan, slots: readonly GridSlot[], bestBid: number | null, bestAsk: number | null): Readonly<{ orders: readonly GridOrder[]; waits: readonly GridWait[] }> {
  const { place, waits } = gridSync(plan, slots, bestBid, bestAsk, []);
  return { orders: place, waits };
}

/** What the open inventory is worth at the mark: every coin against the line it was bought (a long grid) or sold at. */
export function gridUnrealised(plan: GridPlan, slots: readonly GridSlot[], mark: number | null): number {
  if (!positive(mark)) return 0;
  let sum = 0;
  slots.forEach((slot, at) => {
    const held = Math.abs(heldBy(plan, slot));
    if (held <= 0) return;
    sum += plan.side === 'long' ? held * (mark - plan.lines[at]!) : held * (plan.lines[at + 1]! - mark);
  });
  return sum;
}

/**
 * Whether a fill on a grid's market that is not its own took coins of the grid: one against its side — a close by hand,
 * the Guard, a liquidation — did; one on its side is the person's own buy (or sell, for a short grid) beside it, and
 * none of the grid's: its slots keep what they hold.
 */
export function outsideTakes(side: 'long' | 'short', fill: 'buy' | 'sell'): boolean {
  return side === 'long' ? fill === 'sell' : fill === 'buy';
}

/**
 * Inventory that left the account outside the grid — the Guard, a close by hand, a liquidation — at `price`: what it
 * realised against its lines, and the slots with it gone (the deepest first: a long grid's lowest buys go last).
 */
export function closeOutside(plan: GridPlan, slots: readonly GridSlot[], coins: number, price: number): Readonly<{ slots: readonly GridSlot[]; realised: number; coins: number }> {
  let left = Math.max(0, coins);
  let realised = 0;
  const next = [...slots];
  /* A long grid's highest buys first (nearest the price), a short grid's lowest sells first. */
  const order = next.map((_, at) => at);
  if (plan.side === 'long') order.reverse();
  let took = 0;
  for (const at of order) {
    if (left <= lotOf(plan.szDecimals) / 2) break;
    const slot = next[at]!;
    const held = Math.abs(heldBy(plan, slot));
    if (held <= 0) continue;
    const out = Math.min(held, left);
    realised += plan.side === 'long' ? out * (price - plan.lines[at]!) : out * (plan.lines[at + 1]! - price);
    left -= out;
    took += out;
    const rest = Number((held - out).toFixed(plan.szDecimals + 2));
    next[at] = rest <= lotOf(plan.szDecimals) / 2 ? { phase: 'open', done: 0 } : slot.phase === 'open' ? { phase: 'open', done: rest } : { phase: 'close', done: Number((plan.size - rest).toFixed(plan.szDecimals + 2)) };
  }
  return { slots: next, realised, coins: took };
}

/** The grid's result, said whole: pairs closed, the inventory at the mark, the funding (above zero — received), less every fee. */
export type GridTotals = Readonly<{ realised: number; unrealised: number; funding: number; fees: number }>;

export function gridNet(totals: GridTotals): number {
  return totals.realised + totals.unrealised + totals.funding - totals.fees;
}

export type GridStop = 'BELOW' | 'ABOVE' | 'LOSS' | 'MARGIN';

/**
 * Whether the grid stops now: the price a step past either end, its result down to the loss the person set, or the
 * account's free margin under the floor. Null — it goes on. A price not known stops nothing. A grid that leads its range
 * (`ends: false`) is not stopped by its ends: the engine moves the range there (`engine/grid-range.ts`).
 */
export function gridStopReason(input: Readonly<{ plan: GridPlan; mark: number | null; net: number; maxLoss: number; free: number | null; floor: number; ends?: boolean }>): GridStop | null {
  const { plan, mark } = input;
  const ends = input.ends !== false;
  if (ends && positive(mark) && mark < plan.stopBelow) return 'BELOW';
  if (ends && positive(mark) && mark > plan.stopAbove) return 'ABOVE';
  if (positive(input.maxLoss) && input.net <= -input.maxLoss) return 'LOSS';
  if (input.free !== null && Number.isFinite(input.free) && input.free < input.floor) return 'MARGIN';
  return null;
}

export type GridPreview = Readonly<{
  orders: number;
  /** One step, as a share of its lower line: the narrowest and the widest. */
  stepShare: Readonly<{ min: number; max: number }>;
  /** What one closed pair makes after both fees, in dollars: the least and the most of the slots. */
  perPair: Readonly<{ min: number; max: number }>;
  /** Both fees of one pair, the dearest slot. */
  pairFees: number;
  /**
   * The largest position its orders can build, in coins and dollars, and the margin it holds at the leverage: as many
   * orders as it holds at once (`gridHeld`), on the lines where they are worth the most of any way the price can take.
   */
  maxCoins: number;
  maxValue: number;
  margin: number;
  /**
   * If the price runs through the range to the stop line with its position held: what it is down there and the fees it
   * paid to open in, before any fee to close — the most of the ways that reach the stop; none reaching it — nothing.
   */
  lossAtStop: number;
  /**
   * Where the position is liquidated as the price runs through the range, counted again after every fill (`engine/grid-liquidation.ts`): of the ways liquidated before the stop, the one that loses the most; none — the worst
   * way's whole position, past the stop. Null when never.
   */
  liquidation: number | null;
  /** How many orders have filled when it is liquidated there. */
  liquidationOrders: number;
  /** What those orders put up then, dollars. */
  liquidationMargin: number;
  /** A way liquidated before the stop line: the stop never fires there, and the margin of its orders is what goes. */
  liquidatedFirst: boolean;
  /** The worst way is one liquidated before the stop: `worst` is then all its orders put up, at `liquidation`. */
  worstFirst: boolean;
  /**
   * The worst, said whole — the most of every way the price can run through the range from where it is: the loss at
   * the stop, or, liquidated first, the margin of the orders filled by then and their fees to open in.
   */
  worst: number;
  /**
   * Liquidated first: what the grid is down the moment it is liquidated — its margin less the maintenance margin at that
   * price, and the fees to open in — on the way liquidated the least down: the loss its own loss limit has to stand
   * under. Null when no way is liquidated before its stop.
   */
  lossAtLiquidation: number | null;
  /** The defaults of the stops: the loss, half the margin. */
  maxLoss: number;
}>;

/**
 * Before the button: what the grid would hold, pay and risk. `makerRate` — one side's fee as a fraction (Hyperliquid's
 * maker rate with RXN's algorithm rate on it, `fee.ts`), `maxLeverage` — the market's own, for the maintenance margin,
 * `price` — the price now, where the ways through the range start from; none — from any of its lines.
 */
export function gridPreview(plan: GridPlan, rates: Readonly<{ makerRate: number; leverage: number; maxLeverage: number; price?: number | null }>): GridPreview {
  const slots = plan.lines.length - 1;
  const lows = plan.lines.slice(0, -1);
  const highs = plan.lines.slice(1);
  let minShare = Infinity;
  let maxShare = 0;
  let minPair = Infinity;
  let maxPair = -Infinity;
  let pairFees = 0;
  for (let at = 0; at < slots; at += 1) {
    const share = (highs[at]! - lows[at]!) / lows[at]!;
    const fees = plan.size * (lows[at]! + highs[at]!) * rates.makerRate;
    const net = plan.size * (highs[at]! - lows[at]!) - fees;
    minShare = Math.min(minShare, share);
    maxShare = Math.max(maxShare, share);
    minPair = Math.min(minPair, net);
    maxPair = Math.max(maxPair, net);
    pairFees = Math.max(pairFees, fees);
  }
  /* Every way the price can run through the range from where it is — the engine walks each one fill after another, as
     many orders as the grid holds at once — and the worst of them. */
  const held = gridHeld(plan);
  const leverage = Math.max(1, rates.leverage);
  const stop = plan.side === 'long' ? plan.stopBelow : plan.stopAbove;
  const ways = gridWorst({ side: plan.side, lines: plan.lines, size: plan.size, held, price: rates.price ?? null, stopLine: stop, leverage, maxLeverage: rates.maxLeverage, entryRate: rates.makerRate });
  const worst = ways.worst;
  /* The liquidation said: of the ways liquidated before the stop, the one that loses the most — else the worst way's. */
  const said = ways.liquidated ?? worst;
  const maxCoins = Number((held * plan.size).toFixed(plan.szDecimals + 2));
  const maxValue = ways.ways.reduce((most, way) => Math.max(most, way.notional), 0);
  const margin = maxValue / leverage;
  const lossAtStop = ways.ways.reduce((most, way) => (way.end.first ? most : Math.max(most, way.toStop)), 0);
  const lossAtLiquidation = ways.soonest?.end.down ?? null;
  const halfMargin = margin * GRID_LOSS_SHARE;
  return {
    orders: slots,
    stepShare: { min: minShare, max: maxShare },
    perPair: { min: minPair, max: maxPair },
    pairFees,
    maxCoins,
    maxValue,
    margin,
    lossAtStop,
    liquidation: said?.end.liquidation ?? null,
    liquidationOrders: said?.end.orders ?? 0,
    liquidationMargin: said?.end.margin ?? 0,
    liquidatedFirst: ways.liquidated !== null,
    worstFirst: worst?.end.first ?? false,
    worst: worst?.loss ?? 0,
    lossAtLiquidation,
    maxLoss: Math.max(1, Math.round(lossAtLiquidation !== null ? Math.min(halfMargin, lossAtLiquidation * GRID_LOSS_SHARE) : halfMargin)),
  };
}

/** A grid whose closed pair would pay more in fees than its step makes: refused before it starts. */
export function gridPaysFees(preview: GridPreview): boolean {
  return preview.perPair.min > 0;
}

/**
 * The grid's own arithmetic as the engine's range follows it (`engine/grid-range.ts` `FollowRules`): the same
 * lines, spacing and dollars an order laid out on a new range around the price, at most `cap` coins — or null where the
 * grid would refuse it (the tick folds its lines, the price outside, a closed pair paying more in fees than its step).
 * Pure and of this module alone: the engine counts from what it returns, and imports nothing of the app.
 */
export function gridRules(terms: Readonly<{ side: GridSide; lines: number; spacing: GridSpacing; perOrderUsd: number; szDecimals: number; makerRate: number }>): Readonly<{ plan(range: Readonly<{ lower: number; upper: number; cap: number | null }>, price: number): GridPlan | null }> {
  return {
    plan(range, price) {
      const { plan } = gridPlan({ side: terms.side, lower: range.lower, upper: range.upper, lines: terms.lines, spacing: terms.spacing, perOrderUsd: terms.perOrderUsd, cap: range.cap, szDecimals: terms.szDecimals }, price);
      if (!plan) return null;
      return gridPaysFees(gridPreview(plan, { makerRate: terms.makerRate, leverage: 1, maxLeverage: 1 })) ? plan : null;
    },
  };
}

/** The range around the price when the person types none: 2 % each way, on the tick. */
export function defaultRange(price: number, szDecimals: number): Readonly<{ lower: number; upper: number }> {
  return { lower: Number(wirePrice(price * (1 - GRID_DEFAULT_WIDTH), szDecimals)), upper: Number(wirePrice(price * (1 + GRID_DEFAULT_WIDTH), szDecimals)) };
}

/** The free margin a grid stops at when the person names none: a tenth of what was free when it began, never under $10. */
export function defaultFloor(free: number): number {
  return Math.max(MIN_ORDER_USD, Math.round(free * GRID_FLOOR_SHARE));
}

/* ------------------------------------------------------------- the ids -- */

/** «rxngrid» in hex: the first seven bytes of every live grid order's id. */
export const GRID_TAG = '72786e67726964';

const HEX = /^[0-9a-f]+$/;
const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
const randomBytes = (n: number) => globalThis.crypto.getRandomValues(new Uint8Array(n));

/** A grid's own key: three bytes, in hex — what tells this grid's orders from an earlier grid's on the same market. */
export function gridKey(random: (n: number) => Uint8Array = randomBytes): string {
  return hex(random(3));
}

/**
 * An operation id of a grid: the tag, the grid's key, five random bytes and `00` — the engine's operation id, whose legs
 * end in their number (`legCloid`). Every order the grid sends carries it, so its orders are found by their id alone.
 */
export function gridOperation(key: string, random: (n: number) => Uint8Array = randomBytes): `0x${string}` {
  if (key.length !== 6 || !HEX.test(key)) throw new Error('A grid key is three bytes.');
  return `0x${GRID_TAG}${key}${hex(random(5))}00`;
}

/** An order of a grid by its id — of the grid with this key when one is given. */
export function isGridCloid(cloid: string | null | undefined, key?: string): boolean {
  if (typeof cloid !== 'string') return false;
  const lower = cloid.toLowerCase();
  if (!/^0x[0-9a-f]{32}$/.test(lower) || !lower.startsWith(`0x${GRID_TAG}`)) return false;
  return key === undefined || lower.slice(2 + GRID_TAG.length, 2 + GRID_TAG.length + 6) === key.toLowerCase();
}
