/**
 * A DCA on RXN's server: the person's signed terms (`server-bots.ts` `ServerDcaTerms`) made into the
 * DCA engine's own parameters (`bots/dca.ts`) and held to the server's stage-1 ceilings before anything starts — the
 * same engine the page tests on history and Demo runs on paper, so what the person saw is what the server runs.
 *
 * - **Its sense is the engine's** (`dcaProblem`): an amount of at least $10, a period the engine knows, a horizon within
 *   30 days, at most five dips, a stop line under the price and the cap.
 * - **Its worst case is the engine's** (`dcaRisk`: every buy at the cap, every dip, then the stop line, with each fee, a
 *   gap past the stop and the funding of its horizon) — and the server's own reserve for a gap goes on top
 *   (`serverBotRefusal`), so it is held to its loss limit twice over, never once.
 * - **It ends before its key**: its last scheduled buy is due before the server's key «RXN 24/7» stops being taken,
 *   with the margin the server ends its bots by (`SERVER_AGENT_END_MARGIN_MS`).
 * - **Long, 1×**: the engine runs no other.
 * - **Its bounds for the signer**, in dollars for what it buys (`serverDcaLineUsd`, and its budget `dcaHeld` as its room):
 *   no buy worth more than its largest one and a lot, nothing put in past all it may put in; and in coins at its stop line
 *   for what reduces (`serverDcaLineCoins`, `serverDcaHeldCoins`): no stop or close larger than all it may hold — the
 *   figures the server's key holds every order of it to (`server-bots.ts` `serverActionProblem`).
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { coinsFor, dcaHeld, dcaHours, dcaProblem, dcaRisk, dipLevels, type DcaParams, type DcaProblem, type DcaState } from "./bots/dca.ts";
import { MIN_ORDER_USD, wireSize } from "./market.ts";
import { SERVER_AGENT_END_MARGIN_MS, type ServerDcaTerms } from "./server-bots.ts";

/** What a DCA on the server starts with until the person says otherwise: $10 a day for 30 days fits stage 1's $100. */
export const SERVER_DCA_START = { amountUsd: 10, everyHours: 24, buys: 30 } as const;

/** A DCA's leverage: the engine's only one. */
export const SERVER_DCA_LEVERAGE = 1;

/** The DCA engine's parameters from the person's terms and the market's lot. */
export function serverDcaParams(t: ServerDcaTerms, szDecimals: number): DcaParams {
  return {
    coin: t.coin,
    szDecimals,
    amountUsd: t.amountUsd,
    everyHours: t.everyHours,
    buys: t.buys,
    dipSteps: t.dipSteps,
    dipShare: t.dipShare,
    dipMultiplier: t.dipMultiplier,
    priceCap: t.priceCap,
    stopLine: t.stopLine,
  };
}

export type ServerDcaProblem = DcaProblem | "LOSS" | "KEY";

export type ServerDcaCheck =
  | Readonly<{ ok: true; params: DcaParams; worstUsd: number; notionalUsd: number; endsAt: number }>
  | Readonly<{ ok: false; problem: ServerDcaProblem }>;

/**
 * Whether the server can run this DCA, and its figures: the engine's parameters, its worst case and the most it may hold
 * (dollars, as its stop is sized), and when its last scheduled buy is due. `keyUntil` — when the server's key for the
 * account stops being taken, as Hyperliquid lists it; null — not known, and then nothing starts.
 */
