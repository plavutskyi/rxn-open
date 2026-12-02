/**
 * «Follow», part 1: the arithmetic of copying («Copy a leader»). A person
 * repeats an agent or a trader with a budget of their own, from their own Hyperliquid account, under their own mandate.
 * Only numbers live here: nothing fetches, signs or sends, and nothing here knows the mandate v2, the bots' rules or a
 * screen — wiring them is done elsewhere.
 *
 * - **The size** (`copyPlan`). A leader's fill is cut into what it closes and what it opens (`leaderLegs`, from the
 *   leader's position before it — Hyperliquid's `startPosition`). What it opens is copied at the budget's share of the
 *   leader's capital (`copyRatio`: the follower's budget ÷ the leader's account value), in coins, cut down to the market's
 *   lot (`szDecimals`, as `wireSize` cuts) — never rounded up — and refused under Hyperliquid's $10 (`MIN_ORDER_USD`) at
 *   the lower of the price now and the order's limit: a skip with its code, never a bigger order. What it closes is the
 *   same share of the follower's own position (the whole of it when the leader closed their whole position), reduce-only.
 * - **A way out is never stopped.** A close follows the leader whatever the price, the day or the limit; with nothing to
 *   close it does nothing (`NO_POSITION`) — **the leader's exit never becomes the follower's entry**. Only an opening asks
 *   the mandate.
 * - **The mandate's gates** (`CopyMandate`), in this order: the run stopped at its loss (`STOPPED`), a market not on the
 *   list (`MARKET`), the day's loss reached (`DAY_LOSS`), no capital to size by (`NO_CAPITAL`), **the leader closed before
 *   the follower opened** (`LEADER_CLOSED`: the leader holds nothing on that side any more — nothing opens), the price
 *   moved from the leader's fill by more than `maxMoveBps` either way (`PRICE_MOVED`), then the size (`BELOW_LOT`,
 *   `BELOW_MINIMUM`), the largest position (`POSITION`) and the leverage of all the copy holds over the budget
 *   (`LEVERAGE`). An opening's limit is the edge of the same band from the leader's fill, rounded inward to a price
 *   Hyperliquid takes: what the gate checked before the order, the book holds while it fills.
 * - **The fees before the signature** (`feeDrag`): a month's fees as a share of the budget, at T turns a month — the
 *   notional a month traded over the budget, each fill counted, an open and its close both (`turnsOf`; a follower turns as
 *   often as the leader, since every size is the same share) — a taker share, Hyperliquid's rates and the copy rate RXN's
 *   builder takes on every fill. The drag is T × (taker share × taker rate + maker share × maker rate + RXN's rate).
 * - **The follower's books** (`followBook`), in micro-USDC: the copy's value is what it closed less every fee plus its
 *   funding, and what is open at the mark after each step; its high-water mark from 0; the deepest fall from it, since the
 *   start and since the day began (what was lost stays lost — as the mandate v2 counts, `deepestFall`).
 * - **The author's share** — only of RXN's fee, and only on a fill after which the copy stands **above** its high-water
 *   mark, after fees and funding; each fill's share rounded down. A fill that leaves the copy at or under its best pays the
 *   author nothing. **That mark is the copy's best after fees** (`authorHighMicro`): it moves only on a step that carries a
 *   fee — a fill as Hyperliquid wrote it — never on a look at the price alone, or a result whose fees are not read yet;
 *   else the look before a fill would always stand higher than the fill after its fee.
 * - **The stop** (`copyStop`): once the deepest fall reaches the mandate's most loss, the copy opens nothing more and
 *   closes everything it holds, reduce-only (`closeAll` — the same orders «Stop all and close» sends for a copy: its own
 *   coins, never the account's). A gap or an outage can lose more: the exchange does not hold this limit.
 * - **One order of the leader is one fill to copy** (`leaderOrders`): an order filled in parts — one taker against several
 *   resting orders — is read as one, its parts added and its price their average, so the copy sends one order and the
 *   minimum and the hour's pace are asked once, not once a part.
 * - **A way out alone** (`closeLeg`): the close a leader's fill asks of the follower needs the follower's own position and
 *   a price to send at — never the mandate, the leader's capital or the leader's position now.
 * - **A way out kept until it fills** (`exitOwed`, `exitOrder`): what the leader's exits ask of the copy is a close it owes
 *   on that market, in coins, sent again until it fills. A part worth under Hyperliquid's $10 closes everything the copy
 *   holds there; under $10 even whole, it goes only as the account's whole position — beside coins of the person's own
 *   Hyperliquid takes no such order (`DUST`), and that is said, never hidden.
 *
 * The copy rate («Follow», 5 bps in the research) and the author's share are set by the deployment: parameters, never
 * constants here.
 *
 * Pure, no words. Relative imports only: `node --test` imports this module directly.
 */

