/**
 * Short addresses people type, or carry over from other sites, for places that stand elsewhere here:
 * Bots is a section of the terminal, Predictions a page of its own also typed as /predict, and the blog
 * stands at /news. Each answers with a move to the real
 * address — in the page's language where the address carries one — never the 404. The move is temporary (307): a
 * section may get a page of its own at its short address later, and no browser should have kept the move for good.
 * `next.config.ts` hands the list to Next as it is. Pure: tested by `aliases.test.mjs`. Relative imports only.
 */

import { PREFIXED_LOCALES, localePath } from '../i18n/config.ts';
import { BLOG_PATH, BOTS_PATH, PREDICTIONS_PATH } from './places.ts';

/** A redirect as Next takes it. */
export type Alias = Readonly<{ source: string; destination: string; permanent: false }>;

/** The short address, and the place it stands for (an address of the English site). */
export const SHORT: readonly (readonly [short: string, place: string])[] = [
  ['/predict', PREDICTIONS_PATH],
  ['/bots', BOTS_PATH],
  ['/blog', BLOG_PATH],
];

/** An article's address under the blog's short name goes to the same article. */
const DEEP: readonly (readonly [short: string, place: string])[] = [['/blog/:path+', `${BLOG_PATH}/:path+`]];

const move = (source: string, destination: string): Alias => ({ source, destination, permanent: false });

/** Every short address in English and in each language served under a prefix: `/uk/bots` opens the Ukrainian terminal's Bots. */
export const ALIASES: readonly Alias[] = [...SHORT, ...DEEP].flatMap(([short, place]) => [move(short, place), ...PREFIXED_LOCALES.map((locale) => move(`/${locale}${short}`, localePath(locale, place)))]);
