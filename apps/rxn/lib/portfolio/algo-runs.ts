import { create } from 'zustand';
import { keepRun, runOf, type AlgoRun } from '../../engine/algo-journal.ts';

/**
 * The algorithm journal's runs on this device: each run of an algorithm or a bot, its plan at the start and its
 * child orders' ids, kept in this browser (`localStorage`), nowhere else — no server keeps them and no link shows them. A
 * run started on another device is not here. Written by the watchers (`algo-watch.ts`: the chases, Hyperliquid's TWAP, a
 * scale's ladder, practice's bots and grids) and by practice's Chase and TWAP; read by the Journal wherever it stands.
 * The math is the engine's (`engine/algo-journal.ts`); here only the keeping.
 *
 * Nothing here is ever in an order's way: a run is held in memory at once and kept on the device a moment later, in one
 * write for every change since (`later`, never inside the algorithm's own change); every step is tried and let go
 * (`noted`); a storage that keeps nothing keeps the runs for this visit, and the order goes as it would have.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

export const ALGO_RUNS_STORE = 'rxn.algos.v1';

/** What the device kept, read back: a damaged or foreign record is dropped, never trusted. */
export function parseRuns(text: string | null): readonly AlgoRun[] {
  if (!text) return [];
  try {
    const raw = JSON.parse(text) as unknown;
    const list = raw && typeof raw === 'object' && (raw as { v?: unknown }).v === 1 ? (raw as { runs?: unknown }).runs : null;
    return Array.isArray(list) ? list.map(runOf).filter((r): r is AlgoRun => r !== null) : [];
  } catch {
    return [];
  }
}

/** What a run note does, tried: whatever it throws stays here — an order or an algorithm never stops for its journal. */
export function noted<T>(note: () => T): T | null {
  try {
    return note();
  } catch {
    return null;
  }
}

/**
 * An action sent with its run noted beside it — never in its way, as a receipt's promise is (`sendWithPromise`): `before`
 * reads what the run needs at the press (the book, the middle), `after` writes the run from the answer. Either may throw
 * or keep nothing: the action goes, and its answer comes back, as without them. What `send` throws is thrown on.
 */
export async function withRunNote<C, T>(args: Readonly<{ before: () => C; send: () => Promise<T>; after: (ctx: C | null, outcome: T) => void }>): Promise<T> {
  const ctx = noted(args.before);
  const outcome = await args.send();
  noted(() => args.after(ctx, outcome));
  return outcome;
}

const storage = (): Storage | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

function readKept(): readonly AlgoRun[] {
  try {
    return parseRuns(storage()?.getItem(ALGO_RUNS_STORE) ?? null);
  } catch {
    return [];
  }
}

/** Whether what was given could be kept: a full or closed storage keeps nothing, and the runs stay for this visit. */
function write(runs: readonly AlgoRun[]): boolean {
  try {
    const kept = storage();
    if (!kept) return false;
    kept.setItem(ALGO_RUNS_STORE, JSON.stringify({ v: 1, runs }));
    return true;
  } catch {
    return false;
  }
}

/** Work for later, never now: a note made inside an algorithm's own change runs after it, never before its order goes. */
export function later(work: () => void): void {
  setTimeout(() => noted(work), 0);
}

/* What this page changed since its last write, by id, and what it put away: written in one go, merged with what other tabs
   kept meanwhile — theirs stand where this page did not touch them. */
const dirty = new Set<string>();
const gone = new Set<string>();
let flushing = false;

type State = {
  runs: readonly AlgoRun[];
  /** A run as it stands now: a new one, or one changed. Held in memory at once; kept on the device a moment later. */
  put(run: AlgoRun): void;
  /** A kept run changed by the engine's own step (`endRun`, `withChild`…); a run not kept, or not changed, is left. */
  change(id: string, step: (run: AlgoRun) => AlgoRun | null): void;
  /** A run that never began — its first order refused before it went: no run to keep. */
  drop(id: string): void;
};

export const useAlgoRuns = create<State>((set, get) => {
  /* Once after the change under way: every run this page touched since, in one write. */
  const flush = () => {
    flushing = false;
    noted(() => {
      if (!dirty.size && !gone.size) return;
      const mine = new Map(get().runs.map((r) => [r.id, r]));
      let next: readonly AlgoRun[] = readKept().filter((r) => !gone.has(r.id) && !dirty.has(r.id));
      for (const id of dirty) {
        const run = mine.get(id);
        if (run) next = keepRun(next, run, Date.now());
      }
      /* Kept: nothing left to write. Not kept (a full storage): the runs live on in this page, and are tried again later. */
      if (write(next)) {
        dirty.clear();
        gone.clear();
      }
    });
  };
  const soon = () => {
    if (flushing) return;
    flushing = true;
    setTimeout(flush, 0);
  };
  return {
    runs: typeof window === 'undefined' ? [] : readKept(),
    put(run) {
      noted(() => {
        set({ runs: keepRun(get().runs, run, Date.now()) });
        dirty.add(run.id);
        gone.delete(run.id);
        soon();
      });
    },
    change(id, step) {
      noted(() => {
        const was = get().runs.find((r) => r.id === id);
        const now = was ? step(was) : null;
        if (!was || !now || now === was) return;
        set({ runs: keepRun(get().runs, now, Date.now()) });
        dirty.add(id);
        soon();
      });
    },
    drop(id) {
      noted(() => {
        if (!get().runs.some((r) => r.id === id)) return;
        set({ runs: get().runs.filter((r) => r.id !== id) });
        dirty.delete(id);
        gone.add(id);
        soon();
      });
    },
  };
});

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key !== ALGO_RUNS_STORE) return;
    /* Another tab's runs come in; this page's own not yet written stay as this page has them. */
    noted(() => {
      const mine = useAlgoRuns.getState().runs.filter((r) => dirty.has(r.id));
      let next: readonly AlgoRun[] = parseRuns(event.newValue).filter((r) => !gone.has(r.id));
      for (const run of mine) next = keepRun(next, run, Date.now());
      useAlgoRuns.setState({ runs: next });
    });
  });
}

/** The kept run by its id, as this page holds it (another tab's writes reach it by `storage`): what a watcher steps from. */
export function keptRun(id: string): AlgoRun | null {
  return useAlgoRuns.getState().runs.find((r) => r.id === id) ?? null;
}
