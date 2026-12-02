/**
 * The trading actions beyond a market order: change an order,
 * cancel by the page's own id, a trailing stop, a TWAP, isolated margin — each
 * built with exactly the fields Hyperliquid hashes, in its order (exchange
 * endpoint, read 2026-10-10; `hyperliquid-python-sdk` 0.24.0 where it has a
 * builder). The trading key signs these and nothing else (`signing.ts`,
 * `AGENT_ACTION_FIELDS`); the signature vectors are the SDK's own
 * (`sdk-vectors.json`).
 *
 * Relative imports only: `node --test` imports this module directly.
 */

/** A client order id: 16 bytes as `0x` and 32 hex digits. On Ryntra it is the intent's `operation_id`. */
export type Cloid = `0x${string}`;

const CLOID = /^0x[0-9a-f]{32}$/;

export function isCloid(value: unknown): value is Cloid {
  return typeof value === "string" && CLOID.test(value);
}

function cloid(value: string): Cloid {
  const lower = value.toLowerCase();
  if (!isCloid(lower)) throw new Error("A client order id is 0x and 32 hex digits.");
  return lower;
}

/** A decimal as Hyperliquid's wire takes it: no exponent, no sign, no trailing zeros. */
function wireDecimal(value: string, what: string): string {
  if (!/^(0|[1-9]\d*)(\.\d*[1-9])?$/.test(value)) throw new Error(`${what} is a plain positive decimal without trailing zeros.`);
  return value;
}

function assetIndex(asset: number): number {
  if (!Number.isSafeInteger(asset) || asset < 0) throw new Error("An asset is its index on Hyperliquid.");
  return asset;
}

export type OrderKind =
  | Readonly<{ limit: Readonly<{ tif: "Alo" | "Ioc" | "Gtc" }> }>
  | Readonly<{ trigger: Readonly<{ isMarket: boolean; triggerPx: string; tpsl: "tp" | "sl" }> }>;

/** An order as the wire carries it — the SDK's `order_request_to_order_wire`: a, b, p, s, r, t and, when set, c. */
export type TradeOrderWire = Readonly<{ a: number; b: boolean; p: string; s: string; r: boolean; t: OrderKind; c?: Cloid }>;

export function orderWire(input: Readonly<{ asset: number; isBuy: boolean; price: string; size: string; reduceOnly: boolean; kind: OrderKind; cloid?: string | null }>): TradeOrderWire {
  const t: OrderKind =
    "limit" in input.kind
      ? { limit: { tif: input.kind.limit.tif } }
      : { trigger: { isMarket: input.kind.trigger.isMarket, triggerPx: wireDecimal(input.kind.trigger.triggerPx, "A trigger price"), tpsl: input.kind.trigger.tpsl } };
  const wire = { a: assetIndex(input.asset), b: input.isBuy, p: wireDecimal(input.price, "A price"), s: wireDecimal(input.size, "A size"), r: input.reduceOnly, t };
  return input.cloid ? { ...wire, c: cloid(input.cloid) } : wire;
}

/** Cancel by the venue's order id; `fast` only for orders that are not triggers (Hyperliquid refuses it there). */
export function cancelAction(cancels: readonly Readonly<{ asset: number; oid: number }>[], fast = false) {
  const action = { type: "cancel" as const, cancels: cancels.map((entry) => ({ a: assetIndex(entry.asset), o: entry.oid })) };
  return fast ? { ...action, f: true as const } : action;
}

/** Cancel by the page's own id — the one an intent was sent with, known before the venue answered. */
export function cancelByCloidAction(cancels: readonly Readonly<{ asset: number; cloid: string }>[], fast = false) {
  const action = { type: "cancelByCloid" as const, cancels: cancels.map((entry) => ({ asset: assetIndex(entry.asset), cloid: cloid(entry.cloid) })) };
  return fast ? { ...action, f: true as const } : action;
}

/** The order to change: the venue's id, or the page's own. */
function target(oid: number | string): number | Cloid {
  return typeof oid === "number" ? oid : cloid(oid);
}

/**
 * Change one resting order in a single action (a line dragged on the chart or
 * the book). Without `alwaysPlace` Hyperliquid places the new order only as a
 * post-only one.
 */
export function modifyAction(oid: number | string, order: TradeOrderWire, alwaysPlace = false) {
  const action = { type: "modify" as const, oid: target(oid), order };
  return alwaysPlace ? { ...action, a: true as const } : action;
}

/** Change several resting orders in one action — the SDK's `bulk_modify_orders_new`. */
export function batchModifyAction(modifies: readonly Readonly<{ oid: number | string; order: TradeOrderWire }>[], alwaysPlace = false) {
  const action = { type: "batchModify" as const, modifies: modifies.map((entry) => ({ oid: target(entry.oid), order: entry.order })) };
  return alwaysPlace ? { ...action, a: true as const } : action;
}

/**
 * Dollars in or out of an isolated position's margin, as Hyperliquid's six
 * decimals — the SDK's `float_to_usd_int`, which refuses an amount that six
 * decimals would round.
 */
export function isolatedMarginAction(asset: number, usdc: number) {
  const scaled = usdc * 1e6;
  const ntli = Math.round(scaled);
  if (!Number.isFinite(usdc) || ntli === 0 || Math.abs(ntli - scaled) >= 1e-3) throw new Error("Margin moves in whole micro-dollars, never zero.");
  return { type: "updateIsolatedMargin" as const, asset: assetIndex(asset), isBuy: true, ntli };
}

/**
 * A trailing stop that lives on Hyperliquid, not in this tab: it follows the
 * price by a percent («1.5%») or a price distance, from an activation price or
 * at once.
 */
export function trailingStopAction(input: Readonly<{ asset: number; isBuy: boolean; size: string; reduceOnly: boolean; retracement: Readonly<{ pct: string }> | Readonly<{ px: string }>; activationPx: string | null }>) {
  const retracement =
    "pct" in input.retracement
      ? { pct: `${wireDecimal(input.retracement.pct.replace(/%$/, ""), "A retracement")}%` }
      : { px: wireDecimal(input.retracement.px, "A retracement") };
  return {
    type: "trailingStop" as const,
    asset: assetIndex(input.asset),
    isBuy: input.isBuy,
    sz: wireDecimal(input.size, "A size"),
    reduceOnly: input.reduceOnly,
    retracement,
    activationPx: input.activationPx === null ? null : wireDecimal(input.activationPx, "An activation price"),
  };
}

/** Hyperliquid's own TWAP: a size spread over whole minutes, optionally at random moments. */
export function twapOrderAction(input: Readonly<{ asset: number; isBuy: boolean; size: string; reduceOnly: boolean; minutes: number; randomize: boolean }>) {
  if (!Number.isSafeInteger(input.minutes) || input.minutes <= 0) throw new Error("A TWAP runs for whole minutes.");
  return { type: "twapOrder" as const, twap: { a: assetIndex(input.asset), b: input.isBuy, s: wireDecimal(input.size, "A size"), r: input.reduceOnly, m: input.minutes, t: input.randomize } };
}

export function twapCancelAction(asset: number, twapId: number) {
  if (!Number.isSafeInteger(twapId) || twapId < 0) throw new Error("A TWAP is cancelled by its id.");
  return { type: "twapCancel" as const, a: assetIndex(asset), t: twapId };
}
