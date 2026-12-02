import { create } from 'zustand';
import type { PerpFill } from '../../engine/info.ts';
import { fillKey, keepPromise, promiseMoved, promiseOf, settlePromise, splitPracticeFee, twapKey, type ReceiptBy, type ReceiptFill, type ReceiptPromise } from '../../engine/receipt.ts';
import { agentOfCloid, protectiveOf } from '../agents/tag.ts';
import { algoOfCloid } from '../algo-tags.ts';

/**
 * The receipts' promises on this device: what each ticket showed before the press, kept under the order's id in
 * this browser (`localStorage`), nowhere else — no server keeps them, so a receipt on another device has no promise and
 * says so. Kept by the trading store at the press (`lib/trading/store.ts` `place`) and by practice's tickets; read by the
 * receipts wherever they stand (the history, the Journal of the terminal and of rxn.gg/portfolio). The math is the
 * engine's (`engine/receipt.ts`) — the promises too; here only the keeping and the fills in the receipts' form.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

export const RECEIPTS_STORE = 'rxn.receipts.v1';

/** What the device kept, read back: a damaged or foreign record is dropped, never trusted. */
export function parsePromises(text: string | null): readonly ReceiptPromise[] {
  if (!text) return [];
  try {
    const raw = JSON.parse(text) as unknown;
    const list = raw && typeof raw === 'object' && (raw as { v?: unknown }).v === 1 ? (raw as { promises?: unknown }).promises : null;
    return Array.isArray(list) ? list.map(promiseOf).filter((p): p is ReceiptPromise => p !== null) : [];
  } catch {
    return [];
  }
}

const storage = (): Storage | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

function readKept(): readonly ReceiptPromise[] {
  try {
    return parsePromises(storage()?.getItem(RECEIPTS_STORE) ?? null);
  } catch {
    return [];
  }
}

function write(promises: readonly ReceiptPromise[]): void {
  try {
    storage()?.setItem(RECEIPTS_STORE, JSON.stringify({ v: 1, promises }));
  } catch {
    /* A device that keeps nothing keeps the promises for this visit. */
  }
}

type State = {
  promises: readonly ReceiptPromise[];
  /** A promise at the press. */
  keep(promise: ReceiptPromise): void;
  /** Hyperliquid's answer to the order it was kept for. */
  settle(id: string, answer: Readonly<{ ok: boolean; id: string | null; answered?: boolean; coins?: number | null }>): void;
  /** The person moved the order after the press (its `cloid` or practice key). */
  moved(id: string): void;
};

/* Another tab's promise lands in what is kept, read again before every change: two tabs never write over each other. */
export const useReceipts = create<State>((set) => ({
  promises: typeof window === 'undefined' ? [] : readKept(),
  keep(promise) {
    const next = keepPromise(readKept(), promise, Date.now());
    write(next);
    set({ promises: next });
  },
  settle(id, answer) {
    const next = settlePromise(readKept(), id, answer);
    write(next);
    set({ promises: next });
  },
  moved(id) {
    const kept = readKept();
    const next = promiseMoved(kept, id);
    if (next.every((p, i) => p === kept[i])) return;
    write(next);
    set({ promises: next });
  },
}));

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === RECEIPTS_STORE) useReceipts.setState({ promises: parsePromises(event.newValue) });
  });
}

/* ------------------------------------------------------------- live fills -- */

/**
 * Who placed an order, by its `cloid`, when the person's ticket did not: the Guard's stop, a TP or SL closing (an order
 * with TP and SL goes under the exits' id too — its opening leg is the person's), an agent's order, an algorithm's.
 */
export function byOfCloid(cloid: string | null, closes: boolean): ReceiptBy | null {
  if (!cloid) return null;
  const protective = protectiveOf(cloid);
  if (protective === 'guard') return 'guard';
  if (agentOfCloid(cloid) !== null) return 'agent';
  if (protective === 'exit' && closes) return 'exit';
  return algoOfCloid(cloid) ? 'algo' : null;
}

