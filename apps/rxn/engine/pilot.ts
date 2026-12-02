/**
 * The autopilot on the person's computer: the executor that runs a person's bots on real
 * money — what of it is arithmetic and rules, the same wherever it runs. Its signer, which checks every action before the
 * key signs it, is `pilot-sign.ts`; the page that drives it is `lib/pilot/`.
 *
 * - **Its orders carry the run.** Every order's cloid is «rxnp» · the run's id (8 bytes, from its mandate) · a sequence
 *   (3 bytes) · the leg — so Hyperliquid's own data says which run placed it, after a reload, on another device, for
 *   «Stop all» (`pilotOperation`). No other of RXN's tags starts so (`lib/algo-tags.ts`).
 * - **Where a bot may run**: a grid in a tab or the desktop app — it is safe with the page closed; DCA and
 *   Trend only in the desktop app — a DCA needs its schedule kept, a trend its candles read, and a tab dies with the
 *   phone or the laptop's lid (`hostProblem`).
 * - **Five steps to start**: the bot, its parameters, a test on history of these very parameters, the mandate in words,
 *   the signature — each opens only when the one before is done; other parameters, a new test (`launchStep`).
 * - **One executor a run.** Inside one browser or app — a lock (`lib/pilot/lease.ts`); across devices — the key: a
 *   mandate names the key that signs for it (`venueProblem`), and a key lives in one place. Hyperliquid's data is the
 *   last word: an order of the run the executor did not write down means another executor drives it, and it stops
 *   (`fenceProblem`).
 * - **What the mandate counts**: the run's fills by their cloid — PnL less every fee — and its funding, the deepest fall
 *   of that from its high, plus what stands at risk now to its stops (`pilotUsage`).
 * - **«Stop all»**: from Hyperliquid's list of open orders — never the device's memory — it cancels
 *   every order of a bot that could open or add (an entry, a grid's line) and keeps every reduce-only trigger: the stops
 *   and take-profits of the bots' positions stay until those positions are closed (`stopAllPlan`). Its second step closes
 *   the bots' positions, reduce-only, at most 8 % from the mark (`closeOrders`). A bot's stop on a market that holds
 *   nothing is then taken off: it would sell a position the person opens there by hand (`leftStops`, `runStops`).
 * - **A stop is a stop** only when Hyperliquid names it so: a take-profit never counts as one (`isStop`).
 * - **A stop at the fill** (I-7): an order that opens goes with its stop in the same action (`normalTpsl`), so the stop
 *   rests on Hyperliquid the moment the entry fills — with the page closed too; a DCA's stop is its stop line
 *   (`entryWithStop`). The signer refuses an opening order without one.
 *
 * Pure: no clock, no network, no key. Relative imports only: `node --test` imports this module directly.
 */

import { oracleRefused } from "./book-close.ts";
import { marketHostRefusal } from "./allow.ts";
import { dcaBudget, type DcaParams, type DcaState } from "./bots/dca.ts";
import type { TrendState } from "./bots/trend.ts";
import { MIN_ORDER_USD, wirePrice, wireSize } from "./market.ts";
import { MANDATE, orderRiskUsd, runUsage, type BotId, type MandateV2, type PnlRow, type RunUsage } from "./mandate.ts";
import { triggerLimit } from "./ticket.ts";

// ---------- The run in every cloid ----------

/** «rxnp» in hex: the autopilot's tag. */
export const PILOT_TAG = "72786e70";

const RUN = /^0x[0-9a-f]{16}$/;
const CLOID = /^0x[0-9a-f]{32}$/;
/** The largest sequence a run's operations take: three bytes. */
export const PILOT_SEQ_MAX = 0xff_ffff;

/** The operation id of a run's n-th action: «rxnp» · run · sequence · leg 00. */
export function pilotOperation(runId: string, seq: number): `0x${string}` {
  if (!RUN.test(runId)) throw new Error("A run's id is 0x and 16 hex digits.");
  if (!Number.isInteger(seq) || seq < 1 || seq > PILOT_SEQ_MAX) throw new Error("A run's sequence is 1 to 16 777 215.");
  return `0x${PILOT_TAG}${runId.slice(2)}${seq.toString(16).padStart(6, "0")}00`;
}

