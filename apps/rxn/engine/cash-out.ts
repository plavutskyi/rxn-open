/**
 * Cash out: a held prediction sold in part — a quarter, a half, three quarters or all of its shares — worked
 * out before anything is signed, so the person sees what goes, what they get and every fee first, and what stays held
 * after it.
 *
 * - **Hyperliquid (HIP-4).** A part is whole shares (`floor(free × part)`; Max — every free share), sold as a limit that
 *   takes what is there and nothing more (`Ioc`), priced as «Sell all» is (`engine/outcome-position.ts`): the higher of
 *   the bid less the market's room and the least price at which the part still makes Hyperliquid's least order (10 of the
 *   quote token, at the price the order names). The book walked down to that price says what it pays; the sale's fees
 *   are Hyperliquid's for the event's scale and RXN's on a sale where its builder rides (`outcome-fee.ts`) — the same
 *   figures the trade tools quote for that order. A part the book cannot take whole now, or one under the least order, is not offered: it
 *   is held, with the reason. What stays held after a part is said too — and when it would be under the least order, that
 *   it is held to the result.
 * - **AGG.** AGG's own quote prices a sale (its route and fees, read by `lib/predictions/agg/ticket.ts`); here only the
 *   shares of a part (to the hundredth, down; Max — all of them), whether a position is worth AGG's least order, and the
 *   result of the part against what it cost.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { outcomeSaleRxnRate } from "./outcome-fee.ts";
import { OUTCOME_LEAST_ORDER, OUTCOME_SALE_ROOM, outcomeSaleRate, outcomeTickOf } from "./outcome-position.ts";

/** The parts a cash out offers: 25 · 50 · 75 % and Max. */
export const CASH_OUT_PARTS = [0.25, 0.5, 0.75, 1] as const;
export type CashOutPart = (typeof CASH_OUT_PARTS)[number];

/** AGG's least order: a dollar (its quote takes a buy from $1; a sale worth less is not routed). */
export const AGG_LEAST_ORDER = 1;

type Level = Readonly<{ price: number; size: number }>;

const ok = (v: number | null | undefined): v is number => typeof v === "number" && Number.isFinite(v) && v > 0;

/** Why a part is not offered: under the least order even at the bid, a book that cannot take it whole now, no bid, no whole share in it. */
export type CashOutHold = "below-least" | "thin" | "no-bid" | "no-shares";

/** What is left after a part: nothing; enough to sell later; or under the least order — held to the result. */
export type CashOutLeft = "none" | "sellable" | "below-least";

export type CashOut =
  | Readonly<{
      kind: "sell";
      part: CashOutPart;
      /** Whole shares sold. */
      shares: number;
      /** The limit the order names: it takes what is there at this price or better, and nothing rests. */
      price: number;
      tif: "Ioc";
      /** What a share is expected to fill at: the bids walked down to the limit. */
      average: number;
      /** The shares at that average, before fees. */
      gross: number;
      hyperliquidFee: number;
      rxnFee: number;
      fees: number;
      /** What the person gets: gross less both fees. */
      get: number;
      /** What the part cost (its share of the position's cost); null where the cost is unknown. */
      cost: number | null;
      /** `get` less `cost`; null without a cost. */
      result: number | null;
      resultPct: number | null;
      /** Shares held after the part, and whether they could still be sold at the market later. */
      left: number;
      leftState: CashOutLeft;
      /** What the shares left would bring sold at the bid now, less the same fees; 0 with none left. */
      leftWorth: number;
    }>
  | Readonly<{ kind: "hold"; part: CashOutPart; shares: number; why: CashOutHold }>;

export type CashOutInput = Readonly<{
  /** Shares free to sell (held, less any resting on the book). */
  free: number;
  /** Every share held — what is left is counted from it; `free` when not given. */
  total?: number;
  /** What every held share cost together (Hyperliquid's `entryNtl`); null when unknown. */
  cost: number | null;
  /** The side's bids, best first. */
  bids: readonly Level[];
  /** The event's fee scale (`outcomeMeta`), null when the list names none. */
  feeScale: number | null;
  /** Whether RXN's builder rides the sale (Hyperliquid pays it; the account approved it): RXN's rate on a sale is counted. */
  rides: boolean;
  /** The deployment's switch on RXN's outcome fee (`outcome-fee.ts`): which rate a sale pays. */
  buyFee: boolean;
  least?: number;
  room?: number;
}>;

