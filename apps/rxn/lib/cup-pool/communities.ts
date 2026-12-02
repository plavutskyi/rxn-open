/**
 * The communities' own cups: a trading channel or community that brings its people through its partner's code
 * (`rxn.gg/r/<code>`) runs its own cup at rxn.gg/cup/<code> — its name, its language and its region on the page, its own
 * table of the traders who joined it, and its own pool from what RXN earned on their fills. A trader plays in the one cup
 * it signed for, a season — so one fill never feeds two pools; signing for a community's cup joins its partner's link too.
 *
 * A community's cup is a line here: its prizes are RXN's money. There is no page and no request that adds one.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { LOCALES, type Locale } from '../../i18n/config.ts';
import { isCode } from '../partners/code.ts';

export type CommunityCup = Readonly<{
  /** The partner's code: the community's people join by it, and its page is rxn.gg/cup/<code>. */
  code: string;
  /** The community's own name, as it writes it. */
  name: string;
  /** The language its page opens in. */
  lang: Locale;
  /** Where its people are, in its own words: «Korea», «LatAm». */
  region: string;
  /** Its channel or chat, a `https://t.me/…` link, or null. */
  telegram: string | null;
}>;

/** No community's cup yet. */
export const COMMUNITY_CUPS: readonly CommunityCup[] = [];

/** Paths under rxn.gg/cup that are not a community's. */
const TAKEN = new Set(['rules', 'me', 'api']);
const TELEGRAM = /^https:\/\/t\.me\/[A-Za-z0-9_+/-]{1,64}$/;

/** Whether a line is one a page can stand on: a partner's code, a name and a region of one line each, a language of the site, a Telegram link or none. */
export function communityOk(c: CommunityCup): boolean {
  const line = (s: string, max: number) => typeof s === 'string' && s.trim() === s && s.length >= 2 && [...s].length <= max && !/[\u0000-\u001f<>]/.test(s);
  return isCode(c.code) && !TAKEN.has(c.code) && line(c.name, 60) && line(c.region, 40) && (LOCALES as readonly string[]).includes(c.lang) && (c.telegram === null || TELEGRAM.test(c.telegram));
}

/** The community's cup by its code, from `list`; null — none. */
export function communityOf(code: string, list: readonly CommunityCup[] = COMMUNITY_CUPS): CommunityCup | null {
  const c = list.find((x) => x.code === code.toLowerCase());
  return c && communityOk(c) ? c : null;
}
