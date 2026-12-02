/**
 * A trade of the ticket's switches: what its switches set stands on this trade's own fill — the coins its
 * order filled, at its own average — never on the position it joins, never on what another order, a bot, a key or the
 * chart added to it, and never in place of a take-profit or a stop the person set themselves.
 *
 * - **The fill is the order's own** (`fillOf`): the fills Hyperliquid names with the order's id (`oid`) or its client id
 *   (`cloid`), and what its answer said it filled at once; a position that grew by anything else is not this order filled.
 * - **The targets are parts of the trade** (`partsOf`, `targetParts`): each closes its share of the coins the order
 *   filled, cut to whole lots as the ladder of exits cuts them (the last takes what the cut left) — what the ticket shows
 *   for each target is what is placed for it.
 * - **With DCA orders the stop guards every order of the trade** (`dcaStopProblem`): past the furthest DCA order — below a
 *   long's, above a short's — or it is no stop for them; each DCA order then carries the trade's take-profit and stop
 *   itself, so none is left bare when the entry is taken off. And the whole trade — the entry and every DCA order filled —
 *   must fit the free margin before the entry goes (`tradeFits`).
 * - **Reduce-only by share** (`shareOfPosition`): 5 … 100 % of the position the order reduces, never of the balance.
 * - **What of the trade is still held** (`tradeHeld`): the account's fills from this order's own on, each with the
 *   position it started from — this order's fill and its DCA orders add to the trade, its own exits take from it, and no
 *   position at any moment since holds more of it than that position was; once the trade has closed, nothing another
 *   order opens afterwards is ever taken for it.
 * - **The watch** (`watchStep`): one step at a time, from what the venue says of the order and the position now — wait,
 *   put back this trade's own stop and take where Hyperliquid took them off with a partly filled entry (`cover`), place
 *   the targets and the trailing stop for what filled (`place`), move this trade's stop to its breakeven (`breakeven`), or
 *   end, taking the trade's DCA orders off where the entry never filled or the trade is closed (`end`). The watch ends the
 *   moment this order's fill is no longer held — closed by its own stop or take while the page was shut, or a fill that
 *   only reduced a position the other way — whatever the position holds by then.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { operationOf } from "./intent.ts";
import { breakevenDue, exitPnl, type SwitchSide } from "./ticket-switches.ts";

const positive = (value: number | null | undefined): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;

/** One fill of the account as the engine reads it (`PerpFill`): the order's id, its client id when it had one, the price and the coins. */
export type OrderFill = Readonly<{ orderId: number; cloid?: string | null; price: number; size: number }>;

/** What an order filled: its coins and their average price (null with none filled). */
export type Filled = Readonly<{ coins: number; average: number | null }>;

/**
 * What one order filled: the account's fills of that order — by its id or its client id — added up; and, while the fills
 * are not read yet, what its own answer said it filled at once (`answered`: a market order's). Whichever says more.
 */
export function fillOf(fills: readonly OrderFill[] | null, order: Readonly<{ oid: number | null; cloid: string | null }>, answered: Filled | null = null): Filled {
  const cloid = order.cloid?.toLowerCase() ?? null;
  let coins = 0;
  let value = 0;
  for (const fill of fills ?? []) {
    const mine = (order.oid !== null && fill.orderId === order.oid) || (cloid !== null && typeof fill.cloid === "string" && fill.cloid.toLowerCase() === cloid);
    if (!mine || !positive(fill.size) || !positive(fill.price)) continue;
    coins += fill.size;
    value += fill.size * fill.price;
  }
  const read: Filled = { coins, average: coins > 0 ? value / coins : null };
  if (answered && positive(answered.coins) && answered.coins > coins + 1e-12) return { coins: answered.coins, average: positive(answered.average) ? answered.average : read.average };
  return read;
}

