/**
 * The trader score's addresses: the field, an address's score and its month, a closed trade's receipt, and
 * their pictures. One place, so a page, its card, its share links and the JSON name the same addresses. Pure.
 */

export const SCORE_PATH = '/score';
/** The honest feed: closed trades of people who signed to show them. */
export const FEED_PATH = '/score/feed';
/** The query word of a month on a score's page and its card: `?month=2026-11`. */
export const MONTH_PARAM = 'month';
/** The query word the field sends an address in, when the browser runs no script: `/score?address=0x…`. */
export const ADDRESS_PARAM = 'address';

export const scorePath = (address: string, month: string | null = null): string => `${SCORE_PATH}/${address}${month ? `?${MONTH_PARAM}=${month}` : ''}`;
export const receiptPath = (address: string, key: string): string => `${SCORE_PATH}/${address}/t/${key}`;
export const scoreCardPath = (address: string, month: string | null = null): string => `${SCORE_PATH}/${address}/og.png${month ? `?${MONTH_PARAM}=${month}` : ''}`;
export const receiptCardPath = (address: string, key: string): string => `${receiptPath(address, key)}/og.png`;
export const scoreApiPath = (address: string, month: string | null = null): string => `/api/score/${address}${month ? `?${MONTH_PARAM}=${month}` : ''}`;

/** An address as a heading says it: its first six and last four characters. */
export const shortAddress = (address: string): string => `${address.slice(0, 6)}…${address.slice(-4)}`;
