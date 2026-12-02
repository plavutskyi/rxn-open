/**
 * DCA: buys a set amount once a period, post-only at the bid — and, if the person asks, a set
 * amount more at each of up to five steps under the first buy, never growing from step to step (no martingale). Long
 * only, 1× only. Its stop line closes everything; its price cap skips a buy above it. It ends when its buys are done —
 * the position stays, with its stop line on the exchange.
 *
 * Where it loses, said before the start: a long fall (each buy lower, the whole position at the stop line) and the
 * funding a long pays (≈ 11 % a year in calm markets, 30 %+ in a bull market) — the start counts the funding of its
 * horizon from the 30-day average. Its worst case (`dcaRisk`) is every buy filled at the price cap and the price then at
 * the stop line, with every fee, a gap past the stop and that funding: what the mandate's loss must hold.
 *
 * Pure: the market and the bot's state in, its actions out — the same in Practice, in the test on history and live.
 * Relative imports only: `node --test` imports this module directly.
 */

import { MIN_ORDER_USD, wirePrice, wireSize } from "../market.ts";
import { entriesRisk, fundingAllowance, type Entry, type LaunchRisk } from "../mandate.ts";
import type { SimBot } from "../backtest.ts";

export const DCA_VERSION = 1;
export const DCA = {
  everyHours: [1, 4, 8, 24, 168] as const,
  buysMax: 200,
  /* A mandate lasts 30 days at most (`MANDATE.maxMs`): a DCA buys within one. Longer — a new signature, stage D. */
  horizonDaysMax: 30,
  dipStepsMax: 5,
  dipMultiplierMax: 1.5,
  dipShareMin: 0.005,
  dipShareMax: 0.2,
  /** A resting buy follows the bid after this long: still post-only, never across the book. */
  repriceMs: 60_000,
} as const;

/** What a DCA starts with until the person says otherwise — the one place the form (`components/bots/form.ts`) and the words → bot check (`sentence.ts`) read it. */
export const DCA_START = { amountUsd: 20, everyHours: 24, buys: 30 } as const;

export type DcaParams = Readonly<{
  coin: string;
  szDecimals: number;
  /** Dollars each scheduled buy is worth, at least $10. */
  amountUsd: number;
  everyHours: number;
  /** Scheduled buys: the horizon is buys × everyHours. */
  buys: number;
  /** Extra buys on the way down: each `dipShare` further under the first buy, each `amountUsd × dipMultiplier`. */
  dipSteps: number;
  dipShare: number;
  dipMultiplier: number;
  /** No buy above this price. */
  priceCap: number;
  /** The price the bot closes everything at. */
  stopLine: number;
}>;

export type DcaProblem = "AMOUNT" | "BELOW_MINIMUM" | "EVERY" | "BUYS" | "HORIZON" | "DIPS" | "CAP" | "STOP_LINE" | "NO_PRICE";

const positive = (v: number) => Number.isFinite(v) && v > 0;

/** Why a DCA cannot run as typed, or null. `price` — the price now. */
export function dcaProblem(p: DcaParams, price: number | null): DcaProblem | null {
  if (!positive(p.amountUsd)) return "AMOUNT";
  if (p.amountUsd < MIN_ORDER_USD - 1e-9) return "BELOW_MINIMUM";
  if (!(DCA.everyHours as readonly number[]).includes(p.everyHours)) return "EVERY";
  if (!Number.isInteger(p.buys) || p.buys < 1 || p.buys > DCA.buysMax) return "BUYS";
  if (p.buys * p.everyHours > DCA.horizonDaysMax * 24) return "HORIZON";
  if (!Number.isInteger(p.dipSteps) || p.dipSteps < 0 || p.dipSteps > DCA.dipStepsMax) return "DIPS";
  if (p.dipSteps > 0 && !(p.dipShare >= DCA.dipShareMin && p.dipShare <= DCA.dipShareMax && p.dipMultiplier >= 1 && p.dipMultiplier <= DCA.dipMultiplierMax)) return "DIPS";
  if (!positive(price ?? Number.NaN)) return "NO_PRICE";
  if (!positive(p.priceCap)) return "CAP";
  if (!positive(p.stopLine) || p.stopLine >= Math.min(price!, p.priceCap)) return "STOP_LINE";
  return null;
}

