/**
 * Trading from the book, the keys and Scalp Guard: what a
 * key does in each profile, which orders a key sends, when an order must be
 * held before it goes, and the guard that stands between a fast hand and the
 * account — independent of the page, so the page, the proof on Hyperliquid's
 * testnet and `node --test` run the same rules.
 *
 * - **Keys** act only with «Quick trading» on and only on the book the pointer
 *   is over or that has the focus (CScalp: a book is activated by hovering).
 *   They are read by their place on the keyboard (`KeyboardEvent.code`), so a
 *   Ukrainian layout trades exactly as an English one. Three profiles:
 *   «CScalp» — the card's defaults; «Tiger» — Tiger's own documented defaults
 *   (↑ ↓ at the market, Space cancels all, Tab reverses; Left Ctrl, which closes
 *   there, is the ladder's key here, so closing is X); «Own» — every action on
 *   a key the person picks.
 * - **Scalp Guard**: the largest position on a market and in all, a loss for
 *   the day after which «Quick trading» does not turn on until tomorrow, orders
 *   a minute, a pause after losses in a row, no order at the market while the
 *   spread is wide, and an order above a share of the account held before it
 *   goes. A way out — a close, a cancel, the panic — is never stopped by it.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { dayStart } from "./day-limit.ts";
import type { PerpFill } from "./info.ts";
import type { IntentOrder } from "./intent.ts";
import { MARKET_SLIPPAGE, MIN_ORDER_USD, marketLimitPrice, wirePrice, wireSize } from "./market.ts";
import { priceStep, sizeForValue } from "./chart-trading.ts";
import type { TicketMarket } from "./ticket.ts";

const positive = (value: number | null | undefined): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;

/* ------------------------------------------------------------- keys -- */

export const KEY_ACTIONS = [
  "buyMarket",
  "sellMarket",
  "buyBest",
  "sellBest",
  "buyBetter",
  "sellBetter",
  "cancelMarket",
  "close",
  "reverse",
  "center",
  "off",
  "panic",
  "size1",
  "size2",
  "size3",
  "size4",
  "size5",
  "size6",
  "size7",
  "size8",
  "size9",
] as const;
export type KeyAction = (typeof KEY_ACTIONS)[number];

export const KEY_PROFILES = ["cscalp", "tiger", "own"] as const;
export type KeyProfile = (typeof KEY_PROFILES)[number];

/** Action → the key's place on the keyboard (`KeyboardEvent.code`); an action without a key is not in the map. */
export type Keymap = Readonly<Partial<Record<KeyAction, string>>>;

const DIGITS: Keymap = { size1: "Digit1", size2: "Digit2", size3: "Digit3", size4: "Digit4", size5: "Digit5", size6: "Digit6", size7: "Digit7", size8: "Digit8", size9: "Digit9" };

/** The default keys, close to CScalp's. The panic has no key by default: one stray press would close everything. */
export const CSCALP_KEYS: Keymap = {
  buyMarket: "KeyQ",
  sellMarket: "KeyW",
  buyBest: "KeyA",
  sellBest: "KeyS",
  buyBetter: "KeyD",
  sellBetter: "KeyF",
  cancelMarket: "KeyZ",
  close: "KeyX",
  reverse: "KeyC",
  center: "Space",
  off: "Escape",
  ...DIGITS,
};

/** Tiger's documented defaults (support.tiger.com, Hotkeys Manager, read 12.10): ↑ buy and ↓ sell at the market, Space cancels all, Tab reverses. */
export const TIGER_KEYS: Keymap = {
  buyMarket: "ArrowUp",
  sellMarket: "ArrowDown",
  cancelMarket: "Space",
  reverse: "Tab",
  close: "KeyX",
  off: "Escape",
  ...DIGITS,
};

/** The keys a person may give an action: letters, digits, arrows, Space, Tab, Escape, F1–F12 — never a modifier alone. */
const KEY_CODE = /^(Key[A-Z]|Digit[0-9]|Numpad[0-9]|Arrow(Up|Down|Left|Right)|Space|Tab|Escape|Backquote|Minus|Equal|BracketLeft|BracketRight|Semicolon|Quote|Comma|Period|Slash|Backslash|F([1-9]|1[0-2]))$/;

