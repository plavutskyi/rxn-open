import { create } from 'zustand';

/**
 * Practice's paper Chase and TWAP as they run in this page (`algos.ts`): one a market at most, never on a grid's
 * or a bot's. Not kept across a reload — a run in the page stops with it, and the journal says so (`engine/algo-journal.ts`).
 * Read by the practice engine (`engine.ts`: the market's rates and the person's own orders there wait), and by the ticket.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

export type PaperAlgoKind = 'chase' | 'twap';

export type PaperAlgo = Readonly<{
  kind: PaperAlgoKind;
  /** Its run in the algorithm journal. */
  runId: string;
  coin: string;
  side: 'long' | 'short';
  /** Coins in all, on the market's lot. */
  total: number;
  szDecimals: number;
  startedAt: number;
  /** A chase's worst price; when it takes what is left (null — never). */
  cap: number | null;
  takeAt: number | null;
  /** A chase's order resting now: its key and price. */
  resting: Readonly<{ key: string; price: number }> | null;
  moves: number;
  lastMoveAt: number;
  /** A TWAP's minutes, its slices, the slices sent. */
  minutes: number | null;
  slices: number;
  made: number;
  /** Every order it placed, by its practice key. */
  keys: readonly string[];
  /** A TWAP's slice on its way: the market's taker fee is the slice's own (no RXN fee) until it has filled. */
  slicing?: boolean;
  /** ms it waited while practice was off: a TWAP's slices go on at their pace from its return, the time away not made up at once. */
  waited?: number;
  /**
   * Since when a TWAP's slice has waited for the day to be read: a minute of it ends the run (`UNREAD`), as a live run's;
   * once it goes on, the wait is added to `waited` — its slices keep their pace, never a burst to catch up.
   */
  heldSince?: number | null;
  /** Coins filled, as the practice journal has them. */
  filled: number;
  state: 'running' | 'done' | 'stopped';
  /** Why it ended: `FILLED`, `HAND`, `MOVES`… */
  end: string | null;
}>;

export const usePaperAlgos = create<{ algos: Readonly<Record<string, PaperAlgo>> }>(() => ({ algos: {} }));

/** The kind of the paper algorithm running on a market now, or null. */
export function paperAlgoOn(coin: string): PaperAlgoKind | null {
  const algos = usePaperAlgos.getState().algos;
  const a = Object.hasOwn(algos, coin) ? algos[coin] : undefined;
  return a && a.state === 'running' ? a.kind : null;
}

/** Whether a paper TWAP's slice is on its way on a market: only then does a taker there pay the TWAP's fee. */
export function paperSlicing(coin: string): boolean {
  const algos = usePaperAlgos.getState().algos;
  const a = Object.hasOwn(algos, coin) ? algos[coin] : undefined;
  return !!a && a.state === 'running' && a.kind === 'twap' && a.slicing === true;
}

export function putPaperAlgo(algo: PaperAlgo): void {
  usePaperAlgos.setState((st) => ({ algos: { ...st.algos, [algo.coin]: algo } }));
}

/** An ended one put away from the ticket; its run stays in the journal. */
export function dropPaperAlgo(coin: string): void {
  const a = usePaperAlgos.getState().algos[coin];
  if (!a || a.state === 'running') return;
  usePaperAlgos.setState((st) => {
    const algos = { ...st.algos };
    delete algos[coin];
    return { algos };
  });
}
