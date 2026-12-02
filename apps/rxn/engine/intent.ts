/**
 * The intent engine: one state machine for every way the
 * terminal trades — the ticket now, the chart and the book later.
 *
 *   draft → preflight → signed → sent → confirmed | rejected | expired
 *
 * - **An operation id is the order's `cloid`.** It is made before anything is
 *   signed, so the page can ask about, change and cancel its order by its own
 *   id before Hyperliquid has answered. An operation id ends in `00`; the
 *   legs of one operation (an order and its TP and SL) end in `01`, `02`, …
 *   — any `cloid` names its operation.
 * - **Preflight** (pure, well under a millisecond): the market's tick and lot,
 *   Hyperliquid's $10 minimum, the margin and the liquidation the ticket
 *   worked out, the base Scalp Guard, the age of the price, the address's
 *   budget of actions, the builder's approval. A way out — an order that only
 *   reduces, a cancel — is never stopped by the guard, the budget or the age
 *   of a price.
 * - **`expiresAfter`** rides on every action once Hyperliquid's clock is known
 *   (read from its own messages): an action that is late is refused by the
 *   venue instead of done late. The margin is generous — Hyperliquid charges
 *   a refused-for-expiry action five times — and with no known clock the
 *   action goes without one, as before.
 * - **When Hyperliquid does not answer**, the engine never guesses and never
 *   sends twice: it asks for the order by its `cloid` until it is found, or
 *   until the action's expiry has passed and it is still not there — then it
 *   never will be, and the operation is «expired»: safe to make again.
 * - **A priority Hyperliquid refuses** (`priority.ts`): it refuses the
 *   whole action, before any block, for a staking balance it does not find
 *   enough — so that one answer, and no other, sends the same order again at
 *   once without its priority, under the same `cloid`, and only once. Nothing
 *   was placed by the refused action, so the order never goes twice. While an
 *   action that takes the account's priority off is not yet answered (a
 *   leverage change, a margin move, a trailing stop), an order goes without
 *   one instead of paying for nothing — weighed as the run starts, and again
 *   at the very moment the signed order leaves.
 * - **Reconciliation:** the truth is Hyperliquid's — `orderUpdates`,
 *   `userEvents` and a snapshot of open orders after every (re)connect. On a
 *   disagreement the venue wins: an order the page thought open and the
 *   snapshot does not have is asked about, never kept as a ghost.
 *
 * No DOM, no fetch: signing, sending, reading and the clock come in from the
 * page (`intent-client.ts`) or a proof script, so the same engine runs on
 * Hyperliquid's mainnet in the browser, on its testnet in a proof and under
 * `node --test`.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { batchModifyAction, cancelAction, cancelByCloidAction, isCloid, isolatedMarginAction, modifyAction, orderWire, trailingStopAction, type Cloid, type OrderKind, type TradeOrderWire } from "./actions.ts";
import { builderFee, MIN_ORDER_USD } from "./market.ts";
import { isPriorityRefusal, keepsPriority, wireGrouping } from "./priority.ts";
import { PERP_PRICE_DECIMALS, priceDecimalsFor } from "./spot-rules.ts";
import type { L1Action, HlSignature } from "./signing.ts";
import type { VenueGate, VenueKnown, VenueNote, VenueSpec } from "./venue-order.ts";

/* ------------------------------------------------------------- the ids -- */

/** A new operation id: 15 random bytes and a closing `00` — the `cloid` of its first leg. */
export function newOperationId(random: (bytes: Uint8Array) => Uint8Array = (bytes) => globalThis.crypto.getRandomValues(bytes)): Cloid {
  const bytes = random(new Uint8Array(16));
  bytes[15] = 0;
  return `0x${Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("")}` as Cloid;
}

/** The `cloid` of leg `n` of an operation: its id with the last byte `n`. */
export function legCloid(operationId: Cloid, leg: number): Cloid {
  if (!isCloid(operationId) || !operationId.endsWith("00")) throw new Error("An operation id ends in 00.");
  if (!Number.isInteger(leg) || leg < 0 || leg > 255) throw new Error("An operation has at most 256 legs.");
  return `${operationId.slice(0, 32)}${leg.toString(16).padStart(2, "0")}` as Cloid;
}

/** The operation a `cloid` belongs to. */
export function operationOf(cloid: string): Cloid | null {
  const lower = cloid.toLowerCase();
  return isCloid(lower) ? (`${lower.slice(0, 32)}00` as Cloid) : null;
}

/* ---------------------------------------------------------- the intent -- */

/**
 * The venues an intent can name: Hyperliquid, the one RXN trades on, and
 * Uniswap v4, which the list keeps from the engine this one was copied
 * from — RXN has no adapter for it (`venues.ts` offers Hyperliquid alone).
 */
export const VENUES = ["hyperliquid", "uniswap-v4"] as const;
export type Venue = (typeof VENUES)[number];

export const INTENT_STATES = ["draft", "preflight", "signed", "sent", "confirmed", "rejected", "expired"] as const;
export type IntentState = (typeof INTENT_STATES)[number];

/** The moves the machine allows; anything else is a fault of the code, thrown. */
const NEXT: Readonly<Record<IntentState, readonly IntentState[]>> = {
  draft: ["preflight"],
  preflight: ["signed", "rejected"],
  signed: ["sent"],
  sent: ["confirmed", "rejected", "expired"],
  confirmed: [],
  rejected: [],
  expired: [],
};

export function canMove(from: IntentState, to: IntentState): boolean {
  return NEXT[from].includes(to);
}

/** One order of an intent: the wire's fields, the coin it names and the market's lot. */
export type IntentOrder = Readonly<{
  asset: number;
  coin: string;
  szDecimals: number;
  isBuy: boolean;
  price: string;
  size: string;
  reduceOnly: boolean;
  kind: OrderKind;
}>;

export type IntentBuilder = Readonly<{ address: string; tenthsBps: number }>;

export type IntentSpec =
  /**
   * New orders: one, or an order with its TP and SL (`normalTpsl`), or TP and SL on a position (`positionTpsl`).
   * `priority` — Hyperliquid's order priority, in its own units (`priority.ts`): it rides only on immediate
   * orders standing alone; without it, or on any other orders, the action is what it always was.
   */
  | Readonly<{ kind: "place"; orders: readonly IntentOrder[]; grouping: "na" | "normalTpsl" | "positionTpsl"; builder: IntentBuilder | null; priority?: number }>
  /** Change one resting order — the page's own (`cloid`) or any (`oid`); a Ryntra order keeps its `cloid`. */
  | Readonly<{ kind: "modify"; target: number | Cloid; order: IntentOrder; keepCloid: Cloid | null }>
  | Readonly<{ kind: "batchModify"; modifies: readonly Readonly<{ target: number | Cloid; order: IntentOrder; keepCloid: Cloid | null }>[] }>
  /** Cancel by the page's own ids, or by the venue's for orders placed elsewhere — one kind per action. */
  | Readonly<{ kind: "cancel"; by: "cloid"; cancels: readonly Readonly<{ asset: number; coin: string; cloid: Cloid }>[] }>
  | Readonly<{ kind: "cancel"; by: "oid"; cancels: readonly Readonly<{ asset: number; coin: string; oid: number }>[] }>
  | Readonly<{ kind: "leverage"; asset: number; coin: string; isCross: boolean; leverage: number }>
  /**
   * A trailing stop that lives on Hyperliquid: it carries no `cloid` and no builder — Hyperliquid's action
   * has neither field (testnet, 11.10: «Trailing Stop Market», `cloid` null) — so Ryntra takes no fee on it.
   */
  | Readonly<{ kind: "trailing"; asset: number; coin: string; szDecimals: number; isBuy: boolean; size: string; reduceOnly: boolean; retracementPct: string; activationPx: string | null }>
  /** Dollars into (above zero) or out of an isolated position's margin. */
  | Readonly<{ kind: "margin"; asset: number; coin: string; usd: number }>;

export type IntentKind = IntentSpec["kind"];

