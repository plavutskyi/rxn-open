/**
 * A perpetual's ticket before the button: what the person risks in dollars,
 * where the position is liquidated, what each fee costs — and the exact
 * strings Hyperliquid takes for the order.
 *
 * Leverage: 2x by default, up to the market's own maximum on Hyperliquid
 * (RXN); above 5x the
 * person confirms once that they understand liquidation. Before the button —
 * the risk in $, the liquidation price and the fee; Ryntra's fee, at most
 * 5 bps, on its own line.
 *
 * Every position is opened with isolated margin: the margin is the most the
 * position can lose, so «you risk $X» is a fact, not an estimate, and the
 * liquidation price follows from the leverage the person chose
 * (hyperliquid.gitbook.io → trading/margining, trading/liquidations, read
 * 2026-10-09). Prices carry at most five significant figures and no more than
 * `6 − szDecimals` decimals; sizes are cut to `szDecimals`
 * (for-developers/api/tick-and-lot-size).
 *
 * Relative imports only: `node --test` imports this module directly.
 */

/** A candle period of the chart's toolbar, by the name Hyperliquid's candles take. */
export type Frame = "1m" | "5m" | "15m" | "1h" | "4h" | "1d";

/** The most Ryntra's builder may take on perps: 5 bps, in Hyperliquid's tenths of a basis point — the ceiling the person approves once; the rate each order carries is lower (`ticket.ts`). */
export const RYNTRA_PERP_FEE_TENTHS_BPS = 50;
/** The same ceiling as the person approves it once, as Hyperliquid writes a rate: a percent string. */
export const RYNTRA_PERP_MAX_FEE_RATE = "0.05%";
/** Hyperliquid's own ceiling for a builder on perps: 0.1 %. */
export const HYPERLIQUID_PERP_BUILDER_CAP_TENTHS_BPS = 100;
/** Hyperliquid's base taker fee on perps, when the person's own rate is not known yet. */
export const HYPERLIQUID_BASE_TAKER_RATE = 0.00045;
/** Hyperliquid's base maker rate, as a fraction: what an order that rests pays at the first fee tier. */
export const HYPERLIQUID_BASE_MAKER_RATE = 0.00015;
/** Hyperliquid refuses an order worth less. */
export const MIN_ORDER_USD = 10;
/** How far a market order may fill from the middle of the book before it is cut. */
export const MARKET_SLIPPAGE = 0.02;
/**
 * The same for closing at the market: reduce-only, so it can only make a
 * position smaller — room enough to fill on a fast market, as Hyperliquid's
 * own app gives a market close.
 */
export const MARKET_CLOSE_SLIPPAGE = 0.08;
/**
 * How far from the mark, in bps, a close may be left resting on the book after Hyperliquid refused it at the market for
 * its oracle (`book-close.ts`): near enough to be the close asked for at the book's own price, never a
 * take-profit set further off. One number for every caller — the page's trade tools, «Follow», the autopilot and the
 * agent's watch (`reduce-only.ts`, `closeRestBandBps`).
 */
export const BOOK_CLOSE_BAND_BPS = 100;
export const DEFAULT_LEVERAGE = 2;
/** The highest leverage Hyperliquid lists on any market: a bot without a ceiling of its own is held to its market's, at most this. */
export const VENUE_MAX_LEVERAGE = 50;
/** Above this, the person confirms once that they understand liquidation. */
export const CONFIRM_ABOVE_LEVERAGE = 5;
const PERP_MAX_DECIMALS = 6;

export type PerpSide = "long" | "short";

export type MarginTier = Readonly<{ lowerBound: number; maxLeverage: number }>;

/** The leverage a person may choose on a market: the market's own maximum (RXN — no ceiling of RXN's). */
export function leverageCeiling(_coin: string, marketMax: number): number {
  return Math.max(1, Math.floor(marketMax));
}

export function defaultLeverage(ceiling: number): number {
  return Math.min(DEFAULT_LEVERAGE, ceiling);
}

/** The steps offered on the ticket, up to the ceiling. */
export function leverageSteps(ceiling: number): readonly number[] {
  const steps = [1, 2, 3, 5, 10, 20].filter((step) => step <= ceiling);
  if (!steps.includes(ceiling)) steps.push(ceiling);
  return steps;
}

