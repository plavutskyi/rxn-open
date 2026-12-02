/**
 * What the keeper counts before an intent's order is signed, and the order itself. The contract checks an intent
 * alone (`elysium-mandate.ts`, `intentShapeProblem`); a contract does not see fills, so the rest is counted here, from Hyperliquid's
 * own answers, the way the agent mandate of the MCP counts it:
 *
 * - **Lost** — realised PnL less fees and funding on the mandate's markets since it was opened: the deepest fall from the
 *   high-water mark (`deepestFall` of the mandate), what was lost stays lost.
 * - **At risk** — each position to its stops, the nearest first, each covering its own size; a position its stops do not
 *   cover is unbounded and nothing new opens. Every resting entry to its stop — the stop its intent named; a resting
 *   entry that is no intent of this mandate is unbounded too: the agent's markets are its own.
 * - **Held** — positions at the mark and resting entries at their limit: at most the budget.
 * - **The intent's own risk** — `orderRiskUsd` of the mandate with the account's exit rate — must fit in what is left.
 * - **The market** — on the engine's list by name and by id, its facts read now pass `marketRefusal`; the leverage at
 *   most the market's own; a price on Hyperliquid's tick, a size on its lot — never rounded for the agent.
 *
 * The order: an entry with its stop in one action (`entryWithStop` of the autopilot, `normalTpsl`), isolated leverage set
 * first when the market stands at another — in v1 the entry takes at once (IOC), nothing of it rests; a way out —
 * reduce-only, alone, and it may rest. Both carry the intent's cloid (`elysiumCloid`:
 * leg 00 the order, 01 its stop) and RXN's builder at a bot's rate (`builderTenthsOn`).
 *
 * And what came of it (`reconcile`): every fill of the account matched to its intent by cloid; a fill marked as an intent
 * that is not in the journal, and a fill on the mandate's markets with no mark at all, are named — those are the trades
 * the contract could not stop and makes visible.
 *
 * Pure — no fetch, no key. Relative imports only: `node --test` imports this module directly.
 */

import { marketRefusal, type MarketFacts, type MarketRefusal } from "./allow.ts";
import { orderWire, type OrderKind, type TradeOrderWire } from "./actions.ts";
import {
  builderTenthsOn,
  e8Text,
  elysiumCloid,
  intentOfCloid,
  intentShapeProblem,
  marketAllowed,
  TIF,
  type ChainIntent,
  type ChainLimits,
  type ChainState,
  type ElysiumCode,
} from "./elysium-mandate.ts";
import type { ApprovedAgent, PerpOrder, PerpPosition } from "./info.ts";
import { deepestFall, ORDER_SLIPPAGE, orderRiskUsd, type PnlRow } from "./mandate.ts";
import { builderFee, isolatedLeverageAction, wirePrice, wireSize } from "./market.ts";
import { entryWithStop } from "./pilot.ts";

/** The keeper's answers beyond the contract's: the key, the tick and the lot, the list, the market's leverage, what is read, left and held. */
export type KeeperCode = ElysiumCode | "KEY" | "TICK" | "LOT" | "LIST" | "MARKET_LEVERAGE" | "UNBOUNDED" | "LEFT" | "HELD";
export type IntentRefusal = Readonly<{ code: KeeperCode; words: string; list?: MarketRefusal }>;

/** A market as the keeper reads it on HyperCore now. */
export type KeeperMarket = Readonly<{
  asset: number;
  coin: string;
  szDecimals: number;
  /** Hyperliquid's own most leverage on it. */
  maxLeverage: number;
  /** The mark now; null — not read. */
  mark: number | null;
  /** In growth mode (a HIP-3 market's, read); null — not read. */
  growth: boolean | null;
  /** What `allow.ts` reads of it; null — not read: nothing opens. */
  facts: MarketFacts | null;
}>;

/** One fill as `userFillsByTime` writes it, with its cloid: every dex, the fee in dollars or the row unread. */
export type KeeperFill = Readonly<{
  coin: string;
  time: number;
  px: number;
  sz: number;
  side: "buy" | "sell";
  closedPnl: number;
  /** The whole fee, the builder's inside it (Hyperliquid's own reading). */
  fee: number;
  builderFee: number;
  cloid: string | null;
  oid: number;
  tid: number;
  hash: string;
}>;

const STABLE_FEES = new Set(["USDC", "USDH", "USDE", "USDT0", "USD₮0"]);
const num = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : Number.NaN;
  return Number.isFinite(n) ? n : null;
};
const rec = (v: unknown): Readonly<Record<string, unknown>> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

