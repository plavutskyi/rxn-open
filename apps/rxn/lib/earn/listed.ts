/**
 * Which places under Rewards are shown to everyone. A place there can be served — its switch on, its page
 * answering at its address — and still not be listed: no menu, no footer, no Rewards page leads to it, so the operator can
 * open it and test it before people see it. Listing is a word of the operator, place by place, after its test.
 *
 * 26.11.2026, the operator: «позабирати звідси, щоб не було видно … Залишити реферали. Там і всі винагороди можна» — the
 * Rewards page and Referrals stay (they are not in this list: they are always listed where they are served); Missions,
 * Daily Call, the trader score, the leagues, the giveaway, the creator programme, the forecasters' league, the Community
 * Cup and the partner programme's own entry wait here until each is tested and opened. The same day, the operator: «ще зі
 * сайту заробіток теж забрати вкладку» — Earn's section waits too: its page stays at /earn, the bar's row, the phone's Me
 * and the footer do not lead to it. To open one, add its id to `REWARDS_LISTED` — nothing else changes: the menu, the
 * footer and the Rewards page read this one list.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

/** A place under Rewards that waits for the operator's word before it is shown. */
export type ListedId = 'missions' | 'daily' | 'forecast' | 'score' | 'league' | 'giveaway' | 'creators' | 'communityCup' | 'partners' | 'earn';

/** Every place that can wait — what a test passes to see all of them as their switches serve them. */
export const ALL_LISTED: readonly ListedId[] = ['missions', 'daily', 'forecast', 'score', 'league', 'giveaway', 'creators', 'communityCup', 'partners', 'earn'];

/** The places the operator has opened to everyone after their test. 26.11.2026: none yet. */
export const REWARDS_LISTED: readonly ListedId[] = [];

/** Whether a place is shown: in the given list, or — unsaid — in the operator's. */
export const isListed = (id: ListedId, listed: readonly ListedId[] = REWARDS_LISTED): boolean => listed.includes(id);
