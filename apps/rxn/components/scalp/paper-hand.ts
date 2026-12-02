'use client';

import { wirePrice } from '@/engine/market';
import { domRunClose, domRunReverse, type DomOrder, type DomOutcome, type DomRun, type DomRunIo } from '@/engine/dom';
import { useMarket } from '@/lib/market/store';
import { marketLimit } from '@/lib/practice/drafts';
import { bookOf, cancelOrder, closePosition, ensureBook, placeOrder, refusalWords, setExits } from '@/lib/practice/engine';
import { leverageOf, usePracticeForm, type PracticeMarket } from '@/lib/practice/form';
import { practiceFees } from '@/lib/practice/rules';
import { setPracticeGuard, usePractice } from '@/lib/practice/store';
import type { PaperState } from '@/lib/practice/types';
import { lendHand, useDomHand, type DomAnswer, type DomExit, type DomHand, type DomHolding } from './dom-hand';

/**
 * The trading ladder's hand in Practice (`RXN_DOM`): Demo's paper account, as the practice ticket trades it — a limit
 * rests on paper, an order at the market fills on paper with the book's slippage, a stop waits for its trigger, a drag
 * moves a paper order (cancelled and placed again at the new price: the paper account has no move of its own), a cross
 * cancels it, C and a click sets the position's take-profit or stop-loss, and the foot of the ladder closes, turns round
 * and clears. Nothing leaves the page and nothing is reviewed: Demo's orders are paper. Leverage and margin are the
 * practice ticket's (a held position keeps its own). Loaded only while Practice is on and the ladder stands.
 */

/** The paper account's ids are its lines' text; the ladder speaks of numbers. */
const ids = new Map<string, number>();
const lines = new Map<number, string>();
let next = 1;
const oidOf = (line: string): number => {
  let oid = ids.get(line);
  if (oid === undefined) {
    oid = next++;
    ids.set(line, oid);
    lines.set(oid, line);
  }
  return oid;
};

const OPEN = new Set(['resting', 'partial', 'sent']);

/** A market's paper state, as the ladder draws it: its resting limits and stops, the exits on the position, the position. */
function holdingOf(state: PaperState, exitRate: number, guard: boolean): DomHolding {
  const orders: DomOrder[] = [];
  const exits: DomExit[] = [];
  for (const line of state.lines) {
    if (!OPEN.has(line.state)) continue;
    if (line.role === 'limit' && !line.trigger) orders.push({ oid: oidOf(line.id), side: line.side, price: Number(line.price), size: Number(line.remaining) });
    else if (line.role === 'stop' && line.trigger && !line.reduce_only) orders.push({ oid: oidOf(line.id), side: line.side, price: Number(line.trigger), size: Number(line.remaining), kind: 'stop' });
    else if (line.role === 'take_profit' || line.role === 'stop_loss') exits.push({ kind: line.role === 'take_profit' ? 'tp' : 'sl', price: Number(line.trigger ?? line.price) });
  }
  const p = state.position;
  const size = p ? Number(p.size) : 0;
  return {
    orders,
    exits,
    position: p && size !== 0 ? { size, entry: Number(p.entry), liquidation: p.liquidation ? Number(p.liquidation) : null } : null,
    exitRate,
    pending: [],
    guard,
  };
}

function marketOf(coin: string): PracticeMarket | null {
  const asset = useMarket.getState().known[coin];
  return asset ? { coin, szDecimals: asset.szDecimals, marketMax: asset.maxLeverage, onlyIsolated: asset.onlyIsolated } : null;
}

type PaperAnswer = Readonly<{ ok: boolean; reason?: Parameters<typeof refusalWords>[0] }>;

/** How long a close or a reverse waits for a paper order at the market to fill: the book's next tick, a second or two. */
const PAPER_FILL_MS = 3_000;

