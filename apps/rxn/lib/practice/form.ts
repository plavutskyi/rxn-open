import { paperLiquidation } from '@ryntra/core/chart/replay';
import { create } from 'zustand';
import { orderSizeWanted } from '../../engine/order-size.ts';
import { DEFAULT_FILL_WAY, type FillWay } from '../../engine/smart-order.ts';
import type { Instrument } from '../chart/contract.ts';
import { lotSize } from './drafts.ts';
import { defaultLeverage, leverageCeiling, MARKET_SLIPPAGE, MIN_ORDER_USD, needsConsentAbove, practiceFees, plain, maintenanceRate, type MarginMode } from './rules.ts';

/**
 * The practice ticket: Market · Limit · Stop, isolated or cross, the leverage up to the market's own (consent above 20×),
 * the amount three ways as the live ticket's — the margin in USDC, a size in coins, or the loss at the SL (the engine's
 * `orderSizeWanted`) — Reduce-only, and TP and SL with the order. Before the button one line — the fee, how far the liquidation is,
 * what is at risk — counted the way the paper account counts it (the core's own liquidation).
 *
 * Relative imports only: `node --test` imports this module directly.
 */

export type PracticeKind = 'market' | 'limit' | 'stop';

/** What the amount is typed as: the margin put up, coins, or the loss at the SL — the live ticket's three. */
export type PracticeUnit = 'margin' | 'coins' | 'risk';

export type PracticeForm = Readonly<{
  kind: PracticeKind;
  /** The amount as typed: USDC of margin, coins, or USDC lost at the SL (`unit`). */
  amount: string;
  unit: PracticeUnit;
  /** Only against the position held, never past it; Demo's paper account takes it at the market. */
  reduceOnly: boolean;
  /** How a market order meets the book, as the live ticket's smart order: Passive, Balanced (a chase) or Urgent. */
  fill: FillWay;
  price: string;
  trigger: string;
  /** A stop that places a limit when it wakes, at `price`. */
  stopLimit: boolean;
  leverage: number | null;
  margin: MarginMode;
  tpsl: boolean;
  tp: string;
  sl: string;
}>;

export const EMPTY_FORM: PracticeForm = { kind: 'market', amount: '', unit: 'margin', reduceOnly: false, fill: DEFAULT_FILL_WAY, price: '', trigger: '', stopLimit: false, leverage: null, margin: 'isolated', tpsl: false, tp: '', sl: '' };

