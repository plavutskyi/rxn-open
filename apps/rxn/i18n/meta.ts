/**
 * A page's own words to a search and a preview, in its language, with its address in every other: `hreflang`
 * for each live language and `x-default` for English. Pure (relative imports only).
 */
import type { Metadata } from 'next';
import { SEASON_START } from '../lib/network.ts';
import { PAGES, SITE } from '../lib/site.ts';
import { DEFAULT_LOCALE, LIVE_LOCALES, LOCALE_INFO, localePath, type Locale } from './config.ts';
import { messagesOf } from './messages/index.ts';

export type LocalizedPage = 'home' | 'trade' | 'docs' | 'points' | 'leaderboard' | 'referrals' | 'portfolio' | 'agents' | 'apps';

/**
 * The page in every live language it has in its own words (all of them unless said), by `hreflang`, and `x-default`
 * (English): what the head and the sitemap list. A language that shows another's words is no alternate: the
 * same text under two addresses is one page to a search.
 */
export function languagesOf(path: string, locales: readonly Locale[] = LIVE_LOCALES): Record<string, string> {
  const languages: Record<string, string> = {};
  for (const locale of locales) languages[LOCALE_INFO[locale].tag] = localePath(locale, path);
  languages['x-default'] = localePath(DEFAULT_LOCALE, path);
  return languages;
}

/** The same, as whole addresses: the sitemap's form. */
export function absoluteLanguagesOf(path: string, locales: readonly Locale[] = LIVE_LOCALES): Record<string, string> {
  return Object.fromEntries(Object.entries(languagesOf(path, locales)).map(([tag, href]) => [tag, href === '/' ? `${SITE}/` : `${SITE}${href}`]));
}

/**
 * The page's preview pictures, drawn by `scripts/og.mjs` in `app/<page>/` — beside the pages, not in their group
 * (`app/(site)`), so their addresses stay the ones every shared link has carried. Named here for every language.
 */
function picturesOf(path: string): { og: string; x: string } {
  const dir = path === '/' ? '' : path;
  return { og: `${dir}/opengraph-image.png`, x: `${dir}/twitter-image.png` };
}

/**
 * The season's two pages before the season opens: their previews' pictures say «Season 1 — soon». Drawn
 * by `scripts/og.mjs` into `public/landing/season/` — files the middleware already passes by, at addresses of their own,
 * so the season's own pictures stay where every shared link has them.
 */
export const SOON_PICTURES = { points: '/landing/season/points-soon.jpg', leaderboard: '/landing/season/leaderboard-soon.jpg' } as const;
type SeasonPage = keyof typeof SOON_PICTURES;
const isSeasonPage = (page: LocalizedPage): page is SeasonPage => page in SOON_PICTURES;

/**
 * The working screens — the terminal and the portfolio: a browser's machine translation is not offered over them. Chrome
 * on a phone in another language lays «Translate this page?» over the market's name and price at every start of RXN for
 * Android, and a machine's «Long» and «Short» in a ticket is worse than none. The person's own language is the site's
 * own (the globe, `/uk/trade`): pages to read — the docs, the blog, the landing — stay open to a translator.
 */
const NO_MACHINE_TRANSLATION: ReadonlySet<LocalizedPage> = new Set<LocalizedPage>(['trade', 'portfolio']);

/**
 * `season` — whether the points season is open on this build (`lib/network.ts` `SEASON_START`): until it is,
 * rxn.gg/points and rxn.gg/leaderboard say «soon» to a search and a preview too, in the season's own words
 * (`season.meta` in each language's dictionary) — no standings, no dates.
 */
export function localizedMetadata(page: LocalizedPage, locale: Locale, season: boolean = SEASON_START !== null): Metadata {
  const { path } = PAGES[page];
  const words = messagesOf(locale);
  const soon = !season && isSeasonPage(page) ? page : null;
  const { title, description, alt } = soon ? words.season.meta[soon] : words.meta[page];
  const url = localePath(locale, path);
  const info = LOCALE_INFO[locale];
  const others = LIVE_LOCALES.filter((l) => l !== locale).map((l) => LOCALE_INFO[l].og);
  const pictures = soon ? { og: SOON_PICTURES[soon], x: SOON_PICTURES[soon] } : picturesOf(path);
  const size = { width: 1200, height: 630, type: soon ? 'image/jpeg' : 'image/png' };
  return {
    title,
    description,
    alternates: { canonical: url, ...(LIVE_LOCALES.length > 1 ? { languages: languagesOf(path) } : {}) },
    openGraph: { type: 'website', url, siteName: 'RXN', title, description, locale: info.og, ...(others.length ? { alternateLocale: others } : {}), images: [{ url: pictures.og, alt, ...size }] },
    twitter: { card: 'summary_large_image', title, description, images: [{ url: pictures.x, alt, ...size }] },
    ...(NO_MACHINE_TRANSLATION.has(page) ? { other: { google: 'notranslate' } } : {}),
  };
}