/** A paper order never leaves the page: there is no trip to Hyperliquid to time (`ms` null). */
const done = (answer: PaperAnswer): DomAnswer => ({ ok: answer.ok, ms: null, said: answer.ok || !answer.reason ? null : refusalWords(answer.reason), verdict: answer.ok ? 'done' : 'refused' });
/** A paper answer as the trading code's outcome: taken, or refused — paper never goes silent. */
const outcomeOf = (answer: PaperAnswer): DomOutcome => (answer.ok ? { ok: true, state: 'confirmed', legs: [{ kind: 'success' }] } : { ok: false, state: 'rejected', legs: [{ kind: 'error' }] });
const ran = (run: DomRun): DomAnswer => ({ ok: run.done, ms: null, said: null, verdict: run.verdict ?? undefined, run });
/** The paper position's size now, as the paper book holds it (the store hears it a moment later): what a close and a reverse read again after each step. */
const paperSize = (coin: string): number | null => {
  const size = Number(bookOf(coin)?.state().position?.size ?? usePractice.getState().books[coin]?.position?.size ?? 0);
  return size !== 0 && Number.isFinite(size) ? size : null;
};

/** The position's take-profit and stop-loss on paper now, as prices: the one not set keeps its place. */
function exitsOf(coin: string): { tp: string | null; sl: string | null } {
  const state = usePractice.getState().books[coin];
  const open = (state?.lines ?? []).filter((l) => OPEN.has(l.state));
  const tp = open.find((l) => l.role === 'take_profit');
  const sl = open.find((l) => l.role === 'stop_loss');
  return { tp: tp ? String(tp.trigger ?? tp.price) : null, sl: sl ? String(sl.trigger ?? sl.price) : null };
}