export function isKeyCode(value: unknown): value is string {
  return typeof value === "string" && KEY_CODE.test(value);
}

/** A person's own keys read back from the browser: known actions, allowed keys, one action per key; Escape always turns trading off. */
export function sanitizeKeymap(raw: unknown): Keymap {
  const value = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const out: Partial<Record<KeyAction, string>> = {};
  const taken = new Set<string>(["Escape"]);
  out.off = "Escape";
  for (const action of KEY_ACTIONS) {
    if (action === "off") continue;
    const code = value[action];
    if (!isKeyCode(code) || taken.has(code)) continue;
    taken.add(code);
    out[action] = code;
  }
  return out;
}

/** The keys of a profile: «Own» starts from the card's keys until the person changes one. */
export function keymapOf(profile: KeyProfile, own: Keymap | null): Keymap {
  if (profile === "tiger") return TIGER_KEYS;
  if (profile === "own") return own ?? CSCALP_KEYS;
  return CSCALP_KEYS;
}

/** The action a key press asks for, or null. A press with Ctrl, Alt or Meta is never a trading key (the browser's and the ladder's). */
export function actionOf(keymap: Keymap, press: Readonly<{ code: string; ctrl: boolean; alt: boolean; meta: boolean; repeat: boolean }>): KeyAction | null {
  if (press.ctrl || press.alt || press.meta) return null;
  for (const action of KEY_ACTIONS) if (keymap[action] === press.code) return action;
  return null;
}

/** Give an action a key in a person's own map: the key leaves whatever action had it. Escape stays «off». */
export function bindKey(keymap: Keymap, action: KeyAction, code: string | null): Keymap {
  if (action === "off") return keymap;
  const out: Partial<Record<KeyAction, string>> = {};
  for (const [name, value] of Object.entries(keymap) as [KeyAction, string][]) if (value !== code && name !== action) out[name] = value;
  if (code !== null && isKeyCode(code) && code !== "Escape") out[action] = code;
  out.off = "Escape";
  return out;
}

/** Whether an action only makes exposure smaller: it works whatever the guard, the price's age or «Quick trading» say. */
export function keyIsWayOut(action: KeyAction): boolean {
  return action === "cancelMarket" || action === "close" || action === "panic" || action === "off" || action === "center" || action.startsWith("size");
}

/* ------------------------------------------------------- quick sizes -- */

/** Dollars of position value per order, chosen by 1–9: nine steps a scalper climbs and comes down. */
export const QUICK_SIZES_DEFAULT: readonly number[] = [25, 50, 100, 250, 500, 1_000, 2_500, 5_000, 10_000];

export function sanitizeSizes(raw: unknown): readonly number[] {
  if (!Array.isArray(raw) || raw.length !== 9) return QUICK_SIZES_DEFAULT;
  const sizes = raw.map((value) => (typeof value === "number" && Number.isFinite(value) && value >= MIN_ORDER_USD && value <= 1_000_000 ? Math.round(value * 100) / 100 : null));
  return sizes.every((value): value is number => value !== null) ? sizes : QUICK_SIZES_DEFAULT;
}

/* ------------------------------------------------- orders of the keys -- */

export type KeyOrderProblem =
  /** No live top of the book, or it is older than allowed. */
  | "NO_PRICE"
  /** A tick better than the best price would cross the spread. */
  | "CROSSES"
  /** Below Hyperliquid's $10 for an order. */
  | "MINIMUM"
  /** A market order while the spread is wider than the guard allows. */
  | "SPREAD";

export type KeyOrderInput = Readonly<{
  action: "buyMarket" | "sellMarket" | "buyBest" | "sellBest" | "buyBetter" | "sellBetter";
  usd: number;
  bestBid: number | null;
  bestAsk: number | null;
  /** The guard's widest spread for an order at the market, as a fraction of the middle; null — no limit. */
  maxSpread: number | null;
}>;