/** Whether a cloid is the autopilot's — and, given a run, that run's. */
export function isPilotCloid(cloid: unknown, runId?: string): boolean {
  if (typeof cloid !== "string") return false;
  const c = cloid.toLowerCase();
  if (!CLOID.test(c) || !c.startsWith(`0x${PILOT_TAG}`)) return false;
  return runId === undefined || c.slice(10, 26) === runId.toLowerCase().slice(2);
}

/** The run a cloid of the autopilot names, or null. */
export function runOfCloid(cloid: unknown): string | null {
  return isPilotCloid(cloid) ? `0x${(cloid as string).toLowerCase().slice(10, 26)}` : null;
}

/** Whether a cloid carries one of the tags given (hex, without 0x). */
export function taggedWith(cloid: unknown, tags: readonly string[]): boolean {
  if (typeof cloid !== "string") return false;
  const c = cloid.toLowerCase();
  return CLOID.test(c) && tags.some((tag) => tag.length > 0 && c.startsWith(`0x${tag.toLowerCase()}`));
}

// ---------- Where a bot may run ----------

export type PilotHost = "desktop" | "tab";

/**
 * Where each bot may run: a grid is safe with the page closed; DCA and Trend need a live executor, and so do
 * Earnings Guard (it acts before a report, at its hour) and two legs (the second leg follows the first at once, an
 * unwind too) — the desktop app. A HIP-3 market wants one in any case (`marketHostRefusal`).
 */
export const PILOT_HOSTS: Readonly<Record<BotId, readonly PilotHost[]>> = {
  grid: ["tab", "desktop"],
  dca: ["tab", "desktop"],
  trend: ["tab", "desktop"],
  earnings: ["desktop"],
  legs: ["desktop"],
  /* A copy follows the leader at once, a close too: never from a tab. */
  copy: ["desktop"],
  /* A plan held enters on its condition and closes at its stop when the book's stop did not: it needs a live
     executor, and none runs it yet — so nowhere. The signer opens nothing for it until one does (`pilot-sign.ts`). */
  plan: [],
};

/**
 * Where each bot may run on paper — in shadow: a DCA and a Trend in a browser tab too. Nothing is signed there and
 * nothing reaches Hyperliquid, so a tab that sleeps or closes loses no money: its paper book catches up on minute candles
 * when the page is back, or the time is a gap (`lib/pilot/shadow.ts`, `shadowAway`). Real money stays where it was: the
 * desktop app (`PILOT_HOSTS`). A bot that needs a live executor for its own work — Earnings Guard, two legs — and a HIP-3
 * market stay off a tab on paper too.
 */
export const PAPER_HOSTS: Readonly<Record<BotId, readonly PilotHost[]>> = {
  grid: ["tab", "desktop"],
  dca: ["tab", "desktop"],
  trend: ["tab", "desktop"],
  earnings: ["desktop"],
  legs: ["desktop"],
  /* A copy has no shadow of its own: it is a leader's fills, not a bot's steps on prices. */
  copy: ["desktop"],
  /* A plan held on paper: Demo's own tab. */
  plan: ["tab", "desktop"],
};

/** What a run trades with: real money (`live`, the default) or paper (`paper` — shadow). */
export type PilotMode = "live" | "paper";

/**
 * Why a bot may not run here: the bot's own hosts — live, or on paper — and a HIP-3 market never from a tab. `markets` is
 * always said — the run's, or the market the page stands on before a bot is chosen: a check without them would let a
 * HIP-3 market through. The signer asks it again for every order that opens (`pilot-sign.ts`), whatever the page said;
 * live is the default, so a caller that does not say is held to real money's hosts.
 */
export function hostProblem(bot: BotId, host: PilotHost, markets: readonly string[], mode: PilotMode = "live"): "HOST" | null {
  if (!(mode === "paper" ? PAPER_HOSTS : PILOT_HOSTS)[bot].includes(host)) return "HOST";
  return markets.some((coin) => marketHostRefusal(coin, host)) ? "HOST" : null;
}

// ---------- Five steps to start ----------

export const LAUNCH_STEPS = ["bot", "params", "test", "mandate", "sign"] as const;
export type LaunchStep = (typeof LAUNCH_STEPS)[number];

export type LaunchProgress = Readonly<{
  bot: BotId | null;
  /** The parameters' sha256 when they are whole and the bot takes them; null otherwise. */
  paramsHash: string | null;
  /** The parameters' sha256 the test on history ran on; null — not run. */
  testedHash: string | null;
  /** The engine's word on the mandate and the run's worst case (`launchProblem`): null — it fits. */
  mandateProblem: string | null;
  /** The person read the mandate in words and said yes to it. */
  mandateRead: boolean;
  signed: boolean;
}>;