/** What Hyperliquid said about one order of an action, in order. */
export type LegOutcome =
  | Readonly<{ kind: "resting"; oid: number; cloid: Cloid | null }>
  | Readonly<{ kind: "filled"; oid: number; cloid: Cloid | null; size: number; averagePrice: number }>
  | Readonly<{ kind: "error"; detail: string }>
  | Readonly<{ kind: "success" }>
  | Readonly<{ kind: "waiting" }>;

export type Intent = Readonly<{
  id: Cloid;
  /** Where the intent trades — its venue adapter (`venues.ts`). */
  venue: Venue;
  spec: IntentSpec;
  state: IntentState;
  createdAt: number;
  problems: readonly PreflightProblem[];
  nonce: number | null;
  /** Hyperliquid's time after which it refuses the action; null when its clock was not known. */
  expiresAfter: number | null;
  sentAt: number | null;
  answeredAt: number | null;
  legs: readonly LegOutcome[];
  /** Hyperliquid's own words when it refused, or how the engine learned the result. */
  detail: string | null;
  /** «answer» — Hyperliquid answered; «status» — it was silent and the engine found out by asking. */
  settledBy: "answer" | "status" | null;
  /**
   * What Hyperliquid's own rules on the market did to it (`venue-order.ts`): an order sent carrying reduce-only,
   * or the refusal. Only where the engine was given the rules' gate and they changed something; absent otherwise.
   */
  rules?: readonly VenueNote[];
  /** The priority the order asked for and what became of it; absent where none was asked or none could ride. */
  priority?: PriorityNote;
}>;

/**
 * A priority asked for: its rate, whether the order that stands went with it, and why not — «REFUSED»:
 * Hyperliquid refused the action for its priority and the same order went again without it; «ACTION»: an action that
 * takes the account's priority off was not yet answered, so the order went without one.
 */
export type PriorityNote = Readonly<{ p: number; rode: boolean; dropped: "REFUSED" | "ACTION" | null }>;

/** The same order without its priority: the action it was before priority existed. */
export function withoutPriority(spec: IntentSpec): IntentSpec {
  if (spec.kind !== "place" || spec.priority === undefined) return spec;
  const { priority: _priority, ...rest } = spec;
  return rest;
}

/** The rate an intent's action carries on the wire, or null: none asked, or orders that cannot carry one. */
function priorityRiding(spec: IntentSpec): number | null {
  if (spec.kind !== "place") return null;
  const grouping = wireGrouping(spec);
  return typeof grouping === "object" ? grouping.p : null;
}

export function draftIntent(spec: IntentSpec, now: number, id: Cloid = newOperationId(), venue: Venue = "hyperliquid"): Intent {
  return { id, venue, spec, state: "draft", createdAt: now, problems: [], nonce: null, expiresAfter: null, sentAt: null, answeredAt: null, legs: [], detail: null, settledBy: null };
}

export function moveIntent(intent: Intent, to: IntentState, patch: Partial<Omit<Intent, "id" | "spec" | "state" | "createdAt">> = {}): Intent {
  if (!canMove(intent.state, to)) throw new Error(`An intent does not go from «${intent.state}» to «${to}».`);
  return { ...intent, ...patch, state: to };
}

/** The `cloid`s an intent's orders carry: leg n of its operation. */
export function intentCloids(intent: Pick<Intent, "id" | "spec">): readonly Cloid[] {
  if (intent.spec.kind === "place") return intent.spec.orders.map((_, leg) => legCloid(intent.id, leg));
  if (intent.spec.kind === "modify") return intent.spec.keepCloid ? [intent.spec.keepCloid] : [];
  if (intent.spec.kind === "batchModify") return intent.spec.modifies.flatMap((entry) => (entry.keepCloid ? [entry.keepCloid] : []));
  return [];
}

/** How many of the address's actions the intent spends: a batch of n orders costs n. */
export function actionCost(spec: IntentSpec): number {
  if (spec.kind === "place") return spec.orders.length;
  if (spec.kind === "batchModify") return spec.modifies.length;
  if (spec.kind === "cancel") return spec.cancels.length;
  return 1;
}

/** A way out: it can only make exposure smaller — never stopped by the guard, the budget or a stale price. */
export function isWayOut(spec: IntentSpec): boolean {
  if (spec.kind === "cancel") return true;
  if (spec.kind === "place") return spec.orders.every((order) => order.reduceOnly);
  if (spec.kind === "trailing") return spec.reduceOnly;
  /* More margin only moves a liquidation further away. */
  if (spec.kind === "margin") return spec.usd > 0;
  return false;
}

/* ----------------------------------------------------------- the wire -- */

function wireOf(order: IntentOrder, cloid: Cloid | null): TradeOrderWire {
  return orderWire({ asset: order.asset, isBuy: order.isBuy, price: order.price, size: order.size, reduceOnly: order.reduceOnly, kind: order.kind, cloid });
}

/** Whether a change goes with «always place»: a trigger that only reduces. */
function placesAlways(order: IntentOrder): boolean {
  return "trigger" in order.kind && order.reduceOnly;
}

/** The action Hyperliquid takes for an intent — every order with its `cloid`, the builder on new orders only. */
export function intentAction(intent: Pick<Intent, "id" | "spec">): L1Action {
  const spec = intent.spec;
  switch (spec.kind) {
    case "place": {
      const orders = spec.orders.map((order, leg) => wireOf(order, legCloid(intent.id, leg)));
      const action: { type: "order"; orders: TradeOrderWire[]; grouping: string | Readonly<{ p: number }>; builder?: { b: string; f: number } } = { type: "order", orders, grouping: wireGrouping(spec) };
      /* RXN: a builder at 0 rides too — post-only pays nothing, and its volume is still the builder's. */
      if (spec.builder) action.builder = { b: spec.builder.address.toLowerCase(), f: builderFee(spec.builder.tenthsBps) };
      return action as unknown as L1Action;
    }
    /* A trigger can be changed only with «always place»: without it Hyperliquid takes a post-only limit alone. Only an
       exit that reduces goes so — placed again after it fired, it can never add to a position. A limit goes without it,
       so its change is placed only once the old one is cancelled; a batch carries it only when every change is such
       an exit. */
    case "modify":
      return modifyAction(spec.target, wireOf(spec.order, spec.keepCloid), placesAlways(spec.order)) as unknown as L1Action;
    case "batchModify":
      return batchModifyAction(
        spec.modifies.map((entry) => ({ oid: entry.target, order: wireOf(entry.order, entry.keepCloid) })),
        spec.modifies.length > 0 && spec.modifies.every((entry) => placesAlways(entry.order)),
      ) as unknown as L1Action;
    case "cancel":
      return (spec.by === "cloid" ? cancelByCloidAction(spec.cancels) : cancelAction(spec.cancels)) as unknown as L1Action;
    case "leverage":
      if (!Number.isInteger(spec.leverage) || spec.leverage < 1) throw new Error("Leverage is a whole number from 1.");
      return { type: "updateLeverage", asset: spec.asset, isCross: spec.isCross, leverage: spec.leverage };
    case "trailing":
      return trailingStopAction({ asset: spec.asset, isBuy: spec.isBuy, size: spec.size, reduceOnly: spec.reduceOnly, retracement: { pct: spec.retracementPct }, activationPx: spec.activationPx }) as unknown as L1Action;
    case "margin":
      return isolatedMarginAction(spec.asset, spec.usd) as unknown as L1Action;
  }
}

/* ---------------------------------------------------------- preflight -- */

export type PreflightProblem =
  | "EMPTY"
  | "TICK"
  | "LOT"
  | "MINIMUM"
  | "MARGIN"
  | "LIQUIDATION"
  | "STALE"
  | "BUDGET"
  | "GUARD_RATE"
  | "GUARD_SIZE"
  /** The panic is running: nothing new opens until it is done. */
  | "HALTED"
  /** This operation was signed once already: Hyperliquid would take a second order under the same cloid, so it is
      never signed again — what became of it is asked by its cloid instead. */
  | "DUPLICATE"
  | "BUILDER"
  /** The venue has no adapter that trades yet. */
  | "VENUE"
  /** Hyperliquid's own rules on the market refuse what the order opens: the intent's `venue` says which. */
  | "VENUE_RULE"
  /** The caller asked for an expiry on the action (`RunInput.needsExpiry`) and Hyperliquid's clock is not known: nothing is signed. */
  | "NO_CLOCK";

