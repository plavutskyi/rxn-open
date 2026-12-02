/**
 * Venue adapters for the intent engine: every intent names its venue, and
 * every venue answers the same four things — place, modify, cancel, and a
 * stream of what became of its orders. The terminal's blocks speak to an
 * adapter, never to a venue's API.
 *
 * - **Hyperliquid** — the one adapter: the intent engine as it is
 *   (`IntentEngine`), the page's socket streams feeding its ledger — its own
 *   perps, the HIP-3 dexes and spot alike (an asset id names which).
 *
 * The futures engine also carried a stub of a second venue on another
 * network; RXN trades on Hyperliquid alone, so the stub is not here.
 * `intent.ts` is kept byte for byte, so its list of venue names still says
 * that second name: no adapter answers to it, and nothing builds one.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import type { Cloid } from "./actions.ts";
import type { Intent, IntentEngine, IntentListener, IntentSpec, RunInput, Venue, VenueOrder } from "./intent.ts";

export type PlaceSpec = Extract<IntentSpec, { kind: "place" }>;
export type ModifySpec = Extract<IntentSpec, { kind: "modify" | "batchModify" }>;
export type CancelSpec = Extract<IntentSpec, { kind: "cancel" }>;

/** What the venue's own streams say, fed in by whoever holds the connection (the page's feed layer). */
export type VenueStream = Readonly<{
  /** Orders as the venue reports them; the ones whose state changed. */
  orders(data: unknown): readonly VenueOrder[];
  /** Account events (a cancel the venue made itself, …). */
  events(data: unknown, at: number): readonly VenueOrder[];
  /** The connection is back: take the venue's snapshot, so no order stays a ghost. */
  reconnected(): Promise<readonly VenueOrder[]>;
  /** The orders open now, as the venue last said. */
  open(): readonly VenueOrder[];
}>;

export type VenueAdapter = Readonly<{
  venue: Venue;
  /** Whether this venue trades yet; a stub refuses every action. */
  live: boolean;
  place(spec: PlaceSpec, input: RunInput, listener?: IntentListener, id?: Cloid): Promise<Intent>;
  modify(spec: ModifySpec, input: RunInput, listener?: IntentListener): Promise<Intent>;
  cancel(spec: CancelSpec, input: RunInput, listener?: IntentListener): Promise<Intent>;
  stream: VenueStream;
}>;

/** Hyperliquid: the intent engine itself. */
export function hyperliquidAdapter(engine: IntentEngine): VenueAdapter {
  return {
    venue: "hyperliquid",
    live: true,
    place: (spec, input, listener, id) => engine.run(spec, input, listener, id),
    modify: (spec, input, listener) => engine.run(spec, input, listener),
    cancel: (spec, input, listener) => engine.run(spec, input, listener),
    stream: {
      orders: (data) => engine.ledger.applyUpdates(data),
      events: (data, at) => engine.ledger.applyEvents(data, engine.venueNow() ?? at),
      reconnected: () => engine.reconcile(),
      open: () => engine.ledger.open(),
    },
  };
}
