'use client';

import { create } from 'zustand';
import { PLAN } from '@/lib/network';
import { useMarket } from '@/lib/market/store';
import { accountFor, useTrading } from '@/lib/trading/store';
import { holdingOf, sizeModeOf, type DepthBook } from '@/lib/trading/tools/quote';
import type { OrderRequest } from '@/lib/trading/tools/types';
import { say } from '@/lib/trading/words';
import { mayOpen } from '../../../engine/order-opens.ts';

/**
 * Where an order hears the person's own rules. The plan's code — behind `RXN_PLAN`, through the door
 * (`components/trading/Plan.tsx`, `components/trading/PlanKeeper.tsx`) — says here whether each side's button of the
 * ticket waits, asks again at the press with the order as it is sent, and hands the simple ticket the stop and take of a
 * plan put in it; its keeper answers for every order sent from outside the ticket — a pick on the book, the chart, a key,
 * a flip. A refusal says why in one sentence, where the person sees what the ticket says. A build without the flag never
 * writes here: every order goes as it did, and the simple ticket sends no exits.
 */

export type GateSide = 'long' | 'short';

/* The order a button would send, as the rules ask it, and whether it only works a position down: a pure module of its own. */
export { onlyReduces, type PlanOrder } from './plan-order.ts';
import type { PlanOrder } from './plan-order.ts';

/** What the rules say of an order: it goes, or it waits — and why, in one sentence (none yet: the rules are still read). */
export type PlanAnswer = Readonly<{ ok: true } | { ok: false; why: string | null }>;

export type PlanGate = Readonly<{
  coin: string;
  /** Each side the plan's code has said for: whether its button waits. A side not said waits. */
  held: Readonly<Partial<Record<GateSide, boolean>>>;
  /** At the press: whether this order goes by the rules, asked of the plan of that very moment. */
  press: (side: GateSide, order: PlanOrder) => PlanAnswer;
  /** The order the press let go came back: sent (`ok`) or refused. */
  sent: (side: GateSide, ok: boolean) => void;
}>;

/**
 * The rules for an order sent from outside the ticket — the book, the chart, a key, a flip: the same rules, asked of the
 * order as it goes (its own quote says whether it opens, and how much), whatever the ticket on screen shows.
 */
export type PlanKeeper = Readonly<{
  ask: (request: OrderRequest, book: DepthBook | null) => PlanAnswer;
  sent: (request: OrderRequest, ok: boolean) => void;
}>;

/** A plan put in the simple ticket: its stop and take, on its side only. */
export type PlanExits = Readonly<{ coin: string; side: GateSide; sl: number | null; tp: number | null }>;

type GateState = Readonly<{
  gate: PlanGate | null;
  keeper: PlanKeeper | null;
  exits: PlanExits | null;
  setGate: (gate: PlanGate | null) => void;
  setKeeper: (keeper: PlanKeeper | null) => void;
  setExits: (exits: PlanExits | null) => void;
}>;

export const usePlanGate = create<GateState>((set) => ({
  gate: null,
  keeper: null,
  exits: null,
  setGate: (gate) => set({ gate }),
  setKeeper: (keeper) => set({ keeper }),
  setExits: (exits) => set({ exits }),
}));

/** Whether the rules hold a side's button: never in a build without them; with them, until their code has said so for this market and side. */
export function planHeld(gate: PlanGate | null, coin: string, side: GateSide): boolean {
  if (!PLAN) return false;
  return gate === null || gate.coin !== coin || gate.held[side] !== false;
}

/** A refusal said where the ticket says what the trading code does. */
const refuse = (why: string): false => (useTrading.getState().tell(why), false);

/**
 * At the press of the ticket's button: whether the order may go by the person's own rules — a way out always; in a build
 * without them, always. A refusal says why.
 */