import { HYPERLIQUID_PERP_BUILDER_CAP_TENTHS_BPS, MARKET_CLOSE_SLIPPAGE, MIN_ORDER_USD, marketLimitPrice, wirePrice, wireSize } from "./market.ts";

const BPS = 10_000;
/** Coins closer than this are the same position: sizes come from strings of at most 8 decimals. */
const EPS = 1e-9;
const PERP_MAX_DECIMALS = 6;

/** A month in the drag: 30 days. */
export const COPY_MONTH_DAYS = 30;
/** The highest copy rate a fill can carry: Hyperliquid's own ceiling for a builder on perps, 10 bps. */
export const COPY_RATE_CAP_BPS = HYPERLIQUID_PERP_BUILDER_CAP_TENTHS_BPS / 10;

const finite = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);
const positive = (n: unknown): n is number => finite(n) && n > 0;
const atLeast0 = (n: unknown): n is number => finite(n) && n >= 0;
const sign = (n: number): -1 | 0 | 1 => (n > EPS ? 1 : n < -EPS ? -1 : 0);
/** Coins cut down to the market's lot, as a number. */
const lotDown = (coins: number, szDecimals: number): number => Number(wireSize(coins, szDecimals));

/* ------------------------------------------------------------ the leader's fill -- */

/** One fill of the leader as Hyperliquid writes it: the coin, the side, the price, the coins, the position before it. */
export type LeaderFill = Readonly<{
  coin: string;
  isBuy: boolean;
  price: number;
  /** Coins, above zero (`sz`). */
  size: number;
  /** The leader's position on the coin just before this fill, signed: long above zero (`startPosition`). */
  startPosition: number;
}>;

export type LeaderLegs = Readonly<{
  /** Coins of the leader's position the fill closed, and their share of it: 1 — the whole position. */
  closes: number;
  closedShare: number;
  /** The side of the position it closed, when it closed any. */
  closesLong: boolean | null;
  /** Coins it opened or added, and on which side: a flip («Long > Short») closes the one and opens the other. */
  opens: number;
  opensLong: boolean | null;
}>;

/** What a leader's fill closed and what it opened, from the position before it; null — not a fill. */
export function leaderLegs(fill: LeaderFill): LeaderLegs | null {
  if (!positive(fill.size) || !positive(fill.price) || !finite(fill.startPosition)) return null;
  const start = fill.startPosition;
  const held = sign(start);
  const way = fill.isBuy ? 1 : -1;
  const closes = held !== 0 && held !== way ? Math.min(fill.size, Math.abs(start)) : 0;
  const opens = fill.size - closes > EPS ? fill.size - closes : 0;
  const closedShare = closes > 0 ? (closes >= Math.abs(start) - EPS ? 1 : closes / Math.abs(start)) : 0;
  return {
    closes,
    closedShare,
    closesLong: closes > 0 ? held === 1 : null,
    opens,
    opensLong: opens > 0 ? way === 1 : null,
  };
}

/** A part of an order of the leader as it is read: the fill, when, a key of its own and the order it filled (null — not said). */
export type LeaderPart = LeaderFill & Readonly<{ time: number; key: string; order: number | string | null }>;

/** An order of the leader as the copy takes it: its parts as one fill, the keys of every part, the time of the last. */
export type LeaderOrder<T extends LeaderPart = LeaderPart> = T & Readonly<{ keys: readonly string[] }>;

/**
 * The leader's fills as the orders they filled, in time order: parts of one order — the same order, market and side, each
 * starting where the one before left the position — are one fill of their summed size at their average price, from the
 * position before the first. A fill with no order named, or one another fill came between, stays its own.
 */