/**
 * The order a trading key sends. Q / W — at the market: an immediate-or-cancel
 * limit from the middle with the ticket's slippage, refused while the spread
 * is wider than the guard allows. A / S — post-only at the best bid / ask: it
 * joins the queue and never takes (and so pays Ryntra nothing). D / F —
 * post-only one step of the price better than the best, refused when that
 * would reach the other side.
 */
export function keyOrder(input: KeyOrderInput, market: TicketMarket): Readonly<{ order: IntentOrder | null; price: number | null; problem: KeyOrderProblem | null }> {
  const { bestBid, bestAsk } = input;
  if (!positive(bestBid) || !positive(bestAsk) || bestBid >= bestAsk) return { order: null, price: null, problem: "NO_PRICE" };
  const isBuy = input.action.startsWith("buy");
  const base = { asset: market.asset, coin: market.coin, szDecimals: market.szDecimals, isBuy, reduceOnly: false };
  const mid = (bestBid + bestAsk) / 2;
  if (input.action === "buyMarket" || input.action === "sellMarket") {
    if (input.maxSpread !== null && (bestAsk - bestBid) / mid > input.maxSpread + 1e-12) return { order: null, price: null, problem: "SPREAD" };
    const size = sizeForValue(input.usd, isBuy ? bestAsk : bestBid, market.szDecimals);
    if (!size) return { order: null, price: null, problem: "MINIMUM" };
    return { order: { ...base, price: marketLimitPrice(mid, isBuy, market.szDecimals, MARKET_SLIPPAGE), size, kind: { limit: { tif: "Ioc" } } }, price: isBuy ? bestAsk : bestBid, problem: null };
  }
  let price = isBuy ? bestBid : bestAsk;
  if (input.action === "buyBetter" || input.action === "sellBetter") {
    const step = priceStep(price, market.szDecimals);
    price = Number(wirePrice(isBuy ? price + step : price - step, market.szDecimals));
    if (isBuy ? price >= bestAsk : price <= bestBid) return { order: null, price, problem: "CROSSES" };
  }
  const size = sizeForValue(input.usd, price, market.szDecimals);
  if (!size) return { order: null, price, problem: "MINIMUM" };
  return { order: { ...base, price: wirePrice(price, market.szDecimals), size, kind: { limit: { tif: "Alo" } } }, price, problem: null };
}

/** A whole position closed at the market: reduce-only, so it can never open the other way. */
export function closeOrder(market: TicketMarket, positionSize: number, mid: number, slippage: number): IntentOrder | null {
  if (!positionSize || !positive(mid)) return null;
  const isBuy = positionSize < 0;
  return { asset: market.asset, coin: market.coin, szDecimals: market.szDecimals, isBuy, price: marketLimitPrice(mid, isBuy, market.szDecimals, slippage), size: wireSize(Math.abs(positionSize), market.szDecimals), reduceOnly: true, kind: { limit: { tif: "Ioc" } } };
}

/* ------------------------------------------------------- Scalp Guard -- */

export type GuardSettings = Readonly<{
  /** The largest position on one market, in dollars of its value; null — no limit. */
  maxPositionUsd: number | null;
  /** The largest of all positions together. */
  maxTotalUsd: number | null;
  /** The loss of a day (closed results and fees since local midnight) after which «Quick trading» waits for tomorrow. */
  maxDayLossUsd: number | null;
  /** New orders a minute, whatever places them. */
  maxOrdersPerMinute: number | null;
  /** Losing trades in a row after which «Quick trading» pauses; null — never. */
  lossStreak: number | null;
  cooldownMinutes: number;
  /** The widest spread an order at the market may go into, in percent of the middle; null — any. */
  maxSpreadPct: number | null;
  /** An order worth more than this share of the account, in percent, is held before it goes; null — never. */
  holdOverPct: number | null;
}>;

export const GUARD_DEFAULT: GuardSettings = {
  maxPositionUsd: null,
  maxTotalUsd: null,
  maxDayLossUsd: null,
  maxOrdersPerMinute: 30,
  lossStreak: 3,
  cooldownMinutes: 5,
  maxSpreadPct: 0.1,
  holdOverPct: 25,
};

