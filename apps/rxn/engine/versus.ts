/**
 * Versus: a week of people against RXN's agents in Demo — one mandate and one paper budget for every entrant,
 * the same markets, the same fees, the same ceilings, counted the same way.
 *
 * - **The week** (`weekOf`) — from Monday 00:00 UTC to the next Monday 00:00: its last counted moment is Sunday 23:59 UTC.
 * - **The mandate** (`VERSUS`) — $1,000 of paper; BTC, ETH and SOL; at most 3× the budget held at once; and two ceilings:
 *   at the first hour's close where the net is 10 % of the budget under zero (the loss limit) or 15 % under its own high
 *   (the drawdown ceiling), everything is counted closed at that close and the entrant trades no more that week.
 * - **A person's order** (`versusOrder`) — at the market only, filled by RXN's server at the mid it reads from Hyperliquid
 *   when the order reaches it, the slippage against it and the taker fees of Hyperliquid and RXN: what an agent's replay
 *   pays on every order that takes liquidity (`backtest.ts` `DEFAULT_COSTS`). No price comes from a browser and no order
 *   is dated back: every fill a person has is a paper fill at a live price, at the moment it was asked for.
 * - **A person's record** (`versusBook`) — those fills marked at each hour's close of Hyperliquid's own candles, with the
 *   hourly funding on what was held, from the moment the person joined.
 * - **An agent's record** (`versusAgentOf`, `agentWeek`) — RXN's Demo agents (`demo-league.ts`) on the same mandate: the
 *   same budget, loss limit, ceiling and cap on what is held, replayed by their own rules on the week's candles from
 *   Monday 00:00 — a replay, never fills; the page says so.
 * - **Just holding** (`weekHold`) — the budget in the week's markets in equal parts from Monday's first open, after one
 *   taker fee: what doing nothing clever did.
 * - **The table** (`versusTable`) — those still trading first; each by the result for the risk taken (`versusScore`: the
 *   agents' league's own measure — `agent-score.ts` — on four-hour steps, since seven days are too few to judge by days),
 *   then by result. Losses stand as plainly as gains.
 * - **The best and the worst trade** (`bestAndWorst`) — of every trade closed in the week, people's and agents' alike, by
 *   its net after fees and funding.
 * - **Beat the bots** (`beatsBots`) — a person whose result for the risk is above the best of RXN's agents' and whose net
 *   is above just holding's: both, never one of them.
 * - **Why an agent has no order yet** (`versusWaitOf`) — what its rule waits for, and the market's regime on each of its
 *   markets at the hour: an agent that trades only with the regime and has had no signal that way is idle by its rule,
 *   and the page says so instead of a bare zero.
 *
 * Paper only: nothing here is money, and nothing reaches points or the arena's Live table. A week's prize, when there is
 * one, is decided by `versus-prize.ts` on this very table. Pure. Relative imports only: `node --test` imports this module
 * directly.
 */

import { DEFAULT_COSTS, FRAME_MS, type Bar, type FundingRow } from "./backtest.ts";
import { sidesOf } from "./agent-pro.ts";
import { drawdownOf, holdOf, type Hold } from "./agent-score.ts";
import { replayAgent, type DemoAgent, type DemoHistory, type DemoMakers, type DemoOrder, type DemoReplay } from "./demo-league.ts";
import { regimeOf, type Regime } from "./regime.ts";
import type { ReplayFill, ReplayFunding } from "./replay.ts";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const WEEK = 7 * DAY;

/** The week's markets, with Hyperliquid's lot of each. */
export const VERSUS_MARKETS: readonly Readonly<{ coin: string; szDecimals: number }>[] = [
  { coin: "BTC", szDecimals: 5 },
  { coin: "ETH", szDecimals: 4 },
  { coin: "SOL", szDecimals: 2 },
];

export const VERSUS = {
  /** Every entrant's paper budget. */
  budgetUsd: 1_000,
  /** The most held at once, every market together, as a multiple of the budget. */
  maxLeverage: 3,
  /** The loss limit: the net this far under zero, as a share of the budget, ends the week for an entrant. */
  lossShare: 0.1,
  /** The drawdown ceiling: the net this far under its own high, as a share of the budget, ends it too. */
  ceilingShare: 0.15,
  /** Hyperliquid's least order. */
  minOrderUsd: 10,
  /** The steps the result for the risk is read on, and how many make a score: one day. */
  stepMs: 4 * HOUR,
  minSteps: 6,
  /** The least spread of the losing steps the score divides by: 0.04 % of the budget a step (0.1 % a day, as the league's). */
  downsideFloor: 0.0004,
  /** A person's orders: at most this many in an hour, and in the week. */
  perHour: 30,
  perWeek: 300,
  /** What a fill that takes liquidity pays: Hyperliquid's and RXN's taker fees, and the slippage against it. */
  takerRate: DEFAULT_COSTS.hyperliquidTaker + DEFAULT_COSTS.rxnTaker,
  slippageBps: DEFAULT_COSTS.slippageBps,
} as const;

/** The loss limit and the drawdown ceiling, in dollars. */
export const VERSUS_LOSS_USD = VERSUS.budgetUsd * VERSUS.lossShare;
export const VERSUS_CEILING_USD = VERSUS.budgetUsd * VERSUS.ceilingShare;

/* --------------------------------------------------------------- week -- */