export function leaderOrders<T extends LeaderPart>(parts: readonly T[]): readonly LeaderOrder<T>[] {
  const out: LeaderOrder<T>[] = [];
  const last = new Map<string, number>();
  const ordered = parts.map((part, i) => ({ part, i })).sort((a, b) => a.part.time - b.part.time || a.i - b.i);
  for (const { part } of ordered) {
    const at = last.get(part.coin);
    const before = at === undefined ? null : out[at]!;
    const way = part.isBuy ? 1 : -1;
    const joins =
      before !== null &&
      part.order !== null &&
      before.order === part.order &&
      before.isBuy === part.isBuy &&
      positive(part.size) &&
      positive(part.price) &&
      Math.abs(before.startPosition + way * before.size - part.startPosition) <= EPS * Math.max(1, Math.abs(part.startPosition));
    if (joins) {
      const size = before.size + part.size;
      out[at!] = { ...before, size, price: (before.price * before.size + part.price * part.size) / size, time: Math.max(before.time, part.time), keys: [...before.keys, part.key] };
      continue;
    }
    last.set(part.coin, out.length);
    out.push({ ...part, keys: [part.key] });
  }
  return out;
}

/** The share of the leader a follower copies: their budget over the leader's capital; null — either is not known. */
export function copyRatio(budgetUsd: number, leaderCapitalUsd: number): number | null {
  return positive(budgetUsd) && positive(leaderCapitalUsd) ? budgetUsd / leaderCapitalUsd : null;
}

/** How far the price now is from the leader's fill, in bps, signed: above zero — against the follower (dearer to buy, cheaper to sell). */
export function moveBps(leaderPrice: number, isBuy: boolean, priceNow: number): number {
  if (!positive(leaderPrice) || !positive(priceNow)) return Number.NaN;
  const up = ((priceNow - leaderPrice) / leaderPrice) * BPS;
  return isBuy ? up : -up;
}

/**
 * The edge of the band an opening may fill in: `bps` from the leader's price against the follower — above it for a buy,
 * below it for a sell — rounded **inward** (toward the leader's price) to a price Hyperliquid takes: at most five
 * significant figures and `6 − szDecimals` decimals, a whole number always.
 */
export function bandLimit(leaderPrice: number, isBuy: boolean, bps: number, szDecimals: number): string {
  if (!positive(leaderPrice) || !atLeast0(bps) || bps >= BPS) throw new Error("copy: no band without a price and a width under 100 %.");
  const raw = leaderPrice * (isBuy ? 1 + bps / BPS : 1 - bps / BPS);
  const decimals = Math.max(0, Math.min(4 - Math.floor(Math.log10(raw)), PERP_MAX_DECIMALS - szDecimals));
  const factor = 10 ** decimals;
  const edge = isBuy ? Math.floor(raw * factor + EPS) / factor : Math.ceil(raw * factor - EPS) / factor;
  return wirePrice(edge, szDecimals);
}

/* ------------------------------------------------------------ the mandate -- */

/** What the follower signed for this copy. Every sum in dollars. */
export type CopyMandate = Readonly<{
  /** The markets it may open on: a coin as Hyperliquid names it («ETH», «xyz:TSLA»). */
  markets: readonly string[];
  /** The most the copy may hold, all its positions at the price now, over the budget. */
  maxLeverage: number;
  /** The day's deepest fall that stops opening until the next day. */
  dayLossUsd: number;
  /** The largest position on one market, at the price now. */
  maxPositionUsd: number;
  /** How far the price may have moved from the leader's fill, either way, for an opening to go; also its limit. */
  maxMoveBps: number;
  /** The deepest fall from the copy's high-water mark that stops it: everything closes. */
  maxLossUsd: number;
}>;

/** Why a mandate cannot be copied under; null — it can. */
export function copyMandateProblem(m: CopyMandate): "MARKETS" | "LEVERAGE" | "DAY_LOSS" | "POSITION" | "MOVE" | "LOSS" | null {
  if (!Array.isArray(m.markets) || m.markets.length === 0 || m.markets.some((coin) => typeof coin !== "string" || coin === "" || coin === "*")) return "MARKETS";
  if (!positive(m.maxLeverage)) return "LEVERAGE";
  if (!positive(m.dayLossUsd)) return "DAY_LOSS";
  if (!positive(m.maxPositionUsd)) return "POSITION";
  if (!atLeast0(m.maxMoveBps) || m.maxMoveBps >= BPS) return "MOVE";
  if (!positive(m.maxLossUsd)) return "LOSS";
  return null;
}

