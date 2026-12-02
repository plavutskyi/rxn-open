/**
 * The Rewards page's places, as data: one entry a place, in the order the page draws them. What is served
 * today leads, a card each — its icon, its name, one line, one button; the partner programme stands under that row. A
 * place this deployment does not serve, or that is not open yet, is not on the page at all: the page never names what is
 * coming and never links a 404. A growth place is on it only once the operator listed it after its test (`listed.ts`) — 26.11.2026 that is none: the page shows Referrals.
 *
 * A new place is one entry here (and its words and icon on the page), with `served.<id>` read by the page as its own
 * page reads it — as the league is: `{ id: 'league', path: LEAGUE_PATH, row: 'today' }`.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { CASHBACK_PATH, DAILY_PATH, FORECAST_LEAGUE_PATH, LEADERBOARD_PATH, LEAGUE_PATH, MISSIONS_PATH, POINTS_PATH, REFERRALS_PATH, SCORE_PATH } from '../places.ts';
import { isListed, type ListedId } from './listed.ts';

export type HubId = 'cashback' | 'communityCup' | 'missions' | 'daily' | 'forecast' | 'score' | 'league' | 'referrals' | 'partners' | 'points' | 'leaderboard';

/** What this deployment serves now, as each place's own page reads it. */
export type Served = Readonly<{
  /** A Community Cup is on: its switch, the operator's plan, not past its claims, and not held at its first day. */
  cup?: boolean;
  /** Cashback on trades through RXN: its switch with its first day, and the store its claims go to. */
  cashback?: boolean;
  missions: boolean;
  daily: boolean;
  /** The forecasters' league, under Daily Call. */
  forecast: boolean;
  score: boolean;
  /** Leagues and the free RXN Challenge (`RXN_LEAGUES`, with the store they keep their groups in). */
  league: boolean;
  /** Referral links and the partner programme: one store pays both. */
  referrals: boolean;
  /** The season's points and its table. */
  season: boolean;
  /** The places the operator has opened to everyone after their test (`listed.ts`); unsaid — the operator's list. */
  listed?: readonly ListedId[];
}>;

/**
 * - `row` — where a served place stands: `today` the first row, `more` under it;
 * - `path` — where its button leads;
 * - `waits` — a place that stands on the page only once the operator listed it after its test (`listed.ts`), as well as served.
 */
export type HubEntry = Readonly<{
  id: HubId;
  path: string;
  row: 'today' | 'more';
  served: (s: Served) => boolean;
  waits?: ListedId;
}>;

/** The partner programme's door: a person writes to RXN, and the share is agreed. */
export const PARTNERS_CONTACT_PATH = '/contact';

export const HUB: readonly HubEntry[] = [
  // What every trader on RXN gets back leads the page where it is on: its card carries the one orange button.
  { id: 'cashback', path: CASHBACK_PATH, row: 'today', served: (s) => s.cashback === true },
  { id: 'missions', path: MISSIONS_PATH, row: 'today', served: (s) => s.missions, waits: 'missions' },
  { id: 'daily', path: DAILY_PATH, row: 'today', served: (s) => s.daily, waits: 'daily' },
  { id: 'forecast', path: FORECAST_LEAGUE_PATH, row: 'today', served: (s) => s.forecast, waits: 'forecast' },
  { id: 'score', path: SCORE_PATH, row: 'today', served: (s) => s.score, waits: 'score' },
  { id: 'league', path: LEAGUE_PATH, row: 'today', served: (s) => s.league, waits: 'league' },
  { id: 'referrals', path: REFERRALS_PATH, row: 'today', served: (s) => s.referrals },
  { id: 'communityCup', path: '/cup', row: 'today', served: (s) => s.cup === true, waits: 'communityCup' },
  { id: 'partners', path: PARTNERS_CONTACT_PATH, row: 'more', served: (s) => s.referrals, waits: 'partners' },
  { id: 'points', path: POINTS_PATH, row: 'more', served: (s) => s.season },
  { id: 'leaderboard', path: LEADERBOARD_PATH, row: 'more', served: (s) => s.season },
];

export type HubPlace = Readonly<{ id: HubId; path: string; main: boolean }>;

export type HubLayout = Readonly<{
  /** The first row: what works today. The first of them carries the page's one orange button. */
  today: readonly HubPlace[];
  /** Under it: the partner programme, and the season's pages once it opens. */
  more: readonly HubPlace[];
}>;

/** The page's two parts from what is served. */
export function hubOf(served: Served, entries: readonly HubEntry[] = HUB): HubLayout {
  const today: HubPlace[] = [];
  const more: HubPlace[] = [];
  const shown = (entry: HubEntry) => entry.served(served) && (entry.waits === undefined || isListed(entry.waits, served.listed));
  for (const entry of entries) if (shown(entry)) (entry.row === 'today' ? today : more).push({ id: entry.id, path: entry.path, main: false });
  // One orange button on the page: the first card of the first row, or — with nothing in it — the first one under it.
  const lead = today[0] ?? more[0];
  const mark = (place: HubPlace) => (place === lead ? { ...place, main: true } : place);
  return { today: today.map(mark), more: more.map(mark) };
}