/** The step the launch stands at: the first one not yet done. Other parameters after a test — the test again. */
export function launchStep(p: LaunchProgress): LaunchStep {
  if (!p.bot) return "bot";
  if (!p.paramsHash) return "params";
  if (p.testedHash !== p.paramsHash) return "test";
  if (p.mandateProblem !== null || !p.mandateRead) return "mandate";
  return "sign";
}

/** Whether a step may be opened now: it and every step before it. */
export function launchStepOpen(step: LaunchStep, p: LaunchProgress): boolean {
  return LAUNCH_STEPS.indexOf(step) <= LAUNCH_STEPS.indexOf(launchStep(p));
}

/** Whether the run may start: every step done and the mandate signed. */
export const launchReady = (p: LaunchProgress): boolean => launchStep(p) === "sign" && p.signed;

// ---------- What the mandate counts ----------

/** A fill of the run as Hyperliquid wrote it: its PnL, Hyperliquid's fee and RXN's — and, as the executor keeps it, what it did to the position (its side and size). */
export type RunFill = Readonly<{ time: number; closedPnl: number; fee: number; builderFee: number; key: string; side?: "buy" | "sell"; size?: number }>;
/** A funding payment of the run's market while the run held it: below zero — paid. */
export type RunFunding = Readonly<{ time: number; usdc: number; key: string }>;

/** The realised changes of the run's dollars: each fill's PnL less both fees, and each funding payment. */
export function runRows(fills: readonly RunFill[], funding: readonly RunFunding[]): readonly PnlRow[] {
  return [
    ...fills.map((f) => ({ time: f.time, pnl: f.closedPnl - f.fee - f.builderFee, key: `fill:${f.key}` })),
    ...funding.map((f) => ({ time: f.time, pnl: f.usdc, key: `funding:${f.key}` })),
  ];
}

/** The cost of reaching a stop from a price for a size: the way there, the exit's fee and the slippage of both orders — the mandate's own count (`orderRiskUsd`). */
export function toStopUsd(price: number, stop: number, size: number, exitRate: number): number {
  return orderRiskUsd(price, stop, size, exitRate);
}

export type OpenView = Readonly<{
  /** What the run holds: coins, signed (above zero — long). */
  coins: number;
  mark: number | null;
  /** The stop that bounds what it holds; null — none known: all of it counts. */
  stop: number | null;
  /** Its resting orders that open, each to the stop that bounds it. */
  resting: readonly Readonly<{ price: number; size: number; stop: number | null }>[];
  exitRate: number;
}>;

/** What stands at risk now and what is held: the position to its stop, each resting entry to its own. */
export function openRisk(v: OpenView): Readonly<{ riskUsd: number; notionalUsd: number }> {
  const coins = Math.abs(v.coins);
  const mark = v.mark !== null && v.mark > 0 ? v.mark : null;
  let riskUsd = 0;
  let notionalUsd = 0;
  if (coins > 0) {
    /* No mark, or no stop: the whole of it counts — an unknown is never a zero (I-17). */
    const price = mark ?? 0;
    notionalUsd += coins * price;
    riskUsd += v.stop !== null && mark !== null ? toStopUsd(mark, v.stop, coins, v.exitRate) : coins * price;
  }
  for (const r of v.resting) {
    if (!(r.price > 0 && r.size > 0)) continue;
    notionalUsd += r.price * r.size;
    riskUsd += r.stop !== null ? toStopUsd(r.price, r.stop, r.size, v.exitRate) : r.price * r.size;
  }
  return { riskUsd, notionalUsd };
}

/** The run's usage as its mandate counts it, from Hyperliquid's fills and funding and what is open now. */
export function pilotUsage(m: MandateV2, input: Readonly<{ fills: readonly RunFill[]; funding: readonly RunFunding[]; open: OpenView; opens: readonly number[]; now: number }>): RunUsage {
  return runUsage(m, runRows(input.fills, input.funding), openRisk(input.open), input.opens, input.now);
}

/**
 * What the book holds within `share` of its middle, on its thinner side, in dollars — the depth the bots' market list asks
 * for (`allow.ts`, `MarketFacts.depthUsd`). Null with an empty side: a book not read is never a deep one. A book cut to its
 * top levels reads thinner than it is: the check errs towards «no».
 */