/** Lends the paper hand to the ladder and keeps its holdings in step with the paper account; returns the release. */
export function startPaperHand(): () => void {
  const terms = (coin: string) => {
    const market = marketOf(coin);
    const form = usePracticeForm.getState().form;
    const book = usePractice.getState().books[coin];
    const held = book?.position?.leverage ?? null;
    const margin = market?.onlyIsolated ? ('isolated' as const) : (usePractice.getState().modes[coin] ?? form.margin);
    return { market, leverage: market ? leverageOf(form, market, held) : 1, margin };
  };
  const exitAt = (coin: string, kind: 'tp' | 'sl', price: number): DomAnswer | null => {
    const market = marketOf(coin);
    if (!market) return null;
    const now = exitsOf(coin);
    const at = wirePrice(price, market.szDecimals);
    return done(setExits(coin, kind === 'tp' ? at : now.tp, kind === 'sl' ? at : now.sl));
  };
  /** A close's and a reverse's steps on paper; the account read once a paper order at the market has filled. */
  const paperIo = (coin: string): DomRunIo => {
    let seen = paperSize(coin);
    return {
      close: () => Promise.resolve(outcomeOf(closePosition(coin, 1))),
      open: (plan) => {
        const { market, leverage, margin } = terms(coin);
        if (!market) return Promise.resolve(null);
        return Promise.resolve(outcomeOf(placeOrder(coin, { kind: 'market', side: plan.side, size: plan.open, limit: marketLimit(plan.price, plan.side, market.szDecimals) }, { leverage, margin })));
      },
      /* A paper order at the market fills on the book's next tick: the position is read once it moved, or after a while. */
      reread: async () => {
        const until = Date.now() + PAPER_FILL_MS;
        while (paperSize(coin) === seen && Date.now() < until) await new Promise((resolve) => setTimeout(resolve, 50));
        seen = paperSize(coin);
        return seen;
      },
    };
  };
  const hand: DomHand = {
    kind: 'paper',
    blocked: null,
    armed: true,
    preview: () => null,
    place: (coin, plan) => {
      const { market, leverage, margin } = terms(coin);
      if (!market) return Promise.resolve(null);
      const price = wirePrice(plan.price, market.szDecimals);
      const answer =
        plan.kind === 'limit'
          ? placeOrder(coin, { kind: 'limit', side: plan.side, size: plan.size, price }, { leverage, margin })
          : plan.kind === 'stop'
            ? placeOrder(coin, { kind: 'stop', side: plan.side, size: plan.size, trigger: price }, { leverage, margin })
            : placeOrder(coin, { kind: 'market', side: plan.side, size: plan.size, limit: marketLimit(plan.price, plan.side, market.szDecimals) }, { leverage, margin });
      return Promise.resolve(done(answer));
    },
    move: (coin, oids, price) => {
      const { market, leverage, margin } = terms(coin);
      const state = usePractice.getState().books[coin];
      if (!market || !state) return Promise.resolve(null);
      let answer: PaperAnswer = { ok: true };
      for (const oid of oids) {
        const line = state.lines.find((l) => l.id === lines.get(oid));
        if (!line) continue;
        const gone = cancelOrder(coin, line.id);
        if (!gone.ok) {
          answer = gone;
          break;
        }
        answer = placeOrder(coin, { kind: 'limit', side: line.side, size: line.remaining, price: wirePrice(price, market.szDecimals) }, { leverage, margin });
        if (!answer.ok) break;
      }
      return Promise.resolve(done(answer));
    },
    cancel: (coin, oids) => {
      let answer: PaperAnswer = { ok: true };
      for (const oid of oids) {
        const line = lines.get(oid);
        if (!line) continue;
        const gone = cancelOrder(coin, line);
        if (!gone.ok) answer = gone;
      }
      return Promise.resolve(done(answer));
    },
    exit: (coin, kind, price) => Promise.resolve(exitAt(coin, kind, price)),
    /* Closed, then read again: «closed» only once the paper position is flat. */
    close: (coin) => domRunClose(paperIo(coin), paperSize(coin) ?? 0).then(ran),
    /* Turned round as the live hand does: closed, read flat, then the reviewed size opened the other way at the market. */
    flip: (coin, plan) => {
      const { market } = terms(coin);
      if (!market) return Promise.resolve(null);
      return domRunReverse(paperIo(coin), plan, paperSize(coin) ?? 0).then(ran);
    },
    cancelAll: (coin) => {
      const state = usePractice.getState().books[coin];
      let answer: PaperAnswer = { ok: true };
      for (const line of state?.lines ?? []) {
        if (!OPEN.has(line.state) || line.reduce_only) continue;
        const gone = cancelOrder(coin, line.id);
        if (!gone.ok) answer = gone;
      }
      return Promise.resolve(done(answer));
    },
    setGuard: (coin, on) => setPracticeGuard(coin, on),
  };
  const release = lendHand(hand);
  const sync = () => {
    if (useDomHand.getState().hand !== hand) return;
    const { books, replay, replayState, guardOff } = usePractice.getState();
    const rate = practiceFees().taker;
    const holdings: Record<string, DomHolding> = {};
    for (const [coin, state] of Object.entries(books)) holdings[coin] = holdingOf(state, rate, guardOff[coin] !== true);
    if (replay && replayState) holdings[replay.coin] = holdingOf(replayState, rate, guardOff[replay.coin] !== true);
    /* A market on the desk the paper account never traded: nothing held, the Guard's switch as Demo keeps it. */
    for (const coin of useDomHand.getState().desk) holdings[coin] ??= { orders: [], exits: [], position: null, exitRate: rate, pending: [], guard: guardOff[coin] !== true };
    useDomHand.getState().setHoldings(holdings);
  };
  /* Every market on the desk has its paper book — a pinned market's ladder trades on paper as the chart's does. */
  const books = () => {
    for (const coin of useDomHand.getState().desk) void ensureBook(coin);
  };
  books();
  sync();
  const stop = usePractice.subscribe(sync);
  const stopDesk = useDomHand.subscribe((now, before) => {
    if (now.desk === before.desk) return;
    books();
    sync();
  });
  return () => {
    stop();
    stopDesk();
    release();
  };
}
