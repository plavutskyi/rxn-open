import { create } from 'zustand';
import type { ShareView } from './card.ts';

/**
 * The one card open now, and the document it opens in — the page's, or a block's own Picture-in-Picture window. Kept
 * apart from the row that asked for it, so the window stays when that row goes (a position closed by its TP, a fill
 * pushed down the list). Written by «Share», read by `components/share/ShareHost.tsx`.
 */
type State = Readonly<{
  open: Readonly<{ view: ShareView; doc: Document }> | null;
  show(view: ShareView, doc: Document): void;
  hide(): void;
}>;

export const useShare = create<State>((set) => ({
  open: null,
  show: (view, doc) => set({ open: { view, doc } }),
  hide: () => set({ open: null }),
}));
