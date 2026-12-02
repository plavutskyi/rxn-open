/**
 * rxn.gg's legal pages: their addresses, what the operator must still fill in, and the contacts the operator gave.
 * The texts live beside this file (`text/en.ts`, binding; `text/uk.ts`, a translation for convenience); every other
 * language serves the English text under a translated notice (`text/index.ts`).
 *
 * The texts are written from the code of this repository and the venues' published terms. The operator is named «RXN»
 * (no legal person, no country until there is a company).
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { OFFICIAL } from '../official.ts';

export const LEGAL_DOCS = ['terms', 'privacy', 'risk', 'cookies', 'restricted', 'disclaimer', 'contact'] as const;
export type LegalDoc = (typeof LEGAL_DOCS)[number];
/** The hub and each document. */
export type LegalPage = 'legal' | LegalDoc;

export const LEGAL_PATH = '/legal';
export const LEGAL_PATHS: Readonly<Record<LegalPage, string>> = {
  legal: LEGAL_PATH,
  terms: '/terms',
  privacy: '/privacy',
  risk: '/risk',
  cookies: '/cookies',
  restricted: '/restricted',
  disclaimer: '/disclaimer',
  contact: '/contact',
};
/** Every legal address of the English site, the hub first. */
export const LEGAL_PAGES: readonly string[] = ['legal', ...LEGAL_DOCS].map((page) => LEGAL_PATHS[page as LegalPage]);

/** The day the texts last changed — moved by hand with them (the sitemap's date and the pages' «Last updated»). */
export const LEGAL_UPDATED = '2026-11-26';

/**
 * RXN's contacts: the brand's own accounts only. On Telegram the channel carries the news and the chat takes the
 * questions; no person's own account stands on the site.
 */
export const CONTACT = {
  email: 'hello@rxn.gg',
  /* RXN's accounts: the official list's (`../official.ts`), never typed twice. */
  x: OFFICIAL.x.url,
  xName: OFFICIAL.x.handle,
  channel: OFFICIAL.channel.url,
  channelName: OFFICIAL.channel.handle,
  chat: OFFICIAL.chat.url,
  chatName: OFFICIAL.chat.handle,
} as const;

/** The minimum age to use the Interface, as the Terms say it. */
export const MIN_AGE = 18;
