/**
 * RXN's own TWAP in Demo: each child an order of the paper account on the market's live paper book — at the market,
 * walking the book, never past its limit — paying what a live child pays: Hyperliquid's taker rate and RXN's rate on an
 * order that takes (`rules.ts`), as an order by hand in Demo does. No money, no key, nothing signed or sent.
 *
 * What a child filled is the paper account's journal by the child's own order key (`ledger.ts`), once its order is no
 * longer on its way. The paper account has no trailing run of RXN's: its stop calls answer «not here».
 */

import { runFills } from '../../engine/run-fills.ts';
import { algoOrder, bookSettling, ensureBook, liveBook } from '../practice/engine.ts';
import { marketSlippageBps, practiceOpens } from '../practice/rules.ts';
import { usePractice } from '../practice/store.ts';
import { topLevels, topMark, topMid } from './tops.ts';
import type { AlgoPort, FillsRead } from './types.ts';

const practising = () => usePractice.getState().on && !usePractice.getState().elsewhere;

/** The paper journal's fills of these order keys, summed by the engine (`engine/run-fills.ts`) as Hyperliquid's are. */
function journalFills(keys: readonly string[]): FillsRead {
  const mine = new Set(keys);
  /* The paper journal keeps one fee a fill: RXN's part of it is not said apart there. */
  return runFills(usePractice.getState().ledger.flatMap((line) => (line.order && mine.has(line.order) && line.size && line.price ? [{ key: line.order, size: Number(line.size), price: Number(line.price), fee: Number(line.fee) || 0, builderFee: 0 }] : [])));
}

/** Why a run cannot start on this market in Demo now, or null. */
export function practiceStartProblem(coin: string): 'MARKET' | 'NO_BOOK' | 'SETTLING' | null {
  if (!practiceOpens(coin)) return 'MARKET';
  if (!liveBook(coin)) {
    void ensureBook(coin);
    return 'NO_BOOK';
  }
  if (bookSettling(coin)) return 'SETTLING';
  return null;
}

export const practicePort: AlgoPort = {
  place: 'practice',
  ready: practising,
  /* Paper orders never reach Hyperliquid: RXN's switch is not asked of them. */
  mayOpen: async () => true,
  owner: () => null,
  mid: topMid,
  mark: topMark,

  async sendChild(order) {
    if (!practising()) return { kind: 'refused', problems: ['PRACTICE_OFF'], detail: null };
    const side = order.side === 'long' ? 'buy' : 'sell';
    /* A part of a TWAP the page's own limits weighed whole as it began: placed as the run's step, not weighed again as a
       new order — yet a day lost or not read stops it. */
    const answer = algoOrder(order.coin, { kind: 'market', side, size: order.size, limit: order.limit }, marketSlippageBps(side, Number(order.size), topLevels(order.coin)), true);
    /* The day not read for a moment: nothing went — the run waits, as for a venue it cannot reach, and sends again. */
    if (!answer.ok && (answer.stopped === 'UNREAD' || answer.stopped === 'WAIT')) return { kind: 'unsent', detail: answer.stopped };
    if (!answer.ok || !answer.order) return { kind: 'refused', problems: [answer.ok ? 'REFUSED' : answer.reason], detail: null };
    return { kind: 'pending', key: answer.order };
  },

  async childStatus(coin, key) {
    /* A run of another market than the one in sight, after a reload: its paper book is asked for, and the child waits. */
    if (!liveBook(coin)) {
      void ensureBook(coin);
      return null;
    }
    if (bookSettling(coin)) return { kind: 'pending' };
    const read = journalFills([key]);
    return { kind: 'settled', filled: read.coins, price: read.averagePrice };
  },

  async fills(_coin, keys) {
    return journalFills(keys);
  },

  async position(coin) {
    const size = liveBook(coin)?.state().position?.size;
    return size === undefined || size === null ? 0 : Number(size);
  },

  async placeStop() {
    return { ok: false, problems: ['PRACTICE'], detail: null };
  },
  async cancelStop() {
    return false;
  },
  async stopStatus() {
    return 'gone' as const;
  },
  async requestsLeft() {
    /* Paper orders spend none of Hyperliquid's requests. */
    return Number.MAX_SAFE_INTEGER;
  },
};
