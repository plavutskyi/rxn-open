/**
 * A community page as the partner's desk shows it (`clubs.ts` keeps the requests): what the page reads in the browser,
 * with no store and no hashing in it.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import type { Locale } from '../../i18n/config.ts';

/** How long a request in review holds its word. */
export const REVIEW_DAYS = 14;

/** The fewest and the most characters of RXN's reason for sending a request back. */
export const REASON_MIN = 3;
export const REASON_MAX = 280;

/**
 * Its words, its state and its address in its language. `ended` — the page's competition is over; `expired` — nobody
 * looked at it in `REVIEW_DAYS`; `returned` — RXN sent it back, with why (`reason`, RXN's own words); `removed` — RXN
 * took a live page down before its days ran out. With those four the partner may ask again.
 */
export type ClubView = Readonly<{
  code: string;
  name: string;
  lang: Locale;
  state: 'review' | 'live' | 'returned' | 'ended' | 'expired' | 'removed';
  path: string;
  endsAt: number | null;
  /** Why RXN sent it back, as written on the admin's desk; null — not returned (or returned before a reason was kept). */
  reason: string | null;
}>;

/** Whether the desk offers the partner to ask for a page now. */
export const clubAskable = (view: ClubView | null): boolean => !view || view.state === 'returned' || view.state === 'ended' || view.state === 'expired' || view.state === 'removed';
