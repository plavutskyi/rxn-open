/**
 * Money bought with a card — what the deposit window's card way counts with. A card provider sells USDC into
 * the person's own wallet on Arbitrum; one signature (USDC's own authorization, no gas) then moves it to their
 * Hyperliquid account. Every figure the person sees before paying is counted here:
 *
 * - **What is bought.** USDC, in whole units — the amount the person picks (`CARD_AMOUNTS`, or a figure typed).
 * - **The least worth buying.** What still lets a first order be placed once the move is paid for: the venue's least
 *   order, room for the order's fees, and the move's own cost — a new Hyperliquid account's first transfer carries the
 *   venue's one-time fee (`NEW_ACCOUNT_MOVE_USD` until a quote says the real figure). The card provider's own minimum and
 *   fee are the provider's and are shown in its window: nothing here guesses them.
 * - **What lands.** What was bought less the move's cost, never below nothing.
 * - **Whether it came.** The wallet's USDC grew by at least a dollar since the person went to pay: the purchase, not dust.
 *
 * Amounts that are signed are whole units of USDC (bigint, six places) — never a float on its way to a signature.
 *
 * Pure, no imports: `node --test` imports this module directly.
 */

/** USDC's places. */
export const USDC_DECIMALS = 6;
/** The amounts the card way offers, in USDC. */
export const CARD_AMOUNTS: readonly number[] = [25, 50, 100, 250];
/** The amount the card way opens on. */
export const CARD_FIRST = 50;
/** The most one card purchase is asked for here; above it the provider's own limits and checks differ by person. */
export const CARD_MAX = 5_000;
/** The venue's least order, in dollars. */
export const ORDER_MIN_USD = 10;
/** What of the money that lands is left for the order's fees, in percent — the ticket's own room (`deposit-move.ts`). */
export const FEE_ROOM_PCT = 1;
/** A new account's first move, in dollars, until a quote says the real figure: the venue's one-time dollar and the route. */
export const NEW_ACCOUNT_MOVE_USD = 1.25;
/** The least growth of the wallet's USDC that is a purchase arriving, in whole units: a dollar. */
export const CARD_LANDED_UNITS = 1_000_000n;

/** A figure a person typed as whole USDC units; null when it is not a plain positive amount of at most six places. */
export function cardUnits(text: unknown): bigint | null {
  if (typeof text !== "string") return null;
  const m = text.trim().match(/^(0|[1-9]\d{0,8})(?:\.(\d{1,6}))?$/);
  if (!m) return null;
  const units = BigInt(m[1]!) * 10n ** BigInt(USDC_DECIMALS) + BigInt((m[2] ?? "").padEnd(USDC_DECIMALS, "0") || "0");
  return units > 0n ? units : null;
}

/** Whole USDC units in dollars. */
export function unitsToUsd(units: bigint): number {
  const scale = 10n ** BigInt(USDC_DECIMALS);
  return Number(units / scale) + Number(units % scale) / Number(scale);
}

/** Whole USDC units as the figure a quote is asked for: exact, no trailing zeros — `49986019` → `49.986019`. */
export function usdcText(units: bigint): string {
  const scale = 10n ** BigInt(USDC_DECIMALS);
  const whole = units / scale;
  const part = (units % scale).toString().padStart(USDC_DECIMALS, "0").replace(/0+$/, "");
  return part ? `${whole}.${part}` : whole.toString();
}

/** Hyperliquid's USDC places: its own balances and the amounts a route lands there are written with eight. */
export const HL_USDC_DECIMALS = 8;

/** Dollars as whole units of Hyperliquid's eight places, rounded to the nearest unit; nothing below zero: `49.98` → `"4998000000"`. */
export function hlUsdcUnits(usd: number): string {
  if (!Number.isFinite(usd) || usd <= 0) return "0";
  return BigInt(Math.round(usd * 10 ** HL_USDC_DECIMALS)).toString();
}

/**
 * The least worth buying, in whole dollars, rounded up: the venue's least order with room for its fees, and the move's
 * cost on top. `moveCostUsd` — the quoted cost of the move, or null before a quote: a new account's is assumed.
 */
export function cardLeastUsd(moveCostUsd: number | null): number {
  const move = typeof moveCostUsd === "number" && Number.isFinite(moveCostUsd) && moveCostUsd >= 0 ? moveCostUsd : NEW_ACCOUNT_MOVE_USD;
  return Math.ceil((ORDER_MIN_USD * 100) / (100 - FEE_ROOM_PCT) + move);
}

/** Why an amount cannot be bought here, or null: not a figure, under the least worth buying, over the most asked for. */
export function cardProblem(units: bigint | null, moveCostUsd: number | null): "amount" | "least" | "most" | null {
  if (units === null || units <= 0n) return "amount";
  const usd = unitsToUsd(units);
  if (usd < cardLeastUsd(moveCostUsd)) return "least";
  if (usd > CARD_MAX) return "most";
  return null;
}

/** What lands on the account of what was bought once the move is paid: never below nothing; null without a cost. */
export function cardLandsUsd(boughtUsd: number, moveCostUsd: number | null): number | null {
  if (!Number.isFinite(boughtUsd) || boughtUsd <= 0) return null;
  if (typeof moveCostUsd !== "number" || !Number.isFinite(moveCostUsd) || moveCostUsd < 0) return null;
  return Math.max(0, boughtUsd - moveCostUsd);
}

/** What the move costs: what goes in less what comes out, as the route quoted both; never below nothing. */
export function moveCostUsd(sentUsd: number, receiveUsd: number): number | null {
  if (!Number.isFinite(sentUsd) || !Number.isFinite(receiveUsd) || sentUsd <= 0 || receiveUsd < 0) return null;
  return Math.max(0, sentUsd - receiveUsd);
}

/** Whether a purchase arrived: the wallet's USDC grew by a dollar or more since the person went to pay. */
export function cardLanded(beforeUnits: bigint, nowUnits: bigint): boolean {
  return nowUnits - beforeUnits >= CARD_LANDED_UNITS;
}

/**
 * What one press may move, in whole units, or null — nothing to move yet.
 *
 * With a purchase waited for (`beforeUnits` — what the wallet held when the person went to pay): what the wallet grew by
 * since, once that is a dollar or more — what was bought, not whatever else the wallet holds. With none, and only where
 * the wallet's own USDC is the card way's to offer (`whole`): what the wallet holds, a dollar or more. Never more than
 * one card purchase may be (`CARD_MAX`): a wallet that holds more moves the rest by another press, each for its own
 * amount on the button.
 */
export function cardMoveUnits(nowUnits: bigint | null, beforeUnits: bigint | null, whole: boolean): bigint | null {
  if (nowUnits === null || nowUnits < 0n) return null;
  const have = beforeUnits !== null ? nowUnits - beforeUnits : whole ? nowUnits : 0n;
  if (have < CARD_LANDED_UNITS) return null;
  const most = BigInt(CARD_MAX) * 10n ** BigInt(USDC_DECIMALS);
  return have > most ? most : have;
}