/**
 * `coins` cut into parts by `shares` (adding up to one), in whole lots: each its share rounded down, the last what the
 * cut left — as the ladder of exits cuts a position. Null where a part would be empty or the shares are no whole.
 */
export function partsOf(coins: number, shares: readonly number[], szDecimals: number): readonly number[] | null {
  if (!positive(coins) || shares.length === 0 || shares.some((s) => !positive(s))) return null;
  if (Math.abs(shares.reduce((a, b) => a + b, 0) - 1) > 1e-6) return null;
  const lot = 10 ** szDecimals;
  const lots = Math.floor(coins * lot + 1e-9);
  const parts = shares.map((s) => Math.floor(lots * s + 1e-9));
  parts[parts.length - 1]! += lots - parts.reduce((a, b) => a + b, 0);
  if (parts.some((p) => p <= 0)) return null;
  return parts.map((p) => p / lot);
}

export type TargetPart = Readonly<{ price: number; share: number; coins: number; pnl: number | null }>;

/**
 * Each target of a trade: its price, its share, the coins it closes of the trade's `coins` and what it makes against the
 * entry — the ticket's words for it, and the size placed for it. With `rates` (the order's rate to open and the rate its
 * exit pays, as fractions) what it makes is after both fees on its part, as the one take profit says it (`ticket.ts`
 * `gainAtTarget`); without, before fees. Null while the coins cannot be cut.
 */
export function targetParts(side: SwitchSide, entry: number | null, targets: readonly Readonly<{ price: number; share: number }>[], coins: number | null, szDecimals: number, rates?: Readonly<{ open: number; exit: number }> | null): readonly TargetPart[] | null {
  if (!positive(coins) || targets.length === 0) return null;
  const parts = partsOf(coins, targets.map((t) => t.share), szDecimals);
  if (!parts) return null;
  const fees = (price: number, part: number) => (rates && positive(entry) ? part * (entry * Math.max(0, rates.open) + price * Math.max(0, rates.exit)) : 0);
  return targets.map((t, at) => {
    const pnl = exitPnl(side, entry, t.price, parts[at]!);
    return { price: t.price, share: t.share, coins: parts[at]!, pnl: pnl === null ? null : pnl - fees(t.price, parts[at]!) };
  });
}

/** Why a stop cannot guard DCA orders: it stands short of the furthest of them. */
export type DcaStopProblem = "DCA_STOP";

/**
 * With DCA orders the stop guards every one of them: past the furthest — below a long's, above a short's. A stop between
 * the entry and the last DCA order would close the entry and leave the orders beyond it to open without one.
 */
export function dcaStopProblem(side: SwitchSide, sl: number | null, furthest: number | null): DcaStopProblem | null {
  if (!positive(sl) || !positive(furthest)) return null;
  return (side === "long" ? sl < furthest : sl > furthest) ? null : "DCA_STOP";
}

/**
 * Whether the whole trade fits the free margin: what each of its orders puts up with its fees (the entry, the DCA
 * orders), together. Null while the balance or a part is not counted yet.
 */
export function tradeFits(available: number | null, needs: readonly (number | null)[]): boolean | null {
  if (available === null || !Number.isFinite(available)) return null;
  let sum = 0;
  for (const need of needs) {
    if (need === null || !Number.isFinite(need) || need < 0) return null;
    sum += need;
  }
  return sum <= available + 1e-9;
}

/** A share of the position an order reduces, in coins: whole lots of it, the whole at 100 %. Null for no position or no share. */
export function shareOfPosition(position: number | null, pct: number, szDecimals: number): number | null {
  if (position === null || !Number.isFinite(position) || position === 0 || !positive(pct) || pct > 100) return null;
  const held = Math.abs(position);
  if (pct >= 100) return held;
  const lot = 10 ** szDecimals;
  const lots = Math.floor((held * pct * lot) / 100 + 1e-9);
  return lots > 0 ? lots / lot : null;
}

