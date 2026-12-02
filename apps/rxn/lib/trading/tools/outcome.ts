/**
 * A trade in an outcome market (HIP-4): buy Yes or No, or sell shares held — worked out before anything is
 * signed, and the order the engine sends for it. Pure: the ticket on the page, a proof on testnet and an agent through
 * MCP read the same figures.
 *
 * How Hyperliquid trades an outcome (its docs and the SDKs' recorded answers, 10.2026):
 * - **The order is Hyperliquid's ordinary `order`** on the side's id, `100000000 + 10 · outcome + side`, through the same
 *   RXN key and engine as a perp (`IntentEngine`: its preflight, ids, expiry, «never sent twice»). No leverage, no margin,
 *   no liquidation: a share is paid for in full, in the outcome's quote token (USDC), from the account's spot balance.
 * - **Betting No is buying the No side**, its own asset on the same merged book; selling needs the shares held — no
 *   reduce-only, no trigger orders on outcomes.
 * - **Prices** are a share's in the quote token, 0.00001 to 0.99999 on a tick of 0.00001; **sizes** are whole shares
 *   (`szDecimals` 0); **an order is worth at least 10** of the quote token (the engine's own minimum, `MIN_ORDER_USD`).
 * - **A share pays 1** when its side wins and nothing when it loses, by itself at settlement — no claim. The winner's
 *   `Settlement` fill is charged as a sale that takes (the venue's fills, 11.2026).
 * - **Hyperliquid's fee** falls on sales and on a win's settlement: a buy pays none; a sale pays its spot rate times
 *   `scale + max(scale, 1)` of the outcome's deployer scale — at scale 1 about 0.14 % taking, 0.08 % resting at the base
 *   tier; where the list says no scale, 0.07 % and 0.04 % (the venue's fills and RXN's own on testnet, 11.2026).
 * - **RXN's fee — on a buy and on a sale, by the deployment's switch** (`engine/outcome-fee.ts`, `RXN_OUTCOME_BUY_FEE`).
 *   Builder codes on outcomes take the same approval as perps and spot, with a cap of 1 %, far above RXN's 0.05 %
 *   ceiling. Until mid-11.2026 Hyperliquid paid a builder on outcome sales only; from the end of 11.2026 it pays on buys
 *   too (its HIP-4 deployer docs: builder codes «can also be applied to buy orders for outcome orders»; mainnet's fills
 *   of 28–29.11.2026 carry a `builderFee` in USDC on thousands of outcome buys). With the switch off a buy carries the
 *   builder at 0 (`OUTCOME_BUY_TAGGED`: no fee quoted or asked, its volume still the builder's) and a sale pays 0.02 %;
 *   with it on, a buy and a sale both pay 0.05 % — the ceiling every person already approved, so nobody signs anything
 *   new — and a ceiling approved under it is charged as with the switch off. Post-only pays 0 either way. A buy's fee is
 *   paid in the quote token on top of the shares, so the dollars named cover both; a sale's comes out of what it brings.
 *   A settlement is no order and carries none.
 *
 * A market order is an immediate-or-cancel limit at the deepest price the book needs for the size, with a little room
 * (`OUTCOME_ROOM`): it fills now or not at all and never at a worse price than named. A buy's size is cut so that even
 * at that price it costs no more than the dollars typed.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import type { IntentOrder } from '../../../engine/intent.ts';
import { MIN_ORDER_USD } from '../../../engine/market.ts';
import { outcomeFeeTenths } from '../../../engine/outcome-fee.ts';
import { OUTCOME_SPOT_RATES, outcomeSaleRate, outcomeTickOf, type SellAllPlan } from '../../../engine/outcome-position.ts';
import { OUTCOME_ROOM, outcomeMarketFill, outcomeRoomPrice, outcomeWalk } from '../../../engine/outcome-walk.ts';
import type { DepthBook } from './quote.ts';

/** A side's coin and order id — the reading's own (`lib/predictions/hip4.ts`): `#` / `100000000` + `10 · outcome + side`. */
export { OUTCOME_COIN, outcomeAsset, outcomeCoin } from '../../predictions/hip4.ts';

/** Hyperliquid's bounds for an outcome's price and its tick, in the quote token per share. */
export const OUTCOME_MIN_PRICE = 0.00001;
export const OUTCOME_MAX_PRICE = 0.99999;
export const OUTCOME_TICK = 0.00001;
const TICKS = 100_000;
/** Shares are whole. */
export const OUTCOME_SZ_DECIMALS = 0;
/** The room a market order has past the deepest price the book needs: 1 %, at least one tick — the engine's. */
export { OUTCOME_ROOM };
/** Hyperliquid's base spot rates, from which a sale's fee on an outcome is worked (`scale + max(scale, 1)` times): the engine's. */
export { OUTCOME_SPOT_RATES };
/**
 * A buy carries RXN's builder, always: at the engine's rate for a buy (`engine/outcome-fee.ts`) — 0 while the switch is
 * off, its volume still the builder's; 0.05 % with it on.
 */
