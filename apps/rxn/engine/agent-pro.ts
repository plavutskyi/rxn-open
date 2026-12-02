/**
 * RXN's own agents, traded the way a professional trades: the plan's bots (`bots/trend.ts`, `bots/dca.ts`,
 * the grid's own arithmetic in `lib/trading/algo/grid.ts`) under three rules they did not have.
 *
 * - **Risk a trade: 0.5–1 % of the budget** (`PRO.riskMin`–`PRO.riskMax`). A trade's size is what loses that much at its
 *   stop, with both fees and the slippage: twenty losing trades in a row cost a fifth of the budget, not all of it.
 * - **With the regime** (`regime.ts`, the product's one trend of `trend.ts` on daily candles): in a trend a trend bot
 *   opens only its way, in a range it opens nothing — what it holds keeps its stop and its exit. A DCA buys only while
 *   the market trends up. A grid arms only in a range.
 * - **Never more than its budget**: a DCA's buys add up to its budget at most; a grid arms only while its worst case — every
 *   opening order filled, then its stop line, with every fee and a gap — fits the risk it may take. After its stop line a
 *   DCA is over for good: it never starts again.
 *
 * Pure: candles, fills and the bot's state in, its orders out — the same engine functions Practice and the test on history
 * run. Relative imports only: `node --test` imports this module directly.
 */

import { MIN_ORDER_USD, wirePrice } from "./market.ts";
import type { SimBot, SimContext } from "./backtest.ts";
import { coinsFor, dcaFill, dcaStart, dcaStep, type DcaParams, type DcaState } from "./bots/dca.ts";
import { trendEntered, trendExited, trendStart, trendStep, type TrendParams, type TrendState } from "./bots/trend.ts";
import { entriesRisk, gridEntries, MANDATE } from "./mandate.ts";
import { regimeReader, type Regime, type RegimeRule } from "./regime.ts";

export const PRO = {
  /** A trade's risk, as a share of the budget: the professional's 0.5–1 %. */
  riskMin: 0.005,
  riskMax: 0.01,
  /** The deepest fall from a high an agent may take, as a share of its budget, before it withdraws itself. */
  ceilingMin: 0.05,
  ceilingMax: 0.3,
  /** A grid arms only while the worst case of one side fits this many trades' risk. */
  gridRiskTrades: 3,
} as const;

/** What a bot did with the regime, for its page: the candles it read in each, and the entries the regime held back. */
export type RegimeLog = { up: number; down: number; range: number; none: number; heldBack: number };

const logOf = (): RegimeLog => ({ up: 0, down: 0, range: 0, none: 0, heldBack: 0 });
const count = (log: RegimeLog, r: Regime | null) => {
  if (r === null) log.none += 1;
  else log[r] += 1;
};

/** Why a trade's risk is off the professional's band, or null. */
export const riskProblem = (share: number): "RISK" | null => (share >= PRO.riskMin - 1e-12 && share <= PRO.riskMax + 1e-12 ? null : "RISK");

/** Why a drawdown ceiling cannot be kept, or null. */
export const ceilingProblem = (share: number): "CEILING" | null => (share >= PRO.ceilingMin && share <= PRO.ceilingMax ? null : "CEILING");

/* ------------------------------------------------------------------ trend -- */

/** The side the regime lets a trend open: up — long, down — short; a range or no reading — none. */
export const sidesOf = (regime: Regime | null): "long" | "short" | null => (regime === "up" ? "long" : regime === "down" ? "short" : null);

/**
 * The plan's Trend with the regime: each candle the engine's own step (`trendStep`) decides, the sides it may open set by
 * the regime of that day. A position open keeps its trailing stop and its exit on the opposite signal whatever the regime.
 * `frameMs` — the bot's candle; `equityUsd` — the account's, which only its leverage reads.
 */