export function bookDepthUsd(bids: readonly Readonly<{ price: number; size: number }>[], asks: readonly Readonly<{ price: number; size: number }>[], share = 0.01): number | null {
  const bid = bids[0]?.price ?? 0;
  const ask = asks[0]?.price ?? 0;
  if (!(bid > 0 && ask > 0)) return null;
  const mid = (bid + ask) / 2;
  const sum = (levels: readonly Readonly<{ price: number; size: number }>[], inside: (price: number) => boolean) => levels.reduce((s, l) => s + (inside(l.price) ? l.price * l.size : 0), 0);
  return Math.min(sum(bids, (p) => p >= mid * (1 - share)), sum(asks, (p) => p <= mid * (1 + share)));
}

/**
 * The days Hyperliquid's request budget of the address lasts a run at its pace, at most: every opening order the mandate
 * allows an hour, each with its stop and a cancel — three requests — and the reserve kept for the Guard and Panic left
 * aside (`lib/trading/algo/budget.ts`). The launch refuses fewer than 7 days (`mandate.ts`, `MANDATE.minActionDays`).
 */
export function actionDays(requestsLeft: number, ordersPerHour: number, reserve = 200): number {
  const perDay = Math.max(1, ordersPerHour) * 24 * 3;
  return Math.max(0, requestsLeft - reserve) / perDay;
}

// ---------- RXN's rates, a run's money, its loss limit used ----------

/** A bot's fees as fractions: Hyperliquid's for the account and RXN's — the algorithm's post-only rate on an entry that rests, the taker's on one that takes and on every exit. Tenths of a bp come from the callers' one source (`ALGO_PASSIVE_TENTHS`, `ORDER_TENTHS`). */
export function botRates(input: Readonly<{ venueMaker: number; venueTaker: number; makerTenths: number; takerTenths: number }>): Readonly<{ maker: number; taker: number; rxnMaker: number; rxnTaker: number }> {
  const rxnMaker = input.makerTenths / 100_000;
  const rxnTaker = input.takerTenths / 100_000;
  return { maker: input.venueMaker + rxnMaker, taker: input.venueTaker + rxnTaker, rxnMaker, rxnTaker };
}

/* What a DCA may hold (`dcaHeld`), its cap and stop line until the person sets their own (`dcaDefaults`) and what a trend may
   hold (`trendNotional`) live with the bots themselves — the words → bot check (`sentence.ts`) reads them without
   anything of this module's ticket. Said here again so the autopilot's callers keep one place to ask. */
export { DCA_CAP_ABOVE, DCA_STOP_BELOW, dcaDefaults, dcaHeld } from "./bots/dca.ts";
export { trendNotional } from "./bots/trend.ts";

/** The most coins a DCA may hold: all it may put in, bought no lower than its stop line — the size of its one stop at the stop line. */
export function dcaReserveCoins(p: DcaParams): number {
  return p.stopLine > 0 ? dcaBudget(p) / p.stopLine : 0;
}


/** What a run holds by its own count: a DCA's coins at their average cost, a trend's position at its entry — signed — and the stop that bounds it. */
export function heldByRun(input: Readonly<{ dca: DcaState | null; stopLine: number | null; trend: TrendState | null }>): Readonly<{ coins: number; entry: number | null; stop: number | null }> {
  if (input.dca) return { coins: input.dca.coins, entry: input.dca.coins > 0 ? input.dca.cost / input.dca.coins : null, stop: input.stopLine };
  const pos = input.trend?.position;
  if (pos) return { coins: pos.size * (pos.side === "long" ? 1 : -1), entry: pos.entry, stop: pos.stop };
  return { coins: 0, entry: null, stop: null };
}

/** A run's money from Hyperliquid's fills and funding: every fee, and the realised result after fees and funding. */
export function runMoney(fills: readonly RunFill[], funding: readonly RunFunding[]): Readonly<{ fees: number; funding: number; realised: number }> {
  const fees = fills.reduce((sum, f) => sum + f.fee + f.builderFee, 0);
  const paid = funding.reduce((sum, f) => sum + f.usdc, 0);
  return { fees, funding: paid, realised: fills.reduce((sum, f) => sum + f.closedPnl, 0) - fees + paid };
}