export const OUTCOME_BUY_TAGGED = true;

export type OutcomeAction = 'buy' | 'sell';
export type OutcomeOrderType = 'market' | 'limit';
export type OutcomeTif = 'Gtc' | 'Ioc' | 'Alo';

/** The side of an outcome an order names. */
export type OutcomeSideRef = Readonly<{
  outcome: number;
  /** 0 — Yes (or the first name), 1 — No (or the second). */
  side: 0 | 1;
  coin: string;
  asset: number;
  /** The quote token: «USDC». */
  quote: string;
  /** The deployer's fee scale (0–10); null when the list says none — then there is no deployer's share, only the spot rate. */
  feeScale: number | null;
}>;

export type OutcomeRequest = Readonly<{
  outcome: number;
  side: 0 | 1;
  action: OutcomeAction;
  type: OutcomeOrderType;
  /** A limit's time in force; «Gtc» when not said. A market order is immediate-or-cancel. */
  tif?: OutcomeTif;
  /** A buy names the dollars it may spend (fees in); a sale names the shares. */
  amount: Readonly<{ usd: number }> | Readonly<{ shares: number }>;
  /** A limit's price per share, 0.00001–0.99999. */
  price?: number | null;
}>;

export type OutcomeProblem =
  | 'NO_AMOUNT'
  | 'NO_PRICE'
  | 'PRICE_RANGE'
  | 'BELOW_MINIMUM'
  | 'NOT_ENOUGH'
  | 'NO_SHARES'
  | 'POST_ONLY_CROSSES'
  /** The book on screen holds fewer shares than asked within the room: the order would fill in part. */
  | 'DEPTH';

export type OutcomeQuote = Readonly<{
  problem: OutcomeProblem | null;
  action: OutcomeAction;
  /** Whole shares, as the wire takes them. */
  shares: string;
  sharesNumber: number;
  /** The price the order names: a limit's, or a market order's furthest. */
  price: string | null;
  /** What a share is expected to fill at: the book's walk for a market order, the limit for a limit. */
  average: number | null;
  /** The shares at the expected price — what a buy pays, what a sale brings. */
  notional: number;
  /** A buy: what the shares pay if their side wins — 1 a share, less Hyperliquid's fee at settlement. */
  payout: number;
  /** A buy: the payout less everything paid for it. */
  gainIfWins: number;
  ryntraTenths: number;
  /** RXN's fee on this order. */
  ryntraFee: number;
  hyperliquidRate: number;
  hyperliquidFee: number;
  /** A buy: everything it takes from the balance (shares and fees); a sale: what it brings after fees. */
  total: number;
  /** A resting limit may fill as maker or taker: its fee is at most this. */
  feeUpTo: boolean;
  orders: readonly IntentOrder[] | null;
}>;

const positive = (v: number | null | undefined): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;

/** A price on the outcome's tick: up or down (in the person's favour, by the caller's choice), within the bounds. */
export function outcomeTick(price: number, way: 'up' | 'down'): number {
  return outcomeTickOf(price, way);
}

/** A price as the wire takes it: at most five decimals, no trailing zeros, no exponent. */
export function outcomeWirePrice(price: number): string {
  const text = (Math.round(price * TICKS) / TICKS).toFixed(5).replace(/0+$/, '').replace(/\.$/, '');
  return text;
}

/**
 * RXN's rate on an outcome order, in tenths of a basis point: the engine's (`engine/outcome-fee.ts`) — with the switch
 * off (`buyFee`), 0 on a buy and the terminal's rate on a sale; on, 0.05 % both ways where the ceiling the person approved
 * (`approvedTenths`, null while unknown) covers it; post-only 0 either way.
 */
export function outcomeRyntraTenths(action: OutcomeAction, type: OutcomeOrderType, tif: OutcomeTif, buyFee = false, approvedTenths: number | null = null): number {
  return outcomeFeeTenths(action, type, tif, buyFee, approvedTenths);
}

/**
 * «Sell all» as the ticket sends it: the engine's plan, word for word — a limit at its price that takes what is there
 * and nothing more, never post-only, never a market order priced again past it. Null where the plan holds.
 */