/** A week: `key` — its Monday («2026-11-16»); `from` — Monday 00:00 UTC; `to` — the next Monday 00:00, not in it. */
export type VersusWeek = Readonly<{ key: string; from: number; to: number }>;

const dayKey = (t: number) => new Date(t).toISOString().slice(0, 10);

/** The week a moment falls in. */
export function weekOf(now: number): VersusWeek {
  const day = Math.floor(now / DAY);
  // 1 Jan 1970 was a Thursday: three days after a Monday.
  const monday = day - ((day + 3) % 7);
  const from = monday * DAY;
  return { key: dayKey(from), from, to: from + WEEK };
}

/** The week its key names, or null — not a date, or not a Monday. */
export function weekAt(key: string): VersusWeek | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return null;
  const t = Date.parse(`${key}T00:00:00.000Z`);
  if (!Number.isFinite(t) || dayKey(t) !== key) return null;
  const week = weekOf(t);
  return week.from === t ? week : null;
}

/** The week before. */
export const weekBefore = (week: VersusWeek): VersusWeek => weekOf(week.from - DAY);

/** Which day of its week a moment is, Monday 1 to Sunday 7 (before it 1, after it 7). */
export const weekDay = (week: VersusWeek, now: number): number => Math.min(7, Math.max(1, Math.floor((now - week.from) / DAY) + 1));

/** The last hour a week's board goes to at `now`: the last that closed, never past the week's end. */
export const weekHour = (week: VersusWeek, now: number): number => Math.max(week.from, Math.floor(Math.min(now, week.to) / HOUR) * HOUR);

/* -------------------------------------------------------------- fills -- */

export type VersusSide = "buy" | "sell";

/** One paper fill: when, the market, the side, coins, the price it filled at (slippage in it), its fees. */
export type VersusFill = Readonly<{ at: number; coin: string; side: VersusSide; size: number; price: number; fee: number }>;

/** What a person asks: buy or sell `usd` of a market at the market price, or close what is held of it. */
export type VersusAsk = Readonly<{ coin: string; side: VersusSide; usd: number }> | Readonly<{ coin: string; close: true }>;

/**
 * Why an order is refused: `week` — the week is not running for this entrant (over, or before it joined); `stopped` — a
 * close of its record met its loss limit or its ceiling: all it held was counted closed there, and it takes no order this
 * week; `loss` — at live prices the net is at the loss limit, before a close has said so: an order that adds is refused,
 * one that lowers what is held goes through; `market` — not one of the week's; `price` — no live price to fill at;
 * `small` — under Hyperliquid's $10; `lever` — it would hold more than 3× the budget; `flat` — nothing to close; `busy` —
 * too many orders in the hour or the week.
 */
export type VersusRefusal = "week" | "stopped" | "loss" | "market" | "price" | "small" | "lever" | "flat" | "busy";

const tiny = (q: number) => Math.abs(q) <= 1e-12;
/** Eight significant digits: a price as the venue writes it, with no float dust. */
const sig = (n: number) => Number(n.toPrecision(8));
const round = (n: number, digits: number) => {
  const r = Number(n.toFixed(digits));
  return Object.is(r, -0) ? 0 : r;
};

/** Coins rounded down to the market's lot. */
export function lotOf(size: number, szDecimals: number): number {
  const k = 10 ** szDecimals;
  return Math.floor(size * k + 1e-9) / k;
}

export type VersusPosition = Readonly<{ coin: string; size: number; entry: number }>;

type Held = { size: number; entry: number };

/** One fill on what a market holds: an add moves the average entry, a reduce realises from it, a turn starts a new one. */
function step(h: Held, f: VersusFill): { held: Held; realised: number } {
  const d = f.side === "buy" ? f.size : -f.size;
  if (tiny(h.size) || Math.sign(d) === Math.sign(h.size)) {
    const size = h.size + d;
    return { held: { size, entry: tiny(h.size) ? f.price : (h.entry * Math.abs(h.size) + f.price * f.size) / Math.abs(size) }, realised: 0 };
  }
  const closed = Math.min(Math.abs(d), Math.abs(h.size));
  const realised = (f.price - h.entry) * closed * Math.sign(h.size);
  const size = h.size + d;
  if (tiny(size)) return { held: { size: 0, entry: 0 }, realised };
  return { held: { size, entry: Math.sign(size) === Math.sign(h.size) ? h.entry : f.price }, realised };
}

/** What each market holds after these fills, and what they realised and paid. */
export function heldOf(fills: readonly VersusFill[]): Readonly<{ positions: readonly VersusPosition[]; realisedUsd: number; feesUsd: number }> {
  const by = new Map<string, Held>();
  let realised = 0;
  let fees = 0;
  for (const f of [...fills].sort((a, b) => a.at - b.at)) {
    const s = step(by.get(f.coin) ?? { size: 0, entry: 0 }, f);
    by.set(f.coin, s.held);
    realised += s.realised;
    fees += f.fee;
  }
  const positions = [...by.entries()].filter(([, h]) => !tiny(h.size)).map(([coin, h]) => ({ coin, size: h.size, entry: h.entry }));
  return { positions, realisedUsd: realised, feesUsd: fees };
}