/** A run's result now: what it realised, and what it holds at the mark against its entry. */
export function runResult(input: Readonly<{ realised: number; coins: number; entry: number | null; mark: number | null }>): Readonly<{ unrealised: number; net: number }> {
  const unrealised = input.mark !== null && input.entry !== null && input.coins !== 0 ? (input.mark - input.entry) * input.coins : 0;
  return { unrealised, net: input.realised + unrealised };
}

/**
 * The loss limit used: what was lost (the deepest fall) and what stands at risk now to the stops, of the limit — and each
 * apart (`lost`, `risk`), for the page to say which is which: a position just opened has lost nothing, yet its way to its
 * stop is already counted.
 */
export function lossUsed(usage: Pick<RunUsage, "lostUsd" | "openRiskUsd">, maxLossUsd: number): Readonly<{ usd: number; share: number; lost: number; risk: number }> {
  const lost = Math.max(0, usage.lostUsd);
  const risk = Math.max(0, usage.openRiskUsd);
  const usd = lost + risk;
  return { usd, share: maxLossUsd > 0 ? Math.min(1, usd / maxLossUsd) : 1, lost, risk };
}

/**
 * What an ended run still holds, for its card and the risk it says: nothing once it is settled; else Hyperliquid's own word
 * on its market where the page read it (`venue`) — never more than the run's own count (what the person added by hand is
 * not the run's), nothing when it stands the other way; the run's own count where the page did not read (`undefined`).
 * A run stopped whose close Hyperliquid refused still holds its position: its way to the stop is still at risk.
 */
export function heldAfterEnd(input: Readonly<{ settled: boolean; own: number; venue: number | undefined }>): number {
  if (input.settled) return 0;
  if (input.venue === undefined) return input.own;
  if (input.venue === 0 || input.own === 0 || Math.sign(input.venue) !== Math.sign(input.own)) return 0;
  return Math.sign(input.own) * Math.min(Math.abs(input.own), Math.abs(input.venue));
}

/** A fill of a run's market by what it did to the position: its side and its size. */
export type MarketFill = Readonly<{ time: number; side: "buy" | "sell"; size: number }>;

/**
 * Where an ended run's fills stop. A run begins on a market that holds nothing, so its fills in order say what the market
 * holds; the run's own are those from its start until the market first holds nothing after it ended — the close of «Stop
 * all and close», its stop firing later, the person closing what it left. What is traded there after that is the person's,
 * or another run's. `count` — how many of the fills (oldest first) are the run's; `at` — the moment it went flat (its end,
 * when it already was). Null — by these fills it still holds something: all of them are its own so far.
 */
export function runFillsEnd(fills: readonly MarketFill[], endedAt: number, lot: number): Readonly<{ count: number; at: number }> | null {
  let held = 0;
  let at = endedAt;
  for (let i = 0; i < fills.length; i += 1) {
    const f = fills[i]!;
    if (f.time > endedAt && Math.abs(held) < lot / 2) return { count: i, at };
    held += f.side === "buy" ? f.size : -f.size;
    at = Math.max(endedAt, f.time);
  }
  return Math.abs(held) < lot / 2 ? { count: fills.length, at } : null;
}

// ---------- A stop on every fill ----------

/** The Guard's own tag («rxnguard»): its stop sits by the liquidation, not the bot's — it never counts as the bot's stop. */
export const GUARD_TAG = "72786e6775617264";

/** Whether an order on Hyperliquid's list is a stop: a reduce-only trigger Hyperliquid names a stop — never a take-profit, never one it did not name. */
export const isStop = (o: OpenOrderLite): boolean => o.reduceOnly && o.trigger && o.tpsl === "sl";

/**
 * How much of a position its stops cover: the reduce-only stops on the other side, on the losing side of the bound —
 * not a take-profit, not the Guard's. The shortfall is what a fill left without a stop: the executor stops it at once,
 * apart.
 */
export function stopCoverage(input: Readonly<{ coins: number; orders: readonly OpenOrderLite[]; bound: number | null }>): Readonly<{ covered: number; shortfall: number }> {
  const held = Math.abs(input.coins);
  if (!(held > 0)) return { covered: 0, shortfall: 0 };
  const long = input.coins > 0;
  let covered = 0;
  for (const o of input.orders) {
    if (!isStop(o) || taggedWith(o.cloid, [GUARD_TAG])) continue;
    if (long ? o.side !== "sell" : o.side !== "buy") continue;
    const px = o.triggerPx ?? null;
    if (input.bound !== null && px !== null && (long ? px < input.bound * (1 - 1e-9) : px > input.bound * (1 + 1e-9))) continue;
    covered += o.size;
  }
  return { covered, shortfall: Math.max(0, held - covered) };
}