/**
 * `userFillsByTime` with each fill's cloid. Null when the answer is not a list. A fill with a fee in a token that is not
 * a dollar stable (USDC, USDH, USDe, USD₮0 — as `day-limit.ts` counts them) makes its market unread (`unreadCoins`).
 */
export function keeperFillsOf(body: unknown): Readonly<{ fills: readonly KeeperFill[]; unreadCoins: readonly string[] }> | null {
  if (!Array.isArray(body)) return null;
  const fills: KeeperFill[] = [];
  const unread = new Set<string>();
  for (const raw of body) {
    const f = rec(raw);
    const time = num(f?.time);
    const px = num(f?.px);
    const sz = num(f?.sz);
    if (!f || typeof f.coin !== "string" || f.coin.startsWith("@") || f.coin.includes("/") || time === null || px === null || sz === null) continue;
    if (typeof f.feeToken === "string" && !STABLE_FEES.has(f.feeToken.toUpperCase())) {
      unread.add(f.coin);
      continue;
    }
    fills.push({
      coin: f.coin,
      time,
      px,
      sz,
      side: f.side === "B" ? "buy" : "sell",
      closedPnl: num(f.closedPnl) ?? 0,
      fee: num(f.fee) ?? 0,
      builderFee: num(f.builderFee) ?? 0,
      cloid: typeof f.cloid === "string" ? f.cloid.toLowerCase() : null,
      oid: num(f.oid) ?? 0,
      tid: num(f.tid) ?? 0,
      hash: typeof f.hash === "string" ? f.hash : "",
    });
  }
  return { fills, unreadCoins: [...unread] };
}

/** `userFunding` as rows of the mandate's dollars: what a position paid (below zero) or got. Null when not a list. */
export function fundingRowsOf(body: unknown, coins: readonly string[]): readonly PnlRow[] | null {
  if (!Array.isArray(body)) return null;
  const rows: PnlRow[] = [];
  for (const raw of body) {
    const r = rec(raw);
    const delta = rec(r?.delta);
    const time = num(r?.time);
    const usdc = num(delta?.usdc);
    if (!r || !delta || delta.type !== "funding" || typeof delta.coin !== "string" || time === null || usdc === null || !coins.includes(delta.coin)) continue;
    rows.push({ time, pnl: usdc, key: `funding:${String(r.hash ?? "")}:${delta.coin}:${time}` });
  }
  return rows;
}

/** The mandate's dollars from its fills: each fill's closed PnL less its whole fee, once. */
export function fillRows(fills: readonly KeeperFill[], coins: readonly string[]): readonly PnlRow[] {
  return fills.filter((f) => coins.includes(f.coin)).map((f) => ({ time: f.time, pnl: f.closedPnl - f.fee, key: `fill:${f.hash}:${f.oid}:${f.tid}` }));
}

export type KeeperUsage = Readonly<{
  /** Lost since the mandate opened: the deepest fall. */
  lostUsd: number;
  /** At risk now: positions to their stops, resting entries to theirs. */
  openRiskUsd: number;
  /** Held now: positions at the mark, resting entries at their limit. */
  heldUsd: number;
  /** Markets with a position or an entry nothing bounds. */
  unbounded: readonly string[];
  /** Markets whose fills, mark or orders were not read. */
  unread: readonly string[];
}>;

const loseTo = (long: boolean, from: number, stop: number, size: number, rate: number) => Math.max(0, long ? from - stop : stop - from) * size + (from + stop) * size * (rate + ORDER_SLIPPAGE);

/**
 * What the mandate has used: lost, at risk and held, on its markets only. `stopOf` names the stop of a resting entry the
 * keeper sent — by its cloid, from the journal; `exitRate` — the account's exit fee on a market, as a fraction.
 */