/** The copy as it stands when the leader's fill reaches it. */
export type FollowerNow = Readonly<{
  budgetUsd: number;
  /** The copy's position on this fill's coin, signed coins. */
  held: number;
  /** Every position of the copy at the price now, this coin's included, in dollars. */
  heldNotionalUsd: number;
  /** The deepest falls of `followBook`, in dollars: since the day began, and since the copy started. */
  dayLostUsd: number;
  lostUsd: number;
}>;

/** The market the follower trades now: the lot and the price an order is sized at (the middle of the book). */
export type CopyMarket = Readonly<{ szDecimals: number; price: number }>;

export type CopyInput = Readonly<{
  fill: LeaderFill;
  /** The leader's account value when the fill happened. */
  leaderCapitalUsd: number;
  /** The leader's position on the coin when the follower would send, signed. */
  leaderNow: number;
  market: CopyMarket;
  follower: FollowerNow;
  mandate: CopyMandate;
}>;

export const COPY_SKIPS = [
  "STOPPED",
  "MARKET",
  "DAY_LOSS",
  "NO_CAPITAL",
  "LEADER_CLOSED",
  "PRICE_MOVED",
  "BELOW_LOT",
  "BELOW_MINIMUM",
  "POSITION",
  "LEVERAGE",
  "NO_POSITION",
] as const;
export type CopySkip = (typeof COPY_SKIPS)[number];

/** An order the copy would send: Hyperliquid's strings and the numbers behind them. IOC: copying takes. */
export type CopyOrder = Readonly<{
  coin: string;
  isBuy: boolean;
  /** As Hyperliquid takes them. */
  size: string;
  limitPrice: string;
  reduceOnly: boolean;
  /** The coins, and their worth at the price now. */
  coins: number;
  notionalUsd: number;
}>;

export type CopyLeg = Readonly<{ order: CopyOrder; skip: null }> | Readonly<{ order: null; skip: CopySkip }>;

export type CopyPlan = Readonly<{
  /** The share of the leader copied; null — the capital is not known. */
  ratio: number | null;
  /** The price now from the leader's fill, signed against the follower (`moveBps`). */
  moveBps: number;
  /** What the fill closed, copied; null — it closed nothing. */
  close: CopyLeg | null;
  /** What it opened, copied; null — it opened nothing. */
  open: CopyLeg | null;
}>;

const skip = (code: CopySkip): CopyLeg => ({ order: null, skip: code });

/** A reduce-only order at the market of `coins` already cut to the lot. */
function reduceOrder(coin: string, isBuy: boolean, coins: number, market: CopyMarket): CopyOrder {
  return {
    coin,
    isBuy,
    size: wireSize(coins, market.szDecimals),
    limitPrice: marketLimitPrice(market.price, isBuy, market.szDecimals, MARKET_CLOSE_SLIPPAGE),
    reduceOnly: true,
    coins,
    notionalUsd: coins * market.price,
  };
}

function closeLegOf(legs: LeaderLegs, coin: string, held: number, market: CopyMarket): CopyLeg | null {
  if (!(legs.closes > 0)) return null;
  const ours = sign(held) === (legs.closesLong ? 1 : -1);
  if (!ours) return skip("NO_POSITION");
  const all = Math.abs(held);
  const coins = legs.closedShare === 1 ? lotDown(all, market.szDecimals) : lotDown(legs.closedShare * all, market.szDecimals);
  if (coins <= 0) return skip("BELOW_LOT");
  return { skip: null, order: reduceOrder(coin, held < 0, Math.min(coins, all), market) };
}

/**
 * The close a leader's fill asks of the follower, alone: the same share of the follower's own position on that market
 * (`held`, signed coins), reduce-only, at the market from `market.price` — the middle of the book, or the leader's own
 * fill price when the book is not read. Nothing of the mandate, the leader's capital or the leader's position now is asked:
 * a way out never waits for what only an opening needs. Null — the fill closed nothing, or cannot be read.
 */
export function closeLeg(fill: LeaderFill, held: number, market: CopyMarket): CopyLeg | null {
  const legs = leaderLegs(fill);
  if (!legs || !finite(held) || !positive(market.price) || !Number.isInteger(market.szDecimals) || market.szDecimals < 0) return null;
  return closeLegOf(legs, fill.coin, held, market);
}

/* ------------------------------------------------------------ a close the copy owes -- */