const samePrice = (a: number, b: number) => Math.abs(a - b) <= Math.max(Math.abs(a), Math.abs(b)) * 1e-9;

/**
 * A run's stops on Hyperliquid's list: the reduce-only stops on its market that carry its cloid — or, should Hyperliquid
 * not keep the cloid of a stop leg sent with an entry, carry none and stand at a price the run set (`prices`: a DCA's
 * stop line, a trend's stop). What the run may move or cancel by Hyperliquid's id, and what is left of it once it ends
 * flat. A stop of the person's carries no cloid of the run and stands at a price of their own.
 */
export function runStops(orders: readonly OpenOrderLite[], input: Readonly<{ runId: string; coin: string; prices: readonly number[] }>): readonly OpenOrderLite[] {
  return orders.filter((o) => o.coin === input.coin && isStop(o) && (isPilotCloid(o.cloid, input.runId) || (o.cloid === null && typeof o.triggerPx === "number" && input.prices.some((p) => p > 0 && samePrice(p, o.triggerPx as number)))));
}

/**
 * The bots' stops left with nothing to stop, by their tag: a reduce-only trigger of the autopilot on a market where the
 * account holds nothing, of a run not live here, with nothing of that run resting that could open (a fill on its way
 * would need it). A DCA's stop line placed before its first buy, a stop leg after a close — left, it would sell a
 * position the person opens there by hand, and a new run there would read the market as the person's. The signer lets a
 * stop go only while nothing is held (`pilot-sign.ts`, `stopsKept`).
 */
export function leftStops(orders: readonly OpenOrderLite[], held: ReadonlyMap<string, number>, live: ReadonlySet<string>): readonly OpenOrderLite[] {
  const opening = new Set(orders.filter((o) => isPilotCloid(o.cloid) && !(o.reduceOnly && o.trigger)).map((o) => runOfCloid(o.cloid)));
  return orders.filter((o) => {
    const run = runOfCloid(o.cloid);
    return run !== null && o.reduceOnly && o.trigger && !(Math.abs(held.get(o.coin) ?? 0) > 0) && !live.has(run) && !opening.has(run);
  });
}

// ---------- One executor ----------

export type OpenOrderLite = Readonly<{
  coin: string;
  oid: number;
  cloid: string | null;
  side: "buy" | "sell";
  /** What still rests, and — when Hyperliquid said — what of it already filled. */
  size: number;
  filled?: number;
  reduceOnly: boolean;
  trigger: boolean;
  /** A trigger's price; null — not a trigger, or not said. */
  triggerPx?: number | null;
  /** What Hyperliquid names a trigger: a stop (`sl`) or a take-profit (`tp`); null — neither, or not said (never counted a stop). */
  tpsl?: "sl" | "tp" | null;
}>;

/** What a trigger is by Hyperliquid's own name of it (`orderType`, as `engine/info.ts` reads it). */
export function tpslOf(type: string): "sl" | "tp" | null {
  if (type === "stopMarket" || type === "stopLimit") return "sl";
  if (type === "takeProfitMarket" || type === "takeProfitLimit") return "tp";
  return null;
}

/**
 * The run's orders on Hyperliquid this executor did not write down: another executor drives the run (an old copy of the
 * key, a second device) — the run stops rather than trade beside it. Empty — the run is this executor's alone.
 */
export function fenceProblem(runId: string, orders: readonly OpenOrderLite[], written: ReadonlySet<string>): readonly string[] {
  return orders.filter((o) => isPilotCloid(o.cloid, runId) && !written.has(o.cloid!.toLowerCase())).map((o) => o.cloid!.toLowerCase());
}

// ---------- «Stop all» ----------

