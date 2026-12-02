import type { DensityChange, Signal } from '../../engine/screen.ts';
import type { Instrument } from '../workspace/contract.ts';

/**
 * The desk's one bus of events: what a window says for the others to hear, in the page. A market picked for a
 * group is no event: a window asks for it through its own `onInstrument` (the window contract), and the desk's model
 * moves the group.
 *
 * | Event | Who says it | Who hears it |
 * | --- | --- | --- |
 * | `pair` — a book and a chart of one market | the quotes' double click | the desk: it opens them in a colour of their own (the model's `pair`) |
 * | `density` — a wall in a book come or gone | an order book | the alerts |
 * | `signal` — a new signal of the screener | the screener | the alerts |
 *
 * A wall: the book says so when a level's dollars cross one of the desk's bars (`WALL_TIERS`, $100K to $50M) — up
 * (`appear`) or down, eaten or pulled (`vanish`) — with the market, the side, the price, the size now, its dollars now
 * (`usd`, 0 for a level gone) and before (`was`), and when; an alert compares the two with its own bar
 * (`densityMatches`). A level that only scrolled into or out of the book's reach says nothing (`walls.ts`).
 *
 * Pure: no React, no browser. Tested by `link.test.mjs`.
 */

export type PairEvent = Readonly<{ type: 'pair'; instrument: Instrument }>;
export type DensityEvent = Readonly<{ type: 'density' } & DensityChange>;
export type SignalEvent = Readonly<{ type: 'signal'; signal: Signal }>;

export type DeskEvent = PairEvent | DensityEvent | SignalEvent;
export type DeskEventType = DeskEvent['type'];
export type EventOf<T extends DeskEventType> = Extract<DeskEvent, { type: T }>;

export type Bus = Readonly<{
  /** Hears every event of a type; returns the stop. */
  on: <T extends DeskEventType>(type: T, listener: (event: EventOf<T>) => void) => () => void;
  /** Says an event: every listener of its type hears it, in the order they came; one that throws keeps the rest hearing. */
  emit: (event: DeskEvent) => void;
}>;

export function createBus(): Bus {
  const listeners = new Map<DeskEventType, Set<(event: DeskEvent) => void>>();
  return {
    on: (type, listener) => {
      const set = listeners.get(type) ?? new Set();
      const held = listener as (event: DeskEvent) => void;
      set.add(held);
      listeners.set(type, set);
      return () => {
        set.delete(held);
      };
    },
    emit: (event) => {
      for (const listener of [...(listeners.get(event.type) ?? [])]) {
        try {
          listener(event);
        } catch {
          // One window's failure is its own: the others still hear.
        }
      }
    },
  };
}

/** The page's bus. */
export const deskBus: Bus = createBus();
