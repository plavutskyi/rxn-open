import type { DomSide } from '../../engine/dom.ts';

/**
 * The desk's ladders as its keys reach them: each ladder on screen says here what a key may ask of it, by market. A key
 * acts on the ladder under the pointer (`DomDesk.tsx`) — its market, its book, its working volume — within the press,
 * so the time of an order a key sends is the press's, as a click's is.
 */
export type LadderApi = Readonly<{
  /** An order of the working volume: at the market, or a post-only limit at the best price of its side. `stamp` — the press. */
  order: (side: DomSide, how: 'market' | 'best', stamp: number) => void;
  close: () => void;
  flip: () => void;
  cancelAll: () => void;
  centre: () => void;
  /** The price step one coarser (1) or one finer (−1) among the venue's. */
  step: (by: 1 | -1) => void;
}>;

const ladders = new Map<string, LadderApi>();

/** A ladder stands for its market while it is on screen; returns its leaving. A later one of the same market takes the place. */
export function registerLadder(coin: string, api: LadderApi): () => void {
  ladders.set(coin, api);
  return () => {
    if (ladders.get(coin) === api) ladders.delete(coin);
  };
}

export function ladderOf(coin: string): LadderApi | null {
  return ladders.get(coin) ?? null;
}
