/**
 * The radar's AGG half as RXN's route answers it and the page reads it: `/api/predictions/agg/radar` builds it
 * on the server (`agg/radar.ts`), the tab reads it (`radar.ts`). Types only — the page never imports AGG's server code.
 */

export type RadarLevel = Readonly<{ price: number; size: number }>;

export type AggRadarVenue = Readonly<{
  venue: string;
  /** AGG's id of this venue's market. */
  marketId: string;
  /** The venue's own question and rules, verbatim; null where AGG gives none. */
  question: string | null;
  rules: string | null;
  /** The outcome here that is the market's Yes: its id, label and whether it is this venue's first; null — AGG does not say. */
  yes: Readonly<{ id: string; label: string; first: boolean }> | null;
  /** The venue's best bid and ask of its first outcome, 0–1. */
  top: Readonly<{ bid: number | null; ask: number | null }>;
  /** When the venue stated that top (ms), as AGG says it; null — AGG gives no time. A top older than a minute is not read. */
  at: number | null;
  /** The venue's levels of its first outcome; null where not read. */
  book: Readonly<{ bids: readonly RadarLevel[]; asks: readonly RadarLevel[] }> | null;
}>;

export type AggRadarPair = Readonly<{
  /** The event as the tab names it (`agg:<id>`), its title, AGG's first category and its close. */
  eventId: string;
  title: string;
  category: string | null;
  closesAt: string | null;
  /** The market the pair is read from, as the tab names it (`agg:<id>`), its question and its two outcomes. */
  marketId: string;
  question: string;
  outcomes: readonly [Readonly<{ id: string; label: string }>, Readonly<{ id: string; label: string }>];
  /**
   * AGG's word on the venues' settlement of the event: what they share and where they differ, each difference with what
   * every venue it names says (`perVenue`); null — AGG gives none.
   */
  settlement: Readonly<{ shared: string; differences: readonly Readonly<{ type: string; title: string; summary: string | null; perVenue: Readonly<Record<string, string>> }>[] }> | null;
  /** The market's own venue first, then the sibling. */
  venues: readonly [AggRadarVenue, AggRadarVenue];
}>;