/** Scalp Guard as the engine holds it (the person's limits — `scalp.ts`). Null — no limit. */
export type ScalpGuard = Readonly<{ maxOpensPerMinute: number | null; maxNotionalPerMarket: number | null; maxNotionalTotal?: number | null }>;

export const DEFAULT_GUARD: ScalpGuard = { maxOpensPerMinute: 30, maxNotionalPerMarket: null, maxNotionalTotal: null };

/**
 * What the account holds and has asked for, as the page last read it: by market the position's value with its
 * sign (long above zero), the value of its resting opening orders on each side, and all positions together. The
 * engine adds what it sent in the last moments and the page has not read back yet.
 */
export type Exposure = Readonly<{ signed(coin: string): number; resting(coin: string, side: "buy" | "sell"): number; /** All markets at their worst side, but `except`. */ total(except?: string): number }>;

/** How long an opening order the engine sent counts as «in flight» — until the page has surely read it back. */
export const IN_FLIGHT_MS = 3_000;

/** An order's price older than this is not trusted to open with (the market-data layer's click price). */
export const MAX_PRICE_AGE_MS = 2_000;

/** The widest trailing distance the ticket offers, in percent: past it a trailing stop protects nothing. */
export const TRAILING_MAX_PCT = 50;

export type PreflightInput = Readonly<{
  now: number;
  /** How old the price the order was worked out from is; null when it was not worked out from a price. */
  priceAgeMs?: number | null;
  maxPriceAgeMs?: number;
  /** The middle of the book by coin, for the $10 minimum; the order's own price where it is missing. */
  midOf?: (coin: string) => number | null;
  /** The ticket's margin and fees against what is free; either null — not checked here. */
  required?: number | null;
  available?: number | null;
  /** Where the position the order opens would be liquidated, from the ticket. */
  liquidationPrice?: number | null;
  budget?: Readonly<{ left: number }> | null;
  /** When the address last acted: past its budget Hyperliquid still takes one action every 10 s. */
  lastActionAt?: number | null;
  /** The builder fee the account approved, in tenths of a bp. */
  builderApproved?: number | null;
  guard?: ScalpGuard;
  /** When this page opened its recent orders: the guard's count. */
  recentOpens?: readonly number[];
  /** What the account holds and has asked for: the guard's position limits are counted against it. */
  exposure?: Exposure;
  /**
   * The position the caller read for this order (signed coins and margin; null — none held; undefined — not read):
   * Hyperliquid's own rules (`EngineOptions.venue`) take it instead of reading it again.
   */
  positionOf?: VenueKnown;
}>;

/**
 * A price Hyperliquid takes for a market of this lot: whole numbers always; else ≤ 5 significant figures and
 * ≤ `maxDecimals − szDecimals` decimals — 6 on a perp, 8 on a spot pair (`spot-rules.ts` `priceDecimalsFor`).
 */
export function validTick(price: string, szDecimals: number, maxDecimals: number = PERP_PRICE_DECIMALS): boolean {
  if (!/^(0|[1-9]\d*)(\.\d+)?$/.test(price) || !(Number(price) > 0)) return false;
  if (!price.includes(".")) return true;
  const [whole, fraction] = price.split(".");
  if (fraction.length > Math.max(0, maxDecimals - szDecimals)) return false;
  const digits = (whole === "0" ? fraction.replace(/^0+/, "") : whole + fraction).replace(/0+$/, "");
  return digits.length <= 5;
}

/** A size Hyperliquid takes: positive, at most `szDecimals` decimals. */
export function validLot(size: string, szDecimals: number): boolean {
  if (!/^(0|[1-9]\d*)(\.\d+)?$/.test(size) || !(Number(size) > 0)) return false;
  const fraction = size.split(".")[1] ?? "";
  return fraction.length <= szDecimals;
}

function ordersOf(spec: IntentSpec): readonly IntentOrder[] {
  if (spec.kind === "place") return spec.orders;
  if (spec.kind === "modify") return [spec.order];
  if (spec.kind === "batchModify") return spec.modifies.map((entry) => entry.order);
  return [];
}

function triggerPrice(order: IntentOrder): string | null {
  return "trigger" in order.kind ? order.kind.trigger.triggerPx : null;
}

/** Everything that stops an intent before the key signs it, in the order a person would fix it. */
export function preflight(spec: IntentSpec, input: PreflightInput): readonly PreflightProblem[] {
  const problems = new Set<PreflightProblem>();
  const orders = ordersOf(spec);
  const wayOut = isWayOut(spec);
  if ((spec.kind === "place" && orders.length === 0) || (spec.kind === "batchModify" && orders.length === 0) || (spec.kind === "cancel" && spec.cancels.length === 0)) problems.add("EMPTY");
  if (spec.kind === "margin" && !(Number.isFinite(spec.usd) && Math.abs(spec.usd) >= 0.000001)) problems.add("EMPTY");
  if (spec.kind === "trailing") {
    const pct = Number(spec.retracementPct);
    if (!/^(0|[1-9]\d*)(\.\d*[1-9])?$/.test(spec.retracementPct) || !(pct > 0 && pct <= TRAILING_MAX_PCT)) problems.add("TICK");
    if (spec.activationPx !== null && !validTick(spec.activationPx, spec.szDecimals)) problems.add("TICK");
    if (!validLot(spec.size, spec.szDecimals)) problems.add("LOT");
    const price = input.midOf?.(spec.coin) ?? (spec.activationPx !== null ? Number(spec.activationPx) : null);
    if (!spec.reduceOnly && price !== null && Number(spec.size) * price < MIN_ORDER_USD - 1e-9) problems.add("MINIMUM");
  }

  for (const order of orders) {
    const trigger = triggerPrice(order);
    /* A spot pair's price is checked on spot's own grid, finer than a perp's by two decimals. */
    const most = priceDecimalsFor(order.asset);
    if (!validTick(order.price, order.szDecimals, most) || (trigger !== null && !validTick(trigger, order.szDecimals, most))) problems.add("TICK");
    if (!validLot(order.size, order.szDecimals)) problems.add("LOT");
    /* An order that only reduces may be worth less than $10: Hyperliquid lets a position close whole. Stopped here only
       when it is under $10 both at its own price and at the book's middle — never one the venue would take. */
    const own = Number(trigger ?? order.price);
    const price = Math.max(own, input.midOf?.(order.coin) ?? own);
    if (!order.reduceOnly && Number(order.size) * price < MIN_ORDER_USD - 1e-9) problems.add("MINIMUM");
  }

  if (!wayOut) {
    if (typeof input.required === "number" && typeof input.available === "number" && input.required > input.available + 1e-9) problems.add("MARGIN");
    /* An opening order beyond where its own position would be liquidated would close the moment it opened. */
    const liquidation = input.liquidationPrice ?? null;
    for (const order of orders) {
      if (order.reduceOnly || liquidation === null || !("limit" in order.kind)) continue;
      const price = Number(order.price);
      if (order.isBuy ? price <= liquidation : price >= liquidation) problems.add("LIQUIDATION");
    }
    const age = input.priceAgeMs ?? null;
    if (age !== null && age > (input.maxPriceAgeMs ?? MAX_PRICE_AGE_MS)) problems.add("STALE");

    const cost = actionCost(spec);
    const left = input.budget?.left ?? null;
    if (left !== null && left < cost) {
      /* Past the budget Hyperliquid still takes one action every 10 s. */
      const last = input.lastActionAt ?? null;
      if (!(cost === 1 && (last === null || input.now - last >= 10_000))) problems.add("BUDGET");
    }

    const guard = input.guard ?? DEFAULT_GUARD;
    if (guard.maxOpensPerMinute !== null && spec.kind === "place") {
      /* Every order counts — a ladder of five is five orders a minute. */
      const recent = (input.recentOpens ?? []).filter((at) => input.now - at < 60_000).length;
      /* Opening orders only, as they are counted once sent: a TP or SL riding with an order is no new order. */
      if (recent + orders.filter((order) => !order.reduceOnly).length > guard.maxOpensPerMinute) problems.add("GUARD_RATE");
    }
    /* The position limits weigh new orders only — a change of a resting order moves it, never grows it — and only in
       the direction that grows the risk: an order against the position brings it down and is never stopped. */
    const totalCap = guard.maxNotionalTotal ?? null;
    if (spec.kind === "place" && (guard.maxNotionalPerMarket !== null || totalCap !== null)) {
      const exposure = input.exposure;
      const adding = new Map<string, { buy: number; sell: number }>();
      for (const order of orders) {
        if (order.reduceOnly) continue;
        const value = Number(order.size) * (input.midOf?.(order.coin) ?? Number(order.price));
        const entry = adding.get(order.coin) ?? { buy: 0, sell: 0 };
        entry[order.isBuy ? "buy" : "sell"] += value;
        adding.set(order.coin, entry);
      }
      for (const [coin, add] of adding) {
        const held = exposure?.signed(coin) ?? 0;
        const buys = exposure?.resting(coin, "buy") ?? 0;
        const sells = exposure?.resting(coin, "sell") ?? 0;
        for (const side of ["buy", "sell"] as const) {
          const value = add[side];
          if (!(value > 0)) continue;
          const way = side === "buy" ? 1 : -1;
          /* At worst every resting order of this side fills too. */
          const before = held + way * (side === "buy" ? buys : sells);
          const after = before + way * value;
          if (guard.maxNotionalPerMarket !== null && way * after > guard.maxNotionalPerMarket + 1e-9 && way * after > way * before) problems.add("GUARD_SIZE");
        }
        if (totalCap !== null) {
          /* This market at its worst side with the new orders, every other market at its own worst — the order is
             weighed once. Stopped only when it grows the total past the cap. */
          const worst = (buy: number, sell: number) => Math.max(Math.abs(held + buy), Math.abs(held - sell));
          const others = exposure?.total(coin) ?? 0;
          const before = others + worst(buys, sells);
          const after = others + worst(buys + add.buy, sells + add.sell);
          if (after > before + 1e-9 && after > totalCap + 1e-9) problems.add("GUARD_SIZE");
        }
      }
    }
  }

  if (spec.kind === "place" && spec.builder && spec.builder.tenthsBps > 0 && (input.builderApproved ?? 0) < spec.builder.tenthsBps) problems.add("BUILDER");
  return [...problems];
}

