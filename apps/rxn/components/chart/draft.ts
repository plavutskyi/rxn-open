import { useEffect } from 'react';
import { create } from 'zustand';
import type { DraftPicture } from './draft-lines';

/**
 * What the open tickets would place, for the chart to draw before the button. A panel puts its picture
 * here while it stands and takes it away when it goes (`useDraftPicture`); the ticket says it is open (`useTicketOpen`),
 * so the ticket's own draft lines — its limit, its stop, its TP and SL — leave the chart with it. Nothing here trades.
 *
 * On a phone the ticket is a sheet over the chart: «See on chart» lays it aside (`peek`) and its lines stay on the
 * candles — to look, to drag — until the ticket opens again (Long, Short) or the chart's «Hide» puts them away.
 */
type State = {
  pictures: Readonly<Record<string, DraftPicture>>;
  /** How many tickets stand now, live (practice's chart draws the paper account's lines alone). */
  tickets: number;
  /** The phone's ticket laid aside to see its lines on the chart: they stay while it is. */
  peek: boolean;
  put(id: string, picture: DraftPicture | null): void;
  /** Its panel gone: the picture goes — but a live one stays while the phone's ticket is laid aside. */
  leave(id: string): void;
  open(by: 1 | -1): void;
  setPeek(on: boolean): void;
};

/**
 * A picture as it is told apart: its lines, sides and marks — not the live price its recipe carries for a later layout
 * (a grid's line changes its side only when the price crosses it, and the picture then says so). The same picture at
 * every tick is put once, and the chart does not name its lines again each tick.
 */
export const pictureKey = (p: DraftPicture | null) => (p ? JSON.stringify(p, (k, v) => (k === 'recipe' && v && typeof v === 'object' ? { ...v, price: undefined } : v)) : '');

const same = (a: DraftPicture | undefined, b: DraftPicture | null) => (a === undefined ? b === null : b !== null && pictureKey(a) === pictureKey(b));

export const useChartDraft = create<State>((set, get) => ({
  pictures: {},
  tickets: 0,
  peek: false,
  put: (id, picture) => {
    if (same(get().pictures[id], picture)) return;
    const pictures = { ...get().pictures };
    if (picture) pictures[id] = picture;
    else delete pictures[id];
    set({ pictures });
  },
  leave: (id) => {
    if (get().peek && get().pictures[id]?.practice === false) return;
    get().put(id, null);
  },
  /* A ticket that opens again takes its lines back: the look aside is over. */
  open: (by) => set({ tickets: Math.max(0, get().tickets + by), ...(by > 0 ? { peek: false } : {}) }),
  /* Put away: the live pictures the closed ticket left go with it. */
  setPeek: (peek) => set(peek ? { peek } : { peek, ...(get().tickets === 0 ? { pictures: Object.fromEntries(Object.entries(get().pictures).filter(([, p]) => p.practice)) } : {}) }),
}));

/** A panel's picture on the chart while the panel stands: put again on every change, taken away when it goes. */
export function useDraftPicture(id: string, picture: DraftPicture | null) {
  const key = pictureKey(picture);
  useEffect(() => {
    useChartDraft.getState().put(id, picture);
    // The key stands for the picture: the same picture put again changes nothing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, key]);
  /* Gone with its panel — unless the ticket was laid aside to see it on the chart. */
  useEffect(() => () => useChartDraft.getState().leave(id), [id]);
}

/** The ticket stands: its draft lines are on the chart while it does. */
export function useTicketOpen(on = true) {
  useEffect(() => {
    if (!on) return;
    useChartDraft.getState().open(1);
    return () => useChartDraft.getState().open(-1);
  }, [on]);
}

/** A picture on the chart from inside a component that may return early: drawn wherever it stands, it draws nothing itself. */
export function DraftOnChart({ id, picture }: { id: string; picture: DraftPicture | null }) {
  useDraftPicture(id, picture);
  return null;
}