export function needsLiquidationConsent(leverage: number): boolean {
  return leverage > CONFIRM_ABOVE_LEVERAGE;
}

/** Ryntra's builder fee as Hyperliquid takes it — refused above 5 bps and above Hyperliquid's own ceiling. */
export function builderFee(tenthsBps: number): number {
  if (!Number.isInteger(tenthsBps) || tenthsBps < 0 || tenthsBps > RYNTRA_PERP_FEE_TENTHS_BPS || tenthsBps > HYPERLIQUID_PERP_BUILDER_CAP_TENTHS_BPS) {
    throw new Error("RXN's fee on perps is at most 5 bps.");
  }
  return tenthsBps;
}

/* ------------------------------------------------------------ strings -- */

function trim(text: string): string {
  if (!text.includes(".")) return text;
  const cut = text.replace(/0+$/, "").replace(/\.$/, "");
  return cut === "-0" ? "0" : cut;
}

/** A price Hyperliquid accepts: five significant figures, at most `6 − szDecimals` decimals; whole numbers always. */
export function wirePrice(price: number, szDecimals: number): string {
  if (!Number.isFinite(price) || price <= 0) throw new Error("No price.");
  if (Number.isInteger(price)) return String(price);
  const decimals = Math.max(0, PERP_MAX_DECIMALS - szDecimals);
  const significant = Number(price.toPrecision(5));
  return trim(significant.toFixed(decimals));
}

/** A size Hyperliquid accepts: cut (never rounded up) to `szDecimals`. */
export function wireSize(size: number, szDecimals: number): string {
  if (!Number.isFinite(size) || size <= 0) return "0";
  const factor = 10 ** szDecimals;
  const cut = Math.floor(size * factor + 1e-9) / factor;
  return trim(cut.toFixed(szDecimals));
}

/** The limit of a market order: the middle of the book moved against the person by the slippage, as a valid price. */
export function marketLimitPrice(mid: number, isBuy: boolean, szDecimals: number, slippage = MARKET_SLIPPAGE): string {
  return wirePrice(mid * (isBuy ? 1 + slippage : 1 - slippage), szDecimals);
}

/* --------------------------------------------------------- the ticket -- */

/** The tier of a market's margin table a position of this value falls in; without a table, the market's maximum. */
export function maxLeverageAt(notional: number, marketMax: number, tiers: readonly MarginTier[] | null | undefined): number {
  if (!tiers || tiers.length === 0) return marketMax;
  const sorted = [...tiers].sort((a, b) => a.lowerBound - b.lowerBound);
  let found = sorted[0].maxLeverage;
  for (const tier of sorted) if (notional >= tier.lowerBound) found = tier.maxLeverage;
  return found;
}

/** A market's margin table as Hyperliquid weighs maintenance: each tier's floor, its rate and its deduction, lowest first. */
type MaintenanceRow = Readonly<{ lowerBound: number; rate: number; deduction: number }>;

function maintenanceRows(marketMax: number, tiers: readonly MarginTier[] | null | undefined): readonly MaintenanceRow[] {
  const sorted = tiers && tiers.length > 0 ? [...tiers].sort((a, b) => a.lowerBound - b.lowerBound) : [{ lowerBound: 0, maxLeverage: marketMax }];
  const rows: MaintenanceRow[] = [];
  for (const tier of sorted) {
    const rate = 1 / (2 * tier.maxLeverage);
    const last = rows[rows.length - 1];
    rows.push({ lowerBound: last ? tier.lowerBound : 0, rate, deduction: last ? last.deduction + tier.lowerBound * (rate - last.rate) : 0 });
  }
  return rows;
}

/** The row a position worth `notional` falls in. */
function rowAt(rows: readonly MaintenanceRow[], notional: number): MaintenanceRow {
  let found = rows[0];
  for (const row of rows) if (notional >= row.lowerBound) found = row;
  return found;
}

/**
 * Hyperliquid's maintenance margin on a market with margin tiers (trading/margin-tiers): `notional × rate − deduction`,
 * the rate half the initial margin at the tier's maximum leverage, the deduction summed tier by tier —
 * `deduction(n) = deduction(n − 1) + lowerBound(n) × (rate(n) − rate(n − 1))`, none in the first — so the requirement
 * does not jump at a tier's edge. Without a table: the market's maximum, no deduction. `margin` — what a position worth
 * `notional` must keep.
 */