/** The dip levels under a first buy: their price and dollars — those above the stop line only. */
export function dipLevels(p: DcaParams, first: number): readonly Readonly<{ step: number; price: number; usd: number }>[] {
  const out: { step: number; price: number; usd: number }[] = [];
  for (let step = 1; step <= p.dipSteps; step += 1) {
    const price = first * (1 - p.dipShare * step);
    if (price > p.stopLine) out.push({ step, price, usd: p.amountUsd * p.dipMultiplier });
  }
  return out;
}

/** Hours of the horizon. */
export const dcaHours = (p: DcaParams) => p.buys * p.everyHours;

/** Every dollar the run may put in: the scheduled buys and every dip under the highest first buy (the cap). */
export function dcaBudget(p: DcaParams): number {
  return p.buys * p.amountUsd + dipLevels(p, p.priceCap).reduce((s, d) => s + d.usd, 0);
}

/**
 * The run's worst case: every scheduled buy at the price cap and every dip under it — each as it is placed, raised to the
 * lot and the $10 minimum (`coinsFor`) — then the price at the stop line, with each fee, a gap past the stop counted on
 * all it put in, and the funding of its horizon on it.
 */
export function dcaRisk(p: DcaParams, rates: Readonly<{ entryRate: number; exitRate: number; fundingPerHour: number }>): LaunchRisk | null {
  const entries: Entry[] = Array.from({ length: p.buys }, () => ({ price: p.priceCap, size: coinsFor(p.amountUsd, p.priceCap, p.szDecimals) }));
  for (const d of dipLevels(p, p.priceCap)) entries.push({ price: d.price, size: coinsFor(d.usd, d.price, p.szDecimals) });
  const budget = dcaBudget(p);
  return entriesRisk({
    side: "long",
    entries,
    stopLine: p.stopLine,
    entryRate: rates.entryRate,
    exitRate: rates.exitRate,
    gapBaseUsd: budget,
    fundingUsd: fundingAllowance({ side: "long", ratePerHour: rates.fundingPerHour, hours: dcaHours(p), notional: budget }),
  });
}

/**
 * What a DCA may hold, the ceiling its mandate signs: all it may put in, each buy raised to the lot — a lot more at its own
 * price at most (the cap's, a dip's level), and 2 % at the least — and one $10 order more. Its worst case counts each buy
 * so raised (`dcaRisk`): what that holds at the entries' prices is never above this.
 */
export function dcaHeld(p: DcaParams): number {
  const lot = 10 ** -p.szDecimals;
  const raised = p.buys * (Math.max(p.amountUsd, MIN_ORDER_USD) + lot * p.priceCap) + dipLevels(p, p.priceCap).reduce((sum, d) => sum + Math.max(d.usd, MIN_ORDER_USD) + lot * d.price, 0);
  return Math.ceil(Math.max(dcaBudget(p) * 1.02, raised) + MIN_ORDER_USD);
}

/** A DCA's cap and stop line until the person sets their own: 10 % above the price now and 15 % below it. */
export const DCA_CAP_ABOVE = 0.1;
export const DCA_STOP_BELOW = 0.15;
export function dcaDefaults(price: number, szDecimals: number): Readonly<{ priceCap: number; stopLine: number }> {
  return { priceCap: Number(wirePrice(price * (1 + DCA_CAP_ABOVE), szDecimals)), stopLine: Number(wirePrice(price * (1 - DCA_STOP_BELOW), szDecimals)) };
}

/**
 * The buy resting now; `limit` — the highest price it may follow the bid to: the cap, or a dip's own level and half a step,
 * never above the cap; `usd` — the dollars it has still to put in (its amount less what filled; none in a run written
 * before it was kept — then what rests, at its price).
 */
export type DcaRest = Readonly<{ key: string; why: "SCHEDULE" | "DIP"; step: number; price: number; size: number; at: number; limit: number; usd?: number }>;

export type DcaState = Readonly<{
  startedAt: number;
  /** When the next scheduled buy is due. */
  nextAt: number;
  /** Scheduled buys done — bought or skipped above the cap. */
  done: number;
  bought: number;
  skipped: number;
  dipsDone: readonly number[];
  /** The first buy's price: where the dips are measured from. */
  first: number | null;
  coins: number;
  cost: number;
  resting: DcaRest | null;
  ended: "DONE" | "STOP_LINE" | null;
}>;