/** What is held now, priced at `mids`: each market's size, entry, mark and open result, and all of it held, in dollars. */
export function versusLive(fills: readonly VersusFill[], mids: Readonly<Record<string, number>>) {
  const { positions, realisedUsd, feesUsd } = heldOf(fills);
  const open = positions.map((p) => {
    const mid = mids[p.coin] && mids[p.coin]! > 0 ? mids[p.coin]! : p.entry;
    return { coin: p.coin, size: p.size, entry: p.entry, mid, notionalUsd: Math.abs(p.size) * mid, pnlUsd: (mid - p.entry) * p.size };
  });
  const openUsd = open.reduce((s, p) => s + p.pnlUsd, 0);
  return { positions: open, realisedUsd, feesUsd, openUsd, heldUsd: open.reduce((s, p) => s + p.notionalUsd, 0), netUsd: realisedUsd - feesUsd + openUsd };
}

/**
 * A person's order through the week's mandate, filled — or why not. `fills` — the entrant's fills so far; `mids` — the
 * week's markets at Hyperliquid's mid now; `joinedAt` — when it joined; `ended` — its record met a ceiling (`versusBook`):
 * then no order at all, a close neither, for the record counted everything closed there. The fill is at the mid, the
 * slippage against it, at `now`; a close takes the whole position, an order that only lowers what is held is never refused
 * for its size, and an order that adds to it is refused once the account is at its loss limit at these prices (`loss`).
 */
export function versusOrder(input: Readonly<{ ask: VersusAsk; fills: readonly VersusFill[]; mids: Readonly<Record<string, number>>; now: number; week: VersusWeek; joinedAt: number; ended: string | null }>): Readonly<{ ok: true; fill: VersusFill }> | Readonly<{ ok: false; why: VersusRefusal }> {
  const { ask, fills, mids, now, week } = input;
  if (now < Math.max(week.from, input.joinedAt) || now >= week.to) return { ok: false, why: "week" };
  if (input.ended) return { ok: false, why: "stopped" };
  const market = VERSUS_MARKETS.find((m) => m.coin === ask.coin);
  if (!market) return { ok: false, why: "market" };
  const mid = mids[ask.coin];
  if (!(typeof mid === "number" && Number.isFinite(mid) && mid > 0)) return { ok: false, why: "price" };
  if (fills.length >= VERSUS.perWeek || fills.filter((f) => f.at > now - HOUR).length >= VERSUS.perHour) return { ok: false, why: "busy" };
  const live = versusLive(fills, mids);
  const held = live.positions.find((p) => p.coin === ask.coin);
  let side: VersusSide;
  let size: number;
  if ("close" in ask) {
    if (!held) return { ok: false, why: "flat" };
    side = held.size > 0 ? "sell" : "buy";
    size = Math.abs(held.size);
  } else {
    if (!(Number.isFinite(ask.usd) && ask.usd > 0)) return { ok: false, why: "small" };
    side = ask.side;
    size = lotOf(ask.usd / mid, market.szDecimals);
    if (size * mid < VERSUS.minOrderUsd - 1e-9) return { ok: false, why: "small" };
  }
  const slip = VERSUS.slippageBps / 10_000;
  const price = sig(side === "buy" ? mid * (1 + slip) : mid * (1 - slip));
  const after = (held?.size ?? 0) + (side === "buy" ? size : -size);
  const heldAfter = live.heldUsd - (held?.notionalUsd ?? 0) + Math.abs(after) * mid;
  const adds = heldAfter > live.heldUsd + 1e-9;
  if (adds && heldAfter > VERSUS.maxLeverage * VERSUS.budgetUsd + 1e-9) return { ok: false, why: "lever" };
  if (adds && live.netUsd <= -VERSUS_LOSS_USD) return { ok: false, why: "loss" };
  return { ok: true, fill: { at: now, coin: ask.coin, side, size, price, fee: round(price * size * VERSUS.takerRate, 8) } };
}

/* ------------------------------------------------------------- trades -- */

export type VersusPieceKind = "open" | "add" | "reduce" | "close";
export type VersusPiece = Readonly<{ at: number; price: number; size: number; kind: VersusPieceKind; fee: number; side: VersusSide; start: number }>;

/** A closed trade: from the fill that opened it out of flat to the one that brought it back, with its funding while held. */
export type VersusTrade = Readonly<{
  coin: string;
  side: "long" | "short";
  openedAt: number;
  closedAt: number;
  pieces: readonly VersusPiece[];
  entry: number;
  exit: number;
  /** What prices made, before fees and funding. */
  pnlUsd: number;
  feesUsd: number;
  /** Above zero — received. */
  fundingUsd: number;
  netUsd: number;
  /** Funding of each hour it was held, as a replay reads it. */
  payments: readonly Readonly<{ at: number; usd: number; size: number }>[];
}>;