/** How long a large order is held before it goes (400 ms). */
export const HOLD_MS = 400;
/** «Quick trading» turns itself off after this long without the person touching the terminal. */
export const QUICK_IDLE_MS = 60_000;

/**
 * How long «Quick trading» waits for a touch before it turns itself off, in minutes — or 0: never by the clock, only
 * when the terminal loses the person's attention (another application, a hidden tab, Esc, stale data still turn it off).
 */
export const QUICK_IDLE_CHOICES = [1, 5, 15, 0] as const;
export type QuickIdle = (typeof QUICK_IDLE_CHOICES)[number];
export const QUICK_IDLE_DEFAULT: QuickIdle = 1;

export function sanitizeQuickIdle(raw: unknown): QuickIdle {
  return (QUICK_IDLE_CHOICES as readonly unknown[]).includes(raw) ? (raw as QuickIdle) : QUICK_IDLE_DEFAULT;
}

/** The idle span in ms, or null when only the focus turns it off. */
export function quickIdleMs(idle: QuickIdle): number | null {
  return idle === 0 ? null : idle * 60_000;
}

/**
 * Where a person stands before the book can trade, in the order they meet it: the venue answers, the wallet is in,
 * the account is read, there is money on Hyperliquid, the trading key is approved, Ryntra's fee is approved.
 */
export type TradeStep = "unavailable" | "paused" | "signIn" | "loading" | "unreadable" | "topUp" | "key" | "fee" | "ready";

/** What a click on the book lacks before it trades — said where it was clicked, never a silent click. */
export type BookLack = Exclude<TradeStep, "ready"> | "touch" | "quickOff" | "DAY_LOSS" | "COOLDOWN" | "NO_DATA";

export function bookLack(input: Readonly<{ pointer: string; step: TradeStep; quickOn: boolean; quickBlocked: "DAY_LOSS" | "COOLDOWN" | "NO_KEY" | "NO_DATA" | null }>): BookLack | null {
  /* A finger has no hover: it never sees what its tap would do, so the book trades by mouse only. */
  if (input.pointer !== "mouse") return "touch";
  if (input.step !== "ready") return input.step;
  if (input.quickOn) return null;
  if (input.quickBlocked === "DAY_LOSS" || input.quickBlocked === "COOLDOWN" || input.quickBlocked === "NO_DATA") return input.quickBlocked;
  return "quickOff";
}
export const COOLDOWN_CHOICES = [1, 5, 15, 30, 60] as const;

/** A limit within its range: past an end, that end — a limit set too strict is kept strict, never dropped to «none». */
const amount = (value: unknown, min: number, max: number): number | null => (typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.min(max, Math.max(min, value)) : null);

/** What the browser kept of the guard: anything unknown takes the default; an empty field is «no limit». */
export function sanitizeGuard(raw: unknown): GuardSettings {
  const value = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const or = <T>(key: keyof GuardSettings, read: T | null): T | null => (key in value ? (value[key] === null ? null : read) : (GUARD_DEFAULT[key] as T | null));
  const streak = amount(value.lossStreak, 1, 20);
  return {
    maxPositionUsd: or("maxPositionUsd", amount(value.maxPositionUsd, MIN_ORDER_USD, 100_000_000)),
    maxTotalUsd: or("maxTotalUsd", amount(value.maxTotalUsd, MIN_ORDER_USD, 100_000_000)),
    maxDayLossUsd: or("maxDayLossUsd", amount(value.maxDayLossUsd, 1, 100_000_000)),
    maxOrdersPerMinute: or("maxOrdersPerMinute", amount(value.maxOrdersPerMinute, 1, 600)),
    lossStreak: or("lossStreak", streak === null ? null : Math.round(streak)),
    cooldownMinutes: (COOLDOWN_CHOICES as readonly unknown[]).includes(value.cooldownMinutes) ? (value.cooldownMinutes as number) : GUARD_DEFAULT.cooldownMinutes,
    maxSpreadPct: or("maxSpreadPct", amount(value.maxSpreadPct, 0.001, 10)),
    holdOverPct: or("holdOverPct", amount(value.holdOverPct, 1, 1_000)),
  };
}