export function keeperUsage(input: Readonly<{
  coins: readonly string[];
  openedAtMs: number;
  fills: readonly KeeperFill[];
  funding: readonly PnlRow[];
  unreadCoins?: readonly string[];
  positions: readonly PerpPosition[];
  marks: Readonly<Record<string, number | null | undefined>>;
  orders: readonly PerpOrder[];
  stopOf: (cloid: string | null) => number | null;
  exitRate: (coin: string) => number;
}>): KeeperUsage {
  const coins = input.coins;
  const unread = new Set((input.unreadCoins ?? []).filter((c) => coins.includes(c)));
  const unbounded = new Set<string>();
  const lostUsd = deepestFall([...fillRows(input.fills, coins), ...input.funding.filter((r) => r.time >= input.openedAtMs)], input.openedAtMs);
  let openRiskUsd = 0;
  let heldUsd = 0;
  for (const p of input.positions) {
    if (!coins.includes(p.coin) || p.size === 0) continue;
    const long = p.size > 0;
    const size = Math.abs(p.size);
    const mark = input.marks[p.coin];
    if (typeof mark !== "number" || !(mark > 0) || p.entry === null) {
      unread.add(p.coin);
      continue;
    }
    heldUsd += size * mark;
    const rate = input.exitRate(p.coin);
    const stops = input.orders
      .filter((o) => o.coin === p.coin && o.reduceOnly && o.triggerPrice !== null && (o.type === "stopMarket" || o.type === "stopLimit") && (o.side === "sell") === long)
      .sort((a, b) => (long ? (b.triggerPrice as number) - (a.triggerPrice as number) : (a.triggerPrice as number) - (b.triggerPrice as number)));
    let left = size;
    let risk = 0;
    for (const s of stops) {
      if (left <= 1e-12) break;
      const covers = s.positionTpsl && s.size === 0 ? left : Math.min(left, s.size);
      risk += loseTo(long, p.entry, s.triggerPrice as number, covers, rate);
      left -= covers;
    }
    if (left > 1e-9) unbounded.add(p.coin);
    else openRiskUsd += risk;
  }
  for (const o of input.orders) {
    if (!coins.includes(o.coin) || o.reduceOnly || o.triggerPrice !== null) continue;
    heldUsd += o.size * o.limitPrice;
    const stop = input.stopOf(o.cloid);
    if (stop === null) {
      unbounded.add(o.coin);
      continue;
    }
    openRiskUsd += orderRiskUsd(o.limitPrice, stop, o.size, input.exitRate(o.coin));
  }
  return { lostUsd, openRiskUsd, heldUsd, unbounded: [...unbounded], unread: [...unread] };
}

/**
 * Why the mandate's agent key may not sign for the account now — not among the account's approved agents (`extraAgents`),
 * or its approval ends before the next minute — or null. A mandate never outlives its key; an unread list is a «no».
 */
export function keyProblem(agents: readonly ApprovedAgent[] | null, agent: string, nowMs: number): IntentRefusal | null {
  if (!agents) return { code: "UNREAD", words: "The account's approved agents were not read: nothing is signed until they are." };
  const key = agents.find((a) => a.address.toLowerCase() === agent.toLowerCase());
  if (!key) return { code: "KEY", words: "The mandate's agent key is not approved on this account (or was replaced)." };
  if (key.validUntil !== null && key.validUntil <= nowMs + 60_000) return { code: "KEY", words: "The agent key's approval on Hyperliquid has ended." };
  return null;
}

/** An intent's prices and size as Hyperliquid's wire takes them — or the tick or the lot it misses. Never rounded. */
export function intentWire(i: Pick<ChainIntent, "limitPx" | "sz" | "stopPx">, szDecimals: number): Readonly<{ price: string; size: string; stop: string | null }> | "TICK" | "LOT" {
  const price = e8Text(i.limitPx);
  const size = e8Text(i.sz);
  const stop = i.stopPx > 0n ? e8Text(i.stopPx) : null;
  const onTick = (p: string) => Number(p) > 0 && wirePrice(Number(p), szDecimals) === p;
  if (!onTick(price) || (stop !== null && !onTick(stop))) return "TICK";
  if (!(Number(size) > 0) || wireSize(Number(size), szDecimals) !== size) return "LOT";
  return { price, size, stop };
}

const usd2 = (v: number) => `$${Math.max(0, v).toFixed(2)}`;
const SHAPE_WORDS: Readonly<Record<ElysiumCode, string>> = {
  ACCOUNT: "The mandate's addresses are not ones the contract takes.",
  LOSS: "Its risk to its stop is above the mandate's loss limit.",
  BUDGET: "It is above the mandate's budget.",
  LEVERAGE: "Its leverage is above the mandate's.",
  MARKETS: "The mandate's markets are not on the engine's list.",
  TIME: "The mandate's time is not one the contract takes.",
  KILLED: "The person stopped this agent.",
  ENDED: "The mandate has ended.",
  PAUSED: "RXN paused every agent: only a way out goes.",
  MARKET: "The market is not this mandate's.",
  SIZE: "An order needs a price and a size.",
  TIF: "An order that opens takes at once (IOC): nothing of it rests, so no cancel takes its stop with it. A way out may rest.",
  STOP_ON_EXIT: "A way out carries no stop.",
  NO_STOP: "An order that opens needs its stop.",
  STOP_SIDE: "Its stop is not on the losing side.",
  MIN_ORDER: "Hyperliquid takes $10 at least.",
  UNREAD: "The account was not read: nothing opens until it is.",
  WRITER: "The writer did not take the order.",
  STOP_HELD: "A stop stays while its market holds a position; an opening's own leg is never cancelled (it would take its stop).",
  STOP_FAR: "A stop only moves closer to the price.",
};