export function sellAllRequest(plan: SellAllPlan | null, outcome: number, side: 0 | 1): OutcomeRequest | null {
  if (!plan || plan.kind === 'hold') return null;
  return { outcome, side, action: 'sell', type: 'limit', tif: plan.tif, amount: { shares: plan.shares }, price: plan.price };
}

/** How long a «Sell all» shown stands, and how far the plan's price may drift under it, before it must be pressed again. */
export const SELL_ALL_FRESH_MS = 30_000;
export const SELL_ALL_DRIFT = 0.01;

/**
 * Whether a «Sell all» shown still goes as it was shown: the plan made on the book now is of the same kind, its price
 * within 1 % of the one shown, shown under 30 s ago, and the order shown itself still taken by the book (no
 * problem quoting it now). Otherwise nothing is sent and the ticket says the bid moved.
 */
export function sellAllStands(reviewed: Readonly<{ kind: 'all' | 'part'; price: number; at: number }>, now: Readonly<{ plan: SellAllPlan | null; problem: string | null; at: number }>): boolean {
  if (now.problem !== null || !now.plan || now.plan.kind !== reviewed.kind) return false;
  if (now.at - reviewed.at > SELL_ALL_FRESH_MS) return false;
  return Math.abs(now.plan.price - reviewed.price) <= reviewed.price * SELL_ALL_DRIFT + 1e-12;
}

/** Hyperliquid's fee on a sale of an outcome, and on a win's settlement as a sale that takes: its spot rate times `scale + max(scale, 1)`; nothing on a buy. */
export function outcomeHyperliquidRate(action: OutcomeAction, making: boolean, feeScale: number | null): number {
  return action === 'buy' ? 0 : outcomeSaleRate(feeScale, making);
}

/** What a market order of `shares` (or of `usd` on a buy) gets from one side of the book: the engine's walk (`engine/outcome-walk.ts`). */
export const walk = outcomeWalk;

export type OutcomeQuoteInput = Readonly<{
  request: OutcomeRequest;
  side: OutcomeSideRef;
  /** The side's own book; null when not read. */
  book: DepthBook | null;
  /** The quote token free to spend; null before the account answers. */
  available: number | null;
  /** The side's shares free to sell; null before the account answers. */
  held: number | null;
  /** Whether RXN's builder rides (Hyperliquid pays it and the person's approved ceiling covers it). */
  builderRides: boolean;
  /** The deployment's switch on RXN's outcome fee (`RXN_OUTCOME_BUY_FEE`): 0.05 % on a buy and a sale where on. */
  buyFee: boolean;
  /** The ceiling the person approved for RXN's builder, in tenths of a bp; null or left out while unknown. */
  approvedTenths?: number | null;
}>;

