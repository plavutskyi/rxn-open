/**
 * A replay's addresses: its page rxn.gg/replay/<id> — in a language, `/<locale>/replay/<id>` — its card beside
 * it, and its way into the terminal with the replay's `ref` mark (`lib/ref.ts` `SHARE_REFS`). An id is 96 random bits
 * written as 16 letters of base64url: it names no account.
 *
 * Pure, for the server and the browser alike. Relative imports only: `node --test` imports this module directly.
 */

import type { Locale } from '../../i18n/config.ts';

export const REPLAY_PATH = '/replay';
export const REPLAY_REF = 'replay';

const ID = /^[A-Za-z0-9_-]{16}$/;
export const isReplayId = (value: unknown): value is string => typeof value === 'string' && ID.test(value);

const prefix = (locale: Locale) => (locale === 'en' ? '' : `/${locale}`);

/** The replay's link on the site that made it, in `locale`. */
export const replayLinkOf = (id: string, site: string, locale: Locale = 'en'): string => `${site.replace(/\/+$/, '')}${prefix(locale)}${REPLAY_PATH}/${id}`;

/** Its card for X and Telegram: one address in every language. */
export const cardPathOf = (id: string): string => `${REPLAY_PATH}/${id}/card.png`;

/** The way into the terminal: the replay's market and its `ref` mark. */
export const tradeHrefOf = (coin: string, locale: Locale = 'en'): string => `${prefix(locale)}/trade?market=${encodeURIComponent(coin).replace(/%3A/gi, ':')}&ref=${REPLAY_REF}`;
