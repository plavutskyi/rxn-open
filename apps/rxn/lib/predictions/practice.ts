import { create } from 'zustand';
import { applyFill, EMPTY_PAPER, PAPER_STORE_KEY, readPaper, type PaperBook, type PaperQuote } from './paper.ts';

/**
 * The practice shares of outcome markets, as the page holds them: read from this browser on first use, written
 * back on each fill, taken again when another tab of this browser writes them. Nowhere else.
 */

type State = {
  book: PaperBook;
  read: boolean;
  load(): void;
  fill(fill: Readonly<{ coin: string; event: string; title: string; side: string; quote: PaperQuote }>): void;
};

const keep = (book: PaperBook) => {
  try {
    localStorage.setItem(PAPER_STORE_KEY, JSON.stringify(book));
  } catch {
    /* A browser that keeps nothing still practises: the shares last until the page is left. */
  }
};

export const usePaper = create<State>((set, get) => ({
  book: EMPTY_PAPER,
  read: false,
  load: () => {
    if (get().read) return;
    let raw: string | null = null;
    try {
      raw = localStorage.getItem(PAPER_STORE_KEY);
    } catch {
      raw = null;
    }
    set({ book: readPaper(raw), read: true });
    window.addEventListener('storage', (event) => event.key === PAPER_STORE_KEY && set({ book: readPaper(event.newValue) }));
  },
  fill: (fill) => {
    const book = applyFill(get().book, fill);
    if (book === get().book) return;
    set({ book });
    keep(book);
  },
}));
