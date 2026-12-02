/**
 * The creator programme's switch, `RXN_CREATOR_PROGRAM`, read by the server on every request:
 *
 * - `on` — rxn.gg/creators answers, and the partner cabinet on rxn.gg/referrals offers the application (with the
 *   partner desk on, `RXN_PARTNER_DESK`), with the project's Redis;
 * - `fixtures` — made-up applications in memory, for a machine of one's own: never on a deployment, where it reads as off;
 * - anything else — nothing, a typo — and the page is the site's 404 and the cabinet has no such row.
 *
 * What one trader who counts is worth is each creator's agreement; `RXN_CREATOR_BOUNTY` (USDC, e.g. `10`) says it on the
 * page and in the cabinet when every agreement has the same. Unset, both say only that the amount is in the agreement.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { bountyMicroOf } from '../../engine/creator-program.ts';

type Env = Readonly<Record<string, string | undefined>>;

export type CreatorMode = 'on' | 'fixtures' | 'off';

export const deployed = (env: Env): boolean => env.VERCEL_ENV === 'production' || env.VERCEL_ENV === 'preview';

export function creatorModeOf(env: Env = process.env): CreatorMode {
  const word = env.RXN_CREATOR_PROGRAM?.trim().toLowerCase() ?? '';
  if (word === 'on') return 'on';
  if (word === 'fixtures' && !deployed(env)) return 'fixtures';
  return 'off';
}

/** The amount one trader who counts is worth, micro-USDC, when the deployment says one; null — «in your agreement». */
export const bountyOf = (env: Env = process.env): number | null => bountyMicroOf(env.RXN_CREATOR_BOUNTY);