/**
 * A close the copy owes on a market after its leader's exits, kept until it fills: the side of the copy's own position it
 * closes (`long`) and the coins of it still to close. Coins, never «all»: an opening copied after the exit is not swept
 * by it.
 */
export type CopyExit = Readonly<{ long: boolean; coins: number }>;

/**
 * What a leader's fill adds to the close the copy owes on its market (`owed`, null — none): the same share of what the
 * copy holds there and does not owe yet — all it holds, when the leader closed their whole position. `held` — the copy's
 * own position, signed coins. A fill that closed nothing leaves `owed` as it was; one that closed the side the copy does
 * not hold adds nothing — **the leader's exit never becomes the follower's entry** — and a close owed on the other side
 * is no longer one: the copy holds that side no more.
 */
export function exitOwed(fill: LeaderFill, held: number, owed: CopyExit | null): CopyExit | null {
  const legs = leaderLegs(fill);
  if (!legs || !(legs.closes > 0) || !finite(held)) return owed;
  const long = legs.closesLong === true;
  if (sign(held) !== (long ? 1 : -1)) return owed;
  const before = owed && owed.long === long ? owed : null;
  const all = Math.abs(held);
  if (legs.closedShare === 1) return { long, coins: all };
  const owes = Math.min(all, Math.max(0, before?.coins ?? 0));
  return { long, coins: owes + legs.closedShare * (all - owes) };
}

/** Why a close the copy owes cannot go now: a part under $10 beside coins of the person's own (`DUST`). */
export type ExitSkip = "DUST";

/**
 * The order a close the copy owes sends now, reduce-only at the market from `market.price`: `owed.coins` of the copy's own
 * position (`held`, signed), never more than it holds, cut down to the lot.
 *
 * - **A part worth under Hyperliquid's $10 does not go alone**, nor one under the lot: everything the copy holds there goes
 *   instead — a way out is never lost to the minimum.
 * - **Under $10 even whole**, it goes only as the account's whole position there (`venue`, signed; null — not read, and
 *   it is tried): Hyperliquid lets a position close whole, never a part under $10. Beside coins of the person's own it
 *   cannot go — `DUST`, said in words by the page; the copy's stop still stands for it.
 *
 * Null — nothing left to close: the copy holds nothing on that side, or less than a lot.
 */
export function exitOrder(input: Readonly<{ coin: string; owed: CopyExit; held: number; venue: number | null; market: CopyMarket }>): Readonly<{ order: CopyOrder; skip: null }> | Readonly<{ order: null; skip: ExitSkip }> | null {
  const { coin, owed, held, market } = input;
  if (!finite(held) || !positive(market.price) || !Number.isInteger(market.szDecimals) || market.szDecimals < 0) throw new Error("copy: a close needs the copy's position, a price and the lot.");
  if (sign(held) !== (owed.long ? 1 : -1)) return null;
  const whole = lotDown(Math.abs(held), market.szDecimals);
  if (whole <= 0) return null;
  const isBuy = !owed.long;
  const part = Math.min(whole, lotDown(Math.max(0, owed.coins), market.szDecimals));
  if (part > 0 && part * market.price >= MIN_ORDER_USD - EPS) return { order: reduceOrder(coin, isBuy, part, market), skip: null };
  if (whole * market.price >= MIN_ORDER_USD - EPS) return { order: reduceOrder(coin, isBuy, whole, market), skip: null };
  const half = 10 ** -market.szDecimals / 2;
  const alone = input.venue === null || !finite(input.venue) || (sign(input.venue) === sign(held) && Math.abs(input.venue) < whole + half);
  return alone ? { order: reduceOrder(coin, isBuy, whole, market), skip: null } : { order: null, skip: "DUST" };
}

/**
 * What a follower sends for one fill of the leader: the close leg first (a share of the follower's own position,
 * reduce-only, never asked), then the open leg (the budget's share of what the leader opened, through every gate of
 * the mandate). Null — the fill or the mandate cannot be read.
 */