export type StopAllPlan = Readonly<{
  /** Orders of the bots that could open or add: entries, a grid's lines — cancelled by their cloid. */
  cancel: readonly OpenOrderLite[];
  /** The bots' reduce-only stops and take-profits: they stay while their positions do. */
  keep: readonly OpenOrderLite[];
  /**
   * A copy's close waiting on the book: a reduce-only limit the caller names as such (`onBook`) — the way out
   * of a copy whose close Hyperliquid refused at the market for its oracle. It stays: it can only make the position
   * smaller, and taken off it would leave the copy's coins with no close at all. Never counted among the stops kept. Any
   * such limit stays, one the copy keeps no line for too: the copy's own close then counts what rests of it and sends at
   * the market only the rest — and with the orders not read, nothing at the market beside it (`UNREAD`).
   */
  book: readonly OpenOrderLite[];
}>;

/**
 * «Stop all» from Hyperliquid's own list of open orders: every order carrying a bot's tag is cancelled, but a reduce-only
 * trigger — a stop or a take-profit of a bot's position — which stays, and a reduce-only limit the caller names a close
 * of a copy's on the book (`onBook`, by its cloid), which stays too. The person's orders, the Guard and the exits of the
 * ticket carry no bot's tag and are never touched.
 */
export function stopAllPlan(orders: readonly OpenOrderLite[], tags: readonly string[], onBook: (cloid: string | null) => boolean = () => false): StopAllPlan {
  const cancel: OpenOrderLite[] = [];
  const keep: OpenOrderLite[] = [];
  const book: OpenOrderLite[] = [];
  for (const o of orders) {
    if (!taggedWith(o.cloid, tags)) continue;
    if (o.reduceOnly && o.trigger) keep.push(o);
    else if (o.reduceOnly && onBook(o.cloid)) book.push(o);
    else cancel.push(o);
  }
  return { cancel, keep, book };
}

/**
 * The bots' stops «Stop all» left on Hyperliquid, for its own words: the bots' reduce-only triggers in the list read last
 * — after its close and its sweep — less those the sweep took off. A stop Hyperliquid itself took off with the position it
 * guarded is not «kept». That list not read: what the earlier one showed (`before`), less what went.
 */
export function stopAllKept(before: number, after: readonly OpenOrderLite[] | null, off: number, tags: readonly string[]): number {
  return Math.max(0, (after ? stopAllPlan(after, tags).keep.length : before) - off);
}

/** How far from the mark a close of «Stop all» may fill: 8 %. */
export const CLOSE_BAND = 0.08;

export type CloseOrder = Readonly<{ coin: string; isBuy: boolean; price: string; size: string }>;

/**
 * The second step of «Stop all» — and close the bots' positions: a reduce-only order at the market for each position on a
 * bot's market, its limit 8 % from the mark. Never a position on a market no bot runs: the person's own stay.
 */
export function closeOrders(positions: readonly Readonly<{ coin: string; size: number; mark: number | null; szDecimals: number }>[], botMarkets: ReadonlySet<string>): readonly CloseOrder[] {
  const out: CloseOrder[] = [];
  for (const p of positions) {
    if (!botMarkets.has(p.coin) || !(Math.abs(p.size) > 0) || !(p.mark !== null && p.mark > 0)) continue;
    const isBuy = p.size < 0;
    const size = wireSize(Math.abs(p.size), p.szDecimals);
    if (!(Number(size) > 0)) continue;
    out.push({ coin: p.coin, isBuy, price: wirePrice(p.mark * (isBuy ? 1 + CLOSE_BAND : 1 - CLOSE_BAND), p.szDecimals), size });
  }
  return out;
}

/** The positions «Stop all and close» is asked to close: every one on a bot's market — whether or not an order could be drawn up for it (a mark not read draws none, and the page says so). */
export function closeAsked(positions: readonly Readonly<{ coin: string; size: number }>[], botMarkets: ReadonlySet<string>): readonly string[] {
  return positions.filter((p) => botMarkets.has(p.coin) && Math.abs(p.size) > 0).map((p) => p.coin);
}

/**
 * Why a position asked to be closed is still open: Hyperliquid refused the order as too far from its oracle (`ORACLE` — a
 * book that stands away from the oracle, as testnet's did on 10.11.2026); the order found no match in the book, or a part
 * only (`BOOK`); the market or the account was not read, so no order went (`UNREAD`); anything else Hyperliquid said, or
 * no answer (`VENUE`); refused at the market for its oracle and now waiting on the book as a reduce-only limit (`ON_BOOK`, `book-close.ts`) — or refused for its oracle with no limit left on the book: the book's best price further
 * than the band from the mark (`BAND`), the book or the mark not read (`BOOK_UNREAD`), the limit left there before not
 * taken off (`BOOK_STUCK`).
 */