/**
 * Shares left after a part sold at the market later — at the bid now, would they still make the least order? A part of a
 * share left (a fee taken in shares) is no sale at all — orders are whole shares — so it is held to the result, never
 * «nothing left».
 */
export function leftState(left: number, bid: number | null, least: number = OUTCOME_LEAST_ORDER): CashOutLeft {
  if (!(left > 1e-9)) return "none";
  const whole = Math.floor(left + 1e-9);
  if (whole <= 0) return "below-least";
  if (!ok(bid) || whole * bid < least - 1e-9) return "below-least";
  /* At the bid it makes the least order, but only if a price under $1 does too. */
  return least / whole <= 1 - 1e-5 + 1e-12 ? "sellable" : "below-least";
}

/** One part of a Hyperliquid position, as the order that sells it and what it brings — or why it is held. */
export function cashOut(input: CashOutInput, part: CashOutPart): CashOut {
  const least = input.least ?? OUTCOME_LEAST_ORDER;
  const room = input.room ?? OUTCOME_SALE_ROOM;
  const free = Number.isFinite(input.free) && input.free > 0 ? Math.floor(input.free + 1e-9) : 0;
  /* Every share held, a part of one included: what stays is counted from it, and the part's cost is its share of it. */
  const exactFree = Number.isFinite(input.free) && input.free > 0 ? input.free : 0;
  const total = Math.max(exactFree, Number.isFinite(input.total ?? NaN) && (input.total ?? 0) > 0 ? (input.total as number) : exactFree);
  const shares = part === 1 ? free : Math.floor(free * part + 1e-9);
  if (shares <= 0) return { kind: "hold", part, shares: 0, why: "no-shares" };
  const levels = input.bids.filter((l) => ok(l.price) && ok(l.size));
  const bid = levels[0]?.price ?? null;
  if (bid === null) return { kind: "hold", part, shares, why: "no-bid" };
  /* The least price at which this part makes the least order — up to the tick; none at or past $1. */
  const raw = least / shares;
  if (raw > 1 - 1e-5 + 1e-12 || shares * bid < least - 1e-9) return { kind: "hold", part, shares, why: "below-least" };
  const limitAt = outcomeTickOf(raw, "up");
  if (limitAt > bid + 1e-12) return { kind: "hold", part, shares, why: "below-least" };
  const price = Math.max(outcomeTickOf(bid * (1 - room), "down"), limitAt);
  /* The bids at the limit or better, walked: whole shares only, as the order fills. */
  let filled = 0;
  let gross = 0;
  for (const l of levels) {
    if (l.price < price - 1e-12) break;
    const take = Math.min(Math.floor(l.size + 1e-9), shares - filled);
    if (take <= 0) continue;
    filled += take;
    gross += take * l.price;
    if (filled >= shares) break;
  }
  if (filled < shares) return { kind: "hold", part, shares, why: "thin" };
  const rxnRate = outcomeSaleRxnRate(input.buyFee, input.rides);
  const saleRate = outcomeSaleRate(input.feeScale, false) + rxnRate;
  const hyperliquidFee = gross * outcomeSaleRate(input.feeScale, false);
  const rxnFee = gross * rxnRate;
  const fees = hyperliquidFee + rxnFee;
  const get = gross - fees;
  const cost = ok(input.cost) && total > 0 ? (input.cost * shares) / total : null;
  const result = cost === null ? null : get - cost;
  const left = Math.max(0, Math.round((total - shares) * 1e6) / 1e6);
  return {
    kind: "sell",
    part,
    shares,
    price,
    tif: "Ioc",
    average: gross / shares,
    gross,
    hyperliquidFee,
    rxnFee,
    fees,
    get,
    cost,
    result,
    resultPct: result !== null && cost !== null && cost > 0 ? result / cost : null,
    left,
    leftState: leftState(left, bid, least),
    leftWorth: left * bid * (1 - saleRate),
  };
}