export function maintenanceAt(notional: number, marketMax: number, tiers: readonly MarginTier[] | null | undefined): Readonly<{ rate: number; deduction: number; margin: number }> {
  const { rate, deduction } = rowAt(maintenanceRows(marketMax, tiers), notional);
  return { rate, deduction, margin: Math.max(0, notional * rate - deduction) };
}

/**
 * `price − side · margin_available / size / (1 − l · side)` (trading/liquidations), worked in the tier the position is
 * worth AT its liquidation, as Hyperliquid weighs it: the margin a position keeps grows with its value, so a short whose
 * liquidation stands far above the price is weighed there in a higher tier, and a large long falling to its liquidation
 * may drop to a lower one. Each tier gives one price; the price is the one whose value falls in its own tier — there is
 * exactly one, since what a position keeps grows with its value more slowly than its equity moves. `money` — the
 * isolated margin, or the cross account's value less what its other positions keep.
 */
function liquidationAcross(side: 1 | -1, price: number, size: number, money: number, rows: readonly MaintenanceRow[]): number {
  const now = rowAt(rows, price * size);
  const at = (row: MaintenanceRow) => price - (side * (money - (price * size * row.rate - row.deduction))) / size / (1 - row.rate * side);
  for (let i = 0; i < rows.length; i += 1) {
    const liq = at(rows[i]);
    const value = liq * size;
    if (value >= rows[i].lowerBound && value < (rows[i + 1]?.lowerBound ?? Number.POSITIVE_INFINITY)) return liq;
  }
  return at(now);
}

/**
 * Where an isolated position is liquidated (trading/liquidations): the maintenance margin is half the initial margin at
 * the tier's maximum leverage, less the tier's deduction (`maintenanceAt`), weighed at the liquidation's own value
 * (`liquidationAcross`). `tiers` — the market's table; without one, `maxLeverage`'s rate alone. Null when it never is (a
 * long whose margin covers the whole price: at 1×, `liquidationOrNone`).
 */
export function isolatedLiquidationPrice(args: Readonly<{ side: PerpSide; entry: number; size: number; margin: number; maxLeverage: number; tiers?: readonly MarginTier[] | null }>): number | null {
  const { entry, size, margin, maxLeverage } = args;
  if (!(entry > 0 && size > 0 && margin > 0 && maxLeverage > 0)) return null;
  const price = liquidationAcross(args.side === "long" ? 1 : -1, entry, size, margin, maintenanceRows(maxLeverage, args.tiers));
  return liquidationOrNone(price, entry);
}

/**
 * Where a cross position is liquidated — an estimate (trading/liquidations):
 * the same formula with `margin_available = account_value −
 * maintenance_margin_required`, the account's whole cross value standing
 * behind the position. Other cross positions move it too, so the ticket says
 * «≈». Null when it never is on this account's money.
 */
export function crossLiquidationPrice(args: Readonly<{ side: PerpSide; entry: number; size: number; accountValue: number; otherMaintenance: number; maxLeverage: number; tiers?: readonly MarginTier[] | null }>): number | null {
  const { entry, size, accountValue, otherMaintenance, maxLeverage } = args;
  if (!(entry > 0 && size > 0 && maxLeverage > 0) || !Number.isFinite(accountValue)) return null;
  const price = liquidationAcross(args.side === "long" ? 1 : -1, entry, size, accountValue - Math.max(0, otherMaintenance), maintenanceRows(maxLeverage, args.tiers));
  return liquidationOrNone(price, entry);
}

/**
 * A liquidation price, or none. None at or under zero, and none where the formula's two terms are equal and float
 * arithmetic leaves of `entry − entry` only its last bits — a long at 1× puts up its whole value, so its price comes out
 * 0, or ≈1e-16 of the entry, about one time in five. Such a price is no price: the ticket would say where a Guard stands
 * ahead of it, and Hyperliquid reports none (`engine/simple.ts` `simpleLiquidates`). A real one, a margin even a
 * thousandth short of the value, is a thousandth of the entry: far above a billionth.
 */
function liquidationOrNone(price: number, entry: number): number | null {
  return price > entry * 1e-9 ? price : null;
}