/** A typed figure as a number; null for nothing or not a number. */
export function typed(text: string): number | null {
  const t = text.trim().replace(/,/g, '');
  if (!/^\d*\.?\d+$|^\d+\.$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** What the person types: digits and one point (`typing.ts`, where the amount's field reaches it alone). */
export { typing } from './typing.ts';

/** A decimal as the core's money counts it: an integer and its scale («-0.012» → -12 at 3). */
export function decOf(text: string): { n: bigint; s: number } {
  const neg = text.startsWith('-');
  const [whole, fraction = ''] = text.replace(/^-/, '').split('.');
  const n = BigInt(`${whole}${fraction}` || '0');
  return { n: neg ? -n : n, s: fraction.length };
}

export type PracticeMarket = Readonly<{ coin: string; szDecimals: number; marketMax: number; onlyIsolated: boolean }>;

export const ceilingOf = (m: PracticeMarket) => leverageCeiling(m.coin, m.marketMax);
export const leverageOf = (form: PracticeForm, m: PracticeMarket, held: number | null) => held ?? Math.max(1, Math.min(ceilingOf(m), form.leverage ?? defaultLeverage(ceilingOf(m))));

export type PracticeQuote = Readonly<{
  side: 'buy' | 'sell';
  /** The price the order is counted at: the market's now, the limit, the stop. */
  entry: number;
  /** Coins, cut to the lot; '0' when nothing. */
  size: string;
  notional: number;
  margin: number;
  fee: number;
  liquidation: number | null;
  /** How far the liquidation is from the entry, as a fraction. */
  liquidationDistance: number | null;
  /** What the order can lose: its margin (isolated), the account (cross), or down to the stop-loss. */
  risk: Readonly<{ kind: 'margin' | 'account' | 'stop'; usd: number }>;
  gainAtTp: number | null;
  problem: 'NO_AMOUNT' | 'NO_PRICE' | 'BELOW_MINIMUM' | 'NOT_ENOUGH' | 'BAD_TPSL' | 'RISK_NEEDS_STOP' | 'NO_POSITION' | 'SAME_SIDE' | null;
}>;

/** The ticket counted: what the order is, what it costs, where it is liquidated, what it risks. */
export function quotePractice(
  args: Readonly<{
    form: PracticeForm;
    side: 'long' | 'short';
    market: PracticeMarket;
    instrument: Instrument | null;
    /** The price now: the middle of the book live, the replay's last price on a replay. */
    now: number | null;
    leverage: number;
    margin: MarginMode;
    /** What a new order may take of the practice account. */
    available: number;
    /** The practice account's cash: what stands behind a cross position. */
    cash: number;
    /** The position held on this market, signed coins (above zero long); null — none. Reduce-only works against it. */
    held?: number | null;
  }>,
): PracticeQuote {
  const { form, market, instrument, now, leverage, margin } = args;
  const side = args.side === 'long' ? 'buy' : 'sell';
  const entry = form.kind === 'limit' ? typed(form.price) : form.kind === 'stop' ? typed(form.stopLimit ? form.price : form.trigger) : now;
  const amount = typed(form.amount);
  const fees = practiceFees();
  const blank = (problem: PracticeQuote['problem']): PracticeQuote => ({
    side,
    entry: entry ?? 0,
    size: '0',
    notional: 0,
    margin: 0,
    fee: 0,
    liquidation: null,
    liquidationDistance: null,
    risk: { kind: 'margin', usd: 0 },
    gainAtTp: null,
    problem,
  });
  if (!entry || (form.kind === 'stop' && !typed(form.trigger))) return blank('NO_PRICE');
  /* Reduce-only works against the position held, never past it: it opens nothing, holds no margin, carries no TP or SL. */
  const held = args.held ?? null;
  /* Demo's paper account reduces at the market only: on a limit or a stop the box stands off. */
  const reduce = form.reduceOnly && form.kind === 'market';
  if (reduce && (held === null || held === 0)) return blank('NO_POSITION');
  if (reduce && held !== null && held > 0 === (side === 'buy')) return blank('SAME_SIDE');
  const unit = form.unit ?? 'margin';
  /* What Demo's paper account charges to open: a limit rests and pays the maker's rate. */
  const openRate = form.kind === 'limit' ? fees.maker : fees.taker;
  /* Sizing by risk needs the SL it loses at: the TP/SL box stands ticked for it. */
  const slTyped = unit === 'risk' && !reduce ? typed(form.sl) : null;
  if (unit === 'risk' && !reduce && slTyped === null) return amount ? blank('RISK_NEEDS_STOP') : blank('NO_AMOUNT');
  if (!amount) return blank('NO_AMOUNT');
  /* All three the engine's way, as the live ticket counts them: a margin typed is everything the order may take — its
     margin and the fee to open — so the same word over the field means the same figure in Demo and in Live. */
  const way = unit === 'coins' ? 'size' : unit === 'risk' ? 'risk' : 'margin';
  const wanted = orderSizeWanted({ way, amount, entry, leverage, openRate: sizeRate(), exitRate: fees.taker, sl: slTyped }).coins;
  const size = lotSize(reduce && held !== null ? Math.min(wanted, Math.abs(held)) : wanted, market.szDecimals);
  const coins = Number(size);
  const notional = coins * entry;
  /* What of the order opens a position, as the live ticket's: all of it, what goes past the position it works against, or
     nothing — and only that holds margin. */
  const against = held !== null && held !== 0 && held > 0 !== (side === 'buy');
  const opening = reduce ? 0 : against && held !== null ? Math.max(0, Number(lotSize(coins - Math.abs(held), market.szDecimals))) : coins;
  const marginUsd = (opening * entry) / leverage;
  const fee = notional * openRate;
  const behind = margin === 'isolated' ? marginUsd : args.cash;
  const liq =
    instrument && opening > 0
      ? paperLiquidation(
          instrument,
          decOf(plain(side === 'buy' ? opening : -opening, market.szDecimals)),
          decOf(plain(entry, 10)),
          decOf(plain(behind, 8)),
          decOf(plain(maintenanceRate(market.marketMax), 12)),
        )
      : null;
  const liquidation = liq ? Number(liq.n) / 10 ** liq.s : null;
  // A stop takes no TP and SL in practice: the paper account's stop has no legs.
  const exits = (form.tpsl || unit === 'risk') && form.kind !== 'stop' && !reduce;
  const tp = exits ? typed(form.tp) : null;
  const sl = exits ? typed(form.sl) : null;
  const dir = side === 'buy' ? 1 : -1;
  const lossAtSl = sl ? (entry - sl) * dir * coins + fee + coins * sl * fees.taker : null;
  const gainAtTp = tp ? (tp - entry) * dir * coins - fee - coins * tp * fees.taker : null;
  const risk: PracticeQuote['risk'] =
    lossAtSl !== null && lossAtSl > 0 ? { kind: 'stop', usd: lossAtSl } : margin === 'cross' ? { kind: 'account', usd: args.cash } : { kind: 'margin', usd: marginUsd + fee };
  let problem: PracticeQuote['problem'] = null;
  /* Closing the whole position goes whatever its worth, as on Hyperliquid. */
  const closesAll = reduce && held !== null && coins === Math.abs(held);
  if (notional < MIN_ORDER_USD && !closesAll) problem = 'BELOW_MINIMUM';
  else if (reduce) problem = null;
  // A market order holds its margin at its own limit — the price now moved by the 2 % bound — until it fills.
  else if ((marginUsd + notional * fees.taker) * (form.kind === 'market' ? 1 + MARKET_SLIPPAGE : 1) > args.available + 1e-9) problem = 'NOT_ENOUGH';
  else if ((tp !== null && (tp - entry) * dir <= 0) || (sl !== null && (entry - sl) * dir <= 0) || (exits && ((form.tp && !tp) || (form.sl && !sl)))) problem = 'BAD_TPSL';
  return {
    side,
    entry,
    size,
    notional,
    margin: marginUsd,
    fee,
    liquidation,
    liquidationDistance: liquidation ? Math.abs(entry - liquidation) / entry : null,
    risk,
    gainAtTp,
    problem,
  };
}

/**
 * The rate an amount typed as margin or risk is sized at, as the live ticket sizes the same order: the taker's for every
 * kind — a limit may fill at once, as a resting limit on Hyperliquid may, so what is typed covers its fee either way.
 */
export function sizeRate(): number {
  return practiceFees().taker;
}

/**
 * The ticket's quick sizes (¼, ½, ¾, Max): a share of what a new order may take, in the unit typed, down to the cent and
 * the lot. A margin typed is everything the order may take — its margin and its fee already in (`quotePractice`) — so
 * Max is all of it, with no second room for the fee; a market order holds its margin at its limit, the price moved by the
 * market bound, until it fills, so its share leaves that room alone. Coins are what that margin buys at the price the
 * order is counted at, as the quote counts them.
 */
export function shareAmount(
  input: Readonly<{ share: number; unit: 'margin' | 'coins'; kind: PracticeKind; available: number; leverage: number; entry: number | null; szDecimals: number }>,
): string {
  const room = input.kind === 'market' ? 1 + MARKET_SLIPPAGE : 1;
  const usdc = Math.floor(((Math.max(0, input.available) * Math.min(1, Math.max(0, input.share))) / room) * 100 + 1e-9) / 100;
  if (input.unit === 'margin') return String(usdc);
  if (!input.entry || !(input.entry > 0)) return '';
  const coins = orderSizeWanted({ way: 'margin', amount: usdc, entry: input.entry, leverage: input.leverage, openRate: sizeRate(), exitRate: practiceFees().taker, sl: null }).coins;
  return String(Number(lotSize(coins, input.szDecimals)));
}

/* What a problem says to a person is the page's word for its code: `ticket.problems.<code>` in the practice dictionary. */

export { needsConsentAbove };

type FormState = {
  form: PracticeForm;
  /** The person said once that they understand liquidation above 20×. */
  consent: boolean;
  set: (patch: Partial<PracticeForm>) => void;
  agree: () => void;
};

export const usePracticeForm = create<FormState>((set) => ({
  form: EMPTY_FORM,
  consent: false,
  set: (patch) => set((st) => ({ form: { ...st.form, ...patch } })),
  agree: () => set({ consent: true }),
}));