export function dcaStart(p: DcaParams, now: number): DcaState {
  return { startedAt: now, nextAt: now, done: 0, bought: 0, skipped: 0, dipsDone: [], first: null, coins: 0, cost: 0, resting: null, ended: null };
}

export type DcaAction =
  | Readonly<{ kind: "place"; key: string; side: "buy"; price: number; size: number; why: "SCHEDULE" | "DIP"; step: number }>
  | Readonly<{ kind: "cancel"; key: string }>
  | Readonly<{ kind: "close"; why: "STOP_LINE" }>
  | Readonly<{ kind: "skip"; why: "CAP" }>
  | Readonly<{ kind: "end"; why: "DONE" | "STOP_LINE" }>;

/** Coins for dollars at a price, raised to the lot so the order is worth at least $10. */
export function coinsFor(usd: number, price: number, szDecimals: number): number {
  const lot = 10 ** szDecimals;
  const lots = Math.ceil((Math.max(usd, MIN_ORDER_USD) / price) * lot - 1e-9);
  return Number(wireSize(lots / lot, szDecimals));
}

/**
 * What the DCA does now: at the stop line — its buy off and everything closed; a scheduled buy due — post-only at the bid
 * (skipped above the cap); a dip reached — its buy at the bid; a resting buy the bid left behind for a minute — moved to
 * the bid. `key` — a fresh key for a new order.
 */
export function dcaStep(p: DcaParams, s: DcaState, q: Readonly<{ now: number; bid: number; mark: number }>, key: () => string): Readonly<{ state: DcaState; actions: readonly DcaAction[] }> {
  if (s.ended) return { state: s, actions: [] };
  const actions: DcaAction[] = [];
  if (q.mark <= p.stopLine || q.bid <= p.stopLine) {
    if (s.resting) actions.push({ kind: "cancel", key: s.resting.key });
    if (s.coins > 0) actions.push({ kind: "close", why: "STOP_LINE" });
    actions.push({ kind: "end", why: "STOP_LINE" });
    return { state: { ...s, resting: null, ended: "STOP_LINE" }, actions };
  }
  const bid = Number(wirePrice(q.bid, p.szDecimals));
  if (s.resting) {
    const stale = q.now - s.resting.at >= DCA.repriceMs && bid > s.resting.price;
    if (!stale) return { state: s, actions };
    /* A buy follows the bid up only to its own limit, set when it was placed: a dip never chases the rebound past its level. */
    if (bid > Math.min(s.resting.limit ?? p.priceCap, p.priceCap)) return { state: s, actions };
    actions.push({ kind: "cancel", key: s.resting.key });
    const usd = s.resting.usd ?? s.resting.size * s.resting.price;
    /* What is left of a part-filled buy is never raised back to the $10 minimum: under it the buy is done — what it bought
       counts, the rest comes off. A buy that moves never grows either: at a higher bid its dollars buy fewer coins, so it
       buys at most its own coins, its own dollars and a lot. */
    if (usd < MIN_ORDER_USD - 1e-6) return { state: restDone(p, s, s.resting), actions };
    const rest: DcaRest = { ...s.resting, key: key(), price: bid, size: Math.min(coinsFor(usd, bid, p.szDecimals), s.resting.size), at: q.now };
    actions.push({ kind: "place", key: rest.key, side: "buy", price: rest.price, size: rest.size, why: rest.why, step: rest.step });
    return { state: { ...s, resting: rest }, actions };
  }
  if (s.done < p.buys && q.now >= s.nextAt) {
    if (bid > p.priceCap) {
      actions.push({ kind: "skip", why: "CAP" });
      return { state: { ...s, done: s.done + 1, skipped: s.skipped + 1, nextAt: s.nextAt + p.everyHours * 3_600_000 }, actions };
    }
    const rest: DcaRest = { key: key(), why: "SCHEDULE", step: 0, price: bid, size: coinsFor(p.amountUsd, bid, p.szDecimals), at: q.now, limit: p.priceCap, usd: p.amountUsd };
    actions.push({ kind: "place", key: rest.key, side: "buy", price: rest.price, size: rest.size, why: "SCHEDULE", step: 0 });
    return { state: { ...s, resting: rest }, actions };
  }
  if (s.first !== null) {
    const level = dipLevels(p, s.first).find((d) => !s.dipsDone.includes(d.step) && bid <= d.price);
    if (level) {
      const rest: DcaRest = { key: key(), why: "DIP", step: level.step, price: bid, size: coinsFor(level.usd, bid, p.szDecimals), at: q.now, limit: Math.min(level.price * (1 + p.dipShare / 2), p.priceCap), usd: level.usd };
      actions.push({ kind: "place", key: rest.key, side: "buy", price: rest.price, size: rest.size, why: "DIP", step: level.step });
      return { state: { ...s, resting: rest }, actions };
    }
  }
  if (s.done >= p.buys) {
    actions.push({ kind: "end", why: "DONE" });
    return { state: { ...s, ended: "DONE" }, actions };
  }
  return { state: s, actions };
}

