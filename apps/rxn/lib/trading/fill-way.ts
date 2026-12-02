/**
 * The smart order in the ticket: which of the engine's three ways (`engine/smart-order.ts`) the Market tab
 * sends, as the order the ticket already knows — Passive a post-only limit at the best price of its side, Balanced a
 * chase that takes the rest at the market after 30 s, Urgent the market order as typed — and RXN's rate on each. The
 * figures are the engine's; nothing here counts a price. Behind the build's `RXN_SMART` (`lib/network.ts`): off, the
 * ticket is as it was (`smartTicket`).
 *
 * The press of Passive lives here too (`pressPassive`): one order a press, never a loop. Its price is set where the order
 * is checked (`tools.placeOrder`, from the same middle), so RXN's own check has nothing to refuse for a middle a moment
 * apart from the book; what is left is a top too old or a price moved from the row drawn — then nothing goes, and the
 * person is asked to press again.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { wirePrice } from '../../engine/market.ts';
import { BALANCED_TAKE_AFTER_S, passiveMoved, passivePrice, smartPrices, type FillWay, type SmartBook, type SmartRates, type WayPrice } from '../../engine/smart-order.ts';
import { ryntraTenthsFor } from '../../engine/ticket.ts';
import { defaultCap } from './algo/chase.ts';
import { algoPassiveTenths } from './algo/fee.ts';
import type { TicketForm } from './form.ts';

/** The ways stand on the Market tab: the order is «this size, now», and the way says how it meets the book. */
export function waysShown(form: Pick<TicketForm, 'kind'>): boolean {
  return form.kind === 'market';
}

/**
 * The form the ticket sends for a way: Passive — post-only at `own`, the best price of the order's side now (none read
 * yet: no price, and the order waits for one); Balanced — a chase at its default worst price that takes the rest after
 * `BALANCED_TAKE_AFTER_S`; Urgent — the form as typed. Off the Market tab, the form as typed.
 */
export function wayForm(form: TicketForm, way: FillWay, own: number | null, szDecimals: number): TicketForm {
  if (!waysShown(form) || way === 'urgent') return form;
  if (way === 'passive') return { ...form, kind: 'limit', tif: 'Alo', price: own !== null && own > 0 ? wirePrice(own, szDecimals) : '' };
  return { ...form, kind: 'chase', chaseCap: '', chaseTake: BALANCED_TAKE_AFTER_S };
}

/** Whether a way carries the order as typed: a chase carries no TP or SL and no size by risk — what only reduces has neither. */
export function wayCarries(form: Pick<TicketForm, 'tpsl' | 'unit' | 'reduceOnly'>, way: FillWay): boolean {
  return way !== 'balanced' || form.reduceOnly || (!form.tpsl && form.unit !== 'risk');
}

/**
 * RXN's rates on the three ways on this market, fractions: post-only placed by hand, an algorithm's
 * post-only, an order that takes. None while RXN's builder is not paid (`counted` false) — as the ticket counts it.
 */
export function smartRxnRates(growth: boolean, counted: boolean): Pick<SmartRates, 'rxnPostOnly' | 'rxnAlgoRest' | 'rxnTake'> {
  const rate = (tenths: number) => (counted ? tenths / 100_000 : 0);
  return {
    rxnPostOnly: rate(ryntraTenthsFor('limit', 'Alo', growth)),
    rxnAlgoRest: rate(algoPassiveTenths(growth)),
    rxnTake: rate(ryntraTenthsFor('market', 'Ioc', growth)),
  };
}

/** How old a book may be and still be priced: past it the feed has stopped, and an old spread may be the kinder one. */
export const BOOK_STALE_MS = 30_000;

/**
 * The smart order's part of the ticket: whether the ways stand (the build's flag and the Market tab), whether the way
 * picked carries the order as typed, the form it sends, and where Passive rests now. Off — the form as typed, nothing else.
 */
export function smartTicket(input: Readonly<{ on: boolean; form: TicketForm; fill: FillWay; side: 'long' | 'short'; bestBid: number | null; bestAsk: number | null; mid: number | null; szDecimals: number }>): Readonly<{ smart: boolean; fits: boolean; sent: TicketForm; restAt: number | null }> {
  const smart = input.on && waysShown(input.form);
  if (!smart) return { smart, fits: true, sent: input.form, restAt: null };
  const restAt = passivePrice(input.side, input.bestBid, input.bestAsk, input.mid, input.szDecimals);
  const fits = wayCarries(input.form, input.fill);
  return { smart, fits, sent: fits ? wayForm(input.form, input.fill, restAt, input.szDecimals) : input.form, restAt };
}

