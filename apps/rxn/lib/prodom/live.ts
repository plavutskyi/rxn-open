import type { ProHolding, ProStop } from './hand.ts';

/**
 * The live hand's decisions that need no trading code: what the account holds on each market for the books'
 * rows, which line of the trading store is this call's answer, and what a spot order moved by hand places again. The
 * hand (`components/trading/ProDomHand.tsx`) reads the store and sends; these say what its reads mean.
 */

/** An open order as the account's list has it: only what a book reads. */
export type LiveOrder = Readonly<{ oid: number; coin: string; side: 'buy' | 'sell'; type: string; limitPrice: number; triggerPrice: number | null; size: number; reduceOnly: boolean; positionTpsl: boolean }>;
/** A perpetual's position as the account has it. */
export type LivePosition = Readonly<{ coin: string; size: number; entry: number | null; liquidation: number | null; fundingPaid?: number | null }>;
/** A spot pair: the book's coin («@107») and the token it trades. */
export type LiveSpotPair = Readonly<{ coin: string; baseToken: number }>;
/** A spot balance by token: all of it, and what rests in orders. */
export type LiveBalance = Readonly<{ total: number; hold: number }>;

const TRIGGER: Readonly<Record<string, ProStop['kind']>> = { takeProfitMarket: 'tp', takeProfitLimit: 'tp', stopMarket: 'sl', stopLimit: 'sl' };

type Building = { orders: ProHolding['orders'][number][]; stops: ProStop[]; position: ProHolding['position']; exitRate: number; pending: number[] };

/**
 * What the account holds on every market, by `targetKey` («perp:BTC», «spot:@107»): resting limits, triggers, the
 * position, the closing rate and the orders on their way. Spot's position is the base token held — whether or not an
 * order rests on the pair: five HYPE and no order is a position of five on HYPE's spot book, which Close sells.
 */
export function liveHoldings(input: Readonly<{
  orders: readonly LiveOrder[] | null;
  positions: readonly LivePosition[];
  spotPairs: readonly LiveSpotPair[];
  balances: ReadonlyMap<number, LiveBalance> | null;
  pending: Readonly<Record<number, unknown>>;
  exitRate: (coin: string) => number;
}>): Record<string, ProHolding> {
  const byKey: Record<string, Building> = {};
  const spotCoins = new Set(input.spotPairs.map((m) => m.coin));
  const of = (coin: string): Building => {
    const key = `${spotCoins.has(coin) ? 'spot' : 'perp'}:${coin}`;
    return (byKey[key] ??= { orders: [], stops: [], position: null, exitRate: input.exitRate(coin), pending: [] });
  };
  for (const o of input.orders ?? []) {
    const exit = TRIGGER[o.type];
    if (o.type === 'limit' && o.triggerPrice === null) of(o.coin).orders.push({ oid: o.oid, side: o.side, price: o.limitPrice, size: o.size });
    else if (o.triggerPrice !== null) of(o.coin).stops.push({ oid: o.oid, kind: exit && (o.reduceOnly || o.positionTpsl) ? exit : 'stop', side: o.side, trigger: o.triggerPrice, size: o.size, reduceOnly: o.reduceOnly });
    if (input.pending[o.oid]) of(o.coin).pending.push(o.oid);
  }
  for (const p of input.positions) if (p.size !== 0) of(p.coin).position = { size: p.size, entry: p.entry, liquidation: p.liquidation, fundingPaid: p.fundingPaid ?? null };
  /* Spot: the base coins held, as a position with no entry — the venue's balance does not say one. */
  for (const m of input.spotPairs) {
    const held = input.balances?.get(m.baseToken);
    if (held && held.total > 0) of(m.coin).position = { size: held.total, entry: null, liquidation: null };
  }
  return byKey;
}

/** The trading store's line, as the hand reads it. */
export type StoreNote = Readonly<{ text: string; ok: boolean; coin?: string }> | null;

/**
 * The refusal a store call that answered nothing wrote for itself: a line that is new since the call began (not the one
 * standing before it), a refusal, and on this market or on none — never an old line of another order or another
 * window. Null: the call wrote nothing (a second Close while the first is on its way); its first answers.
 */
export function freshRefusal(before: StoreNote, after: StoreNote, coin: string): string | null {
  if (after === null || after === before || after.ok) return null;
  if (after.coin !== undefined && after.coin !== coin) return null;
  return after.text.trim() ? after.text : 'why:UNKNOWN';
}

/** Hyperliquid's word on an order read by its id: what is left of it and its status; null — unknown to it, undefined — not read. */
export type OrderRead = Readonly<{ size: number; status: string }> | null | undefined;

/** What a spot order moved by hand places again: what was left of it — or why nothing goes. */
export type SpotRest = Readonly<{ place: number }> | Readonly<{ refuse: 'MOVE_FILLED' | 'MOVE_UNREAD' }>;

/**
 * Spot has no modify: a move is a cancel and a new limit. The new limit is for what was left of the old order when it
 * was cancelled — read from Hyperliquid after the cancel, as a perpetual's modify reads its order fresh — never the size
 * a list read seconds before, which a fill in between made too big. Nothing left: nothing placed, and said. Not read, or
 * still open (the cancel did not take): nothing placed either — a guess could make it bigger, or make two.
 */
export function spotRest(read: OrderRead, known: number): SpotRest {
  if (read === null || read === undefined || read.status === 'open') return { refuse: 'MOVE_UNREAD' };
  if (read.status === 'filled' || !(read.size > 0)) return { refuse: 'MOVE_FILLED' };
  return { place: known > 0 ? Math.min(read.size, known) : read.size };
}