/** A buy over: a scheduled one counts as bought and sets the next one's time, a dip's step is done. */
function restDone(p: DcaParams, s: DcaState, r: DcaRest): DcaState {
  if (r.why === "SCHEDULE") return { ...s, resting: null, done: s.done + 1, bought: s.bought + 1, nextAt: s.nextAt + p.everyHours * 3_600_000 };
  return { ...s, resting: null, dipsDone: [...s.dipsDone, r.step] };
}

/** A fill of the DCA's resting buy: counted, and the next buy's time set. A part fill counts and waits for the rest. */
export function dcaFill(p: DcaParams, s: DcaState, fill: Readonly<{ key: string; price: number; size: number }>): DcaState {
  const r = s.resting;
  if (!r || r.key !== fill.key || !(fill.size > 0)) return s;
  const coins = s.coins + fill.size;
  const cost = s.cost + fill.price * fill.size;
  const left = Number(wireSize(Math.max(0, r.size - fill.size), p.szDecimals));
  const first = s.first ?? fill.price;
  if (left > 0 && left * r.price >= MIN_ORDER_USD / 2) return { ...s, coins, cost, first, resting: { ...r, size: left, ...(r.usd !== undefined ? { usd: r.usd - fill.price * fill.size } : {}) } };
  return restDone(p, { ...s, coins, cost, first }, r);
}

/** The DCA on history: the same steps at each candle's open, its stop line resting on the exchange as a reduce-only stop. */
export function dcaSimBot(p: DcaParams): SimBot & { state(): DcaState } {
  let s: DcaState | null = null;
  let n = 0;
  const key = () => `dca:${(n += 1)}`;
  const run = (ctx: Parameters<SimBot["onBar"]>[0], step: (st: DcaState) => ReturnType<typeof dcaStep>) => {
    const out = step(s!);
    s = out.state;
    for (const a of out.actions) {
      if (a.kind === "place") ctx.place({ id: a.key, side: "buy", kind: "limit", price: a.price, size: a.size, reduceOnly: false });
      if (a.kind === "cancel") ctx.cancel(a.key);
      if (a.kind === "close" && ctx.position > 0) ctx.market("sell", ctx.position, "STOP_LINE");
      if (a.kind === "end") ctx.end(a.why);
    }
  };
  return {
    state: () => s!,
    onBar(ctx) {
      s ??= dcaStart(p, ctx.t);
      /* A post-only buy rests just under the price: the bid of a candle's open, a tick below it. */
      const bid = ctx.price * (1 - 0.0001);
      run(ctx, (st) => dcaStep(p, st, { now: ctx.t, bid, mark: ctx.price }, key));
    },
    onFill(fill, ctx) {
      if (!s) return;
      if (fill.side === "sell") {
        /* Its stop line filled: everything is closed and the run is over. */
        s = { ...s, coins: 0, cost: 0, resting: null, ended: "STOP_LINE" };
        return ctx.end("STOP_LINE");
      }
      s = dcaFill(p, s, { key: fill.id, price: fill.price, size: fill.size });
      /* The stop line on the exchange covers all it holds: one reduce-only stop, made again to the new size. */
      if (ctx.position > 0) ctx.place({ id: "dca:stop", side: "sell", kind: "stop", price: p.stopLine, size: ctx.position, reduceOnly: true });
    },
  };
}