/** Why the keeper does not sign an intent's order — a code and its words — or null when it goes. */
export function keeperIntentProblem(input: Readonly<{
  limits: ChainLimits;
  intent: ChainIntent;
  state: ChainState;
  market: KeeperMarket | null;
  usage: KeeperUsage | null;
  /** The account's exit fee on the market, as a fraction. */
  exitRate: number;
}>): IntentRefusal | null {
  const { limits, intent, market } = input;
  const shape = intentShapeProblem(limits, intent, input.state);
  if (shape) return { code: shape, words: SHAPE_WORDS[shape] };
  if (!market || market.asset !== intent.asset || !marketAllowed(market.coin, intent.asset)) return { code: "MARKET", words: "The market is not one the engine's list names by this id." };
  const wire = intentWire(intent, market.szDecimals);
  if (wire === "TICK") return { code: "TICK", words: `A price is off ${market.coin}'s tick on Hyperliquid.` };
  if (wire === "LOT") return { code: "LOT", words: `The size is off ${market.coin}'s lot of ${market.szDecimals} decimals.` };
  if (intent.reduceOnly) return null;
  if (!market.facts) return { code: "UNREAD", words: `${market.coin} was not read: nothing opens there until it is.` };
  const list = marketRefusal(market.facts);
  if (list) return { code: "LIST", words: `${market.coin} is off the bots' list now (${list}).`, list };
  if (intent.leverage > market.maxLeverage) return { code: "MARKET_LEVERAGE", words: `${market.coin} goes to ${market.maxLeverage}× on Hyperliquid.` };
  const usage = input.usage;
  if (!usage || usage.unread.length > 0) return { code: "UNREAD", words: `The account was not read${usage ? ` on ${usage.unread.join(", ")}` : ""}: nothing opens until it is.` };
  if (usage.unbounded.length > 0) return { code: "UNBOUNDED", words: `Nothing bounds what is open on ${usage.unbounded.join(", ")}: a stop first.` };
  const price = Number(wire.price);
  const size = Number(wire.size);
  const stop = Number(wire.stop);
  const maxLoss = Number(limits.maxLoss) / 1_000_000;
  const budget = Number(limits.budget) / 1_000_000;
  const risk = orderRiskUsd(price, stop, size, input.exitRate);
  const left = maxLoss - usage.lostUsd - usage.openRiskUsd;
  if (risk > left + 1e-9) return { code: "LEFT", words: `It risks ${usd2(risk)}; ${usd2(left)} of the ${usd2(maxLoss)} loss limit is left.` };
  if (usage.heldUsd + price * size > budget + 1e-9) return { code: "HELD", words: `With ${usd2(usage.heldUsd)} held it would be above the ${usd2(budget)} budget.` };
  return null;
}

export type KeeperAction =
  | Readonly<{ type: "updateLeverage"; asset: number; isCross: boolean; leverage: number }>
  | Readonly<{ type: "order"; orders: readonly TradeOrderWire[]; grouping: "na" | "normalTpsl"; builder?: Readonly<{ b: string; f: number }> }>;

/**
 * The actions an intent becomes, in order: isolated leverage when the market stands at another, then the order — an
 * entry with its stop, or a way out alone — every order with its intent's cloid, RXN's builder at a bot's rate. Null when
 * the intent is off the tick or the lot (the check refuses it first).
 */
