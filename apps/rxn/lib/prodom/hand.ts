import { create } from 'zustand';
import type { DomSide } from '../../engine/dom.ts';
import type { ProKind, ProOrder, ProPlan, ProPosition } from '../../engine/prodom.ts';

/**
 * The pro order book's hands: what a window asks of whoever trades — the live trading code behind the door
 * (`components/trading/ProDomHand.tsx`) or Demo's paper accounts (`paper-perp.ts`, `paper-spot.ts`) — and what they tell
 * it of the person's account on each market. The window reaches no trading code: it draws the book, decides a press by
 * the engine's rules (`engine/prodom.ts`), asks the person when its settings say so, and hands the plan here.
 *
 * A market is named by its kind and the coin the venue's book carries: `perp:BTC`, `perp:xyz:TSLA`, `spot:@142`.
 */

/** What a hand needs to know of a market to trade it. */
export type ProTarget = Readonly<{
  kind: ProKind;
  /** The coin the book and the orders name: «BTC», «xyz:TSLA», «@142». */
  coin: string;
  szDecimals: number;
  /** Spot's order id (10000 + the pair's index); null on a perpetual, whose id the trading code knows. */
  asset: number | null;
  /** The perpetual a spot pair stands beside, as the spot ticket names it; the coin itself on a perpetual. */
  perp: string;
  base: string;
  quote: string;
  /** The best prices at the press, for an order at the market. */
  bid: number | null;
  ask: number | null;
}>;

export const targetKey = (kind: ProKind, coin: string): string => `${kind}:${coin}`;

/** A trigger resting on the market: a stop that opens, or the position's take-profit or stop-loss; its trigger and side. */
export type ProStop = Readonly<{ oid: number; kind: 'stop' | 'tp' | 'sl'; side: DomSide; trigger: number; size: number; reduceOnly: boolean }>;

export type ProHolding = Readonly<{
  /** Resting limits: what a drag moves and a right press cancels. */
  orders: readonly ProOrder[];
  stops: readonly ProStop[];
  position: ProPosition | null;
  /** The closing fee's rate, a fraction: what the position's result counts. */
  exitRate: number;
  /** Orders being cancelled or moved now. */
  pending: readonly number[];
}>;

export const NO_HOLDING: ProHolding = { orders: [], stops: [], position: null, exitRate: 0, pending: [] };

/** Whether a market holds a position: what Close and Reverse act on, and the lists' dot. */
export const hasPosition = (holding: ProHolding): boolean => holding.position !== null && holding.position.size !== 0;

/** The coins of the markets that hold a position («BTC», «@107»): the desk's lists name a market by the venue's coin. */
export function heldCoins(holdings: Readonly<Record<string, ProHolding>>): string[] {
  return Object.entries(holdings)
    .filter(([, h]) => hasPosition(h))
    .map(([key]) => key.slice(key.indexOf(':') + 1));
}

/**
 * How an order went: the venue's (or the paper account's) answer, how long it took, and why when it did not — words, or
 * a code the book says in the person's language: `why:<code>` (a refusal of the hand's own), `paper:<code>` (Demo's),
 * `lost:<said>` (a spot order moved: the old one cancelled, the new one refused for `<said>`). `warn` — an order that went
 * with a warning to say beside it (the safety catch's), said as a warning, not as good news.
 */
export type ProAnswer = Readonly<{ ok: boolean; ms: number | null; said: string | null; warn?: string | null }>;

export type ProHand = Readonly<{
  kind: 'live' | 'paper';
  /** Why the hand cannot trade now, in words (trading off, no wallet, a market Demo does not trade); null — it can. */
  blocked: (target: ProTarget) => string | null;
  /** A book opened on a market: whatever the hand needs to trade it is asked for now (a HIP-3 dex's list). */
  prepare?: (target: ProTarget) => void;
  place: (target: ProTarget, plan: Exclude<ProPlan, { kind: 'refuse' }>) => Promise<ProAnswer | null>;
  move: (target: ProTarget, oids: readonly number[], price: string) => Promise<ProAnswer | null>;
  /** A way out: never asked, never held by an old book. */
  cancel: (target: ProTarget, oids: readonly number[]) => Promise<ProAnswer | null>;
  close: (target: ProTarget) => Promise<ProAnswer | null>;
  reverse: (target: ProTarget) => Promise<ProAnswer | null>;
  /**
   * The day's loss reached: every order of the account that could open a position or turn one over — any not
   * reduce-only, a spot buy — taken off, and told to the person in `words` (the count) when there were any. Null — not
   * done (asked again a moment on).
   */
  takeOff?: (words: (n: number) => string) => Promise<number | null>;
}>;

type State = {
  live: ProHand | null;
  paper: ProHand | null;
  /** By `targetKey`, for each hand. */
  liveHoldings: Readonly<Record<string, ProHolding>>;
  paperHoldings: Readonly<Record<string, ProHolding>>;
};

export const useProHand = create<State>(() => ({ live: null, paper: null, liveHoldings: {}, paperHoldings: {} }));

/** Lends a hand while its maker stands; taken back (with its holdings) only by the same hand. */
export function lendProHand(which: 'live' | 'paper', hand: ProHand): () => void {
  useProHand.setState(which === 'live' ? { live: hand } : { paper: hand });
  return () => {
    const now = useProHand.getState();
    if ((which === 'live' ? now.live : now.paper) !== hand) return;
    useProHand.setState(which === 'live' ? { live: null, liveHoldings: {} } : { paper: null, paperHoldings: {} });
  };
}

/** Holdings told by a hand: one kind's markets replaced, the other kind's kept (the perps' and spot's paper accounts are two). */
export function setProHoldings(which: 'live' | 'paper', kind: ProKind | null, holdings: Readonly<Record<string, ProHolding>>): void {
  useProHand.setState((now) => {
    const before = which === 'live' ? now.liveHoldings : now.paperHoldings;
    const kept = kind === null ? {} : Object.fromEntries(Object.entries(before).filter(([key]) => !key.startsWith(`${kind}:`)));
    const next = { ...kept, ...holdings };
    return which === 'live' ? { liveHoldings: next } : { paperHoldings: next };
  });
}

/** What the person holds on a market in a mode; nothing while no hand says. */
export function useProHolding(mode: 'live' | 'paper', key: string): ProHolding {
  return useProHand((st) => (mode === 'live' ? st.liveHoldings : st.paperHoldings)[key] ?? NO_HOLDING);
}