export type TicketInput = Readonly<{
  coin: string;
  side: PerpSide;
  /** The dollars the person puts up — the isolated margin, the most the position can lose. */
  margin: number;
  leverage: number;
  /** The middle of the book: what the size and the liquidation are worked from. */
  mid: number;
  szDecimals: number;
  marketMax: number;
  tiers?: readonly MarginTier[] | null;
  /** The person's taker rate (`userFees.userCrossRate`), or Hyperliquid's base rate. */
  takerRate?: number | null;
  /** Ryntra's builder fee in tenths of a bp, or 0 when no builder is set. */
  builderTenthsBps: number;
  /** The dollars the person has free to trade on Hyperliquid, or null before a wallet answers. */
  available?: number | null;
}>;

export type TicketProblem = "NO_AMOUNT" | "BELOW_MINIMUM" | "ABOVE_CEILING" | "NOT_ENOUGH" | "NO_PRICE";

export type Ticket = Readonly<{
  size: string;
  sizeNumber: number;
  notional: number;
  limitPrice: string;
  liquidationPrice: number | null;
  /** The most the position can lose: its isolated margin. */
  risk: number;
  hyperliquidFee: number;
  ryntraFee: number;
  /** What leaves the person's balance to open it: the margin and both fees. */
  total: number;
  problem: TicketProblem | null;
}>;

export function buildTicket(input: TicketInput): Ticket {
  const ceiling = leverageCeiling(input.coin, input.marketMax);
  const leverage = Math.min(Math.max(1, Math.floor(input.leverage)), ceiling);
  const margin = Number.isFinite(input.margin) && input.margin > 0 ? input.margin : 0;
  const mid = input.mid;
  const isBuy = input.side === "long";
  const rate = input.takerRate && input.takerRate > 0 ? input.takerRate : HYPERLIQUID_BASE_TAKER_RATE;
  const builder = builderFee(input.builderTenthsBps) / 100_000;
  if (!(mid > 0)) {
    return { size: "0", sizeNumber: 0, notional: 0, limitPrice: "0", liquidationPrice: null, risk: margin, hyperliquidFee: 0, ryntraFee: 0, total: margin, problem: "NO_PRICE" };
  }
  const size = wireSize((margin * leverage) / mid, input.szDecimals);
  const sizeNumber = Number(size);
  const notional = sizeNumber * mid;
  /* The margin of what is actually bought: a size cut to the lot uses a little less than was typed. */
  const used = notional / leverage;
  const hyperliquidFee = notional * rate;
  const ryntraFee = notional * builder;
  const tierMax = maxLeverageAt(notional, input.marketMax, input.tiers);
  const liquidationPrice = isolatedLiquidationPrice({ side: input.side, entry: mid, size: sizeNumber, margin: used, maxLeverage: tierMax });
  const total = used + hyperliquidFee + ryntraFee;
  let problem: TicketProblem | null = null;
  if (margin <= 0) problem = "NO_AMOUNT";
  else if (notional < MIN_ORDER_USD) problem = "BELOW_MINIMUM";
  else if (input.leverage > ceiling || leverage > tierMax) problem = "ABOVE_CEILING";
  else if (typeof input.available === "number" && total > input.available + 1e-9) problem = "NOT_ENOUGH";
  return {
    size,
    sizeNumber,
    notional,
    limitPrice: marketLimitPrice(mid, isBuy, input.szDecimals),
    liquidationPrice,
    risk: used,
    hyperliquidFee,
    ryntraFee,
    total,
    problem,
  };
}

/** The smallest margin that opens an order worth Hyperliquid's minimum at this leverage, with a cent to spare for the lot. */
export function minimumMargin(leverage: number, mid: number, szDecimals: number): number {
  const lot = 10 ** -szDecimals;
  const notional = Math.max(MIN_ORDER_USD, Math.ceil(MIN_ORDER_USD / mid / lot) * lot * mid);
  return Math.ceil((notional / Math.max(1, leverage)) * 100 + 1) / 100;
}

/* ------------------------------------------------------------ actions -- */

export type OrderWire = Readonly<{ a: number; b: boolean; p: string; s: string; r: boolean; t: Readonly<{ limit: Readonly<{ tif: "Ioc" }> }> }>;