export function copyPlan(input: CopyInput): CopyPlan | null {
  const { fill, market, follower, mandate } = input;
  const legs = leaderLegs(fill);
  if (!legs || copyMandateProblem(mandate) || !positive(market.price) || !Number.isInteger(market.szDecimals) || market.szDecimals < 0) return null;
  if (!finite(follower.held) || !finite(input.leaderNow) || !atLeast0(follower.heldNotionalUsd) || !finite(follower.dayLostUsd) || !finite(follower.lostUsd)) return null;
  const ratio = copyRatio(follower.budgetUsd, input.leaderCapitalUsd);
  const moved = moveBps(fill.price, fill.isBuy, market.price);
  let held = follower.held;

  const close = closeLegOf(legs, fill.coin, held, market);
  if (close?.order) held = held < 0 ? Math.min(0, held + close.order.coins) : Math.max(0, held - close.order.coins);

  let open: CopyLeg | null = null;
  if (legs.opens > 0) {
    const long = legs.opensLong === true;
    const leaderSide = sign(input.leaderNow) === (long ? 1 : -1);
    if (follower.lostUsd >= mandate.maxLossUsd - EPS) open = skip("STOPPED");
    else if (!mandate.markets.includes(fill.coin)) open = skip("MARKET");
    else if (follower.dayLostUsd >= mandate.dayLossUsd - EPS) open = skip("DAY_LOSS");
    else if (ratio === null) open = skip("NO_CAPITAL");
    else if (!leaderSide) open = skip("LEADER_CLOSED");
    else if (Math.abs(moved) > mandate.maxMoveBps + EPS) open = skip("PRICE_MOVED");
    else {
      const coins = lotDown(ratio * legs.opens, market.szDecimals);
      const limitPrice = bandLimit(fill.price, long, mandate.maxMoveBps, market.szDecimals);
      const after = held + (long ? coins : -coins);
      const notionalUsd = coins * market.price;
      const exposure = follower.heldNotionalUsd - Math.abs(follower.held) * market.price + Math.abs(after) * market.price;
      if (coins <= 0) open = skip("BELOW_LOT");
      else if (coins * Math.min(market.price, Number(limitPrice)) < MIN_ORDER_USD - EPS) open = skip("BELOW_MINIMUM");
      else if (Math.abs(after) * market.price > mandate.maxPositionUsd + EPS) open = skip("POSITION");
      else if (exposure / follower.budgetUsd > mandate.maxLeverage + EPS) open = skip("LEVERAGE");
      else open = { skip: null, order: { coin: fill.coin, isBuy: long, size: wireSize(coins, market.szDecimals), limitPrice, reduceOnly: false, coins, notionalUsd } };
    }
  }

  return { ratio, moveBps: moved, close, open };
}

/* ------------------------------------------------------------ the fees before the signature -- */

export type FeeDragInput = Readonly<{
  budgetUsd: number;
  /** The notional a month trades over the budget: each fill counted — an open and its close are two turns. */
  turnsPerMonth: number;
  /** Of that notional, the share that takes from the book, 0 to 1. */
  takerShare: number;
  /** Hyperliquid's rates as fractions (0.00045 is 4.5 bps): the person's own, or the base ones before they are read. A maker rate may be below zero (a rebate). */
  takerRate: number;
  makerRate: number;
  /** RXN's copy rate on every fill, maker or taker, in bps: a parameter, never a constant here. */
  rxnBps: number;
}>;

export type FeeDrag = Readonly<{
  /** The notional of the month the fees are counted on. */
  volumeUsd: number;
  /** A month's fees in dollars — RXN's, Hyperliquid's, both — and the same as percent of the budget. */
  rxnUsd: number;
  exchangeUsd: number;
  totalUsd: number;
  rxnPct: number;
  exchangePct: number;
  totalPct: number;
}>;

/**
 * A month's fees of a copy before it is signed, as a share of the budget: T × (taker share × taker rate + maker share ×
 * maker rate + RXN's rate). Fees only: funding and the price are not here. Null — a number that cannot be.
 */
export function feeDrag(input: FeeDragInput): FeeDrag | null {
  const { budgetUsd, turnsPerMonth, takerShare, takerRate, makerRate, rxnBps } = input;
  if (!positive(budgetUsd) || !atLeast0(turnsPerMonth) || !atLeast0(takerShare) || takerShare > 1) return null;
  if (!atLeast0(takerRate) || !finite(makerRate) || makerRate > takerRate || !atLeast0(rxnBps) || rxnBps > COPY_RATE_CAP_BPS) return null;
  const volumeUsd = budgetUsd * turnsPerMonth;
  const exchangeRate = takerShare * takerRate + (1 - takerShare) * makerRate;
  const rxnUsd = (volumeUsd * rxnBps) / BPS;
  const exchangeUsd = volumeUsd * exchangeRate;
  const totalUsd = rxnUsd + exchangeUsd;
  return {
    volumeUsd,
    rxnUsd,
    exchangeUsd,
    totalUsd,
    rxnPct: (rxnUsd / budgetUsd) * 100,
    exchangePct: (exchangeUsd / budgetUsd) * 100,
    totalPct: (totalUsd / budgetUsd) * 100,
  };
}

