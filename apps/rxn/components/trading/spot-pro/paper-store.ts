import { create } from 'zustand';
import type { SpotBook, SpotQuote } from '../../../engine/spot-order.ts';
import { paperCancel, paperCross, paperOf, paperPlace, paperStart, type PaperFill, type PaperPair, type PaperProblem, type PaperSpot, type PaperTop } from '../../../engine/spot-paper.ts';

/**
 * Practice on the spot market page: a paper account of the engine's (`engine/spot-paper.ts`), kept on this
 * device, that fills the ticket's orders as the venue would — the same quote, the same fees — and never sends anything.
 * Resting limits are weighed against the pair's book as it moves (`cross`); what the last order did is said once.
 */

const KEY = 'rxn.spot.paper.v1';

/** What the last act did, said once under the ticket: `rested` — the id of the order left in the book; `cancelled` — an order taken off. */
export type PaperSaid = Readonly<{ at: number; ok: boolean; fill: PaperFill | null; problem: PaperProblem | null; rested: number | null; cancelled?: boolean }>;

type State = {
  loaded: boolean;
  paper: PaperSpot;
  said: PaperSaid | null;
  load: () => void;
  place: (input: Readonly<{ quote: SpotQuote; pair: PaperPair; top: PaperTop; book?: SpotBook | null }>) => boolean;
  cancel: (id: number) => void;
  cross: (coin: string, top: PaperTop) => void;
  reset: () => void;
};

const save = (paper: PaperSpot) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(paper));
  } catch {
    /* A browser that keeps nothing practises for this visit. */
  }
};

export const useSpotPaper = create<State>((set, get) => ({
  loaded: false,
  paper: paperStart(0),
  said: null,
  load: () => {
    if (get().loaded) return;
    let paper: PaperSpot | null = null;
    try {
      paper = paperOf(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
    } catch {
      paper = null;
    }
    set({ loaded: true, paper: paper ?? paperStart(Date.now()) });
  },
  place: ({ quote, pair, top, book }) => {
    const done = paperPlace(get().paper, { quote, pair, top, book, at: Date.now() });
    if (!done.ok) {
      set({ said: { at: Date.now(), ok: false, fill: null, problem: done.problem, rested: null } });
      return false;
    }
    save(done.state);
    set({ paper: done.state, said: { at: Date.now(), ok: true, fill: done.fill, problem: null, rested: done.order?.id ?? null } });
    return true;
  },
  cancel: (id) => {
    const done = paperCancel(get().paper, id);
    if (!done.ok) return;
    save(done.state);
    set({ paper: done.state, said: { at: Date.now(), ok: true, fill: null, problem: null, rested: null, cancelled: true } });
  },
  cross: (coin, top) => {
    const paper = get().paper;
    if (!paper.orders.some((o) => o.coin === coin)) return;
    const done = paperCross(paper, { coin, top, at: Date.now() });
    if (done.fills.length === 0) return;
    save(done.state);
    set({ paper: done.state, said: { at: Date.now(), ok: true, fill: done.fills.at(-1)!, problem: null, rested: null } });
  },
  reset: () => {
    const paper = paperStart(Date.now());
    save(paper);
    set({ paper, said: null });
  },
}));