/** A fill as the account reads it (`lib/trading/account.ts`), with what the engine's reading drops. */
export type LiveFill = PerpFill & Readonly<{ cloid?: string | null; crossed?: boolean | null; liquidated?: boolean; guard?: boolean; twapId?: number | null }>;

/** The account's fills in the receipts' form: a TWAP's slices one order, an algorithm's. */
export function liveReceiptFills(fills: readonly LiveFill[]): readonly ReceiptFill[] {
  return fills.map((f) => {
    const cloid = f.cloid ?? null;
    const twapId = typeof f.twapId === 'number' ? f.twapId : null;
    const by: ReceiptBy | null = f.liquidated ? 'liquidation' : f.guard ? 'guard' : twapId !== null ? 'algo' : byOfCloid(cloid, /^Close /i.test(f.direction));
    return { key: twapId !== null ? twapKey(f.coin, twapId) : fillKey(cloid, f.coin, f.orderId), coin: f.coin, time: f.time, price: f.price, size: f.size, side: f.side, fee: f.fee, builderFee: f.builderFee, closedPnl: f.closedPnl, crossed: f.crossed ?? null, by, twapId };
  });
}

/** The ids of the open orders a receipt knows a resting order by: their `cloid`, lower case. */
export function openIds(orders: readonly Readonly<{ cloid?: string | null }>[] | null | undefined): ReadonlySet<string> | null {
  return orders ? new Set(orders.flatMap((o) => (typeof o.cloid === 'string' ? [o.cloid.toLowerCase()] : []))) : null;
}

/* --------------------------------------------------------------- practice -- */

/** A line of the practice journal, as much of it as a receipt reads (`lib/practice/ledger.ts`). */
export type PracticeLine = Readonly<{ coin: string; t: number; what: string; side: 'buy' | 'sell' | null; price: string | null; size: string | null; fee: string; realised: string; order?: string | null; took?: boolean }>;

/** What rested in practice: a limit, but one whose fill took — the paper filled it at the market (`took`). */
const PRACTICE_MAKER = new Set(['limit']);
const PRACTICE_BY: Readonly<Record<string, ReceiptBy>> = { liquidation: 'liquidation', take_profit: 'exit', stop_loss: 'exit' };

/**
 * The practice journal's fills in the receipts' form. Practice charges one fee, split by the engine (`splitPracticeFee`):
 * RXN's practice rate on the fill's value — the line's own (`rxnRate` as a function, the engine's `practiceRunRates`: an
 * algorithm's resting order pays RXN's algorithm rate, a TWAP's slice none) — Hyperliquid's the rest. `algo` — the keys of the orders practice's
 * algorithms placed: their fills say so, as a live algorithm's do.
 */
export function practiceReceiptFills(ledger: readonly PracticeLine[], rxnRate: number | ((line: PracticeLine) => number), algo: ReadonlySet<string> = new Set()): readonly ReceiptFill[] {
  const out: ReceiptFill[] = [];
  const rateOf = typeof rxnRate === 'number' ? () => rxnRate : rxnRate;
  ledger.forEach((e, i) => {
    if (e.what === 'funding' || e.what === 'rejected' || !e.side || !e.price || !e.size) return;
    const price = Number(e.price);
    const size = Number(e.size);
    const fee = Number(e.fee);
    if (!(price > 0) || !(size > 0) || !Number.isFinite(fee)) return;
    const split = splitPracticeFee(fee, price * size, rateOf(e));
    out.push({
      /* A line with no order of its own (a liquidation, a line kept before receipts) stands alone. */
      key: e.order ?? `line:${e.coin}:${e.t}:${i}`,
      coin: e.coin,
      time: e.t,
      price,
      size,
      side: e.side,
      fee: split.hyperliquid,
      builderFee: split.rxn,
      closedPnl: Number(e.realised) || 0,
      crossed: !PRACTICE_MAKER.has(e.what) || e.took === true,
      by: PRACTICE_BY[e.what] ?? (e.order && algo.has(e.order) ? 'algo' : null),
    });
  });
  return out;
}


/* The practice ticket's promise is the engine's (`engine/receipt.ts` `practicePromise`). */
export { practicePromise } from '../../engine/receipt.ts';