/**
 * One fill of the account as the trade reads it: when, its side, its coins, the position it started from (signed; null
 * when Hyperliquid did not say) and what it is to this trade — its order's fill (`entry`), one of its DCA orders (`add`),
 * one of its own exits (`exit`: its bracket's legs, the targets, the trailing stop, a stop put back), or any other order's.
 */
export type TradeFill = Readonly<{ time: number; side: "buy" | "sell"; size: number; startPosition: number | null; role: "entry" | "add" | "exit" | "other" }>;

/** The ids that name a trade's fills: its order (Hyperliquid's id once known, the client id), the operations of its order and of its DCA orders, and its own exits (ids, or their operations). */
export type TradeIds = Readonly<{ coin: string; side: SwitchSide; oid: number | null; cloid: string; dca: readonly string[]; exits: readonly string[] }>;

/** A fill of the account as it is read: its market, when, its side and coins, where the position started, its order's ids. */
export type AccountFillOf = Readonly<{ coin: string; time: number; side: "buy" | "sell"; size: number; startPosition: number | null; orderId: number; cloid?: string | null }>;

const lower = (id: string): string => id.toLowerCase();

/**
 * The account's fills on the trade's market as `tradeHeld` reads them: its order's own (`entry`); those of its order's
 * operation (its bracket's legs), of its DCA orders' operations and of its own exits — each by its side: what opens adds,
 * what closes takes. Every other fill is another order's.
 */
export function tradeFillsOf(ids: TradeIds, fills: readonly AccountFillOf[]): readonly TradeFill[] {
  const opens = ids.side === "long" ? "buy" : "sell";
  const cloid = lower(ids.cloid);
  const ops = new Set([operationOf(cloid) ?? cloid, ...ids.dca.map((op) => operationOf(op) ?? lower(op))]);
  const exits = new Set(ids.exits.map(lower));
  const exitOps = new Set(ids.exits.map((id) => operationOf(id) ?? lower(id)));
  return fills
    .filter((fill) => fill.coin === ids.coin)
    .map((fill): TradeFill => {
      const own = typeof fill.cloid === "string" ? lower(fill.cloid) : null;
      const entry = (ids.oid !== null && fill.orderId === ids.oid) || own === cloid;
      const op = own !== null ? operationOf(own) : null;
      const ours = !entry && own !== null && ((op !== null && (ops.has(op) || exitOps.has(op))) || exits.has(own));
      return { time: fill.time, side: fill.side, size: fill.size, startPosition: fill.startPosition, role: entry ? "entry" : ours ? (fill.side === opens ? "add" : "exit") : "other" };
    });
}

/** Where the position stands after a fill. */
const afterOf = (fill: TradeFill): number => (fill.startPosition ?? 0) + (fill.side === "buy" ? fill.size : -fill.size);

/**
 * The fills oldest first; those of one moment in the order the position went through them — each starts where the one
 * before left it — whatever order they are listed in.
 */
function inOrder(fills: readonly TradeFill[], half: number): readonly TradeFill[] {
  const sorted = fills.map((fill, at) => ({ fill, at })).sort((a, b) => a.fill.time - b.fill.time || a.at - b.at);
  const out: TradeFill[] = [];
  let pos: number | null = null;
  for (let i = 0; i < sorted.length; ) {
    let j = i;
    while (j < sorted.length && sorted[j]!.fill.time === sorted[i]!.fill.time) j += 1;
    const rest = sorted.slice(i, j).map((x) => x.fill);
    while (rest.length > 0) {
      const from = pos;
      /* The fill that starts where the position stands; else the one no other fill of the moment leads to (the first of them). */
      let next = from === null ? -1 : rest.findIndex((f) => f.startPosition !== null && Math.abs(f.startPosition - from) <= half);
      if (next < 0) next = rest.findIndex((f) => f.startPosition !== null && !rest.some((g) => g !== f && g.startPosition !== null && Math.abs(afterOf(g) - f.startPosition!) <= half));
      const fill = rest.splice(next < 0 ? 0 : next, 1)[0]!;
      out.push(fill);
      if (fill.startPosition !== null) pos = afterOf(fill);
    }
    i = j;
  }
  return out;
}

