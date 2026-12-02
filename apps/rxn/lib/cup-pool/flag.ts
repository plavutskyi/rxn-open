/**
 * The RXN Cup's switch, read by the server on every request — its pages are drawn per request, so nothing of it
 * is written into the build:
 *
 * - `RXN_CUP_POOL=on` with the season's first UTC day in `RXN_CUP_POOL_FROM` (`YYYY-MM-DD`) — rxn.gg/cup and each
 *   community's rxn.gg/cup/<code> count the season from the traders' own fills (`engine/cup-pool.ts`) into the project's
 *   Redis. Without the day, or without a Redis, it reads as off.
 * - `RXN_CUP_POOL_SHARE` — the share of RXN's fee on each counted fill that goes to the prize pool, a whole percent from
 *   0 to 100. Not set, or anything else: 0 — the table counts volume, and the page says plainly that no prize pool is set.
 *   The engine holds it under what the cashback and a partner leave of the fee, whatever is written here.
 * - `RXN_CUP_POOL=closed` with the same day — that season's cup closed for good before its end: the clock writes the close
 *   once, at that moment (`lib/cup-pool/pause.ts` `sealCups`), reads every joined wallet up to it, and its perp fills after
 *   earn cashback again. The page stays, saying it is closed. A variable takes effect only in a deployment made after it
 *   is set. Only this word, and sub-builders on (below), close a cup: a cup switched off or its share taken away only
 *   stops joins and its page — the joined wallets' fills are read on to the season's end all the same, at the share
 *   they were counted at (`lib/cup-pool/wire.ts` `cupReadersOf`).
 * - `RXN_CUP_POOL=fixtures` — made-up wallets in memory (`fixtures.ts`), for a machine of one's own: never on a
 *   deployment, where it reads as off.
 * - anything else — no page (the site's 404).
 *
 * While sub-builders are on (`subBuildersOn`) a part of a builder fee may be another builder's: every season running that
 * anyone joined is closed for good at the first read that finds them on, whatever this switch says (`pause.ts`
 * `sealCups`); a cup on reads as `closed`, and none opens. A season not begun yet is not closed ahead: it takes no join.
 *
 * Going back to code without the cup, once anyone joined: its cashback knows no joins and would pay cashback on perp fills
 * already in the pool. A deployment keeps the variables it was made with — rolling back to an older one, or promoting it,
 * brings its own —, so never roll back or promote one without the cup: set `RXN_CASHBACK=off`, then make a new deployment
 * of the older code. Nothing in that older code can tell; only this order keeps it right.
 *
 * RXN's builder is `RXN_BUILDER`, or the cashback's (`lib/cashback/flag.ts`).
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { CUP_POOL, dayOf, isDay } from '../../engine/cup-pool.ts';
import { RXN_BUILDER_DEFAULT } from '../cashback/flag.ts';

type Env = Readonly<Record<string, string | undefined>>;

export const CUP_POOL_FLAG = 'RXN_CUP_POOL';
export const CUP_POOL_FROM_VAR = 'RXN_CUP_POOL_FROM';
export const CUP_POOL_SHARE_VAR = 'RXN_CUP_POOL_SHARE';

export const CUP_POOL_PATH = '/cup';

export type CupPoolMode = 'on' | 'closed' | 'fixtures' | 'off';

const DAY_MS = 86_400_000;

const deployed = (env: Env): boolean => env.VERCEL_ENV === 'production' || env.VERCEL_ENV === 'preview';

/**
 * Sub-builders on (`RXN_SUB_BUILDERS`): a part of the builder fee on a fill may be another builder's, and a fill does not
 * say how much — they close every running season for good (`pause.ts` `sealCups`), and no cup opens.
 */
export const subBuildersOn = (env: Env): boolean => env.RXN_SUB_BUILDERS?.trim().toLowerCase() === 'on';

export function cupPoolModeOf(env: Env = process.env): CupPoolMode {
  const word = env[CUP_POOL_FLAG]?.trim().toLowerCase() ?? '';
  // The word «closed» first: nothing else may stand in its way.
  if (word === 'closed' || word === 'on') return !isDay(env[CUP_POOL_FROM_VAR]?.trim()) ? 'off' : word === 'closed' || subBuildersOn(env) ? 'closed' : 'on';
  if (subBuildersOn(env)) return 'off';
  if (word === 'fixtures' && !deployed(env)) return 'fixtures';
  return 'off';
}

export const cupPoolOn = (env: Env = process.env): boolean => cupPoolModeOf(env) !== 'off';

/** The share as written — a whole percent, 0 to 100 — in basis points; anything else is 0. */
export function shareBpsOf(raw: string | undefined): number {
  const text = raw?.trim() ?? '';
  if (!/^\d{1,3}$/.test(text)) return 0;
  const percent = Number(text);
  return percent <= 100 ? Math.min(percent * 100, CUP_POOL.maxShareBps) : 0;
}

export type CupPoolSetup = Readonly<{ mode: Exclude<CupPoolMode, 'off'>; from: string; shareBps: number; builder: string }>;

/**
 * What the cup counts by here, or null — off. Under `fixtures` the season began ten days before `now` and its share is
 * 50 % unless one is written: something to look at.
 */
/** RXN's builder here: `RXN_BUILDER`, or the cashback's. */
export function builderOf(env: Env = process.env): string {
  const named = env.RXN_BUILDER?.trim().toLowerCase() ?? '';
  return /^0x[0-9a-f]{40}$/.test(named) ? named : RXN_BUILDER_DEFAULT;
}

export function cupPoolSetupOf(env: Env = process.env, now = Date.now()): CupPoolSetup | null {
  const mode = cupPoolModeOf(env);
  if (mode === 'off') return null;
  const builder = builderOf(env);
  if (mode === 'fixtures') {
    const written = env[CUP_POOL_FROM_VAR]?.trim();
    return { mode, from: isDay(written) ? written : dayOf(now - 10 * DAY_MS), shareBps: env[CUP_POOL_SHARE_VAR] === undefined ? 5_000 : shareBpsOf(env[CUP_POOL_SHARE_VAR]), builder };
  }
  return { mode, from: env[CUP_POOL_FROM_VAR]!.trim(), shareBps: shareBpsOf(env[CUP_POOL_SHARE_VAR]), builder };
}
