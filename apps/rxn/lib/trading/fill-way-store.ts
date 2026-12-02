import { create } from 'zustand';
import { DEFAULT_FILL_WAY, fillWayOf, type FillWay } from '../../engine/smart-order.ts';

/**
 * The way the Market tab fills, kept on this device: the person's pick stays for the next visit, in this
 * browser alone. Until one is picked — or where the browser keeps nothing — the market order, as the ticket always sent.
 * Read once the page is up (`load`), so the server's page and the first one drawn here agree.
 */

const WAY_STORE = 'rxn.ticket.way.v1';

type State = {
  way: FillWay;
  load: () => void;
  pick: (way: FillWay) => void;
};

export const useFillWay = create<State>((set) => ({
  way: DEFAULT_FILL_WAY,
  load: () => {
    try {
      set({ way: fillWayOf(window.localStorage.getItem(WAY_STORE)) });
    } catch {
      /* Nothing kept here: the market order. */
    }
  },
  pick: (way) => {
    try {
      window.localStorage.setItem(WAY_STORE, way);
    } catch {
      /* Picked for this visit; the next starts at the market order. */
    }
    set({ way });
  },
}));
