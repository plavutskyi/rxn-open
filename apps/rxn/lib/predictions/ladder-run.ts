import { create } from 'zustand';
import { hlFetch } from '../market/info.ts';
import { HL } from '../network.ts';
import { holdBook } from './feed.ts';
import type { PredictionEvent } from './hip4.ts';
import { ladderLoop } from './ladder-loop.ts';
import { clearLadder, closePriceOf, emptyLadder, LADDER_STORE_KEY, readLadder, startLadder, stopLadder, type LadderRecord, type LadderStartProblem } from './ladder.ts';

/**
 * The ladder's Demo run as the page holds it: read from this browser when the Trade page opens (`LadderKeep`) — whether
 * or not the bot's board is looked at — and moved by its loop while a run is on (`ladder-loop.ts`): each side's live
 * book in, the engine's plan applied to the paper orders (`ladder.ts`), written back. Reads only: Hyperliquid's public
 * books on the page's socket and, once, the underlying's minute at the close. No wallet, no key, nothing sent.
 */

type State = {
  record: LadderRecord;
  read: boolean;
  load(): void;
  /** Starts a run on `event` with `budgetUsd`; says why not, or null. */
  start(event: PredictionEvent, budgetUsd: number): LadderStartProblem | null;
  stop(): void;
  /** Puts the run away — a settled one for a new run, a stopped one discarded. */
  clear(): void;
};

function keep(record: LadderRecord): void {
  try {
    localStorage.setItem(LADDER_STORE_KEY, JSON.stringify(record));
  } catch {
    /* A browser that keeps nothing still runs: the run lasts until the page is left. */
  }
}

const put = (record: LadderRecord) => {
  useLadder.setState({ record });
  keep(record);
};

async function closePrice(coin: string, closesAt: number): Promise<number | null> {
  try {
    const res = await hlFetch(HL.info, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'candleSnapshot', req: { coin, interval: '1m', startTime: closesAt - 2 * 60_000, endTime: closesAt } }), cache: 'no-store' });
    return res.ok ? closePriceOf(await res.json(), closesAt) : null;
  } catch {
    return null;
  }
}

const loop = ladderLoop({
  get: () => useLadder.getState().record,
  put: (record, written) => {
    useLadder.setState({ record });
    if (written) keep(record);
  },
  holdBook,
  closePrice,
  now: () => Date.now(),
  every: (ms, fn) => {
    const timer = setInterval(fn, ms);
    return () => clearInterval(timer);
  },
  locks: () => (typeof navigator !== 'undefined' ? navigator.locks : undefined),
});

export const useLadder = create<State>((set, get) => ({
  record: emptyLadder(0),
  read: false,
  load: () => {
    if (get().read) return;
    let raw: string | null = null;
    try {
      raw = localStorage.getItem(LADDER_STORE_KEY);
    } catch {
      raw = null;
    }
    set({ record: readLadder(raw, Date.now()), read: true });
    window.addEventListener('storage', (event) => {
      if (event.key !== LADDER_STORE_KEY) return;
      set({ record: readLadder(event.newValue, Date.now()) });
      loop.ensure();
    });
    loop.ensure();
  },
  start: (event, budgetUsd) => {
    const out = startLadder(get().record, event, budgetUsd, Date.now());
    if (out.problem) return out.problem;
    put(out.record);
    loop.ensure();
    return null;
  },
  stop: () => {
    const { record } = get();
    if (record.run) put({ ...record, run: stopLadder(record.run, Date.now()) });
  },
  clear: () => {
    loop.stop();
    put(clearLadder(get().record, Date.now()));
  },
}));
