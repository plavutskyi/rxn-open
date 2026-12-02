'use client';

import { create } from 'zustand';

/**
 * The Order book block's tab, Book or Trades: the block opens on the book, and the tab this device last chose
 * stays — on Trade and on Scalp alike (with the ladder on Scalp's chart the block's tabs are the same two: the scalper's
 * book, or the tape). Spot is the market's own, a tab only where the market has one: never remembered. A device that
 * keeps nothing (a private window, storage blocked) opens on the book every time.
 */
export type BookTab = 'book' | 'trades';

export const BOOK_TAB_KEY = 'rxn.book.v1';

/** The tab a stored word names: Trades only when it says so, the book otherwise. */
export function bookTabOf(stored: string | null | undefined): BookTab {
  return stored === 'trades' ? 'trades' : 'book';
}

function remembered(): BookTab {
  try {
    return bookTabOf(typeof window === 'undefined' ? null : window.localStorage.getItem(BOOK_TAB_KEY));
  } catch {
    return 'book';
  }
}

/** Read once, when the page first needs it (the blocks open on the client, after the desk starts). */
export const useBookTab = create<{ tab: BookTab; setTab: (tab: BookTab) => void }>((set) => ({
  tab: remembered(),
  setTab: (tab) => {
    set({ tab });
    try {
      window.localStorage.setItem(BOOK_TAB_KEY, tab);
    } catch {
      /* Kept for this visit only. */
    }
  },
}));