/* --------------------------------------------------------- the answer -- */

const record = (value: unknown): Record<string, unknown> | null => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null);
const num = (value: unknown): number | null => {
  const n = typeof value === "string" ? Number(value) : typeof value === "number" ? value : Number.NaN;
  return Number.isFinite(n) ? n : null;
};
const cloidOf = (value: unknown): Cloid | null => (typeof value === "string" && isCloid(value.toLowerCase()) ? (value.toLowerCase() as Cloid) : null);

/**
 * Hyperliquid's words for an action refused because its `expiresAfter` had
 * passed — not a trading key whose approval ran out («agent», «API wallet»),
 * which needs trading turned on again, not another try.
 */
export function isExpiryRefusal(text: string): boolean {
  return /expire/i.test(text) && !/agent|api wallet|wallet .*expired|valid_until/i.test(text);
}

function legOf(raw: unknown): LegOutcome {
  if (raw === "success") return { kind: "success" };
  /* A TP or SL waits as a bare word: «waitingForTrigger» on a position, «waitingForFill» on a bracket (testnet, 11.10). */
  if (raw === "waitingForTrigger" || raw === "waitingForFill") return { kind: "waiting" };
  const status = record(raw);
  if (!status) return { kind: "error", detail: "no status" };
  if (typeof status.error === "string") return { kind: "error", detail: status.error.slice(0, 200) };
  const resting = record(status.resting);
  if (resting && num(resting.oid) !== null) return { kind: "resting", oid: num(resting.oid) as number, cloid: cloidOf(resting.cloid) };
  const filled = record(status.filled);
  if (filled && num(filled.oid) !== null) return { kind: "filled", oid: num(filled.oid) as number, cloid: cloidOf(filled.cloid), size: num(filled.totalSz) ?? 0, averagePrice: num(filled.avgPx) ?? 0 };
  if (status.waitingForFill !== undefined || status.waitingForTrigger !== undefined) return { kind: "waiting" };
  return { kind: "error", detail: "unknown status" };
}

/**
 * Hyperliquid's answer to an action, as the intent's next state: «rejected»
 * when the whole action is refused, or when every order of it is; «expired»
 * when it was refused for its `expiresAfter`; else «confirmed» with what
 * each order became — a resting order, a fill, or that order's own error.
 */
export function readAnswer(body: unknown): Readonly<{ state: "confirmed" | "rejected" | "expired"; legs: readonly LegOutcome[]; detail: string | null }> {
  const answer = record(body);
  if (!answer) return { state: "rejected", legs: [], detail: "no answer" };
  if (answer.status !== "ok") {
    const detail = typeof answer.response === "string" ? answer.response.slice(0, 200) : "refused";
    return { state: isExpiryRefusal(detail) ? "expired" : "rejected", legs: [], detail };
  }
  const response = record(answer.response);
  const data = record(response?.data);
  /* A trailing stop answers with its order's id alone: `{ type: "trailingStop", data: { oid } }` (testnet, 11.10). */
  if (response?.type === "trailingStop" && num(data?.oid) !== null) return { state: "confirmed", legs: [{ kind: "resting", oid: num(data?.oid) as number, cloid: null }], detail: null };
  const statuses = data?.statuses;
  if (!Array.isArray(statuses)) return { state: "confirmed", legs: [{ kind: "success" }], detail: null };
  const legs = statuses.map(legOf);
  const errors = legs.filter((leg): leg is Extract<LegOutcome, { kind: "error" }> => leg.kind === "error");
  if (legs.length > 0 && errors.length === legs.length) {
    const detail = errors[0].detail;
    return { state: errors.every((leg) => isExpiryRefusal(leg.detail)) ? "expired" : "rejected", legs, detail };
  }
  return { state: "confirmed", legs, detail: errors[0]?.detail ?? null };
}

/* ---------------------------------------------------- the venue's book -- */

export type VenueOrder = Readonly<{
  oid: number;
  cloid: Cloid | null;
  coin: string;
  side: "buy" | "sell";
  limitPrice: number;
  /** What is left of it. */
  size: number;
  originalSize: number;
  reduceOnly: boolean;
  /** Hyperliquid's word: «open», «filled», «canceled», «triggered», «rejected», «marginCanceled», … */
  status: string;
  /** Hyperliquid's time of that status. */
  statusAt: number;
}>;

/** One order as `orderUpdates`, `orderStatus` and `frontendOpenOrders` write it (the last without a status: open). */
export function parseVenueOrder(raw: unknown, status: string | null = null, statusAt: number | null = null): VenueOrder | null {
  const outer = record(raw);
  const order = record(outer?.order) ?? outer;
  const oid = num(order?.oid);
  const limitPrice = num(order?.limitPx);
  const size = num(order?.sz);
  if (!order || oid === null || limitPrice === null || size === null || typeof order.coin !== "string") return null;
  const said = typeof outer?.status === "string" && outer !== order ? outer.status : status;
  const at = num(outer?.statusTimestamp) ?? statusAt ?? num(order.timestamp) ?? 0;
  return {
    oid,
    cloid: cloidOf(order.cloid),
    coin: order.coin,
    side: order.side === "B" ? "buy" : "sell",
    limitPrice,
    size,
    originalSize: num(order.origSz) ?? size,
    reduceOnly: order.reduceOnly === true,
    status: said ?? "open",
    statusAt: at,
  };
}

/** `orderStatus`: the order Hyperliquid knows by this id, or null when it never heard of it («unknownOid»); undefined when the answer is not one. */
export function readOrderStatus(body: unknown): VenueOrder | null | undefined {
  const answer = record(body);
  if (answer?.status === "unknownOid") return null;
  if (answer?.status !== "order") return undefined;
  return parseVenueOrder(answer.order) ?? undefined;
}