export function quoteOutcome(input: OutcomeQuoteInput): OutcomeQuote {
  const { request, side, book } = input;
  const buying = request.action === 'buy';
  const type = request.type;
  const tif: OutcomeTif = type === 'market' ? 'Ioc' : (request.tif ?? 'Gtc');
  const making = type === 'limit' && tif === 'Alo';
  const ryntraTenths = input.builderRides ? outcomeRyntraTenths(request.action, type, tif, input.buyFee === true, input.approvedTenths ?? null) : 0;
  const ryntraRate = ryntraTenths / 100_000;
  const hyperliquidRate = outcomeHyperliquidRate(request.action, making, side.feeScale);
  const feeUpTo = type === 'limit' && tif === 'Gtc' && !buying;
  const levels = buying ? (book?.asks ?? []) : (book?.bids ?? []);
  /* The best price on the side the order would take from: the best ask for a buy, the best bid for a sale. */
  const top = levels.find((l) => positive(l.price) && positive(l.size))?.price ?? null;

  const none = (problem: OutcomeProblem, price: string | null = null): OutcomeQuote => ({
    problem,
    action: request.action,
    shares: '0',
    sharesNumber: 0,
    price,
    average: null,
    notional: 0,
    payout: 0,
    gainIfWins: 0,
    ryntraTenths,
    ryntraFee: 0,
    hyperliquidRate,
    hyperliquidFee: 0,
    total: 0,
    feeUpTo,
    orders: null,
  });

  const amount = 'usd' in request.amount ? request.amount.usd : request.amount.shares;
  if (!positive(amount)) return none('NO_AMOUNT');
  if (!buying && !('shares' in request.amount)) return none('NO_AMOUNT');

  let price: number;
  let shares: number;
  let average: number;
  let short = false;
  if (type === 'limit') {
    const asked = request.price;
    if (!positive(asked)) return none('NO_PRICE');
    if (asked < OUTCOME_MIN_PRICE - 1e-12 || asked > OUTCOME_MAX_PRICE + 1e-12) return none('PRICE_RANGE');
    /* On the tick, in the person's favour: a buy never pays more than named, a sale never takes less. */
    price = outcomeTick(asked, buying ? 'down' : 'up');
    /* Post-only would take liquidity — and be cancelled — at or through the other side's best: a buy at the best ask or
       above, a sale at the best bid or below. Joining one's own side or resting inside the spread is fine. */
    if (making && top !== null && (buying ? price >= top - 1e-12 : price <= top + 1e-12)) return none('POST_ONLY_CROSSES', outcomeWirePrice(price));
    shares = 'usd' in request.amount ? Math.floor(request.amount.usd / (price * (1 + ryntraRate)) + 1e-9) : Math.floor(request.amount.shares + 1e-9);
    average = price;
    /* A limit that takes what is there and nothing more (`Ioc`, «Sell all»): it fills at the book's own prices up to its
       limit, so it is priced as the book will fill it — and a book that cannot take it all at that limit is said. */
    if (tif === 'Ioc' && shares > 0) {
      const within = levels.filter((l) => positive(l.price) && positive(l.size) && (buying ? l.price <= price + 1e-12 : l.price >= price - 1e-12));
      const filled = walk(within, { shares });
      if (filled.shares >= shares) average = filled.cost / filled.shares;
      else short = true;
    }
  } else {
    if (top === null) return none('NO_PRICE');
    /* The engine's market order (`engine/outcome-walk.ts`): the walk, the room past its deepest level, a buy's size cut to
       what the dollars cover even there, and whether the book on screen holds it all — said, never bought quietly smaller. */
    const fill = outcomeMarketFill(levels, 'usd' in request.amount ? { usd: request.amount.usd, rate: ryntraRate } : { shares: request.amount.shares }, buying);
    if (!fill) return none('BELOW_MINIMUM');
    price = fill.price;
    shares = fill.shares;
    short = fill.short;
    average = fill.average;
  }

  /* An amount was typed but buys no whole share: too small, not missing. */
  if (!(shares > 0)) return none('BELOW_MINIMUM', outcomeWirePrice(price));
  const notional = shares * average;
  const ryntraFee = notional * ryntraRate;
  const hyperliquidFee = notional * hyperliquidRate;
  /* A buy may take, at worst, every share at the price it names; a sale brings the expected price less both fees. */
  const total = buying ? shares * price + shares * price * ryntraRate : notional - ryntraFee - hyperliquidFee;
  const payout = buying ? shares * (1 - outcomeHyperliquidRate('sell', false, side.feeScale)) : 0;
  const gainIfWins = buying ? payout - notional - ryntraFee : 0;
  const sharesText = String(shares);
  const orders: IntentOrder[] = [{ asset: side.asset, coin: side.coin, szDecimals: OUTCOME_SZ_DECIMALS, isBuy: buying, price: outcomeWirePrice(price), size: sharesText, reduceOnly: false, kind: { limit: { tif } } }];

  let problem: OutcomeProblem | null = null;
  /* Hyperliquid's minimum: an order worth at least 10 of the quote token, at the price it names. */
  if (!buying && input.held !== null && shares > Math.floor(input.held + 1e-9)) problem = 'NO_SHARES';
  else if (short) problem = 'DEPTH';
  else if (shares * price < MIN_ORDER_USD - 1e-9) problem = 'BELOW_MINIMUM';
  else if (buying && input.available !== null && total > input.available + 1e-9) problem = 'NOT_ENOUGH';

  return {
    problem,
    action: request.action,
    shares: sharesText,
    sharesNumber: shares,
    price: outcomeWirePrice(price),
    average,
    notional,
    payout,
    gainIfWins,
    ryntraTenths,
    ryntraFee,
    hyperliquidRate,
    hyperliquidFee,
    total,
    feeUpTo,
    orders: problem ? null : orders,
  };
}

/**
 * The least dollars a buy may name and still go: enough whole shares to be worth Hyperliquid's least order at
 * the price the order names — past the book's depth for a market order, the limit for a limit — and RXN's fee on the
 * buy on top, to the cent, up. A ticket opens on it and offers it in one tap where a sum typed falls short. Null when the
 * book on screen cannot fill it, or there is no price to work from.
 */
