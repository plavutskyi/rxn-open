import { create } from 'zustand';

/**
 * The ticket's side, and a price picked for it: the desk's switch and the phone's Long and Short open the same ticket;
 * a row of the book (on a build that trades) hands its price to the ticket — a limit there; a trade from a link asks
 * for the ticket on its side.
 */
type State = {
  side: 'long' | 'short';
  setSide: (side: 'long' | 'short') => void;
  /** The newest price picked on the book, and from which side: the ticket takes it as a limit that rests there. */
  /** A level picked on the book: its price, its side, and its size (the gear's «Book click sets the size»). */
  picked: Readonly<{ price: number; row: 'bid' | 'ask'; size?: number; at: number }> | null;
  pick: (price: number, row: 'bid' | 'ask', size?: number) => void;
  /** Trades asked from outside — a link from the Telegram bot: the side set, and the phone opens its ticket. */
  asked: number;
  ask: (side: 'long' | 'short') => void;
};

export const useTicket = create<State>((set) => ({
  side: 'long',
  setSide: (side) => set({ side }),
  picked: null,
  pick: (price, row, size) => set({ picked: { price, row, size, at: Date.now() } }),
  asked: 0,
  ask: (side) => set((st) => ({ side, asked: st.asked + 1 })),
}));