const OPEN = "open";

/**
 * The orders of one account as this page knows them, kept true to
 * Hyperliquid: every update applies only if it is not older than what is
 * kept; a snapshot of open orders closes what it does not have.
 */
export class OrderLedger {
  private readonly orders = new Map<number, VenueOrder>();

  /** Apply what Hyperliquid said about orders; the orders whose state changed. */
  apply(list: readonly VenueOrder[]): readonly VenueOrder[] {
    const changed: VenueOrder[] = [];
    for (const order of list) {
      const kept = this.orders.get(order.oid);
      if (kept && kept.statusAt > order.statusAt) continue;
      if (kept && kept.status === order.status && kept.size === order.size && kept.limitPrice === order.limitPrice && kept.cloid === order.cloid) continue;
      /* An order modified by its cloid comes back under a new venue id: the old one is no longer this order. */
      if (order.cloid) for (const [oid, other] of this.orders) if (oid !== order.oid && other.cloid === order.cloid && other.status === OPEN && other.statusAt <= order.statusAt) this.orders.set(oid, { ...other, status: "replaced", statusAt: order.statusAt });
      this.orders.set(order.oid, order);
      changed.push(order);
    }
    return changed;
  }

  /** `orderUpdates`: a list of orders, each with its status. */
  applyUpdates(data: unknown): readonly VenueOrder[] {
    if (!Array.isArray(data)) return [];
    return this.apply(data.map((raw) => parseVenueOrder(raw)).filter((order): order is VenueOrder => order !== null));
  }

  /** `userEvents`: orders Hyperliquid itself cancelled (`nonUserCancel`) are closed. */
  applyEvents(data: unknown, at: number): readonly VenueOrder[] {
    const cancels = record(data)?.nonUserCancel;
    if (!Array.isArray(cancels)) return [];
    const closed: VenueOrder[] = [];
    for (const raw of cancels) {
      const oid = num(record(raw)?.oid);
      const kept = oid === null ? undefined : this.orders.get(oid);
      if (kept && kept.status === OPEN) closed.push({ ...kept, status: "canceled", statusAt: Math.max(at, kept.statusAt) });
    }
    return this.apply(closed);
  }

  /**
   * A snapshot of open orders taken at `at` (`frontendOpenOrders`): what it
   * has is open; an order kept as open from before the snapshot that it does
   * not have is no longer open — returned, for the page to ask its status.
   */
  applySnapshot(data: unknown, at: number): Readonly<{ changed: readonly VenueOrder[]; vanished: readonly VenueOrder[] }> {
    if (!Array.isArray(data)) return { changed: [], vanished: [] };
    const open = data.map((raw) => parseVenueOrder(raw, OPEN, null)).filter((order): order is VenueOrder => order !== null);
    const present = new Set(open.map((order) => order.oid));
    const vanished: VenueOrder[] = [];
    for (const order of this.orders.values()) {
      if (order.status === OPEN && !present.has(order.oid) && order.statusAt <= at) vanished.push({ ...order, status: "closed", statusAt: at });
    }
    /* What the snapshot has was open at its time; a newer word already kept (a fill heard since) still wins. */
    const changed = this.apply(open.map((order) => ({ ...order, statusAt: at })));
    return { changed: [...changed, ...this.apply(vanished)], vanished };
  }

  open(): readonly VenueOrder[] {
    return [...this.orders.values()].filter((order) => order.status === OPEN).sort((a, b) => b.statusAt - a.statusAt);
  }

  byCloid(cloid: string): VenueOrder | null {
    const lower = cloid.toLowerCase();
    let found: VenueOrder | null = null;
    for (const order of this.orders.values()) if (order.cloid === lower && (!found || order.statusAt >= found.statusAt)) found = order;
    return found;
  }

  byOid(oid: number): VenueOrder | null {
    return this.orders.get(oid) ?? null;
  }

  clear(): void {
    this.orders.clear();
  }
}

/* --------------------------------------------------------- the engine -- */

/** What the engine needs from where it runs. Any throw of `post` means Hyperliquid did not answer. */
export type EngineIo = Readonly<{
  user: string;
  sign(action: L1Action, expiresAfter: number | null): Promise<Readonly<{ nonce: number; signature: HlSignature }>>;
  post(body: unknown): Promise<unknown>;
  info(body: unknown): Promise<unknown>;
  now(): number;
  sleep(ms: number): Promise<void>;
  /**
   * Whether an action that takes the account's priority off, sent by anything else on the same page (another
   * engine — the autopilot's, «Follow»'s — a transfer), may still be on its way. Absent — the engine knows only its own.
   */
  priorityHeld?(): boolean;
}>;

export type EngineOptions = Readonly<{
  /** How far ahead of Hyperliquid's clock an action expires: generous, since a refusal for expiry costs five actions. */
  expiryMs?: number;
  /** How often a silent action's order is asked about. */
  settleEveryMs?: number;
  /** How long after its expiry, on this machine's clock, an order not found is taken as never placed. */
  settleGraceMs?: number;
  /** Without a known clock: how long to ask before giving up and saying «not known». */
  settleWithoutExpiryMs?: number;
  guard?: ScalpGuard;
  /**
   * Hyperliquid's own rules on every order before it is signed (`venue-order.ts`): an order against the position
   * sent carrying reduce-only where what is past it may not open, one that only opens refused. Not given — none: every
   * action is what it always was.
   */
  venue?: VenueGate;
}>;

export const EXPIRY_MS = 15_000;
/* How many signed operations the engine remembers to refuse again: far more than a session sends in its expiry. */
const SIGNED_KEPT = 1_000;
/** How long one reading of Hyperliquid's clock is trusted. */
export const CLOCK_WINDOW_MS = 120_000;

export type IntentListener = (intent: Intent) => void;

export type RunInput = Omit<PreflightInput, "now" | "recentOpens" | "lastActionAt" | "guard" | "positionNotional" | "totalNotional"> &
  Readonly<{
    /**
     * The caller's own word that it may no longer send (a run of an algorithm stopped meanwhile — by «Panic» in another
     * tab, by the person): asked at the preflight and once more after the signature, right before the action leaves, with
     * nothing awaited between — so nothing that opens goes after it (`HALTED`). A way out never asks it.
     */
    stopped?: () => boolean;
    /**
     * Only with an expiry: an action that goes without one could land any time later, so a caller that must know when it
     * can no longer land (an algorithm's order whose answer may be lost) asks for it — refused before signing (`NO_CLOCK`)
     * while Hyperliquid's clock is not known.
     */
    needsExpiry?: boolean;
    /**
     * A «never heard of» is never taken as «never placed»: a node behind the venue says it of an order it has not seen yet,
     * whatever its clock reads. The answer lost, the engine asks by the order's id until the deadline, reads no clock for
     * it and leaves the intent «sent» — not known — with its expiry; the caller goes on asking (an algorithm's order).
     */
    keepUnheard?: boolean;
  }>;

/**
 * Runs intents for one account and keeps its orders' truth. One intent at a
 * time is the page's own rule (the ticket waits for its answer); the engine
 * itself only promises that every intent goes through every state in order.
 */
export class IntentEngine {
  /** The engine trades on Hyperliquid; another venue is another adapter (`venues.ts`). */
  readonly venue: Venue = "hyperliquid";
  readonly ledger = new OrderLedger();
  private readonly io: EngineIo;
  private readonly options: Required<Omit<EngineOptions, "venue">>;
  /** Hyperliquid's own rules on every order (`EngineOptions.venue`); null — none. */
  private readonly rules: VenueGate | null;
  /** Gaps between Hyperliquid's clock and ours, with when each was seen here. */
  private gaps: { gap: number; seenAt: number }[] = [];
  private opens: number[] = [];
  private lastAction: number | null = null;
  private guard: ScalpGuard;
  private exposure: Exposure | null = null;
  /** Opening orders signed in the last moments, by market, with their sign: in flight until the page reads them back. */
  private inFlight: { coin: string; signed: number; at: number }[] = [];
  /** When the venue's open orders were last read whole after a (re)connect; null — not yet. */
  reconciledAt: number | null = null;
  /** The panic runs: every action that is not a way out is refused before it is signed. */
  halted = false;
  /** Operations signed here, newest last, and those being signed now: one is never signed twice — not even by two
      runs at the same moment. */
  private signedIds: string[] = [];
  private signing = new Set<string>();
  /** Actions signed here that take the account's priority off until committed, by id, with when they surely are not
      on their way any more on this machine's clock: until answered, or past their expiry. */
  private unpriority = new Map<string, number>();