export function serverDcaCheck(
  t: ServerDcaTerms,
  input: Readonly<{ price: number | null; szDecimals: number; rates: Readonly<{ entryRate: number; exitRate: number; fundingPerHour: number }>; keyUntil: number | null; now: number }>,
): ServerDcaCheck {
  if (!(Number.isFinite(t.maxLossUsd) && t.maxLossUsd > 0)) return { ok: false, problem: "LOSS" };
  const params = serverDcaParams(t, input.szDecimals);
  const problem = dcaProblem(params, input.price);
  if (problem) return { ok: false, problem };
  const risk = dcaRisk(params, input.rates);
  if (!risk || !Number.isFinite(risk.usd)) return { ok: false, problem: "LOSS" };
  if (risk.usd > t.maxLossUsd + 1e-9) return { ok: false, problem: "LOSS" };
  /* The first buy is due at once; the last one (buys − 1) periods later. */
  const endsAt = input.now + Math.max(0, dcaHours(params) - params.everyHours) * 3_600_000;
  if (input.keyUntil === null || endsAt > input.keyUntil - SERVER_AGENT_END_MARGIN_MS) return { ok: false, problem: "KEY" };
  return { ok: true, params, worstUsd: risk.usd, notionalUsd: dcaHeld(params), endsAt };
}

/**
 * The largest single buy the DCA can place, coins: its scheduled amount — or a dip's, where a dip can stand above its stop
 * line — at the stop line itself (its buys rest above it, so each is fewer coins), raised to the lot. No line of it is
 * larger (`ServerGate.lineSize`).
 */
export function serverDcaLineCoins(p: DcaParams): number {
  return coinsFor(serverDcaLineUsd(p), p.stopLine, p.szDecimals);
}

/**
 * The largest single buy the DCA can place, dollars: its scheduled amount or a dip's, where a dip can stand above its stop
 * line, and the $10 minimum. Its buys are placed at this many dollars raised to the lot, and moved to the bid never larger
 * (`bots/dca.ts` `dcaStep`): no buy is worth more than this and one lot at its own price (`ServerGate.dcaUsd`).
 */
export function serverDcaLineUsd(p: DcaParams): number {
  const dip = dipLevels(p, p.priceCap).length > 0 ? p.amountUsd * p.dipMultiplier : 0;
  return Math.max(p.amountUsd, dip, MIN_ORDER_USD);
}

/**
 * The most the DCA may hold, coins: all it may put in (`dcaHeld`: each buy raised to the lot and one $10 order more)
 * bought at its stop line, raised to the lot, and a lot more for every buy it may place (each is raised to the lot on its
 * own) — never under its largest buy. Its stop on the exchange is this size (Hyperliquid fills a reduce-only stop only as
 * far as the position goes), and no close or opening is larger (`ServerGate.heldSize`, the room to open).
 */
export function serverDcaHeldCoins(p: DcaParams): number {
  const lot = 10 ** p.szDecimals;
  const orders = p.buys + dipLevels(p, p.priceCap).length;
  const lots = Math.ceil((dcaHeld(p) / p.stopLine) * lot - 1e-9) + orders;
  return Math.max(Number(wireSize(lots / lot, p.szDecimals)), serverDcaLineCoins(p));
}

/** What a sale of the DCA's coins (its stop, a close) realises at their average cost, and its state after it. */
export function serverDcaSold(s: DcaState, price: number, size: number, szDecimals: number): Readonly<{ state: DcaState; realised: number }> {
  const take = Math.min(Math.max(0, size), s.coins);
  if (!(take > 0) || !(s.coins > 0)) return { state: s, realised: 0 };
  const avg = s.cost / s.coins;
  const coins = s.coins - take;
  /* Nothing left but a float's dust: flat. */
  const flat = coins < 10 ** -szDecimals / 2;
  return { state: { ...s, coins: flat ? 0 : coins, cost: flat ? 0 : s.cost - avg * take }, realised: (price - avg) * take };
}

/** The DCA's result by its own count: what its sales realised, what it holds at the mark against its cost, its funding, less its fees. */
export function serverDcaNet(input: Readonly<{ realised: number; coins: number; cost: number; mark: number | null; funding: number; fees: number }>): number {
  const held = input.mark !== null && input.mark > 0 && input.coins > 0 ? input.coins * input.mark - input.cost : 0;
  return input.realised + held + input.funding - input.fees;
}
