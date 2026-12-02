/**
 * The landing's Predictions card: one live event from the very read the Predictions tab's list makes
 * (`predictions/feed.ts` `startPredictions`), shown small — its title, its two likeliest outcomes with their chance, and
 * a way into the event on rxn.gg/trade. The event is the one the tab puts first (its list by the day's volume) that has a
 * chance to say for both lines, read lately (`FRESH_MS`); none such — the card says so, never an empty frame. Pure: tested
 * by `landing-predictions.test.mjs`. Relative imports only.
 */

import { chanceValue } from './predictions/chance.ts';
import type { PredictionEvent } from './predictions/hip4.ts';
import { pricedAt, rankedMarkets, shownEvents, takeable } from './predictions/store.ts';

/** The books' tops and last trades as the tab's store holds them. */
type Books = Parameters<typeof rankedMarkets>[1];
/** What the card reads of the tab's store: the list, its prices and when they answered. */
export type Read = Books & Parameters<typeof pricedAt>[0] & Readonly<{ status: 'loading' | 'live' | 'down'; events: readonly PredictionEvent[] }>;

/**
 * How old an event's prices may be for the card to show them under «Live now»: the list is read once a minute, a read that
 * fails is tried again within seconds — prices older than this mean the reads fail (or the page slept), and the card does
 * not call them live. An event of older prices is passed over; none left — «No live price to show right now».
 */
export const FRESH_MS = 90_000;

/** How often the card looks at the time again, so prices that grow old leave the card without a read to tell it. */
export const FRESH_EVERY_MS = 10_000;

/** One outcome of the card: its name and its chance now, 0–1. */
export type MiniOutcome = Readonly<{ label: string; p: number }>;
export type MiniEvent = Readonly<{ id: string; title: string; outcomes: readonly MiniOutcome[] }>;

/** What the card shows: the read under way, an event, or none to show (the venue down, or no event with a price). */
export type MiniState = Readonly<{ kind: 'loading' }> | Readonly<{ kind: 'none' }> | Readonly<{ kind: 'event'; event: MiniEvent }>;

/** An event's two lines: a yes-or-no question by its two sides; a question of many by its two likeliest named outcomes. */
export function miniOf(event: PredictionEvent, state: Books): MiniEvent | null {
  const ranked = rankedMarkets(event, state, true).filter(takeable);
  if (event.kind === 'binary' || ranked.length === 1) {
    const one = ranked[0];
    const p = one ? chanceValue(one.chance) : null;
    if (!one || p === null) return null;
    return { id: event.id, title: event.title, outcomes: [{ label: one.market.yes.label, p }, { label: one.market.no.label, p: 1 - p }] };
  }
  const two = ranked.slice(0, 2).map((r) => ({ label: r.market.label, p: chanceValue(r.chance) }));
  if (two.length < 2 || two.some((o) => o.p === null)) return null;
  return { id: event.id, title: event.title, outcomes: two as MiniOutcome[] };
}

/** Whether an event's prices answered within `FRESH_MS` of `now`. */
export function freshAt(state: Parameters<typeof pricedAt>[0], event: Pick<PredictionEvent, 'id' | 'agg'>, now: number): boolean {
  const at = pricedAt(state, event);
  return at !== null && now - at <= FRESH_MS;
}

/** The card's state from the tab's store: the first event of its list with a chance to say, read lately, as it reads now. */
export function miniStateOf(state: Read, now: number): MiniState {
  if (state.status === 'loading' && state.events.length === 0) return { kind: 'loading' };
  for (const event of shownEvents(state.events, 'all', '', 'volume', now)) {
    if (!freshAt(state, event, now)) continue;
    const mini = miniOf(event, state);
    if (mini) return { kind: 'event', event: mini };
  }
  return { kind: 'none' };
}