  constructor(io: EngineIo, options: EngineOptions = {}) {
    this.io = io;
    this.options = {
      expiryMs: options.expiryMs ?? EXPIRY_MS,
      settleEveryMs: options.settleEveryMs ?? 1_000,
      settleGraceMs: options.settleGraceMs ?? 5_000,
      settleWithoutExpiryMs: options.settleWithoutExpiryMs ?? 30_000,
      guard: options.guard ?? DEFAULT_GUARD,
    };
    this.rules = options.venue ?? null;
    this.guard = this.options.guard;
  }

  /** The person's Scalp Guard, changed in place: the engine's ledger and clock are kept. */
  setGuard(guard: ScalpGuard, exposure: Exposure | null = this.exposure): void {
    this.guard = guard;
    this.exposure = exposure;
  }

  /**
   * A time Hyperliquid wrote (`clearinghouseState.time`, `statusTimestamp`)
   * and when this page heard it: the venue's clock is at least that far ahead
   * of ours. Of the gaps seen in the last two minutes the largest is kept —
   * the one least delayed on its way; older ones are dropped, so a clock of
   * this machine that jumps is learned again within minutes, never kept wrong.
   */
  observeVenueTime(venueMs: number, localMs: number = this.io.now()): void {
    if (!Number.isFinite(venueMs) || venueMs <= 0 || !Number.isFinite(localMs)) return;
    this.gaps = [...this.gaps.filter((entry) => localMs - entry.seenAt < CLOCK_WINDOW_MS && entry.seenAt <= localMs), { gap: venueMs - localMs, seenAt: localMs }];
  }

  /** Forget Hyperliquid's clock: the next action goes without an expiry until the clock is seen again. */
  forgetVenueClock(): void {
    this.gaps = [];
  }

  /** Hyperliquid's time now, or null when its clock was not seen in the last two minutes. */
  venueNow(): number | null {
    const now = this.io.now();
    const recent = this.gaps.filter((entry) => now - entry.seenAt < CLOCK_WINDOW_MS && entry.seenAt <= now);
    if (recent.length === 0) return null;
    return now + Math.max(...recent.map((entry) => entry.gap));
  }

  /** The expiry an action signed now carries, or null without a known clock. */
  expiryNow(): number | null {
    const venue = this.venueNow();
    return venue === null ? null : Math.ceil(venue + this.options.expiryMs);
  }

  /**
   * Whether an action that takes the account's priority off may still be on its way to Hyperliquid, uncommitted: one of
   * this engine's, or — where its io knows them (`EngineIo.priorityHeld`) — one of any other engine on the same page.
   */
  priorityHeld(): boolean {
    const now = this.io.now();
    for (const [id, until] of this.unpriority) if (until <= now) this.unpriority.delete(id);
    return this.unpriority.size > 0 || this.io.priorityHeld?.() === true;
  }

  check(spec: IntentSpec, input: RunInput): readonly PreflightProblem[] {
    const now = this.io.now();
    const read = this.exposure;
    this.inFlight = this.inFlight.filter((entry) => now - entry.at < IN_FLIGHT_MS);
    const flying = (coin: string) => this.inFlight.reduce((sum, entry) => (entry.coin === coin ? sum + entry.signed : sum), 0);
    const exposure: Exposure | undefined = read
      ? { signed: (coin) => read.signed(coin) + flying(coin), resting: (coin, side) => read.resting(coin, side), total: (except) => read.total(except) + this.inFlight.reduce((sum, entry) => (entry.coin === except ? sum : sum + Math.abs(entry.signed)), 0) }
      : undefined;
    return preflight(spec, { ...input, now, recentOpens: this.opens, lastActionAt: this.lastAction, guard: this.guard, exposure });
  }