/**
 * What of this trade the position still holds, in coins, from the account's fills: from the first fill of its own order
 * on, its order's fills and its DCA orders' add to it — no more than the position then holds on its side — its own exits
 * take from it, and every fill since caps it at what the position holds after it. Once it has come to nothing (the trade
 * closed, or the order only reduced a position the other way) it stays nothing: what opens afterwards is another trade.
 * Null while the fills do not show this order's fill, or do not say the position a fill started from.
 */
export function tradeHeld(fills: readonly TradeFill[], side: SwitchSide, szDecimals: number): number | null {
  const half = 10 ** -szDecimals / 2;
  const sign = side === "long" ? 1 : -1;
  const ordered = inOrder(fills, half);
  const first = ordered.findIndex((f) => f.role === "entry");
  if (first < 0) return null;
  let held = 0;
  let had = false;
  for (const fill of ordered.slice(first)) {
    if (!positive(fill.size)) continue;
    if (fill.startPosition === null || !Number.isFinite(fill.startPosition)) return null;
    if (had && held <= half) return 0;
    const after = fill.startPosition + (fill.side === "buy" ? fill.size : -fill.size);
    const room = after * sign > half ? Math.abs(after) : 0;
    if (fill.role === "entry" || fill.role === "add") held = Math.min(held + fill.size, room);
    else if (fill.role === "exit") held = Math.min(Math.max(0, held - fill.size), room);
    else held = Math.min(held, room);
    if (held > half) had = true;
  }
  return held > half ? held : 0;
}

/** What a trade's watch holds: its order, what rode with it, what waits for its fill, and what was done so far. */
export type WatchPlan = Readonly<{
  side: SwitchSide;
  /** Coins the order asked for. */
  size: number;
  szDecimals: number;
  /** Several targets: each closes its share of what filled. */
  targets: readonly Readonly<{ price: number; share: number }>[] | null;
  /** The trailing stop's distance, percent. */
  trailing: number | null;
  /** The profit, percent of the trade's own average, at which its stop moves to breakeven. */
  breakeven: number | null;
  /** The stop and the single take-profit that rode with the order (its bracket), when they did. */
  sl: number | null;
  tp: number | null;
  /** The trade has DCA orders of its own. */
  dca: boolean;
  /** Done: the bracket's stop and take put back for a part, the targets placed, the trailing stop placed, the stop moved. */
  covered: boolean;
  targetsPlaced: boolean;
  trailingPlaced: boolean;
  moved: boolean;
  /** This trade's stop was seen standing once: its going after that is the venue's or the person's word. */
  stopSeen: boolean;
}>;

/** What the venue says now. */
export type WatchView = Readonly<{
  /** The order: still on the book, ended (filled whole, cancelled, or cancelled after a part), or not known this moment. */
  entry: "open" | "ended" | "unknown";
  filled: Filled;
  /**
   * What of the trade the position still holds by the account's fills (`tradeHeld`): nothing once it closed; null while
   * the fills read do not show this order's fill.
   */
  held: number | null;
  /** The order ended a while ago: its fills are read by now, and a position off its side is no read behind. */
  stale: boolean;
  /** The position on the market, signed (long above zero); null while not read. */
  position: number | null;
  mark: number | null;
  /** This trade's own stop stands (the bracket's leg, or the one put in its place); its single take-profit too. */
  stop: boolean;
  tpLeg: boolean;
}>;