export function planLets(coin: string, side: GateSide, order: PlanOrder): boolean {
  if (!PLAN || !order.opens) return true;
  const gate = usePlanGate.getState().gate;
  if (gate === null || gate.coin !== coin) return refuse(say('ticket.rulesReading'));
  const answer = gate.press(side, order);
  return answer.ok || refuse(answer.why ?? say('ticket.rulesReading'));
}

/**
 * Whether an order sent from outside the ticket may open anything, told from the position held and the order alone
 * (`engine/order-opens.ts`): nothing of the plan's code is asked, so a close or a reduce is known as one while that code
 * is still loading, or for a market the page has not listed. The position is the one read for the order's market; not
 * read yet, the order may open.
 */
export function orderMayOpen(request: OrderRequest): boolean {
  if (request.reduceOnly === true) return false;
  const trading = useTrading.getState();
  const account = accountFor(trading.accounts, request.coin);
  const held = account ? (holdingOf(account, request.coin)?.size ?? 0) : null;
  const market = useMarket.getState();
  const mid = market.ctx[request.coin]?.midPx ?? market.mids[request.coin] ?? null;
  const { mode, amount } = sizeModeOf(request.size);
  return mayOpen({ held, side: request.side, type: request.type, reduceOnly: false, way: mode, amount, price: request.price ?? null, trigger: request.trigger ?? null, stopMarket: request.stopMarket, mid, leverage: request.leverage, sl: request.sl ?? null });
}

/**
 * What the person's rules say of an order sent from outside the ticket, said to no one: a way out goes before anything
 * else is asked; an order that may open waits for the keeper (none yet — the rules are still being read).
 */
export function planAnswerOrder(request: OrderRequest, book: DepthBook | null = null): PlanAnswer {
  if (!PLAN || !orderMayOpen(request)) return { ok: true };
  const keeper = usePlanGate.getState().keeper;
  return keeper === null ? { ok: false, why: null } : keeper.ask(request, book);
}

/**
 * An order sent from outside the ticket — the book, the chart, a key, a flip — asked of the same rules as it goes: in a
 * build without them it goes as it did; with them, a way out goes at once, and the keeper answers for the rest. A
 * refusal says why.
 */
export function planLetsOrder(request: OrderRequest, book: DepthBook | null = null): boolean {
  const answer = planAnswerOrder(request, book);
  return answer.ok || refuse(answer.why ?? say('ticket.rulesReading'));
}

/**
 * A flip — the position closed, and as much opened on the other side at the market — asked as the order it is: twice the
 * position, the other side, at its own terms. Held: says why and gives nothing; let go: what to call once the flip came
 * back. Nothing held here: the flip's own tools say so.
 */
export function planFlip(coin: string): ((ok: boolean) => void) | null {
  const done = () => {};
  if (!PLAN) return done;
  const position = holdingOf(accountFor(useTrading.getState().accounts, coin), coin);
  if (!position) return done;
  const request: OrderRequest = { coin, side: position.size > 0 ? 'short' : 'long', type: 'market', size: { coins: Math.abs(position.size) * 2 }, leverage: position.leverage ?? 1, margin: position.marginMode, reduceOnly: false };
  return planLetsOrder(request) ? (ok) => planSentOrder(request, ok) : null;
}

/** The order a press let go came back from the trade tools: a plan it went with is used. */
export function planSent(coin: string, side: GateSide, ok: boolean): void {
  if (!PLAN) return;
  const gate = usePlanGate.getState().gate;
  if (gate && gate.coin === coin) gate.sent(side, ok);
}

/** An order from outside the ticket came back: the same journal as the ticket's. */
export function planSentOrder(request: OrderRequest, ok: boolean): void {
  if (!PLAN) return;
  usePlanGate.getState().keeper?.sent(request, ok);
}

/** The exits a plan put in the simple ticket for this market, or none. */
export function planExitsOn(exits: PlanExits | null, coin: string): PlanExits | null {
  return PLAN && exits && exits.coin === coin ? exits : null;
}