export function outcomeLeastBuy(input: OutcomeQuoteInput): number | null {
  const request = { ...input.request, action: 'buy' as const };
  const levels = input.book?.asks ?? [];
  const tif: OutcomeTif = request.type === 'market' ? 'Ioc' : (request.tif ?? 'Gtc');
  /* RXN's rate on this buy, as the quote charges it: the sum covers the shares and the fee on them. */
  const rate = input.builderRides ? outcomeRyntraTenths('buy', request.type, tif, input.buyFee === true, input.approvedTenths ?? null) / 100_000 : 0;
  const goes = (usd: number) => {
    const q = quoteOutcome({ ...input, request: { ...request, amount: { usd } }, available: null, held: null });
    return q.problem === null || q.problem === 'NOT_ENOUGH' ? 'yes' : q.problem === 'BELOW_MINIMUM' ? 'short' : 'no';
  };
  const up = (usd: number) => Math.ceil(usd * 100 - 1e-6) / 100;
  let shares: number;
  let priceOf: (n: number) => number | null;
  if (request.type === 'limit') {
    if (!positive(request.price) || request.price < OUTCOME_MIN_PRICE - 1e-12 || request.price > OUTCOME_MAX_PRICE + 1e-12) return null;
    const price = outcomeTick(request.price, 'down');
    shares = Math.ceil(MIN_ORDER_USD / price - 1e-9);
    priceOf = () => price;
  } else {
    const top = levels.find((l) => positive(l.price) && positive(l.size))?.price;
    if (top === undefined) return null;
    shares = Math.max(1, Math.ceil(MIN_ORDER_USD / Math.min(OUTCOME_MAX_PRICE, top * (1 + OUTCOME_ROOM)) - 1e-9));
    priceOf = (n) => {
      const filled = walk(levels, { shares: n });
      if (filled.shares < n || filled.deepest === null) return null;
      return outcomeRoomPrice(filled.deepest, true);
    };
  }
  /* A share more each time the sum still falls short at the price it names; a book that runs out ends the search. */
  for (let tries = 0; tries < 400; tries += 1, shares += 1) {
    const price = priceOf(shares);
    if (price === null) return null;
    if (shares * price < MIN_ORDER_USD - 1e-9) continue;
    const usd = up(shares * price * (1 + rate));
    const answer = goes(usd);
    if (answer === 'yes') return usd;
    if (answer === 'no') return null;
  }
  return null;
}

/* ------------------------------------------------------------------ the account */

export type OutcomeHoldings = Readonly<{
  /** Each token's free balance (`total − hold`), by its name: «USDC». */
  tokens: ReadonlyMap<string, number>;
  /** Each outcome side's free shares, by its `#` coin («#14730»). */
  shares: ReadonlyMap<string, Readonly<{ total: number; free: number; cost: number | null }>>;
}>;

/**
 * `spotClearinghouseState` as an outcome trade reads it: the quote token free to spend, and the shares held — listed
 * as `+<encoding>` with no token of their own (the `#` coin's number). A unified account's token is free only as far as
 * what Hyperliquid leaves after its perps' maintenance (`tokenToAvailableAfterMaintenance`). Null for any other shape.
 */
export function parseOutcomeHoldings(body: unknown): OutcomeHoldings | null {
  const state = body as { balances?: unknown; tokenToAvailableAfterMaintenance?: unknown } | null;
  if (!state || !Array.isArray(state.balances)) return null;
  const after = new Map<number, number>();
  if (Array.isArray(state.tokenToAvailableAfterMaintenance)) {
    for (const pair of state.tokenToAvailableAfterMaintenance as unknown[]) {
      if (Array.isArray(pair) && Number.isSafeInteger(Number(pair[0])) && Number.isFinite(Number(pair[1]))) after.set(Number(pair[0]), Number(pair[1]));
    }
  }
  const tokens = new Map<string, number>();
  const shares = new Map<string, Readonly<{ total: number; free: number; cost: number | null }>>();
  for (const raw of state.balances as unknown[]) {
    const b = raw as { coin?: unknown; token?: unknown; total?: unknown; hold?: unknown; entryNtl?: unknown } | null;
    const total = Number(b?.total);
    const hold = Number(b?.hold);
    if (!b || typeof b.coin !== 'string' || !Number.isFinite(total) || !Number.isFinite(hold)) return null;
    const free = Math.max(0, total - hold);
    const share = /^\+(\d{1,15})$/.exec(b.coin);
    if (share) {
      const cost = Number(b.entryNtl);
      shares.set(`#${share[1]}`, { total, free, cost: Number.isFinite(cost) && cost > 0 ? cost : null });
      continue;
    }
    if (b.token === undefined) continue;
    const token = Number(b.token);
    const cap = after.get(token);
    tokens.set(b.coin, cap !== undefined ? Math.min(free, Math.max(0, cap)) : free);
  }
  return { tokens, shares };
}
