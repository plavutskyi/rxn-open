/**
 * A market maker on RXN's server: the person's signed terms (`server-bots.ts` `ServerMmTerms`) made
 * into the market maker's own parameters (`bots/mm.ts`) and held to the server's stage-1 ceilings before anything starts.
 *
 * - **Its sense is the engine's** (`mmProblem`): at least $10 an order, an inventory of at least one order, a band 0.5–20 %
 *   from the price now on each side, an offset, a pause and a target in range.
 * - **Its worst case is the engine's** (`mmRisk`: its whole inventory at the top of its band and the price at the bottom,
 *   or the other way, every fee, a gap past the stop and the funding against it until its key ends) — and the server's own
 *   reserve for a gap goes on top (`serverBotRefusal`), so it is held to its loss limit twice over. Its loss limit holds
 *   at every step as well (`mmRoom`): fees and losses taken shrink what it may hold.
 * - **It runs until its key ends** (the server's key «RXN 24/7», less the margin the server ends its bots by), a target
 *   of volume reached, the price out of its band, or its loss limit.
 * - **1× or 2×, isolated**: at 2× each edge at most 15 % away (`mmBandFits`), so its stop always comes before a
 *   liquidation.
 * - **Its bounds for the signer** (`ServerGate`): no order larger than its largest (`serverMmLineCoins`), no stop and no
 *   close larger than all it may hold (`serverMmHeldCoins`), every order inside its band.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { BOT_TENTHS } from "./bot-rates.ts";
import { mmBandFits, mmLineCoins, mmMaxCoins, mmProblem, mmRisk, type MmParams, type MmProblem } from "./bots/mm.ts";
import { HYPERLIQUID_BASE_MAKER_RATE, HYPERLIQUID_BASE_TAKER_RATE } from "./market.ts";
import { gapReserveUsd, SERVER_AGENT_END_MARGIN_MS, SERVER_LIMITS, type ServerMmTerms } from "./server-bots.ts";

/**
 * The rates its worst case, its room and its fees are counted at, Hyperliquid's base tier: its post-only orders' (the
 * maker fee and RXN's 1 bp) and its stop's and closes' at the market (the taker fee and RXN's 2 bps).
 */
export const SERVER_MM_RATES = {
  makerRate: HYPERLIQUID_BASE_MAKER_RATE,
  rxnRate: BOT_TENTHS.passive / 100_000,
  entryRate: HYPERLIQUID_BASE_MAKER_RATE + BOT_TENTHS.passive / 100_000,
  exitRate: HYPERLIQUID_BASE_TAKER_RATE + BOT_TENTHS.taker / 100_000,
} as const;

/** The leverages a market maker on the server may take, isolated. */
export const SERVER_MM_LEVERAGES = [1, 2] as const;

/** The market maker's parameters from the person's terms and the market's lot. */
export function serverMmParams(t: ServerMmTerms, szDecimals: number): MmParams {
  return {
    coin: t.coin,
    szDecimals,
    quoteUsd: t.quoteUsd,
    maxInventoryUsd: t.maxInventoryUsd,
    lower: t.lower,
    upper: t.upper,
    offsetBps: t.offsetBps,
    bias: t.bias,
    pauseBps: t.pauseBps,
    volumeUsd: t.volumeUsd,
  };
}

export type ServerMmProblem = MmProblem | "LEVERAGE" | "BAND_LEVERAGE" | "LOSS" | "KEY";

export type ServerMmCheck =
  | Readonly<{ ok: true; params: MmParams; worstUsd: number; notionalUsd: number; hours: number }>
  | Readonly<{ ok: false; problem: ServerMmProblem }>;

/**
 * Whether the server can run this market maker, and its figures: the engine's parameters, its worst case and the most it
 * may hold (dollars, at the top of its band), and the hours until its key ends — what the funding of its worst case is
 * counted over. `keyUntil` — when the server's key for the account stops being taken, as Hyperliquid lists it; null — not
 * known, and then nothing starts.
 */
export function serverMmCheck(
  t: ServerMmTerms,
  input: Readonly<{ price: number | null; szDecimals: number; rates: Readonly<{ entryRate: number; exitRate: number; fundingPerHour: number }>; keyUntil: number | null; now: number }>,
): ServerMmCheck {
  if (!(Number.isFinite(t.maxLossUsd) && t.maxLossUsd > 0)) return { ok: false, problem: "LOSS" };
  if (!(SERVER_MM_LEVERAGES as readonly number[]).includes(t.leverage)) return { ok: false, problem: "LEVERAGE" };
  const params = serverMmParams(t, input.szDecimals);
  const problem = mmProblem(params, input.price);
  if (problem) return { ok: false, problem };
  if (input.price !== null && !mmBandFits(params, input.price, t.leverage)) return { ok: false, problem: "BAND_LEVERAGE" };
  /* It runs until its key ends, less the server's margin: an hour at least, or nothing starts. */
  const runMs = input.keyUntil === null ? 0 : input.keyUntil - SERVER_AGENT_END_MARGIN_MS - input.now;
  if (input.keyUntil === null || runMs < 3_600_000) return { ok: false, problem: "KEY" };
  const hours = runMs / 3_600_000;
  const risk = mmRisk(params, { ...input.rates, hours });
  if (!risk || !Number.isFinite(risk.usd)) return { ok: false, problem: "LOSS" };
  if (risk.usd > t.maxLossUsd + 1e-9) return { ok: false, problem: "LOSS" };
  return { ok: true, params, worstUsd: risk.usd, notionalUsd: risk.notional, hours };
}

/** Its largest order, coins: no order of it is larger (`ServerGate.lineSize`). */
export const serverMmLineCoins = (p: MmParams): number => mmLineCoins(p);

/** All it may hold, coins: its stop on the exchange is this size, and no close and no opening is larger (`ServerGate.heldSize`). */
export const serverMmHeldCoins = (p: MmParams): number => mmMaxCoins(p);

/**
 * The loss limit a market maker goes with when the person typed none: its worst case and a tenth over it, raised to the
 * cent — the server counts its worst case again at its own moment, a hair away from the page's.
 */
export function serverMmLoss(worstUsd: number): number {
  return Math.ceil(worstUsd * 1.1 * 100 - 1e-6) / 100;
}

const cents = (usd: number) => Math.ceil(usd * 100 - 1e-6) / 100;

/**
 * The loss limit the page offers, to the cent: its worst case and a tenth over it with the server's reserve for a gap on
 * top — and at least a twentieth of all it may hold, as the server holds every bot to (`SERVER_LIMITS.notionalPerLoss`).
 */
export function serverMmLossLimit(worstUsd: number, notionalUsd: number): number {
  return Math.max(cents(serverMmLoss(worstUsd) + gapReserveUsd(notionalUsd)), cents(notionalUsd / SERVER_LIMITS.notionalPerLoss));
}

/** The margin all it may hold needs, isolated at its leverage. */
export const serverMmMargin = (notionalUsd: number, leverage: number): number => notionalUsd / Math.max(1, leverage);