export type CloseRefusal = "ORACLE" | "BOOK" | "UNREAD" | "VENUE" | "ON_BOOK" | "BAND" | "BOOK_UNREAD" | "BOOK_STUCK";
export type Unclosed = Readonly<{ coin: string; why: CloseRefusal }>;

/**
 * What became of a close, by Hyperliquid's own answer to its order (`engine/intent.ts`, `readAnswer`): null — all of it
 * filled; else why not. An action Hyperliquid took (`status: ok`) may still carry an order's own error — that is no close.
 */
export function closeOutcome(input: Readonly<{ asked: number; lot: number; said: Readonly<{ legs: readonly Readonly<{ kind: string; size?: number; detail?: string }>[]; detail: string | null }> | null }>): CloseRefusal | null {
  const leg = input.said?.legs[0];
  if (leg?.kind === "filled") return (leg.size ?? 0) > input.asked - input.lot / 2 ? null : "BOOK";
  if (leg?.kind === "resting" || leg?.kind === "waiting") return "BOOK";
  const words = (leg?.detail ?? input.said?.detail ?? "").toLowerCase();
  if (oracleRefused(words)) return "ORACLE";
  if (words.includes("could not immediately match") || words.includes("liquidity")) return "BOOK";
  return "VENUE";
}

// ---------- A stop at the fill ----------

export type PilotOrderKind = Readonly<{ limit: Readonly<{ tif: "Alo" | "Ioc" | "Gtc" }> }> | Readonly<{ trigger: Readonly<{ isMarket: true; triggerPx: string; tpsl: "sl" | "tp" }> }>;
export type PilotOrder = Readonly<{ isBuy: boolean; price: string; size: string; reduceOnly: boolean; kind: PilotOrderKind }>;
export type PilotPlace = Readonly<{ orders: readonly PilotOrder[]; grouping: "na" | "normalTpsl" }>;

/**
 * An order that opens, with its stop in the same action (`normalTpsl`): the stop is a reduce-only trigger at the market
 * of the whole size, on the other side — Hyperliquid holds it with the entry and it stands the moment the entry fills.
 * Null when the stop is not on the losing side of the entry, or the order is under Hyperliquid's $10.
 */
export function entryWithStop(input: Readonly<{ isBuy: boolean; price: number; size: number; tif: "Alo" | "Ioc"; stop: number; szDecimals: number }>): PilotPlace | null {
  if (!(input.price > 0 && input.size > 0 && input.stop > 0)) return null;
  if (input.isBuy ? input.stop >= input.price : input.stop <= input.price) return null;
  const price = wirePrice(input.price, input.szDecimals);
  const size = wireSize(input.size, input.szDecimals);
  if (!(Number(size) > 0) || Number(size) * Number(price) < MIN_ORDER_USD - 1e-9) return null;
  const stopPx = wirePrice(input.stop, input.szDecimals);
  return {
    grouping: "normalTpsl",
    orders: [
      { isBuy: input.isBuy, price, size, reduceOnly: false, kind: { limit: { tif: input.tif } } },
      { isBuy: !input.isBuy, price: triggerLimit(Number(stopPx), !input.isBuy, input.szDecimals), size, reduceOnly: true, kind: { trigger: { isMarket: true, triggerPx: stopPx, tpsl: "sl" } } },
    ],
  };
}

/** A stop moved (a trend's trail): the same reduce-only trigger at the new price, for what is held. */
export function movedStop(input: Readonly<{ long: boolean; stop: number; size: number; szDecimals: number }>): PilotOrder {
  const stopPx = wirePrice(input.stop, input.szDecimals);
  return { isBuy: !input.long, price: triggerLimit(Number(stopPx), !input.long, input.szDecimals), size: wireSize(input.size, input.szDecimals), reduceOnly: true, kind: { trigger: { isMarket: true, triggerPx: stopPx, tpsl: "sl" } } };
}

/** The limit of an order at the market a bot sends (a trend's entry, a close): the price moved against it by 0.5 %. */
export const BOT_TAKER_BAND = 0.005;
export function takerLimit(price: number, isBuy: boolean, szDecimals: number, band = BOT_TAKER_BAND): string {
  return wirePrice(price * (isBuy ? 1 + band : 1 - band), szDecimals);
}