/** A market order as one immediate-or-cancel order, with Ryntra's builder on it when one is set. */
export function marketOrderAction(args: Readonly<{ asset: number; isBuy: boolean; limitPrice: string; size: string; reduceOnly: boolean; builder: Readonly<{ address: string; tenthsBps: number }> | null }>) {
  const order: OrderWire = { a: args.asset, b: args.isBuy, p: args.limitPrice, s: args.size, r: args.reduceOnly, t: { limit: { tif: "Ioc" } } };
  const action: { type: "order"; orders: OrderWire[]; grouping: "na"; builder?: { b: string; f: number } } = { type: "order", orders: [order], grouping: "na" };
  if (args.builder && args.builder.tenthsBps > 0) action.builder = { b: args.builder.address.toLowerCase(), f: builderFee(args.builder.tenthsBps) };
  return action;
}

/** The leverage of one market, isolated: the margin of the position is the most it can lose. */
export function isolatedLeverageAction(asset: number, leverage: number) {
  if (!Number.isInteger(leverage) || leverage < 1) throw new Error("Leverage is a whole number from 1.");
  return { type: "updateLeverage" as const, asset, isCross: false, leverage };
}

/** Hyperliquid's answer to one order, in the words the ticket needs. */
export type OrderOutcome =
  | Readonly<{ kind: "FILLED"; size: number; averagePrice: number; orderId: number }>
  | Readonly<{ kind: "PARTLY_UNFILLED" }>
  | Readonly<{ kind: "REFUSED"; reason: OrderRefusal; detail: string }>;

export type OrderRefusal = "MINIMUM" | "MARGIN" | "PRICE_MOVED" | "LEVERAGE" | "NOT_ALLOWED" | "BUILDER" | "OTHER";

export function orderRefusal(text: string): OrderRefusal {
  const lower = text.toLowerCase();
  /* First: an answer about the builder («… builder … insufficient …») is about Ryntra's fee, never the person's margin. */
  if (lower.includes("builder")) return "BUILDER";
  if (lower.includes("minimum value")) return "MINIMUM";
  if (lower.includes("insufficient margin") || lower.includes("not enough") || lower.includes("insufficient")) return "MARGIN";
  if (lower.includes("could not immediately match") || lower.includes("too far from") || lower.includes("price")) return "PRICE_MOVED";
  if (lower.includes("leverage")) return "LEVERAGE";
  if (lower.includes("does not exist") || lower.includes("must deposit") || lower.includes("agent")) return "NOT_ALLOWED";
  return "OTHER";
}

export function readOrderOutcome(body: unknown): OrderOutcome {
  const record = body && typeof body === "object" ? (body as Record<string, unknown>) : null;
  if (!record) return { kind: "REFUSED", reason: "OTHER", detail: "no answer" };
  if (record.status !== "ok") {
    const detail = typeof record.response === "string" ? record.response : "refused";
    return { kind: "REFUSED", reason: orderRefusal(detail), detail: detail.slice(0, 200) };
  }
  const statuses = (((record.response as Record<string, unknown> | undefined)?.data as Record<string, unknown> | undefined)?.statuses ?? []) as unknown[];
  const first = statuses[0] as Record<string, unknown> | undefined;
  if (!first) return { kind: "REFUSED", reason: "OTHER", detail: "no status" };
  if (typeof first.error === "string") return { kind: "REFUSED", reason: orderRefusal(first.error), detail: first.error.slice(0, 200) };
  const filled = first.filled as Record<string, unknown> | undefined;
  if (filled) return { kind: "FILLED", size: Number(filled.totalSz), averagePrice: Number(filled.avgPx), orderId: Number(filled.oid) };
  return { kind: "PARTLY_UNFILLED" };
}

/** Hyperliquid's answer to an action with no order in it (leverage, approvals, a transfer). */
export function readDefaultOutcome(body: unknown): Readonly<{ ok: true }> | Readonly<{ ok: false; detail: string }> {
  const record = body && typeof body === "object" ? (body as Record<string, unknown>) : null;
  if (record?.status === "ok") return { ok: true };
  const detail = typeof record?.response === "string" ? record.response : "refused";
  return { ok: false, detail: detail.slice(0, 200) };
}
