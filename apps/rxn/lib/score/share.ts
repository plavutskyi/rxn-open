/**
 * Where a score or a receipt is shared, and with what: links and words only — the share window
 * (`components/score/Share.tsx`) opens them, nothing is posted by RXN.
 *
 * - **X: never the code by default.** A post with a referral code on X is a paid partnership (X's Paid Partnerships
 *   policy): the link to X goes without it. The person may add their code there only after reading that X's label must
 *   be on — and that choice is not offered where the place is in the European Union or in Australia, nor where the place
 *   is not known (`codeOnXOffered`).
 * - **Telegram, a message, a site: with the code** when the person gave one — the partner's link words the site already
 *   reads on any page (`lib/ref.ts`: `ref` and `via`), never a new mechanism.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { codeOf, VIA_PARAM } from '../partners/code.ts';

/** The European Union's 27 and Australia, by ISO 3166 code: no code on X is offered there. */
export const NO_CODE_ON_X: ReadonlySet<string> = new Set(['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'AU']);

/** Whether the person may add their code on X: only where the place is known, and is neither the EU nor Australia. */
export function codeOnXOffered(country: string | null | undefined): boolean {
  const c = country?.trim().toUpperCase() ?? '';
  return /^[A-Z]{2}$/.test(c) && !NO_CODE_ON_X.has(c);
}

export type Channel = 'x' | 'tg' | 'dm' | 'site';

/** The tag each channel's link carries with a code: the partner's own places (`lib/partners/code.ts` `CHANNELS`). */
const REF: Readonly<Record<Channel, string>> = { x: 'partner-x', tg: 'partner-tg', dm: 'partner', site: 'partner-embed' };

/**
 * The link to share on a channel: the page's own, and — with a code, on any channel but X unless `codeOnX` — the
 * partner's words. A code that is not one is dropped, never sent.
 */
export function linkFor(url: string, channel: Channel, rawCode: string | null, codeOnX = false): string {
  const code = codeOf(rawCode);
  if (!code || (channel === 'x' && !codeOnX)) return url;
  const u = new URL(url);
  u.searchParams.set('ref', REF[channel]);
  u.searchParams.set(VIA_PARAM, code);
  return u.toString();
}

/** X's own window to write a post, with the words and the link. */
export const xIntent = (text: string, link: string): string => `https://x.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(link)}`;

/** Telegram's own window to share a link, with the words. */
export const tgShare = (text: string, link: string): string => `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(text)}`;

/** A link for a site: plain HTML, the card as its picture. */
export const siteSnippet = (link: string, card: string, alt: string): string => `<a href="${link}"><img src="${card}" alt="${alt.replace(/[<>"&]/g, '')}" width="600" height="315"></a>`;
