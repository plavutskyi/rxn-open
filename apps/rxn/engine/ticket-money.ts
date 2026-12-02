/**
 * The ticket's amount as the person's own money: what they put into a trade — the margin — and the position it
 * opens at the leverage, said beside it. The amount may also be typed as the position's value or in coins; whichever is
 * typed, the order that goes is the same: coins down to the market's lot, its value, its margin, its fee to open.
 *
 * A share of the balance (25 · 50 · 75 · 100 %) is that share of the free dollars as the person's money: 25 % of $1,000 is
 * $250 of their own money, $2,500 of position at 10×. Only where the share and the fee to open would ask more than the
 * balance holds is the money held lower: 100 % keeps the fee and the room for a fill off the middle inside the balance —
 * on a HIP-3 market, whose fee is dearer, the room grows with it.
 *
 * The leverage is a whole number from 1 to the market's own ceiling: more is held at the ceiling, and said (`capped`). A
 * position held above today's ceiling (one opened before the market's most was lowered) keeps its own leverage: its
 * leverage is the ceiling then, and the money is the margin an order on it takes.
 * The margin mode does not change the money: Hyperliquid asks the order's value over the leverage of an isolated order
 * and of a cross one alike, and the free dollars are what the account says it can put up. It changes what the order can
 * lose: an isolated order its margin, a cross one the account behind it (`lossCap`). A market that is isolated only is
 * isolated whatever is asked. Spot has no leverage: the money is the position, typed as money or as coins.
 *
 * Under Hyperliquid's least order ($10 of position) an order is said, never sent. Hyperliquid weighs that $10 at the
 * lower of the order's price and the mark, which may sit a little under the book's middle: the order is weighed so too,
 * and `minimumMoney` — the least of the person's own money that opens one at the leverage, at 10× about a dollar — is
 * never a cent short of it.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { leverageCeiling, MIN_ORDER_USD } from "./market.ts";

/** What the amount is typed in: the person's own money (the margin), the position's value, or coins. */
export type MoneyUnit = "money" | "usd" | "coin";

/** The units in the order the ticket offers them: the person's own money first. */
export const MONEY_UNITS: readonly MoneyUnit[] = ["money", "usd", "coin"];

/** Spot's units: no leverage, so the money is the position — money or coins. */
export const SPOT_UNITS: readonly MoneyUnit[] = ["money", "coin"];

/** The quick shares of the free dollars under the amount, in percent: each is that share as the person's own money. */
export const MONEY_SHARES = [25, 50, 75, 100] as const;

/**
 * The least room kept per dollar of the position where a share would fill the balance: a tenth of a percent — at 10× a
 * hundredth of the money. It covers the fee to open on a main market and a fill a little off the middle.
 */
export const MIN_ROOM = 0.001;

/** Room per dollar of the position for a market order filling off the middle, beyond its fee. */
export const PRICE_ROOM = 0.0003;

export type MoneyMarket = Readonly<{
  /** The leverage asked; spot has none. */
  leverage: number;
  /** The price the order is expected at: the middle of the book, or the limit. */
  price: number | null;
  /**
   * The mark: Hyperliquid weighs its least order at the lower of `price` and it. Absent while not read: `price` alone.
   */
  mark?: number | null;
  szDecimals: number;
  /**
   * The fee to open, as a fraction of the position: Hyperliquid's taker rate as this market scales it, plus RXN's. Null
   * while the account's rate is not read: the least room is kept, and the fee is not counted.
   */
  openRate?: number | null;
  /** The market's own most leverage: the leverage asked is held at it. Absent while the market is not read. */
  maxLeverage?: number | null;
  /**
   * The leverage of a position held on this market: one above the market's ceiling now (the market's most was lowered
   * after it opened) is the ceiling for an order on it. Absent with no position.
   */
  heldLeverage?: number | null;
  /** A perp (the default) or spot, which has no leverage. */
  kind?: "perp" | "spot";
  /** The margin mode asked; isolated by default. */
  margin?: "isolated" | "cross";
  /** A market that takes isolated margin only (some HIP-3 markets): isolated whatever is asked. */
  isolatedOnly?: boolean;
}>;