/**
 * How many turns a month the leader traded: the notional of `days` over the leader's capital, to 30 days. A follower turns the
 * same — every size is the same share of the leader — less what the minimum and the gates skip. Null — not known.
 */
export function turnsOf(volumeUsd: number, capitalUsd: number, days: number): number | null {
  if (!atLeast0(volumeUsd) || !positive(capitalUsd) || !positive(days)) return null;
  return (volumeUsd / capitalUsd) * (COPY_MONTH_DAYS / days);
}

/* ------------------------------------------------------------ the follower's books -- */

/** One step of the copy, in micro-USDC: a fill (its closed result and fees) or a funding row, and what is open after it. */
export type BookStep = Readonly<{
  time: number;
  /** A fill's closed result, signed (Hyperliquid's `closedPnl`). */
  closedMicro?: number;
  /** Hyperliquid's own fee on the fill (below zero — a rebate) and RXN's builder fee on it. */
  exchangeFeeMicro?: number;
  rxnFeeMicro?: number;
  /** Funding received (above zero) or paid (below). */
  fundingMicro?: number;
  /** What every open position of the copy stands at, at the mark, right after this step: signed, 0 when flat. */
  openMicro: number;
}>;

/**
 * Where the books stood before the first step; all zero for a new copy. `authorHighMicro` — the best after fees the
 * author's share counts from (books kept before it: their high-water mark).
 */
export type BookStart = Readonly<{ realizedMicro: number; netMicro: number; highMicro: number; deepestMicro: number; authorHighMicro?: number }>;
export const BOOK_START: BookStart = { realizedMicro: 0, netMicro: 0, highMicro: 0, deepestMicro: 0, authorHighMicro: 0 };

export type BookRow = Readonly<{
  time: number;
  /** The copy's value after the step, from the start: realised less fees plus funding, and what is open at the mark. */
  netMicro: number;
  /** The high-water mark before the step, and whether the step left the copy above its best after fees (`authorHighMicro`). */
  highBeforeMicro: number;
  above: boolean;
  rxnFeeMicro: number;
  authorMicro: number;
}>;

export type FollowBook = Readonly<{
  realizedMicro: number;
  netMicro: number;
  highMicro: number;
  /** The deepest fall from the high-water mark: since the start, and from `dayFrom` on from the day's own best. */
  deepestMicro: number;
  dayDeepestMicro: number;
  /** RXN's fees on the steps, and the author's share of them. */
  rxnFeeMicro: number;
  authorMicro: number;
  rows: readonly BookRow[];
  /** To carry on with the next steps. */
  end: BookStart;
}>;

const whole = (n: unknown, what: string): number => {
  const v = n ?? 0;
  if (typeof v !== "number" || !Number.isSafeInteger(v)) throw new Error(`copy: ${what} must be whole micro-USDC, not ${String(n)}`);
  return v;
};

/** `amount × bps / 10,000`, rounded down, without a float: micro-USDC times basis points outgrows a double. */
const shareOf = (amount: number, bps: number) => Number((BigInt(amount) * BigInt(bps)) / BigInt(BPS));

/**
 * The copy's books from its steps, in time order: its value after fees and funding, its high-water mark from the start,
 * its deepest falls, and the author's share — `authorBps` of RXN's fee on a fill, only when that fill leaves the copy
 * above its best after fees (the high of the steps that carried a fee), rounded down a fill.
 */