  /** Draft, preflight, sign, send and settle one intent; every state reaches `listener`. Never throws for the venue's sake. */
  async run(spec: IntentSpec, input: RunInput, listener?: IntentListener, id?: Cloid): Promise<Intent> {
    const say = (intent: Intent) => {
      try {
        listener?.(intent);
      } catch {
        /* The page's fault never stops the engine. */
      }
      return intent;
    };
    /* Hyperliquid's own rules first, where the engine was given them: the spec they send — or their refusal. A read that
       fails refuses nothing (`venue-order.ts`). Without them the spec is the caller's, untouched. */
    /* A way out (a close, «Panic», the Guard, TP and SL, a cancel) never waits on them: nothing of it is read. */
    const ruled = this.rules && !isWayOut(spec) ? await this.rules(spec, input.positionOf).catch((): VenueSpec => ({ ok: true, spec, notes: [] })) : null;
    if (ruled?.ok) spec = ruled.spec;
    const notes = ruled ? (ruled.ok ? ruled.notes : [ruled.note]) : [];
    /* A priority that could ride — and does, unless an action that takes it off is still on its way. */
    const asked = priorityRiding(spec);
    let priority: PriorityNote | null = asked === null ? null : { p: asked, rode: true, dropped: null };
    if (priority && this.priorityHeld()) {
      spec = withoutPriority(spec);
      priority = { ...priority, rode: false, dropped: "ACTION" };
    }
    let intent = say(draftIntent(spec, this.io.now(), id, this.venue));
    if (notes.length > 0) intent = { ...intent, rules: notes };
    if (priority) intent = { ...intent, priority };
    const stoppedNow = () => !isWayOut(spec) && input?.stopped?.() === true;
    const problems =
      this.signedIds.includes(intent.id) || this.signing.has(intent.id)
        ? (["DUPLICATE"] as const)
        : ruled && !ruled.ok
          ? (["VENUE_RULE"] as const)
          : (this.halted && !isWayOut(spec)) || stoppedNow()
            ? (["HALTED"] as const)
            : input?.needsExpiry === true && this.expiryNow() === null
              ? (["NO_CLOCK"] as const)
              : this.check(spec, input);
    intent = say(moveIntent(intent, "preflight", { problems }));
    if (problems.length > 0) return say(moveIntent(intent, "rejected", { detail: ruled && !ruled.ok && problems[0] === "VENUE_RULE" ? (ruled.note.refusal?.code ?? "VENUE_RULE") : problems.join(","), settledBy: null }));

    /* Taken before the first wait: a second run of this id, started while this one signs, is refused. */
    const sign = async (action: L1Action) => {
      const expiresAfter = this.expiryNow();
      /* The same moment on this machine's clock: how long to wait for the expiry is never read off an estimate later. */
      const deadline = expiresAfter === null ? null : this.io.now() + this.options.expiryMs + this.options.settleGraceMs;
      this.signing.add(intent.id);
      try {
        return { ...(await this.io.sign(action, expiresAfter)), expiresAfter, deadline };
      } finally {
        this.signing.delete(intent.id);
      }
    };
    const post = async (action: L1Action, signed: Awaited<ReturnType<typeof sign>>): Promise<Readonly<{ body: unknown; silent: boolean }>> => {
      const offPriority = !keepsPriority((action as { type?: unknown }).type);
      /* Until answered, or until it can no longer be committed. */
      if (offPriority) this.unpriority.set(intent.id, signed.deadline ?? this.io.now() + this.options.expiryMs + this.options.settleWithoutExpiryMs);
      try {
        const body = await this.io.post({ action, nonce: signed.nonce, signature: signed.signature, vaultAddress: null, ...(signed.expiresAfter === null ? {} : { expiresAfter: signed.expiresAfter }) });
        if (offPriority) this.unpriority.delete(intent.id);
        return { body, silent: false };
      } catch {
        return { body: undefined, silent: true };
      }
    };

    let action = intentAction(intent);
    let signed = await sign(action);
    this.signedIds = [...this.signedIds.slice(-SIGNED_KEPT + 1), intent.id];
    /* Weighed again at the very moment the order leaves — signing takes time, and an action that takes the
       priority off (the autopilot's leverage, a transfer) may have left meanwhile. Held: the same order, signed again
       without its priority, goes instead — nothing was sent yet. An order that carries none is never weighed here and
       never waits. */
    if (intent.priority?.rode === true && this.priorityHeld()) {
      intent = say({ ...intent, spec: withoutPriority(intent.spec), priority: { ...intent.priority, rode: false, dropped: "ACTION" } });
      action = intentAction(intent);
      signed = await sign(action);
    }
    /* The caller's word once more, after the last wait and right before the action leaves: a run stopped while its order
       was being signed (by «Panic» in another tab) sends nothing — refused, and said so. Nothing awaits between this and
       the send, and the intent says «signed» only once nothing can stop it any more: a signed action is never dropped. */
    if (stoppedNow()) return say(moveIntent(intent, "rejected", { problems: ["HALTED"], detail: "HALTED", settledBy: null }));
    intent = say(moveIntent(intent, "signed", { nonce: signed.nonce, expiresAfter: signed.expiresAfter }));

    const now = this.io.now();
    this.lastAction = now;
    if (spec.kind === "place" && !isWayOut(spec)) {
      const opening = spec.orders.filter((order) => !order.reduceOnly);
      this.opens = [...this.opens.filter((at) => now - at < 60_000), ...opening.map(() => now)];
      for (const order of opening) this.inFlight.push({ coin: order.coin, signed: (order.isBuy ? 1 : -1) * Number(order.size) * (input.midOf?.(order.coin) ?? Number(order.price)), at: now });
    }
    let { body, silent } = await post(action, signed);
    intent = say(moveIntent(intent, "sent", { sentAt: now }));
    /* Hyperliquid refused the whole action for its priority — nothing was placed. The same order, under the same
       ids, goes again at once without it: once, on that answer alone. It was counted as an opening order already. */
    if (!silent && intent.priority?.rode === true && isPriorityRefusal(body)) {
      const refusal = readAnswer(body);
      intent = say({ ...intent, spec: withoutPriority(intent.spec), priority: { ...intent.priority, rode: false, dropped: "REFUSED" } });
      action = intentAction(intent);
      try {
        signed = await sign(action);
      } catch {
        /* The key would not sign the order again: it stands refused, as Hyperliquid answered. */
        return say(moveIntent(intent, "rejected", { legs: refusal.legs, detail: refusal.detail, answeredAt: this.io.now(), settledBy: "answer" }));
      }
      this.lastAction = this.io.now();
      intent = say({ ...intent, nonce: signed.nonce, expiresAfter: signed.expiresAfter, sentAt: this.io.now() });
      ({ body, silent } = await post(action, signed));
    }
    if (!silent) {
      const answer = readAnswer(body);
      /* An «ok» that names no order is no answer about the order: it is asked about, never guessed. */
      const unsaid = answer.state === "confirmed" && (spec.kind === "place" || spec.kind === "batchModify" || spec.kind === "trailing") && answer.legs.every((leg) => leg.kind === "success");
      if (!unsaid) {
        /* Refused for its expiry: this page's idea of Hyperliquid's clock was wrong — learned again before the next. */
        if (answer.state === "expired") this.forgetVenueClock();
        this.remember(intent, answer.legs);
        return say(moveIntent(intent, answer.state, { legs: answer.legs, detail: answer.detail, answeredAt: this.io.now(), settledBy: "answer" }));
      }
    }
    const settled = await this.settle(intent, signed.deadline, input.keepUnheard === true);
    /* Found by asking: committed or never placed — its hold on the priority ends with it. */
    if (settled.settledBy === "status") this.unpriority.delete(intent.id);
    return say(settled);
  }

  /** What a resting or filled answer says about the page's own orders, before the socket says it — any word of the venue's own wins. */
  private remember(intent: Intent, legs: readonly LegOutcome[]): void {
    if (intent.spec.kind !== "place") return;
    const updates: VenueOrder[] = [];
    legs.forEach((leg, index) => {
      const order = (intent.spec as Extract<IntentSpec, { kind: "place" }>).orders[index];
      if (!order || (leg.kind !== "resting" && leg.kind !== "filled")) return;
      if (this.ledger.byOid(leg.oid)) return;
      updates.push({
        oid: leg.oid,
        cloid: legCloid(intent.id, index),
        coin: order.coin,
        side: order.isBuy ? "buy" : "sell",
        limitPrice: Number(order.price),
        size: leg.kind === "resting" ? Number(order.size) : 0,
        originalSize: Number(order.size),
        reduceOnly: order.reduceOnly,
        status: leg.kind === "resting" ? OPEN : "filled",
        statusAt: 0,
      });
    });
    this.ledger.apply(updates);
  }

  /** An order by id: found, «never heard of it» (null), or not readable now (undefined) — the last is never taken as «not there». */
  private async status(id: number | Cloid): Promise<VenueOrder | null | undefined> {
    try {
      return readOrderStatus(await this.io.info({ type: "orderStatus", user: this.io.user.toLowerCase(), oid: id }));
    } catch {
      return undefined;
    }
  }

  /** The account's open orders now (`frontendOpenOrders`), or undefined when not readable — never «none» for a failed read. */
  private async openOrders(): Promise<readonly VenueOrder[] | undefined> {
    try {
      const body = await this.io.info({ type: "frontendOpenOrders", user: this.io.user.toLowerCase() });
      if (!Array.isArray(body)) return undefined;
      return body.map((raw) => parseVenueOrder(raw, OPEN, null)).filter((order): order is VenueOrder => order !== null);
    } catch {
      return undefined;
    }
  }

  /**
   * Hyperliquid did not answer. The intent's order is asked about by its
   * `cloid` until it is found (confirmed — or rejected, when it was refused at
   * placement), or until the expiry and a grace have passed on this machine's
   * clock, counted from the signature, and a read made after that still says
   * Hyperliquid never heard of it: expired — never placed, and never will be.
   * A read that fails is never «not there»: past the deadline the engine keeps
   * asking for a while, then leaves the intent «sent» — not known. Without a
   * known clock it asks for a while and leaves it «sent» too.
   *
   * `keepUnheard` (`RunInput.keepUnheard`): a «never heard of» is never taken
   * as «never placed» — no clock is read for it — and past the deadline the
   * intent is left «sent», not known, for the caller to go on asking.
   */
  async settle(intent: Intent, deadline: number | null = null, keepUnheard = false): Promise<Intent> {
    const spec = intent.spec;
    /* A leverage change leaves no order to ask about: not known, and the page reads the account again. */
    if (spec.kind === "leverage" || spec.kind === "margin") return { ...intent, detail: "unknown", settledBy: null };
    const unknown = () => ({ ...intent, detail: "unknown", settledBy: null });
    /* A caller that keeps asking on its own is handed the intent at the deadline: its waits are its own. */
    const giveUpAt = keepUnheard && deadline !== null ? deadline : (deadline ?? this.io.now()) + this.options.settleWithoutExpiryMs;
    for (;;) {
      const past = deadline !== null && this.io.now() > deadline;
      const look = await this.look(intent);
      if (look.kind === "done") return this.settled(intent, look);
      /* Only a read made after the deadline can say «never placed» — and only once Hyperliquid's own clock is past the
         action's expiry too: a venue that lags never gets a late action counted as gone. */
      if (!keepUnheard && past && look.kind === "missing" && (await this.venuePast(intent.expiresAfter))) return moveIntent(intent, "expired", { answeredAt: this.io.now(), settledBy: "status", detail: "not placed" });
      if (this.io.now() > giveUpAt) return unknown();
      await this.io.sleep(this.options.settleEveryMs);
    }
  }