export function regimeTrendSimBot(p: TrendParams, rule: RegimeRule, frameMs: number, equityUsd: number): SimBot & { state(): TrendState; regimes(): RegimeLog } {
  let s = trendStart();
  let openCost = 0;
  let realised = 0;
  const reader = regimeReader(frameMs, rule);
  const log = logOf();
  return {
    state: () => s,
    regimes: () => ({ ...log }),
    onBar(ctx) {
      const { regime } = reader.read(ctx.history);
      count(log, regime);
      const sides = sidesOf(regime);
      if (!s.position && sides === null) {
        // Flat in a range: the step is not asked, so no entry; whether a signal came is still counted.
        const seen = trendStep(p, s, ctx.history, equityUsd + realised);
        if (seen.actions.some((a) => a.kind === "enter")) log.heldBack += 1;
        s = { ...s, lastBar: seen.state.lastBar };
        return;
      }
      const out = trendStep(s.position ? p : { ...p, sides: sides! }, s, ctx.history, equityUsd + realised);
      if (!s.position && sides !== null && out.actions.length === 0) {
        const other = trendStep({ ...p, sides: "both" }, s, ctx.history, equityUsd + realised);
        if (other.actions.some((a) => a.kind === "enter")) log.heldBack += 1;
      }
      s = out.state;
      for (const a of out.actions) {
        if (a.kind === "enter") {
          s = { ...s, position: { side: a.side, entry: ctx.price, size: a.size, stop: a.stop } };
          ctx.market(a.side === "long" ? "buy" : "sell", a.size, "ENTER");
        }
        if (a.kind === "move_stop" && s.position) ctx.place({ id: "trend:stop", side: s.position.side === "long" ? "sell" : "buy", kind: "stop", price: a.stop, size: s.position.size, reduceOnly: true });
        if (a.kind === "exit" && ctx.position !== 0) ctx.market(ctx.position > 0 ? "sell" : "buy", Math.abs(ctx.position), "SIGNAL");
      }
    },
    onFill(fill, ctx) {
      const pos = s.position;
      if (!pos) return;
      const opening = (fill.side === "buy") === (pos.side === "long");
      if (opening) {
        s = trendEntered(s, { side: pos.side, price: fill.price, size: fill.size, stop: pos.stop });
        openCost = fill.fee;
        if (pos.stop > 0) ctx.place({ id: "trend:stop", side: pos.side === "long" ? "sell" : "buy", kind: "stop", price: pos.stop, size: fill.size, reduceOnly: true });
        return;
      }
      if (ctx.position === 0) {
        const move = (fill.price - s.position!.entry) * s.position!.size * (pos.side === "long" ? 1 : -1);
        const net = move - openCost - fill.fee;
        realised += net;
        s = trendExited(s, net);
        ctx.cancel("trend:stop");
      }
    },
  };
}

/* -------------------------------------------------------------------- DCA -- */

/** A DCA's buys inside its budget: how many of `amountUsd` fit `budgetUsd`, at most `buys`. */
export const dcaBuysWithin = (budgetUsd: number, amountUsd: number, buys: number): number => Math.max(0, Math.min(buys, Math.floor((budgetUsd + 1e-9) / amountUsd)));

/** Why a DCA would put in more than its budget, or null: each buy is raised to the lot, so 2 % and one lot are kept aside. */
export function dcaBudgetProblem(p: Pick<DcaParams, "amountUsd" | "buys" | "dipSteps">, budgetUsd: number): "OVER_BUDGET" | null {
  return p.dipSteps === 0 && p.amountUsd * p.buys <= budgetUsd + 1e-9 ? null : "OVER_BUDGET";
}

/**
 * The plan's DCA within its budget and with the regime: a buy falls due as the plan's does, but the day's buy is made only
 * while the market trends up — in a range or a fall it waits for the next due time, and is not counted as made. One stop
 * line under all it holds, from its first buy on: `stopShare` under the average price paid, moved up as it buys, never
 * down. Before its first buy it holds nothing, so there is no line to fall to: a fall before it ever bought ends nothing,
 * and it buys once the market trends up. At the stop line everything is closed and the run is over for good. A buy is raised to the market's lot, so it may cost a little more
 * than `amountUsd`: the buy that would take all it paid past `budgetUsd` is never made — its buys end there. The
 * engine's own steps (`dcaStep`, `dcaFill`) do the rest.
 */
export function regimeDcaSimBot(p: DcaParams, rule: RegimeRule, frameMs: number, stopShare: number, budgetUsd: number): SimBot & { state(): DcaState; regimes(): RegimeLog; stopLine(): number } {
  let s: DcaState | null = null;
  let n = 0;
  // No line before its first buy: it is set from the average when one fills (`onFill`), never from the start's price.
  let line = 0;
  const key = () => `dca:${(n += 1)}`;
  const reader = regimeReader(frameMs, rule);
  const log = logOf();
  return {
    state: () => s!,
    regimes: () => ({ ...log }),
    stopLine: () => line,
    onBar(ctx) {
      s ??= dcaStart(p, ctx.t);
      if (s.ended) return;
      const { regime } = reader.read(ctx.history);
      count(log, regime);
      // Due, but not with the trend: the day's buy waits for the next due time.
      if (regime !== "up" && !s.resting && s.done < p.buys && ctx.t >= s.nextAt) {
        s = { ...s, nextAt: s.nextAt + p.everyHours * 3_600_000 };
        log.heldBack += 1;
      }
      const bid = ctx.price * (1 - 0.0001);
      // The next buy past the budget is never made: its buys are over, what it holds stays with its stop.
      if (!s.resting && s.done < p.buys && ctx.t >= s.nextAt && s.cost + coinsFor(p.amountUsd, bid, p.szDecimals) * bid > budgetUsd + 1e-9) s = { ...s, done: p.buys };
      const out = dcaStep({ ...p, stopLine: s.coins > 0 ? line : 0 }, s, { now: ctx.t, bid, mark: ctx.price }, key);
      s = out.state;
      for (const a of out.actions) {
        if (a.kind === "place") ctx.place({ id: a.key, side: "buy", kind: "limit", price: a.price, size: a.size, reduceOnly: false });
        if (a.kind === "cancel") ctx.cancel(a.key);
        if (a.kind === "close" && ctx.position > 0) ctx.market("sell", ctx.position, "STOP_LINE");
        if (a.kind === "end") ctx.end(a.why);
      }
    },
    onFill(fill, ctx) {
      if (!s) return;
      if (fill.side === "sell") {
        s = { ...s, coins: 0, cost: 0, resting: null, ended: "STOP_LINE" };
        return ctx.end("STOP_LINE");
      }
      s = dcaFill(p, s, { key: fill.id, price: fill.price, size: fill.size });
      if (s.coins > 0) {
        const average = s.cost / s.coins;
        line = Math.max(line, Number(wirePrice(average * (1 - stopShare), p.szDecimals)));
      }
      if (ctx.position > 0) ctx.place({ id: "dca:stop", side: "sell", kind: "stop", price: line, size: ctx.position, reduceOnly: true });
    },
  };
}

