import { create } from 'zustand';

/**
 * RXN's own algorithms running in Demo (a TWAP, a trailing stop), as Demo's Bots tab lists them. What runs them
 * is trading code, which Demo's own code does not reach: it writes them here through the door
 * (`components/trading/OwnRunsMirror.tsx`), with the way to stop one; a build without it leaves this empty.
 */
export type OwnRunLine = Readonly<{
  id: string;
  kind: 'twap' | 'trail';
  coin: string;
  side: 'long' | 'short';
  /** A TWAP's part done, 0…1; null for a trailing stop. */
  done: number | null;
}>;

type State = {
  lines: readonly OwnRunLine[];
  /** Stops a run by its id; null while nothing that runs them is on the page. */
  stop: ((id: string) => void) | null;
};

export const useOwnRunLines = create<State>(() => ({ lines: [], stop: null }));