export type WatchStep =
  | Readonly<{ kind: "wait" }>
  | Readonly<{ kind: "cover"; coins: number; sl: number | null; tp: number | null }>
  | Readonly<{ kind: "place"; coins: number; targets: readonly Readonly<{ price: number; share: number }>[] | null; trailing: number | null }>
  | Readonly<{ kind: "breakeven"; entry: number }>
  /** `unread` — the order filled, and its fill could not be read since: nothing is set on what may be another trade. */
  | Readonly<{ kind: "end"; cancelDca: boolean; unread?: true }>;

/**
 * The next step of a trade's watch. Nothing is placed while the order still rests — a part filled keeps its bracket
 * riding; once the order has ended, what waits is placed for what of its fill the position still holds (`held`), never
 * more than the position holds on its side. The watch ends — and the trade's DCA orders with it — once the order ended
 * with nothing filled, once its fill is no longer held (the trade closed by its own stop or take, by hand, or the fill
 * only reduced a position the other way), and once the fill could not be read a while after the order ended. A position
 * off its side a moment after the fill is a read behind and waits; a while after, it is the trade gone. A stop the trade
 * no longer has — fired, or taken off by the person — is never put back by the breakeven.
 */
export function watchStep(plan: WatchPlan, view: WatchView): WatchStep {
  if (view.entry === "unknown" || view.position === null) return { kind: "wait" };
  if (view.entry === "open") return { kind: "wait" };
  const half = 10 ** -plan.szDecimals / 2;
  if (!(view.filled.coins > half)) return { kind: "end", cancelDca: plan.dca };
  if (view.held === null) return view.stale ? { kind: "end", cancelDca: plan.dca, unread: true } : { kind: "wait" };
  if (!(view.held > half)) return { kind: "end", cancelDca: plan.dca };
  const onSide = view.position !== 0 && view.position > 0 === (plan.side === "long");
  if (!onSide) return view.stale ? { kind: "end", cancelDca: plan.dca } : { kind: "wait" };
  const coins = Math.min(view.held, Math.abs(view.position));
  const part = view.filled.coins < plan.size - half;
  if (!plan.covered && part) {
    const sl = plan.sl !== null && !view.stop ? plan.sl : null;
    const tp = plan.tp !== null && !view.tpLeg ? plan.tp : null;
    if (sl !== null || tp !== null) return { kind: "cover", coins, sl, tp };
  }
  const targets = plan.targetsPlaced ? null : plan.targets;
  const trailing = plan.trailingPlaced ? null : plan.trailing;
  if (targets !== null || trailing !== null) return { kind: "place", coins, targets, trailing };
  if (plan.breakeven !== null && !plan.moved) {
    if (!view.stop) return plan.stopSeen ? { kind: "end", cancelDca: false } : { kind: "wait" };
    const entry = view.filled.average;
    if (entry !== null && breakevenDue(plan.side, entry, view.mark, plan.breakeven)) return { kind: "breakeven", entry };
    return { kind: "wait" };
  }
  /* A trade with DCA orders is watched until it closes: its orders still resting go with it then. */
  if (plan.dca) return { kind: "wait" };
  return { kind: "end", cancelDca: false };
}

/**
 * A size another part of the page wrote in the ticket's shared form (a plan, the assistant, a link, a click on the book),
 * as the amount the ticket keeps: dollars put up as margin are the order's value at the leverage; dollars lost at the
 * stop are coins — the loss over the distance from the entry to the stop, down to the lot. Null where it cannot be said.
 */
export function valueOfMargin(margin: number | null, leverage: number): number | null {
  if (!positive(margin) || !positive(leverage)) return null;
  return margin * Math.max(1, Math.floor(leverage));
}

export function coinsForRisk(risk: number | null, entry: number | null, stop: number | null, szDecimals: number): number | null {
  if (!positive(risk) || !positive(entry) || !positive(stop) || entry === stop) return null;
  const lot = 10 ** szDecimals;
  const lots = Math.floor((risk / Math.abs(entry - stop)) * lot + 1e-9);
  return lots > 0 ? lots / lot : null;
}