/* The start of the local day a moment falls in lives with the day limit (`day-limit.ts`): the same name here. */
export { dayStart };

/** What the day's trades came to: closed results less both fees, since the day began. Above zero — made. */
export function dayResult(fills: readonly PerpFill[], since: number): number {
  let sum = 0;
  for (const fill of fills) if (fill.time >= since) sum += fill.closedPnl - fill.fee - fill.builderFee;
  return sum;
}

/**
 * Losing trades in a row, newest back: the fills of one order are one trade,
 * a trade that closed nothing is skipped, the first that made money ends the
 * count. Returns the count and when the newest losing trade was.
 */
export function lossesInRow(fills: readonly PerpFill[]): Readonly<{ count: number; lastAt: number | null }> {
  const byOrder = new Map<number, { result: number; closed: boolean; time: number }>();
  for (const fill of fills) {
    const entry = byOrder.get(fill.orderId) ?? { result: 0, closed: false, time: 0 };
    entry.result += fill.closedPnl - fill.fee - fill.builderFee;
    entry.closed ||= fill.closedPnl !== 0;
    entry.time = Math.max(entry.time, fill.time);
    byOrder.set(fill.orderId, entry);
  }
  const trades = [...byOrder.values()].filter((entry) => entry.closed).sort((a, b) => b.time - a.time);
  let count = 0;
  let lastAt: number | null = null;
  for (const trade of trades) {
    if (trade.result >= 0) break;
    count += 1;
    lastAt ??= trade.time;
  }
  return { count, lastAt };
}

export type GuardState = Readonly<{
  /** The day's result so far, in dollars. */
  day: number;
  /** The day's loss reached the limit: «Quick trading» waits until this moment (the next local midnight). */
  lockedUntil: number | null;
  streak: number;
  /** Losses in a row reached the limit: a pause until this moment. */
  coolingUntil: number | null;
}>;

export function guardState(settings: GuardSettings, fills: readonly PerpFill[], now: number, offsetMinutes: number): GuardState {
  const start = dayStart(now, offsetMinutes);
  const day = dayResult(fills, start);
  const lockedUntil = settings.maxDayLossUsd !== null && day <= -settings.maxDayLossUsd ? start + 86_400_000 : null;
  const losses = lossesInRow(fills);
  const until = settings.lossStreak !== null && losses.count >= settings.lossStreak && losses.lastAt !== null ? losses.lastAt + settings.cooldownMinutes * 60_000 : null;
  return { day, lockedUntil, streak: losses.count, coolingUntil: until !== null && until > now ? until : null };
}

/** Why «Quick trading» may not turn on now, or null. */
export function quickBlocked(state: GuardState, now: number): "DAY_LOSS" | "COOLDOWN" | null {
  if (state.lockedUntil !== null && now < state.lockedUntil) return "DAY_LOSS";
  if (state.coolingUntil !== null && now < state.coolingUntil) return "COOLDOWN";
  return null;
}

/** Whether an order of this value must be held before it goes. Unknown account value — every order above $10 000 is held. */
export function needsHold(valueUsd: number, accountValue: number | null, holdOverPct: number | null): boolean {
  if (holdOverPct === null || !positive(valueUsd)) return false;
  if (!positive(accountValue)) return valueUsd > 10_000;
  return valueUsd > (accountValue * holdOverPct) / 100;
}

/** The spread as a share of the middle, or null. */
export function spreadShare(bestBid: number | null, bestAsk: number | null): number | null {
  if (!positive(bestBid) || !positive(bestAsk) || bestAsk <= bestBid) return null;
  return (bestAsk - bestBid) / ((bestAsk + bestBid) / 2);
}

/** An open order as the scope of «Cancel all» and the panic reads it. */
export type ScopeOrder = Readonly<{
  coin: string;
  oid: number;
  reduceOnly?: boolean;
  triggerPrice?: number | null;
  type?: string;
  positionTpsl?: boolean;
}>;