/**
 * Two parts that sell the same shares are one, named by the part it truly is: of 2 shares 50 % and 75 % both sell one —
 * it is a half, so «50 %» stays and «75 %» goes. Max, every share, always keeps its name.
 */
function truer(a: CashOutPart, b: CashOutPart, shares: number, of: number): CashOutPart {
  if (a === 1 || b === 1) return 1;
  const off = (p: CashOutPart) => Math.abs(p - shares / of);
  return off(b) < off(a) - 1e-9 ? b : a;
}

/** Every part of a position: one plan each, Max last. Parts that sell the same shares (a small position) are one; a part of no share is none. */
export function cashOutParts(input: CashOutInput): readonly CashOut[] {
  const out: CashOut[] = [];
  const free = Number.isFinite(input.free) && input.free > 0 ? Math.floor(input.free + 1e-9) : 0;
  for (const part of CASH_OUT_PARTS) {
    const plan = cashOut(input, part);
    /* A part of no whole share is no part (25 % of 3 shares); Max stays, to say why nothing goes. */
    if (plan.shares === 0 && part !== 1) continue;
    const same = plan.shares > 0 ? out.findIndex((p) => p.shares === plan.shares) : -1;
    if (same >= 0) {
      if (truer(out[same]!.part, part, plan.shares, free) === out[same]!.part) continue;
      out.splice(same, 1);
    }
    out.push(plan);
  }
  return out;
}

/**
 * Whether a position can be cashed out at all now, and if not why: no part goes — under the least order even sold
 * whole, the book too thin, no bid. Such a position is held to the result: said, never a button that cannot go.
 */
export function cashOutState(parts: readonly CashOut[]): Readonly<{ sells: boolean; why: CashOutHold | null }> {
  if (parts.some((p) => p.kind === "sell")) return { sells: true, why: null };
  const max = parts.find((p) => p.part === 1) ?? parts[parts.length - 1];
  return { sells: false, why: max && max.kind === "hold" ? max.why : "no-shares" };
}

/** The shares of a part of an AGG position: to the hundredth, down — Max is every share held, as AGG lists it. */
export function aggPartShares(total: number, part: CashOutPart): number {
  if (!(Number.isFinite(total) && total > 0)) return 0;
  if (part === 1) return total;
  return Math.floor(total * part * 100 + 1e-6) / 100;
}

/**
 * The parts of an AGG position a sale offers: those worth AGG's least order at the price now, Max last; two parts of the
 * same shares are one, named by the part it truly is. `total` — the shares a sale through the quoted outcome takes.
 */
export function aggCashOutParts(total: number, price: number | null, least: number = AGG_LEAST_ORDER): readonly Readonly<{ part: CashOutPart; shares: number }>[] {
  const out: { part: CashOutPart; shares: number }[] = [];
  for (const part of CASH_OUT_PARTS) {
    const shares = aggPartShares(total, part);
    if (!aggSellable(shares, price, least)) continue;
    const same = out.findIndex((x) => x.shares === shares);
    if (same >= 0) {
      if (truer(out[same]!.part, part, shares, total) === out[same]!.part) continue;
      out.splice(same, 1);
    }
    out.push({ part, shares });
  }
  return out;
}

/** Whether an AGG position (or a part of it) is worth AGG's least order at its price now. */
export function aggSellable(shares: number, price: number | null, least: number = AGG_LEAST_ORDER): boolean {
  return ok(shares) && ok(price) && shares * price >= least - 1e-9;
}

/** A part's result: what it brought against its share of the cost (average entry × shares); null where either is unknown. */
export function partResult(get: number | null, shares: number, average: number | null): Readonly<{ cost: number | null; result: number | null; resultPct: number | null }> {
  if (get === null || !Number.isFinite(get) || !ok(shares) || !ok(average)) return { cost: null, result: null, resultPct: null };
  const cost = shares * average;
  const result = get - cost;
  return { cost, result, resultPct: cost > 0 ? result / cost : null };
}