export function intentActions(input: Readonly<{
  intent: ChainIntent;
  seq: bigint;
  agentN: number;
  market: Pick<KeeperMarket, "asset" | "szDecimals" | "growth">;
  /** RXN's builder address; null — none rides (a testnet without a builder). */
  builder: string | null;
  /** How the market stands for the account now: isolated at `value`, or null — not read or cross. */
  leverageNow: Readonly<{ isolated: boolean; value: number }> | null;
}>): readonly KeeperAction[] | null {
  const { intent: i, market } = input;
  const wire = intentWire(i, market.szDecimals);
  if (typeof wire === "string") return null;
  const tif = i.tif === TIF.alo ? "Alo" : i.tif === TIF.gtc ? "Gtc" : "Ioc";
  const builder = input.builder ? { b: input.builder.toLowerCase(), f: builderFee(builderTenthsOn(i.asset, i.tif, market.growth)) } : null;
  const order = (legs: readonly Readonly<{ isBuy: boolean; price: string; size: string; reduceOnly: boolean; kind: OrderKind }>[], grouping: "na" | "normalTpsl"): KeeperAction => {
    const orders = legs.map((leg, n) => orderWire({ asset: i.asset, isBuy: leg.isBuy, price: leg.price, size: leg.size, reduceOnly: leg.reduceOnly, kind: leg.kind, cloid: elysiumCloid(input.agentN, input.seq, n) }));
    return builder ? { type: "order", orders, grouping, builder } : { type: "order", orders, grouping };
  };
  if (i.reduceOnly) return [order([{ isBuy: i.isBuy, price: wire.price, size: wire.size, reduceOnly: true, kind: { limit: { tif } } }], "na")];
  if (wire.stop === null || (tif !== "Alo" && tif !== "Ioc")) return null;
  const place = entryWithStop({ isBuy: i.isBuy, price: Number(wire.price), size: Number(wire.size), tif, stop: Number(wire.stop), szDecimals: market.szDecimals });
  if (!place) return null;
  const out: KeeperAction[] = [];
  if (!input.leverageNow || !input.leverageNow.isolated || input.leverageNow.value !== i.leverage) out.push(isolatedLeverageAction(i.asset, i.leverage));
  out.push(order(place.orders, place.grouping));
  return out;
}

/** An intent of the journal, as the reconciliation needs it. */
export type JournalIntent = Readonly<{ seq: bigint; agentN: number; coin: string; reduceOnly: boolean; sz: number }>;

export type Reconciled = Readonly<{
  /** Each intent with the fills its cloid carries: how much filled, at what average, RXN's fee on them. */
  intents: readonly Readonly<{ seq: bigint; filled: number; avgPx: number | null; builderFee: number; fills: number; stopFills: number }>[];
  /** Fills whose cloid names an intent this journal does not hold — a mark someone else wrote. */
  forged: readonly KeeperFill[];
  /** Fills on the mandate's markets with no intent's mark: the person by hand, another app — or the key outside the journal. */
  unmarked: readonly KeeperFill[];
}>;

/** Every fill of the account from `fromMs`, matched to the journal's intents by cloid. */
export function reconcile(journal: readonly JournalIntent[], fills: readonly KeeperFill[], coins: readonly string[], fromMs: number): Reconciled {
  const bySeq = new Map(journal.map((j) => [j.seq, j] as const));
  const sums = new Map<bigint, { filled: number; value: number; builderFee: number; fills: number; stopFills: number }>();
  for (const j of journal) sums.set(j.seq, { filled: 0, value: 0, builderFee: 0, fills: 0, stopFills: 0 });
  const forged: KeeperFill[] = [];
  const unmarked: KeeperFill[] = [];
  for (const f of fills) {
    if (f.time < fromMs) continue;
    const mark = intentOfCloid(f.cloid);
    const j = mark ? bySeq.get(mark.seq) : undefined;
    if (mark && (!j || j.agentN !== mark.agentN || j.coin !== f.coin)) {
      forged.push(f);
      continue;
    }
    if (!mark || !j) {
      if (coins.includes(f.coin)) unmarked.push(f);
      continue;
    }
    const s = sums.get(j.seq) as { filled: number; value: number; builderFee: number; fills: number; stopFills: number };
    if (mark.leg === 0) {
      s.filled += f.sz;
      s.value += f.sz * f.px;
      s.fills += 1;
    } else s.stopFills += 1;
    s.builderFee += f.builderFee;
  }
  return {
    intents: journal.map((j) => {
      const s = sums.get(j.seq) as { filled: number; value: number; builderFee: number; fills: number; stopFills: number };
      return { seq: j.seq, filled: s.filled, avgPx: s.filled > 0 ? s.value / s.filled : null, builderFee: s.builderFee, fills: s.fills, stopFills: s.stopFills };
    }),
    forged,
    unmarked,
  };
}
