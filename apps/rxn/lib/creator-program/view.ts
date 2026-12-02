/**
 * What the partner cabinet shows of the creator programme: the application's state, RXN's reason when it was
 * sent back, and once the creator is in, how many of their traders count and — where the deployment says what one is
 * worth — what they come to. Only the partner's own: it rides in the answer to their signed look at their page.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { earnedOf, qualifiedOf, type Referral } from '../../engine/creator-program.ts';
import type { Application, CreatorState } from './store.ts';

export type CreatorView = Readonly<{
  state: CreatorState;
  /** When RXN let the creator in; their traders count from that day. */
  since: number | null;
  reason: string | null;
  channel: string;
  country: string;
  contact: string;
  /** Traders who count, once in; null before, or when the partner's record could not be read. */
  qualified: number | null;
  bountyMicro: number | null;
  earnedMicro: number | null;
}>;

/** The cabinet's view of an application; null — none. */
export function creatorViewOf(app: Application | null, referrals: readonly Referral[] | null, bountyMicro: number | null): CreatorView | null {
  if (!app) return null;
  const since = app.state === 'in' ? app.decidedAt : null;
  const qualified = since !== null && referrals ? qualifiedOf(referrals, since) : null;
  return {
    state: app.state,
    since,
    reason: app.state === 'returned' ? app.reason : null,
    channel: app.channel,
    country: app.country,
    contact: app.contact,
    qualified,
    bountyMicro,
    earnedMicro: qualified !== null && bountyMicro !== null ? earnedOf(qualified, bountyMicro) : null,
  };
}

/** Whether the cabinet offers the form: no application yet, or one sent back. */
export const creatorAskable = (view: CreatorView | null): boolean => view === null || view.state === 'returned';
