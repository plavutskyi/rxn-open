/**
 * A bot's page as the pages link and say it: its address, rxn.gg/bots/<id>, and an account written short. No imports,
 * so a page's script carries nothing more for it.
 */

/** A bot's page: `/bots/<id>`. */
export const botPath = (id: string): string => `/bots/${encodeURIComponent(id)}`;

/** An address as the pages say it: `0x7a1e…0a01`. */
export const shortAddress = (address: string): string => `${address.slice(0, 6)}…${address.slice(-4)}`;

/** A bot page's id as listings write it: lower case letters, digits and dashes, never «new». */
export const isBotId = (id: string): boolean => /^[a-z0-9][a-z0-9-]{1,47}$/.test(id) && id !== 'new';

/** Its author's door: `/bots/<id>/author`. */
export const authorPath = (id: string): string => `${botPath(id)}/author`;