export function followBook(steps: readonly BookStep[], opts: Readonly<{ authorBps: number; dayFrom?: number; start?: BookStart }>): FollowBook {
  const authorBps = opts.authorBps;
  if (!Number.isInteger(authorBps) || authorBps < 0 || authorBps > BPS) throw new Error(`copy: the author's share must be whole bps of RXN's fee, 0 to 10,000, not ${authorBps}`);
  const start = opts.start ?? BOOK_START;
  let realized = whole(start.realizedMicro, "the start");
  let net = whole(start.netMicro, "the start");
  let high = whole(start.highMicro, "the start");
  let deepest = whole(start.deepestMicro, "the start");
  let authorHigh = whole(start.authorHighMicro ?? start.highMicro, "the start");
  const dayFrom = opts.dayFrom ?? Number.POSITIVE_INFINITY;
  let dayHigh: number | null = null;
  let dayDeepest = 0;
  let rxnFee = 0;
  let author = 0;
  const rows: BookRow[] = [];
  const ordered = steps.map((step, i) => ({ step, i })).sort((a, b) => a.step.time - b.step.time || a.i - b.i);
  for (const { step } of ordered) {
    if (!finite(step.time)) throw new Error("copy: a step needs its time");
    if (step.time >= dayFrom && dayHigh === null) dayHigh = net;
    const fee = whole(step.rxnFeeMicro, "RXN's fee");
    if (fee < 0) throw new Error("copy: RXN's fee is never below zero");
    const exchangeFee = whole(step.exchangeFeeMicro, "Hyperliquid's fee");
    realized += whole(step.closedMicro, "a closed result") - exchangeFee - fee + whole(step.fundingMicro, "funding");
    net = realized + whole(step.openMicro, "the open result");
    /* Only a step with a fee in it — a fill as Hyperliquid wrote it — is measured against the best after fees, and moves it. */
    const fills = fee !== 0 || exchangeFee !== 0;
    const above = fills && net > authorHigh;
    const share = above && fee > 0 ? shareOf(fee, authorBps) : 0;
    if (fills) authorHigh = Math.max(authorHigh, net);
    rows.push({ time: step.time, netMicro: net, highBeforeMicro: high, above, rxnFeeMicro: fee, authorMicro: share });
    rxnFee += fee;
    author += share;
    high = Math.max(high, net);
    deepest = Math.max(deepest, high - net);
    if (dayHigh !== null) {
      dayHigh = Math.max(dayHigh, net);
      dayDeepest = Math.max(dayDeepest, dayHigh - net);
    }
  }
  return {
    realizedMicro: realized,
    netMicro: net,
    highMicro: high,
    deepestMicro: deepest,
    dayDeepestMicro: dayDeepest,
    rxnFeeMicro: rxnFee,
    authorMicro: author,
    rows,
    end: { realizedMicro: realized, netMicro: net, highMicro: high, deepestMicro: deepest, authorHighMicro: authorHigh },
  };
}

/* ------------------------------------------------------------ the stop -- */

/** A position the copy holds: the coin, its signed coins, the lot and the price now. */
export type CopyPosition = Readonly<{ coin: string; size: number; szDecimals: number; price: number }>;

export type CopyStop = Readonly<{
  stopped: boolean;
  /** The deepest fall so far and what is left of the mandate's most loss. */
  lostUsd: number;
  leftUsd: number;
  /** When stopped: a reduce-only close of every position, at the market. */
  closes: readonly CopyOrder[];
}>;

/**
 * A reduce-only close, at the market, of every position given — the copy's own coins (`size`), never what the account
 * holds beside them. A position with no price, or under the lot, draws no order.
 */
export function closeAll(positions: readonly CopyPosition[]): readonly CopyOrder[] {
  const closes: CopyOrder[] = [];
  for (const p of positions) {
    if (sign(p.size) === 0 || !positive(p.price)) continue;
    const isBuy = p.size < 0;
    const coins = lotDown(Math.abs(p.size), p.szDecimals);
    if (coins <= 0) continue;
    closes.push({
      coin: p.coin,
      isBuy,
      size: wireSize(coins, p.szDecimals),
      limitPrice: marketLimitPrice(p.price, isBuy, p.szDecimals, MARKET_CLOSE_SLIPPAGE),
      reduceOnly: true,
      coins,
      notionalUsd: coins * p.price,
    });
  }
  return closes;
}

/** Whether the copy reached its mandate's most loss — the deepest fall from its high-water mark — and, if so, what closes it. */
export function copyStop(lostUsd: number, maxLossUsd: number, positions: readonly CopyPosition[]): CopyStop {
  if (!finite(lostUsd) || !positive(maxLossUsd)) throw new Error("copy: a stop needs the loss and the mandate's most loss");
  const stopped = lostUsd >= maxLossUsd - EPS;
  return { stopped, lostUsd, leftUsd: Math.max(0, maxLossUsd - lostUsd), closes: stopped ? closeAll(positions) : [] };
}