/** The close of the hour that ends at `t` (or the last before it), from a market's hourly candles; null with none. */
function closeAt(bars: readonly Bar[], t: number): number | null {
  let lo = 0;
  let hi = bars.length - 1;
  let found: number | null = null;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (bars[mid]!.t + HOUR <= t) {
      found = bars[mid]!.c;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found;
}

/**
 * A list in time order: the very list when it already is — the week's candles and funding come so, and a board counts
 * every entrant on them — else a copy put in order.
 */
function sorted<T extends Readonly<{ t: number }>>(list: readonly T[] | undefined): readonly T[] {
  const l = list ?? [];
  for (let i = 1; i < l.length; i += 1) if (l[i - 1]!.t > l[i]!.t) return [...l].sort((a, b) => a.t - b.t);
  return l;
}

/** The first place in a list in time order whose moment is after `t`. */
function firstAfter(list: readonly Readonly<{ t: number }>[], t: number): number {
  let lo = 0;
  let hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (list[mid]!.t <= t) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

type Building = { side: "long" | "short"; openedAt: number; pieces: VersusPiece[]; held: number; entry: number; inQty: number; inValue: number; outQty: number; outValue: number; pnl: number; fees: number };

/**
 * Every trade these fills closed (in time order), each with its pieces, the fees of its share of each fill and the
 * hourly funding while it was held: at each funding hour, what it held times that hour's close times the rate, paid when
 * long and the rate above zero. A fill that turns through zero closes one trade and opens the next with the rest, its fee
 * shared by size. Only trades closed by `until`.
 */
export function versusTrades(fills: readonly VersusFill[], funding: Readonly<Record<string, readonly FundingRow[]>>, bars: Readonly<Record<string, readonly Bar[]>>, until: number = Number.POSITIVE_INFINITY): VersusTrade[] {
  const out: VersusTrade[] = [];
  const coins = [...new Set(fills.map((f) => f.coin))].sort();
  for (const coin of coins) {
    const hours = sorted(bars[coin]);
    const rows = sorted(funding[coin]);
    let pos = 0;
    let open: Building | null = null;
    const finish = (closedAt: number) => {
      const t = open!;
      const dir = t.side === "long" ? 1 : -1;
      const payments: { at: number; usd: number; size: number }[] = [];
      // The funding hours while it was held, and what it held before each: its pieces come in time order.
      let held = 0;
      let p = 0;
      for (let i = firstAfter(rows, t.openedAt); i < rows.length && rows[i]!.t <= closedAt; i += 1) {
        const r = rows[i]!;
        for (; p < t.pieces.length && t.pieces[p]!.at < r.t; p += 1) held = t.pieces[p]!.kind === "open" || t.pieces[p]!.kind === "add" ? held + t.pieces[p]!.size : held - t.pieces[p]!.size;
        if (held <= 1e-12) continue;
        const px = closeAt(hours, r.t) ?? t.entry;
        payments.push({ at: r.t, usd: -dir * held * px * r.rate, size: dir * held });
      }
      const paid = payments.reduce((s, p) => s + p.usd, 0);
      out.push({ coin, side: t.side, openedAt: t.openedAt, closedAt, pieces: t.pieces, entry: sig(t.inValue / t.inQty), exit: sig(t.outValue / t.outQty), pnlUsd: t.pnl, feesUsd: t.fees, fundingUsd: paid, netUsd: t.pnl - t.fees + paid, payments });
      open = null;
    };
    for (const f of fills.filter((x) => x.coin === coin && x.at <= until).sort((a, b) => a.at - b.at)) {
      const d = f.side === "buy" ? f.size : -f.size;
      const start = pos;
      if (open === null) {
        if (!tiny(pos)) {
          pos += d;
          continue;
        }
        open = { side: d > 0 ? "long" : "short", openedAt: f.at, pieces: [{ at: f.at, price: f.price, size: f.size, kind: "open", fee: f.fee, side: f.side, start }], held: f.size, entry: f.price, inQty: f.size, inValue: f.price * f.size, outQty: 0, outValue: 0, pnl: 0, fees: f.fee };
        pos += d;
        continue;
      }
      const t: Building = open;
      if ((d > 0) === (t.side === "long")) {
        t.entry = (t.entry * t.held + f.price * f.size) / (t.held + f.size);
        t.held += f.size;
        t.inQty += f.size;
        t.inValue += f.price * f.size;
        t.fees += f.fee;
        t.pieces.push({ at: f.at, price: f.price, size: f.size, kind: "add", fee: f.fee, side: f.side, start });
        pos += d;
        continue;
      }
      const qty = Math.min(f.size, t.held);
      const fee = (f.fee * qty) / f.size;
      t.pnl += (f.price - t.entry) * qty * (t.side === "long" ? 1 : -1);
      t.held -= qty;
      t.outQty += qty;
      t.outValue += f.price * qty;
      t.fees += fee;
      const closed = t.held <= 1e-12 * Math.max(1, qty);
      t.pieces.push({ at: f.at, price: f.price, size: qty, kind: closed ? "close" : "reduce", fee, side: f.side, start });
      pos += d;
      if (closed) {
        finish(f.at);
        const rest = f.size - qty;
        if (rest > 1e-12) open = { side: d > 0 ? "long" : "short", openedAt: f.at, pieces: [{ at: f.at, price: f.price, size: rest, kind: "open", fee: f.fee - fee, side: f.side, start: 0 }], held: rest, entry: f.price, inQty: rest, inValue: f.price * rest, outQty: 0, outValue: 0, pnl: 0, fees: f.fee - fee };
      }
    }
  }
  return out.sort((a, b) => a.closedAt - b.closedAt || (a.coin < b.coin ? -1 : 1));
}

/**
 * What a record cut at a ceiling still held, closed at that close: for each market held at `at`, a fill back to flat at the
 * close of the hour that ends at `at` (`bars` — each market's hourly candles), with no fee — the record counted it closed
 * at that mark, not at a market order. So a position the loss limit or the ceiling cut is a trade of the week, as it is in
 * the record's net. None when nothing was held.
 */
export function cutCloses(fills: readonly VersusFill[], bars: Readonly<Record<string, readonly Bar[]>>, at: number): VersusFill[] {
  const out: VersusFill[] = [];
  for (const p of heldOf(fills.filter((f) => f.at < at)).positions) {
    const price = closeAt(sorted(bars[p.coin]), at) ?? fills.filter((f) => f.coin === p.coin && f.at < at).at(-1)?.price ?? p.entry;
    out.push({ at, coin: p.coin, side: p.size > 0 ? "sell" : "buy", size: Math.abs(p.size), price, fee: 0 });
  }
  return out;
}

/** A trade as a replay reads it (`replay.ts`): its pieces as fills, its funding as payments. No account, no transaction. */
export function replayFillsOf(trade: VersusTrade): Readonly<{ fills: readonly ReplayFill[]; funding: readonly ReplayFunding[] }> {
  return {
    fills: trade.pieces.map((p) => ({ coin: trade.coin, time: p.at, side: p.side === "buy" ? "B" : "A", px: p.price, sz: p.size, start: p.start, fee: p.fee, oid: null, tid: null, hash: null, liquidation: false })),
    funding: trade.payments.map((p) => ({ time: p.at, coin: trade.coin, usdc: p.usd, szi: p.size })),
  };
}

/* ------------------------------------------------------------- record -- */

export type VersusEnd = "CEILING" | "LOSS_LIMIT";

/** A person's week as it is counted: its record and the trades it closed. */
export type VersusRecord = Readonly<{ run: VersusRun; trades: readonly VersusTrade[] }>;

/** One entrant's week: the same figures for a person and an agent. */
export type VersusRun = Readonly<{
  /** When its record starts: Monday 00:00 for an agent, the moment a person joined. */
  from: number;
  /** The last close it is marked at. */
  through: number;
  netUsd: number;
  /** Net over the budget, in basis points. */
  returnBps: number;
  drawdownUsd: number;
  drawdownBps: number;
  feesUsd: number;
  fundingUsd: number;
  /** Fills in the week (an agent's orders). */
  orders: number;
  /** Trades closed, and of them those that made more than nothing after fees, and those that did not. */
  trades: number;
  wins: number;
  losses: number;
  /** The ceiling it met, and the close it met it at; null while it trades. */
  ended: VersusEnd | null;
  endedAt: number | null;
  /** The result for the risk taken (`versusScore`), or null under a day of record. */
  score: number | null;
  /** Net at each close from its start: [time, dollars]. */
  curve: readonly (readonly [number, number])[];
  /** Markets it still holds at the end. */
  held: number;
}>;

const bps = (usd: number) => Math.round((usd / VERSUS.budgetUsd) * 10_000);

/** The first point (after the start) at which a curve is at its loss limit or its ceiling under its high; −1 if none. */
export function cutOf(curve: readonly (readonly [number, number])[]): Readonly<{ at: number; ended: VersusEnd }> | null {
  let peak = 0;
  for (let i = 1; i < curve.length; i += 1) {
    const v = curve[i]![1];
    peak = Math.max(peak, v);
    if (v <= -VERSUS_LOSS_USD + 1e-9) return { at: i, ended: "LOSS_LIMIT" };
    if (peak - v >= VERSUS_CEILING_USD - 1e-9) return { at: i, ended: "CEILING" };
  }
  return null;
}

/**
 * The result for the risk taken, as the agents' league reads it (`agent-score.ts` `scoreOf`) but on the week's four-hour
 * steps: the net at each step's end (its last mark by then) less the step before, over the budget; their mean over how far
 * the losing steps went (the spread never under `VERSUS.downsideFloor`); below zero the spread multiplies instead (the same
 * correction). Every curve is read on the same steps of UTC, whatever its own marks — hourly or every four hours. Null
 * under `VERSUS.minSteps` whole steps.
 */
export function versusScore(curve: readonly (readonly [number, number])[], from: number): number | null {
  if (curve.length < 2) return null;
  const stepMs = VERSUS.stepMs;
  const last = curve.at(-1)![0];
  const returns: number[] = [];
  let i = 0;
  let prev = curve[0]![1];
  for (let t = Math.floor(from / stepMs) * stepMs + stepMs; t <= last; t += stepMs) {
    while (i + 1 < curve.length && curve[i + 1]![0] <= t) i += 1;
    const value = curve[i]![1];
    returns.push((value - prev) / VERSUS.budgetUsd);
    prev = value;
  }
  if (returns.length < VERSUS.minSteps) return null;
  const mean = returns.reduce((s, r) => s + r, 0) / returns.length;
  const downside = Math.max(Math.sqrt(returns.reduce((s, r) => s + Math.min(r, 0) ** 2, 0) / returns.length), VERSUS.downsideFloor);
  return mean >= 0 ? mean / downside : (mean * downside) / VERSUS.downsideFloor;
}

/**
 * A person's week from its fills: marked at each hour's close of `bars` (each market's hourly candles) from `from` (when it
 * joined) to `hour` (the last that closed), with each hour's funding (`funding`) on what it held then — that hour's close
 * times the rate. The first close at the loss limit or the ceiling ends it there: all it held counted closed at that
 * close (`cutCloses` — so a position it cut is one of its trades), and nothing after it counts.
 */
export function versusBook(input: Readonly<{ fills: readonly VersusFill[]; bars: Readonly<Record<string, readonly Bar[]>>; funding: Readonly<Record<string, readonly FundingRow[]>>; from: number; hour: number }>): VersusRecord {
  const { from, hour } = input;
  const fills = input.fills.filter((f) => f.at >= from && f.at < hour).sort((a, b) => a.at - b.at);
  const coins = [...new Set(fills.map((f) => f.coin))].sort();
  const hours = Object.fromEntries(coins.map((c) => [c, sorted(input.bars[c])]));
  const rows = coins
    .flatMap((coin) => {
      const all = sorted(input.funding[coin]);
      return all.slice(firstAfter(all, from), firstAfter(all, hour)).map((r) => ({ coin, t: r.t, rate: r.rate }));
    })
    .sort((a, b) => a.t - b.t);
  const held = new Map<string, Held>();
  const last = new Map<string, number>();
  let realised = 0;
  let fees = 0;
  let paid = 0;
  let fi = 0;
  let ri = 0;
  const curve: (readonly [number, number])[] = [[from, 0]];
  const marks: { t: number; fees: number; paid: number }[] = [];
  for (let t = Math.floor(from / HOUR) * HOUR + HOUR; t <= hour; t += HOUR) {
    // Funding of the hour on what was held just before it; then every fill before the close.
    while (ri < rows.length && rows[ri]!.t <= t) {
      const r = rows[ri++]!;
      while (fi < fills.length && fills[fi]!.at < r.t) {
        const f = fills[fi++]!;
        const s = step(held.get(f.coin) ?? { size: 0, entry: 0 }, f);
        held.set(f.coin, s.held);
        realised += s.realised;
        fees += f.fee;
        last.set(f.coin, f.price);
      }
      const h = held.get(r.coin);
      if (h && !tiny(h.size)) paid -= h.size * (closeAt(hours[r.coin]!, r.t) ?? last.get(r.coin) ?? h.entry) * r.rate;
    }
    while (fi < fills.length && fills[fi]!.at < t) {
      const f = fills[fi++]!;
      const s = step(held.get(f.coin) ?? { size: 0, entry: 0 }, f);
      held.set(f.coin, s.held);
      realised += s.realised;
      fees += f.fee;
      last.set(f.coin, f.price);
    }
    let open = 0;
    for (const [coin, h] of held) {
      if (tiny(h.size)) continue;
      const c = closeAt(hours[coin]!, t) ?? last.get(coin) ?? h.entry;
      open += (c - h.entry) * h.size;
    }
    curve.push([t, realised - fees + paid + open]);
    marks.push({ t, fees, paid });
  }
  const cut = cutOf(curve);
  const series = cut ? curve.slice(0, cut.at + 1) : curve;
  const endedAt = cut ? series.at(-1)![0] : null;
  const counted = endedAt === null ? fills : fills.filter((f) => f.at < endedAt);
  const trades = versusTrades(endedAt === null ? counted : [...counted, ...cutCloses(counted, input.bars, endedAt)], input.funding, input.bars, endedAt ?? hour);
  const end = endedAt === null ? marks.at(-1) : marks[cut!.at - 1];
  const net = series.at(-1)![1];
  const drawdown = drawdownOf(series);
  const stillHeld = endedAt === null ? heldOf(counted).positions.length : 0;
  const run: VersusRun = {
    from,
    through: series.at(-1)![0],
    netUsd: net,
    returnBps: bps(net),
    drawdownUsd: drawdown,
    drawdownBps: bps(drawdown),
    feesUsd: end?.fees ?? 0,
    fundingUsd: end?.paid ?? 0,
    orders: counted.length,
    trades: trades.length,
    wins: trades.filter((x) => x.netUsd > 0).length,
    losses: trades.filter((x) => x.netUsd <= 0).length,
    ended: cut?.ended ?? null,
    endedAt,
    // On the week's own steps, from Monday: the steps before one joined count as nothing, so a late entry scores no
    // higher for the same trade; a day of one's own record is still needed.
    score: versusScore(series, from) === null ? null : versusScore(series, weekOf(from).from),
    curve: series,
    held: stillHeld,
  };
  return { run, trades };
}

/**
 * A person's record (`versusBook`) carried to a later `hour` without counting it again, where nothing can have moved it:
 * a record a ceiling ended stands as it was; one that holds nothing, with no fill at or after its last close, keeps its
 * net at every close after it — the same marks, no funding, the same trades — and only its score reads the longer week.
 * Null — it must be counted again: it holds something, a fill came since, or the hour is earlier.
 */
export function versusCarry(record: VersusRecord, fills: readonly VersusFill[], hour: number): VersusRecord | null {
  const { run } = record;
  if (hour < run.through) return null;
  if (run.ended !== null) return record;
  if (run.held !== 0 || run.curve.length < 2 || run.through % HOUR !== 0 || fills.some((f) => f.at >= run.through)) return null;
  if (hour === run.through) return record;
  const curve = [...run.curve];
  const net = curve.at(-1)![1];
  for (let t = run.through + HOUR; t <= hour; t += HOUR) curve.push([t, net]);
  const score = versusScore(curve, run.from) === null ? null : versusScore(curve, weekOf(run.from).from);
  return { run: { ...run, through: curve.at(-1)![0], score, curve }, trades: record.trades };
}

/* ------------------------------------------------------------- agents -- */

/**
 * One of RXN's Demo agents on the week's mandate: its own rules, on the week's budget — a buy of a DCA scaled as the budget
 * is, so it still spends at most its whole budget — on the week's markets it trades, with the week's loss limit, ceiling
 * and cap on what it holds.
 */
export function versusAgentOf(agent: DemoAgent): DemoAgent {
  const k = VERSUS.budgetUsd / agent.budgetUsd;
  const bot = agent.bot.kind === "dca" || agent.bot.kind === "proDca" ? { ...agent.bot, amountUsd: agent.bot.amountUsd * k } : agent.bot;
  const coins = new Set(VERSUS_MARKETS.map((m) => m.coin));
  return {
    ...agent,
    markets: agent.markets.filter((m) => coins.has(m.coin)),
    budgetUsd: VERSUS.budgetUsd,
    bot,
    ceilingShare: VERSUS.ceilingShare,
    lossUsd: VERSUS_LOSS_USD,
    maxNotionalUsd: VERSUS.maxLeverage * VERSUS.budgetUsd,
  };
}

/** An agent's replayed orders as fills: each one's coins from its size in dollars at its price, with its own fee. */
export function agentFills(orders: readonly DemoOrder[]): VersusFill[] {
  return [...orders]
    .sort((a, b) => a.at - b.at)
    .map((o) => {
      const opens = o.action === "open" || o.action === "add";
      const buy = opens ? o.long : !o.long;
      return { at: o.at, coin: o.coin, side: buy ? "buy" : "sell", size: o.notionalUsd / o.price, price: o.price, fee: o.feeUsd };
    });
}

/**
 * An agent's week: its rules on the week's mandate (`versusAgentOf`) replayed from Monday 00:00 to the last hour that
 * closed by `now` (never past the week), every order kept. `history` — its markets' candles of its frame (warm-up before
 * the week in them) and funding; `hourly` — the week's hourly candles, its trades' funding is priced with. A replay its
 * loss limit or ceiling cut has what it held then closed at that close (`cutCloses`), a person's record alike. Null — its
 * history does not reach back to its warm-up (`replayAgent`).
 */
export function agentWeek(agent: DemoAgent, history: Readonly<Record<string, DemoHistory>>, hourly: Readonly<Record<string, readonly Bar[]>>, week: VersusWeek, now: number, makers: DemoMakers = {}): Readonly<{ replay: DemoReplay; run: VersusRun; trades: readonly VersusTrade[] }> | null {
  const replay = replayAgent(versusAgentOf(agent), history, Math.min(now, week.to), week.from, makers, Number.POSITIVE_INFINITY);
  if (!replay) return null;
  const ended: VersusEnd | null = replay.ended === "CEILING" || replay.ended === "LOSS_LIMIT" ? replay.ended : null;
  const funding = Object.fromEntries(Object.entries(history).map(([coin, h]) => [coin, h.funding]));
  const fills = agentFills(replay.recent);
  const cut = ended && replay.endedAt !== null ? cutCloses(fills, hourly, replay.endedAt) : [];
  const trades = versusTrades([...fills, ...cut], funding, hourly, replay.through);
  const run: VersusRun = {
    from: replay.from,
    through: replay.through,
    netUsd: replay.netUsd,
    returnBps: replay.returnBps,
    drawdownUsd: replay.drawdownUsd,
    drawdownBps: replay.drawdownBps,
    feesUsd: replay.feesUsd,
    fundingUsd: replay.fundingUsd,
    orders: replay.orders,
    trades: trades.length,
    wins: trades.filter((x) => x.netUsd > 0).length,
    losses: trades.filter((x) => x.netUsd <= 0).length,
    ended,
    endedAt: ended ? replay.endedAt : null,
    score: versusScore(replay.curve, replay.from),
    curve: replay.curve,
    held: replay.open.length,
  };
  return { replay, run, trades };
}

/**
 * Why one of RXN's agents has no order this week (yet): what its rule waits for — a trend opens only the regime's way
 * (`side`: the one side it may open on all its markets, «mixed» when they differ, «unread» when none of its markets has a
 * reading yet, null in a range, or in a range on some and with no reading on the rest: it opens nothing either way), a
 * DCA buys only in an uptrend, a grid arms only in a range — and the regime of each of its markets (`regime.ts`, read on
 * whole UTC days of its own frame's candles closed by `hour`), the very reading its replay traded by. Null for an agent
 * whose rules read no regime: nothing to say beyond its zero.
 */
export type VersusWait = Readonly<{
  kind: "trend" | "dca" | "grid";
  side: "long" | "short" | "mixed" | "unread" | null;
  markets: readonly Readonly<{ coin: string; regime: Regime | null }>[];
}>;

export function versusWaitOf(agent: DemoAgent, history: Readonly<Record<string, DemoHistory>>, hour: number): VersusWait | null {
  const own = versusAgentOf(agent);
  const bot = own.bot;
  if (bot.kind !== "proTrend" && bot.kind !== "proDca" && bot.kind !== "grid") return null;
  const step = FRAME_MS[bot.frame];
  const markets = own.markets.map((m) => ({ coin: m.coin, regime: regimeOf((history[m.coin]?.bars ?? []).filter((b) => b.t + step <= hour), step, bot.regime) }));
  if (!markets.length) return null;
  const kind = bot.kind === "proTrend" ? "trend" : bot.kind === "proDca" ? "dca" : "grid";
  const sides = markets.map((m) => sidesOf(m.regime));
  const side = kind !== "trend" ? null : markets.every((m) => m.regime === null) ? "unread" : sides.every((s) => s === sides[0]) ? sides[0]! : sides.some((s) => s !== null) ? "mixed" : null;
  return { kind, side, markets };
}

/* -------------------------------------------------------------- board -- */

/**
 * A person beat RXN's agents: a result for the risk taken (`versusScore`) above the best agent's, and a net above just
 * holding's — both. No mark without a score of one's own (a day of record), without an agent that has one, or without
 * just holding to compare with: there is nothing yet to beat.
 */
export function beatsBots(person: Pick<VersusRun, "score" | "netUsd">, agents: readonly Pick<VersusRun, "score">[], holdNetUsd: number | null): boolean {
  if (person.score === null || holdNetUsd === null) return false;
  const scores = agents.map((a) => a.score).filter((s): s is number => s !== null);
  if (!scores.length) return false;
  return person.score > Math.max(...scores) && person.netUsd > holdNetUsd;
}

/**
 * Just holding: the budget in the week's markets in equal parts at the open of Monday's first hour, after one taker fee,
 * marked at each hour's close to `hour` (`agent-score.ts` `holdOf`), with its score on the same steps. Null without candles.
 */
export function weekHold(bars: Readonly<Record<string, readonly Bar[]>>, week: VersusWeek, hour: number): (Hold & Readonly<{ score: number | null }>) | null {
  const marks: number[] = [];
  for (let t = week.from; t <= hour; t += HOUR) marks.push(t);
  const coins = Object.fromEntries(VERSUS_MARKETS.filter((m) => bars[m.coin]?.length).map((m) => [m.coin, bars[m.coin]!]));
  const hold = holdOf({ bars: coins, frameMs: HOUR, from: week.from, budgetUsd: VERSUS.budgetUsd, takerRate: VERSUS.takerRate, marks });
  return hold ? { ...hold, score: versusScore(hold.curve, week.from) } : null;
}

export type VersusKind = "person" | "agent";
export type VersusEntry = Readonly<{ id: string; kind: VersusKind; run: VersusRun }>;

/**
 * The week's table: every agent, and every person with at least one fill — those still trading first, then those a
 * ceiling stopped; each by the result for the risk taken (once there is a day of record), then by result, then net.
 * `waiting` — people who joined and have not traded yet: counted, not ranked.
 */
export function versusTable(entries: readonly VersusEntry[]): Readonly<{ rows: readonly VersusEntry[]; waiting: number }> {
  const desc = (a: number | null, b: number | null) => (b ?? Number.NEGATIVE_INFINITY) - (a ?? Number.NEGATIVE_INFINITY);
  const ranked = entries.filter((e) => e.kind === "agent" || e.run.orders > 0);
  const rows = [...ranked].sort((a, b) => Number(a.run.ended !== null) - Number(b.run.ended !== null) || desc(a.run.score, b.run.score) || b.run.returnBps - a.run.returnBps || b.run.netUsd - a.run.netUsd || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return { rows, waiting: entries.length - ranked.length };
}

export type VersusPick = Readonly<{ id: string; kind: VersusKind; trade: VersusTrade }>;

/** A trade's one name: who, the market, the moments it opened and closed. */
export const tradeKeyOf = (p: VersusPick): string => `${p.id}|${p.trade.coin}|${p.trade.openedAt}|${p.trade.closedAt}`;

/**
 * The week's best and worst trade, of everyone's closed trades: the highest net after fees and funding, and the lowest —
 * the worst only with two trades or more, never the best one again. Ties go to the earlier close.
 */
export function bestAndWorst(picks: readonly VersusPick[]): Readonly<{ best: VersusPick | null; worst: VersusPick | null }> {
  const order = [...picks].sort((a, b) => b.trade.netUsd - a.trade.netUsd || a.trade.closedAt - b.trade.closedAt || (tradeKeyOf(a) < tradeKeyOf(b) ? -1 : 1));
  const best = order[0] ?? null;
  const worst = order.length >= 2 ? [...order].sort((a, b) => a.trade.netUsd - b.trade.netUsd || a.trade.closedAt - b.trade.closedAt || (tradeKeyOf(a) < tradeKeyOf(b) ? -1 : 1))[0]! : null;
  return { best, worst };
}

/* -------------------------------------------------------------- names -- */

const ADJECTIVES = ["Amber", "Bold", "Brisk", "Calm", "Clever", "Cosmic", "Crisp", "Daring", "Eager", "Fierce", "Gentle", "Golden", "Hidden", "Icy", "Keen", "Lucky", "Mellow", "Nimble", "Patient", "Quiet", "Rapid", "Rusty", "Silent", "Solar", "Steady", "Swift", "Tidy", "Velvet", "Vivid", "Wild", "Wise", "Zesty"];
const ANIMALS = ["Badger", "Bison", "Cobra", "Crane", "Dingo", "Eagle", "Falcon", "Ferret", "Fox", "Gecko", "Heron", "Ibex", "Jackal", "Koala", "Lemur", "Lynx", "Marten", "Moose", "Newt", "Ocelot", "Orca", "Otter", "Panda", "Puffin", "Raven", "Seal", "Shark", "Stoat", "Tiger", "Viper", "Walrus", "Yak"];

/** An entrant's name with no wallet shown: «Calm Heron 27», the same for the same id, naming nobody. */
export function nameOf(id: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i += 1) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `${ADJECTIVES[h % ADJECTIVES.length]} ${ANIMALS[(h >>> 5) % ANIMALS.length]} ${10 + ((h >>> 10) % 90)}`;
}