/**
 * The three ways for this size on this book, each at its own rates — the engine's figures — and Balanced's own, for the
 * line before the button when it is the way picked. None off the Market tab or before a size. `lean`: the way picked
 * carries the order and has its figure — its button says the full price and its line RXN's fee, so the lines before the
 * ticket's button say neither again; without a figure they do, and the fee is still named before the press.
 */
export function smartWays(input: Readonly<{ smart: boolean; fits: boolean; fill: FillWay; side: 'long' | 'short'; coins: number; book: SmartBook | null; orderMid: number | null; marketMid: number | null; szDecimals: number; takerRate: number; makerRate: number; growth: boolean; counted: boolean }>): Readonly<{ ways: readonly WayPrice[] | null; wayLine: WayPrice | null; lean: boolean }> {
  if (!input.smart || !(input.coins > 0)) return { ways: null, wayLine: null, lean: false };
  const own = input.side === 'long' ? input.book?.bids[0]?.price : input.book?.asks[0]?.price;
  const cap = own ? defaultCap(input.side, own, input.szDecimals) : null;
  const rates = { takerRate: input.takerRate, makerRate: input.makerRate, ...smartRxnRates(input.growth, input.counted) };
  const ways = smartPrices({ side: input.side, coins: input.coins, book: input.book, orderMid: input.orderMid, szDecimals: input.szDecimals, cap, marketMid: input.marketMid, rates });
  const lean = input.fits && ways.find((p) => p.way === input.fill)?.ok === true;
  return { ways, wayLine: input.fits && input.fill === 'balanced' ? (ways.find((p) => p.way === 'balanced') ?? null) : null, lean };
}

/** The book's top as the socket gave it, and when: Passive is priced from it at the press. */
export type TopNow = Readonly<{ bid: number | null; ask: number | null; at: number }>;

export type PassiveVerdict = Readonly<{ ok: true; top: Readonly<{ bid: number; ask: number }>; price: number }> | Readonly<{ ok: false; why: 'STALE' | 'MOVED' | 'NO_PRICE' }>;

/**
 * Whether Passive may go now: a top the socket gave within `BOOK_STALE_MS`, a price there not moved from the one the row
 * and the line before the button said (`shown`) past the engine's `passiveMoved` — the cost the person read is still the
 * cost. Otherwise nothing goes and the words ask for another press.
 */
export function passiveVerdict(input: Readonly<{ side: 'long' | 'short'; top: TopNow | null; shown: number | null; mid: number | null; szDecimals: number; now: number }>): PassiveVerdict {
  const { top } = input;
  if (!top || top.bid === null || top.ask === null) return { ok: false, why: 'NO_PRICE' };
  if (!(input.now - top.at <= BOOK_STALE_MS)) return { ok: false, why: 'STALE' };
  const price = passivePrice(input.side, top.bid, top.ask, input.mid, input.szDecimals);
  if (price === null) return { ok: false, why: 'NO_PRICE' };
  if (passiveMoved(price, input.shown, input.szDecimals)) return { ok: false, why: 'MOVED' };
  return { ok: true, top: { bid: top.bid, ask: top.ask }, price };
}

/** What a press of Passive did: sent once; refused before anything went (the verdict's why); or a press while one is on its way. */
export type PassivePress = 'sent' | 'busy' | 'STALE' | 'MOVED' | 'NO_PRICE';

/** A press of Passive on its way: a second press meanwhile places nothing. */
let pressing = false;

/**
 * One press of Passive: the verdict, then one order — priced by the tools from this top and the middle their own check
 * reads (`rest`), so no refusal of that check is left to retry. A second press while the first is on its way places
 * nothing; a refusal is said once, and nothing is sent again by itself.
 */
export async function pressPassive<R extends Readonly<{ ok: boolean }> | null>(
  input: Parameters<typeof passiveVerdict>[0],
  deps: Readonly<{ place: (rest: Readonly<{ bid: number; ask: number }>) => Promise<R>; refused: (why: 'STALE' | 'MOVED' | 'NO_PRICE') => void; done?: (outcome: R) => void }>,
): Promise<PassivePress> {
  if (pressing) return 'busy';
  const verdict = passiveVerdict(input);
  if (!verdict.ok) {
    deps.refused(verdict.why);
    return verdict.why;
  }
  pressing = true;
  try {
    const outcome = await deps.place(verdict.top);
    deps.done?.(outcome);
    return 'sent';
  } finally {
    pressing = false;
  }
}