/** How the order holds its money: an isolated or a cross position, or spot coins bought outright. */
export type MoneyMode = "isolated" | "cross" | "spot";

export type MoneyOrder = Readonly<{
  /** Coins, down to the market's lot. */
  coins: number;
  /** The position's value at the price: coins × price. */
  valueUsd: number;
  /** The person's own money in it: the value over the leverage. */
  margin: number;
  /** The fee to open at `openRate`; 0 while the rate is not read. */
  fee: number;
  /** The leverage it opens at: whole, at least 1, at most the market's ceiling; 1 on spot. */
  leverage: number;
  /** The leverage asked was above the market's ceiling and is held at it. */
  capped: boolean;
  mode: MoneyMode;
  /** The most it can lose at its price: an isolated order its margin, spot its value; null for cross — the account backs it. */
  lossCap: number | null;
  /** Under Hyperliquid's least order ($10 of value at the lower of the price and the mark): said, never sent. */
  belowMinimum: boolean;
}>;

const positive = (value: number | null | undefined): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;

/** The leverage asked as Hyperliquid takes one: a whole number, at least 1; 1 on spot. */
const askedOf = (at: Pick<MoneyMarket, "leverage" | "kind">): number => (at.kind === "spot" || !Number.isFinite(at.leverage) ? 1 : Math.max(1, Math.floor(at.leverage)));

/**
 * The leverage the order opens at: the one asked, held at the market's ceiling — or at the leverage of a position held
 * above that ceiling, which an order on it keeps; 1 on spot.
 */
export function leverageIn(at: Pick<MoneyMarket, "leverage" | "maxLeverage" | "heldLeverage" | "kind">): number {
  const asked = askedOf(at);
  if (!positive(at.maxLeverage) || at.kind === "spot") return asked;
  const held = positive(at.heldLeverage) ? Math.floor(at.heldLeverage) : 0;
  return Math.min(asked, Math.max(leverageCeiling("", at.maxLeverage), held));
}

/** The price Hyperliquid weighs its least order at: the lower of the order's price and the mark, the price while the mark is not read. */
export function minimumPriceOf(at: Pick<MoneyMarket, "price" | "mark">): number | null {
  if (!positive(at.price)) return null;
  return positive(at.mark) ? Math.min(at.price, at.mark) : at.price;
}

/** The mode the order holds its money in: spot outright; a market isolated only, isolated; else the mode asked. */
export function moneyModeOf(at: Pick<MoneyMarket, "kind" | "margin" | "isolatedOnly">): MoneyMode {
  if (at.kind === "spot") return "spot";
  return at.isolatedOnly === true ? "isolated" : (at.margin ?? "isolated");
}

/** The units the amount may be typed in on this market: spot has no position apart from its money. */
export function unitsOf(at: Pick<MoneyMarket, "kind">): readonly MoneyUnit[] {
  return at.kind === "spot" ? SPOT_UNITS : MONEY_UNITS;
}

/** Down to whole lots: a hair of the float's error does not cost a whole lot. */
function lotsOf(coins: number, szDecimals: number): number {
  return Math.floor(coins * 10 ** szDecimals + 1e-9);
}

/** The room kept per dollar of the position where a share fills the balance: the fee to open and a fill off the middle, at least `MIN_ROOM`. */
export function roomOf(openRate: number | null | undefined): number {
  return Math.max(MIN_ROOM, (positive(openRate) ? openRate : 0) + PRICE_ROOM);
}

/** The order of `coins` at the market: down to the lot, its value, margin and fee. Null for nothing, or no price. */
export function orderOfCoins(coins: number | null, at: MoneyMarket): MoneyOrder | null {
  const { price, szDecimals } = at;
  if (!positive(coins) || !positive(price)) return null;
  const lots = lotsOf(coins, szDecimals);
  if (lots <= 0) return null;
  const cut = lots / 10 ** szDecimals;
  const leverage = leverageIn(at);
  const mode = moneyModeOf(at);
  const valueUsd = cut * price;
  const margin = valueUsd / leverage;
  return {
    coins: cut,
    valueUsd,
    margin,
    fee: positive(at.openRate) ? valueUsd * at.openRate : 0,
    leverage,
    capped: askedOf(at) > leverage,
    mode,
    lossCap: mode === "cross" ? null : margin,
    belowMinimum: cut * minimumPriceOf(at)! < MIN_ORDER_USD,
  };
}

