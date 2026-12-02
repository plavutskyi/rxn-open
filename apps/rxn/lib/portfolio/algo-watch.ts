import { useMarket } from '../market/store.ts';
import { practiceRun, type PracticeRunSeen } from './algo-notes.ts';
import { keptRun, later, noted, useAlgoRuns } from './algo-runs.ts';

/**
 * Practice's runs in the algorithm journal: its bots and grids read from their stores as they
 * change and written down (`algo-notes.ts`) — kept after the bot is put away. A store's listener runs inside the bot's own
 * change: tried whole (`noted`), whatever it throws stays here.
 */

type Store<S> = Readonly<{ getState(): S; subscribe(listener: (state: S, before: S) => void): () => void }>;

/** Practice's bots and grids, as their stores change: kept here after the bot is put away. */
export function watchPractice<S>(store: Store<S>, list: (state: S) => readonly PracticeRunSeen[]): void {
  if (typeof window === 'undefined') return;
  const look = (state: S) => {
    const now = Date.now();
    for (const seen of noted(() => list(state)) ?? []) {
      noted(() => {
        const run = keptRun(`${seen.kind}-p-${seen.id}`.slice(0, 120));
        const next = practiceRun({ run, seen, now, mid: run ? run.plan.mid : (useMarket.getState().mids[seen.coin] ?? null) });
        if (next) useAlgoRuns.getState().put(next);
      });
    }
  };
  noted(() => {
    look(store.getState());
    store.subscribe((state, before) => {
      /* After the bot's own change, never inside it. */
      if (state !== before) later(() => look(state));
    });
  });
}