/* ------------------------------------------------------------------- grid -- */

/** A neutral grid's rule: each side `widthRanges` daily ranges wide, `slots` orders a side, armed only in a range. */
export type NeutralGridRule = Readonly<{ widthRanges: number; slots: number }>;

/**
 * Where a neutral grid stands around `price`: a long side from `lower` up to the price (it buys under it and sells one line
 * up) and a short side from the price up to `upper` (it sells over it and buys back one line down) — so it holds nothing
 * at the price, a little long under it and a little short over it. `rangeShare` — the market's daily range (`regime.ts`).
 */
export function neutralGridRange(price: number, rangeShare: number, rule: NeutralGridRule, szDecimals: number): Readonly<{ lower: number; center: number; upper: number }> | null {
  if (!(price > 0 && rangeShare > 0 && rule.widthRanges > 0 && rule.slots >= 2)) return null;
  const width = Math.min(0.3, rangeShare * rule.widthRanges);
  const lower = Number(wirePrice(price * (1 - width), szDecimals));
  const upper = Number(wirePrice(price * (1 + width), szDecimals));
  const center = Number(wirePrice(price, szDecimals));
  return lower > 0 && lower < center && center < upper ? { lower, center, upper } : null;
}

/** Dollars an order of a grid side is worth so its worst case fits `riskUsd`: never under Hyperliquid's $10 (null then). */
export function gridOrderUsd(input: Readonly<{ side: "long" | "short"; lines: readonly number[]; riskUsd: number; entryRate: number; exitRate: number }>): number | null {
  const one = gridSideRisk({ ...input, sizeUsd: 1 });
  if (one === null || !(one > 0)) return null;
  const usd = input.riskUsd / one;
  return usd >= MIN_ORDER_USD * 1.05 ? usd : null;
}

/**
 * One grid side's worst case, the mandate's way (`gridEntries`, `entriesRisk`): every opening order filled at its line,
 * then the price at the stop line a step past the far end — both fees and the mandate's gap. `sizeUsd` — each order, in
 * dollars at the lowest line.
 */
export function gridSideRisk(input: Readonly<{ side: "long" | "short"; lines: readonly number[]; sizeUsd: number; entryRate: number; exitRate: number }>): number | null {
  const { lines } = input;
  if (lines.length < 2) return null;
  const size = input.sizeUsd / lines[0]!;
  const step = lines[1]! - lines[0]!;
  const stopLine = input.side === "long" ? lines[0]! - step : lines.at(-1)! + (lines.at(-1)! - lines.at(-2)!);
  if (!(stopLine > 0)) return null;
  const entries = gridEntries({ side: input.side, lines, size, cap: size * (lines.length - 1) });
  const risk = entriesRisk({ side: input.side, entries, stopLine, entryRate: input.entryRate, exitRate: input.exitRate, fundingUsd: 0, gapBps: MANDATE.gapBps });
  return risk ? risk.usd : null;
}

/** Whether a grid side may arm: its worst case within `PRO.gridRiskTrades` trades' risk of the budget. */
export const gridFits = (worstUsd: number | null, budgetUsd: number, riskShare: number): boolean => worstUsd !== null && worstUsd <= budgetUsd * riskShare * PRO.gridRiskTrades + 1e-9;

/** The regime a grid arms in: only a range — and never before there is a reading. */
export const gridArms = (regime: Regime | null): boolean => regime === "range";

export type { SimContext };