/**
 * The order an amount typed in its unit stands for: the person's money times the leverage is the position; the position's
 * value or the coins are taken as they are (on spot the position's value is the money). Null while a figure it needs is
 * missing — nothing typed, no price.
 */
export function orderOfMoney(unit: MoneyUnit, value: number | null, at: MoneyMarket): MoneyOrder | null {
  if (!positive(value) || !positive(at.price)) return null;
  if (unit === "coin") return orderOfCoins(value, at);
  const valueUsd = unit === "money" ? value * leverageIn(at) : value;
  return orderOfCoins(valueUsd / at.price, at);
}

/**
 * The most of the free dollars that goes in as the person's money with the fee to open kept inside them: money plus the
 * room for the position never above what is free. Null without free dollars.
 */
export function moneyThatFits(available: number | null, at: MoneyMarket): number | null {
  if (!positive(available)) return null;
  return available / (1 + leverageIn(at) * roomOf(at.openRate));
}

/**
 * The person's money a share of the free dollars is, to the cent: `pct` of them — 25 % of $1,000 is $250 — held lower
 * only where the share and the fee to open would ask more than is free (`moneyThatFits`). What the field shows in the
 * money unit when a share is pressed. Null without free dollars, or a share in 1 … 100.
 */
export function moneyOfShare(pct: number, available: number | null, at: MoneyMarket): number | null {
  if (!positive(pct) || pct > 100 || !positive(available)) return null;
  const money = Math.min((available * pct) / 100, moneyThatFits(available, at)!);
  return Math.floor(money * 100 + 1e-9) / 100;
}

/** What a share of the free dollars opens: its money (`moneyOfShare`) as an order. Null where it cannot be said. */
export function orderOfShare(pct: number, available: number | null, at: MoneyMarket): MoneyOrder | null {
  return orderOfMoney("money", moneyOfShare(pct, available, at), at);
}

/**
 * The figure the field shows for an order in a unit — when the unit changes, or a share is pressed: money and the
 * position's value to the cent, coins as they are. The figure gives back the same order: typed again, it is the same
 * coins — the nearest cent where it does, else the cent above or below that does, else the figure as it is.
 */
export function moneyIn(unit: MoneyUnit, order: MoneyOrder, at: MoneyMarket): number {
  if (unit === "coin") return order.coins;
  const exact = unit === "money" ? order.margin : order.valueUsd;
  for (const cents of [Math.round(exact * 100), Math.ceil(exact * 100 - 1e-9), Math.floor(exact * 100 + 1e-9)]) {
    const figure = cents / 100;
    if (orderOfMoney(unit, figure, at)?.coins === order.coins) return figure;
  }
  return Number(exact.toPrecision(12));
}

/**
 * The least of the person's own money, to the cent, that opens a position of at least Hyperliquid's least order at the
 * leverage — what the ticket says beside an amount under it: at 10× on BTC about a dollar, at 1× ten. The coins are
 * weighed as Hyperliquid weighs them, at the lower of the price and the mark (`minimumPriceOf`), so the figure said is
 * never a cent short of what opens. Null without a price.
 */
export function minimumMoney(at: MoneyMarket): number | null {
  const weigh = minimumPriceOf(at);
  if (weigh === null || !positive(at.price)) return null;
  const leverage = leverageIn(at);
  const lot = 10 ** -at.szDecimals;
  let coins = Math.ceil((MIN_ORDER_USD / weigh) * 10 ** at.szDecimals - 1e-9) / 10 ** at.szDecimals;
  if (coins * weigh < MIN_ORDER_USD) coins += lot;
  let cents = Math.ceil(((coins * at.price) / leverage) * 100 - 1e-9);
  /* The cent that, typed as money, opens the least order: the float may need one more. */
  for (let i = 0; i < 3; i += 1) {
    const order = orderOfMoney("money", cents / 100, at);
    if (order && !order.belowMinimum) return cents / 100;
    cents += 1;
  }
  return cents / 100;
}