/**
 * An order that guards a position held: a TP, an SL, a trailing stop or a
 * limit that only reduces it — every exit the person set — on a market where
 * the account holds a position. One left behind on a flat market guards
 * nothing and goes with the rest.
 */
export function guardsPosition(order: ScopeOrder, held: ReadonlySet<string>): boolean {
  return held.has(order.coin) && (order.reduceOnly === true || order.positionTpsl === true);
}

/**
 * The positions an order is weighed against. Until the account is read, every
 * market with an order counts as held: an exit that may guard a position is
 * never taken blind.
 */
export function positionsOrUnread(
  positions: readonly Readonly<{ coin: string; size: number }>[] | null,
  orders: readonly Readonly<{ coin: string }>[],
): readonly Readonly<{ coin: string; size: number }>[] {
  return positions ?? orders.map((order) => ({ coin: order.coin, size: 1 }));
}

/** The markets an account holds a position on. */
export function heldMarkets(positions: readonly Readonly<{ coin: string; size: number }>[]): ReadonlySet<string> {
  return new Set(positions.filter((position) => position.size !== 0).map((position) => position.coin));
}

/**
 * What «Cancel all» does, said before the click: every open order of the
 * account on every market — but the TP, SL and trailing stops that guard a
 * position held, which stay. Taking a position's protection away is never a
 * side effect of tidying the book; each is cancelled on its own row.
 */
export type CancelAllScope<T extends ScopeOrder = ScopeOrder> = Readonly<{
  cancels: readonly T[];
  /** Guards of positions held, left standing. */
  kept: readonly T[];
  /** The markets the cancels touch, in the order first seen. */
  markets: readonly string[];
}>;

export function cancelAllScope<T extends ScopeOrder>(orders: readonly T[], positions: readonly Readonly<{ coin: string; size: number }>[]): CancelAllScope<T> {
  const held = heldMarkets(positions);
  const cancels: T[] = [];
  const kept: T[] = [];
  for (const order of orders) (guardsPosition(order, held) ? kept : cancels).push(order);
  return { cancels, kept, markets: [...new Set(cancels.map((order) => order.coin))] };
}

/**
 * Orders the panic sends: every open order of every market cancelled, and every position closed at the market. The
 * TP, SL and trailing stops of a position held are not in the first cancel: they go in `guards`, cancelled only once
 * their position is closed — a position the panic could not close keeps its protection.
 */
export type PanicPlan = Readonly<{
  cancels: readonly Readonly<{ asset: number; coin: string; oid: number }>[];
  closes: readonly IntentOrder[];
  /** Guards of positions held: cancelled after the close, only for the markets closed whole. */
  guards: readonly Readonly<{ asset: number; coin: string; oid: number }>[];
  /** Positions whose market or price is unknown: said, never skipped silently. */
  missing: readonly string[];
}>;

export function panicPlan(
  orders: readonly ScopeOrder[],
  positions: readonly Readonly<{ coin: string; size: number }>[],
  marketOf: (coin: string) => TicketMarket | null,
  midOf: (coin: string) => number | null,
  slippage: number,
): PanicPlan {
  const held = heldMarkets(positions);
  const cancels: { asset: number; coin: string; oid: number }[] = [];
  const guards: { asset: number; coin: string; oid: number }[] = [];
  const missing = new Set<string>();
  for (const order of orders) {
    const market = marketOf(order.coin);
    if (!market) missing.add(order.coin);
    else (guardsPosition(order, held) ? guards : cancels).push({ asset: market.asset, coin: market.coin, oid: order.oid });
  }
  const closes: IntentOrder[] = [];
  for (const position of positions) {
    if (!position.size) continue;
    const market = marketOf(position.coin);
    const mid = midOf(position.coin);
    const order = market && mid ? closeOrder(market, position.size, mid, slippage) : null;
    if (order) closes.push(order);
    else missing.add(position.coin);
  }
  return { cancels, closes, guards, missing: [...missing] };
}