  /** Whether Hyperliquid's own clock, read now from the account's state, is past an expiry by a margin; false when unread. */
  private async venuePast(expiresAfter: number | null): Promise<boolean> {
    if (expiresAfter === null) return false;
    try {
      const body = (await this.io.info({ type: "clearinghouseState", user: this.io.user.toLowerCase() })) as { time?: unknown } | null;
      const time = Number(body?.time);
      return Number.isFinite(time) && time > expiresAfter + 2_000;
    } catch {
      return false;
    }
  }

  /**
   * After the socket (re)connects: Hyperliquid's open orders now, and for each
   * order kept as open that the snapshot does not have, its status asked by
   * id — so no ghost stays open. Without Hyperliquid's clock the snapshot
   * closes nothing (it cannot be dated against the socket's words). Returns
   * what changed; nothing when unread.
   */
  async reconcile(): Promise<readonly VenueOrder[]> {
    const at = this.venueNow() ?? 0;
    let body: unknown;
    try {
      body = await this.io.info({ type: "frontendOpenOrders", user: this.io.user.toLowerCase() });
    } catch {
      return [];
    }
    if (!Array.isArray(body)) return [];
    const { changed, vanished } = this.ledger.applySnapshot(body, at);
    const told: VenueOrder[] = [];
    for (const order of vanished) {
      const status = await this.status(order.oid);
      /* What the venue says it became, dated at the snapshot so it replaces the provisional «closed». */
      if (status) told.push({ ...status, statusAt: Math.max(status.statusAt, at) });
    }
    /* Compared whole — the snapshot and every vanished order's status asked. */
    this.reconciledAt = this.io.now();
    return [...changed, ...this.ledger.apply(told)];
  }

  /** Found by asking: placed (confirmed), or refused at placement (rejected, with the venue's word). */
  private settled(intent: Intent, verdict: Readonly<{ legs: readonly LegOutcome[]; orders: readonly VenueOrder[] }>): Intent {
    this.ledger.apply(verdict.orders);
    const first = verdict.legs[0];
    /* Refused when its deciding order was — or, for independent orders, when every one was. */
    const independent = intent.spec.kind === "place" && intent.spec.grouping === "na";
    const refused = independent ? verdict.legs.length > 0 && verdict.legs.every((leg) => leg.kind === "error") : first?.kind === "error";
    return moveIntent(intent, refused ? "rejected" : "confirmed", { legs: verdict.legs, answeredAt: this.io.now(), settledBy: "status", detail: refused && first?.kind === "error" ? first.detail : null });
  }

  /**
   * What the venue shows of the intent now: done (its order found; its change
   * applied; its cancel done), missing (Hyperliquid says it never heard of the
   * order, or the change is not on it), or unreadable. A new operation is
   * decided by its first leg: a bracket's TP and SL wait for it and are said
   * when found.
   */
  private async look(intent: Intent): Promise<Look> {
    const spec = intent.spec;
    if (spec.kind === "place") {
      const cloids = intentCloids(intent);
      /* A bracket is decided by its order — its TP and SL wait for it; independent orders each by their own. */
      const decisive = spec.grouping === "na" ? cloids.length : 1;
      const statuses: (VenueOrder | null | undefined)[] = [];
      for (const cloid of cloids) statuses.push(await this.status(cloid));
      const deciding = statuses.slice(0, decisive);
      if (deciding.every((order) => order === null)) return { kind: "missing" };
      if (deciding.some((order) => order === undefined) || (decisive > 1 && deciding.some((order) => order === null) && !deciding.some((order) => order && legFromStatus(order).kind !== "error"))) return { kind: "unreadable" };
      const found = statuses.filter((order): order is VenueOrder => Boolean(order));
      return { kind: "done", legs: statuses.map((order): LegOutcome => (order ? legFromStatus(order) : { kind: "waiting" })), orders: found };
    }
    if (spec.kind === "modify" || spec.kind === "batchModify") {
      const entries = spec.kind === "modify" ? [spec] : spec.modifies;
      /* Changed by the venue's id alone, the order may come back under a new one: not something asking can settle. */
      if (entries.some((entry) => !entry.keepCloid)) return { kind: "unreadable" };
      const open = await this.openOrders();
      if (open === undefined) return { kind: "unreadable" };
      const found: VenueOrder[] = [];
      for (const entry of entries) {
        if (!entry.keepCloid) return { kind: "unreadable" };
        /* A change rests as a new order under the same cloid, and `orderStatus` by that cloid keeps naming the order it
           replaced, cancelled (testnet, 11.10): an order that rests is read from the open orders, never by status. */
        const live = open.find((order) => order.cloid === entry.keepCloid);
        if (live) {
          if (live.limitPrice !== Number(entry.order.price) || live.originalSize !== Number(entry.order.size)) return { kind: "missing" };
          found.push(live);
          continue;
        }
        const order = await this.status(entry.keepCloid);
        if (order === undefined) return { kind: "unreadable" };
        if (order === null) return { kind: "missing" };
        const filled = order.originalSize - order.size > 0;
        /* Refused by the venue (a post-only that would cross, …): an answer, with its word — not a change still to come. */
        if (order.status !== OPEN && !filled && order.status !== "canceled") {
          found.push(order);
          continue;
        }
        /* Filled under the venue id it was asked to change: the change never applied. */
        const applied = order.status === OPEN ? order.limitPrice === Number(entry.order.price) && order.originalSize === Number(entry.order.size) : filled && order.oid !== entry.target;
        if (!applied) return { kind: "missing" };
        found.push(order);
      }
      return { kind: "done", legs: found.map(legFromStatus), orders: found };
    }
    if (spec.kind === "cancel") {
      /* By cloid, a changed order's status names the one it replaced, already cancelled: still open is read from the open orders. */
      const open = spec.by === "cloid" ? await this.openOrders() : [];
      if (open === undefined) return { kind: "unreadable" };
      const found: VenueOrder[] = [];
      for (const entry of spec.cancels) {
        if ("cloid" in entry && open.some((order) => order.cloid === entry.cloid)) return { kind: "missing" };
        const order = await this.status("cloid" in entry ? entry.cloid : entry.oid);
        if (order === undefined) return { kind: "unreadable" };
        if (order === null || order.status === OPEN) return { kind: "missing" };
        found.push(order);
      }
      return { kind: "done", legs: found.map(() => ({ kind: "success" as const })), orders: found };
    }
    if (spec.kind === "trailing") {
      /* No cloid to ask by: a trailing stop of this market, side and size that appeared among the open orders since the
         action was signed is this one; a read that fails is never «not there». */
      let body: unknown;
      try {
        body = await this.io.info({ type: "frontendOpenOrders", user: this.io.user.toLowerCase() });
      } catch {
        return { kind: "unreadable" };
      }
      if (!Array.isArray(body)) return { kind: "unreadable" };
      const since = (intent.expiresAfter ?? intent.createdAt) - this.options.expiryMs - 5_000;
      const raw = body.map(record).find((order) => order && order.coin === spec.coin && /trailing/i.test(String(order.orderType)) && (order.side === "B") === spec.isBuy && num(order.origSz) === Number(spec.size) && (num(order.timestamp) ?? 0) >= since);
      const order = raw ? parseVenueOrder(raw, OPEN, null) : null;
      return order ? { kind: "done", legs: [{ kind: "resting", oid: order.oid, cloid: null }], orders: [] } : { kind: "missing" };
    }
    return { kind: "unreadable" };
  }
}

type Look = Readonly<{ kind: "done"; legs: readonly LegOutcome[]; orders: readonly VenueOrder[] }> | Readonly<{ kind: "missing" }> | Readonly<{ kind: "unreadable" }>;

/** An order's status as a leg: resting while open; filled for whatever part of it filled, whatever became of the rest; else the venue's word. */
function legFromStatus(order: VenueOrder): LegOutcome {
  if (order.status === OPEN) return { kind: "resting", oid: order.oid, cloid: order.cloid };
  const filled = order.originalSize - order.size;
  if (filled > 0 || order.status === "filled") return { kind: "filled", oid: order.oid, cloid: order.cloid, size: filled > 0 ? filled : order.originalSize, averagePrice: Number.NaN };
  return { kind: "error", detail: order.status };
}
