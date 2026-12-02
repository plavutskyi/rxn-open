import type { Metadata } from 'next';
import { LIVE_LOCALES, LOCALE_INFO } from '../i18n/config.ts';
import { updatedOf } from './docs/updated.ts';
import { CONTACT } from './legal/pages.ts';
import { TELEGRAM_CHANNEL_URL } from './places.ts';

/** The site's address, name and line, as the link preview, the search result and the tab show them. */
export const SITE = 'https://rxn.gg';
export const TITLE = 'RXN | Every market. One terminal.';
export const DESCRIPTION = 'Pro perps terminal for every market: crypto, stocks, indices, pre-IPO, gold, oil and FX. Built on Hyperliquid.';

export type PublicPage = Readonly<{ path: string; title: string; description: string; updated: string }>;

/**
 * The pages a search should find: their words for the result and the preview, and the day their content last changed
 * for the sitemap — a real date only, moved by hand with the content (`tests/seo.test.mjs` reminds, from the history).
 * Pages with data of their own (`/news`, `/markets`) add their own lists in `app/sitemap.ts`.
 */
export const PAGES = {
  // The front door's own words: the slogan stays the site's (`TITLE`) and the X profile's; the home page says what
  // it is to a search, within the 60 characters a result shows.
  home: {
    path: '/',
    title: 'RXN — Pro terminal for every Hyperliquid market, 24/7',
    description: 'Stocks, gold, oil, FX and crypto perps around the clock on every Hyperliquid market. See the full cost before you click. Your funds stay yours.',
    updated: '2026-11-17',
  },
  trade: {
    path: '/trade',
    title: 'RXN Terminal | Perps on every Hyperliquid market',
    description: 'Live chart, order book, ticket and positions for every Hyperliquid market: crypto, stocks, indices, gold, oil and FX. Open it without a wallet.',
    updated: '2026-11-01',
  },
  docs: {
    path: '/docs',
    title: 'RXN Docs | Introduction',
    description: 'What RXN is: a pro terminal for every Hyperliquid market — crypto, stocks, indices, gold, oil and FX — where your money stays in your own account.',
    // The docs are a chapter an address; each chapter's words are its own (`lib/docs/meta.ts`), and so is its date:
    // this page is the introduction's (`lib/docs/updated.ts`).
    updated: updatedOf('intro'),
  },
  points: {
    path: '/points',
    title: 'RXN Points | Season 1 standings',
    description: 'RXN points for Season 1: your points, your rank and the top wallets, from the builder fee paid on RXN. Points have no cash value.',
    // Before the season opens the page says «soon» in the season's own words (`i18n/meta.ts`).
    updated: '2026-11-10',
  },
  // rxn.gg/markets: pages the server writes whole (lib/markets/pages.ts); each market's own words come from its
  // data (`marketWords`), the list and every market go into the sitemap dated by the day they were read.
  markets: {
    path: '/markets',
    title: 'RXN Markets | Every Hyperliquid perp, live',
    description: 'Live price, 24h change, volume, open interest and funding for every Hyperliquid perp: crypto, stocks, indices, commodities and FX.',
    updated: '2026-11-03',
  },
  leaderboard: {
    path: '/leaderboard',
    title: 'RXN Leaderboard | Top traders by volume and PnL',
    description: 'The top RXN traders of Season 1 by volume and PnL — this week, the last four weeks and the season — from Hyperliquid’s public data.',
    updated: '2026-11-10',
  },
  // rxn.gg/portfolio: a wallet's whole account, read only — the browser reads it from Hyperliquid.
  portfolio: {
    path: '/portfolio',
    title: 'RXN Portfolio | Your Hyperliquid account on one page',
    description: 'Account value and PnL over time, balances, positions, open orders, trade history, funding and deposits of your Hyperliquid account. Read only.',
    updated: '2026-11-03',
  },
  // rxn.gg/referrals: the partner programme under its one name; rxn.gg/partners leads here.
  referrals: {
    path: '/referrals',
    title: 'RXN Referrals | 25% of the RXN fee, paid every Monday',
    description: 'Share your RXN referral link and get 25% of the RXN fee your traders pay, for 12 months from their first trade. Paid every Monday in USDC.',
    updated: '2026-11-03',
  },
  // rxn.gg/agents: the agent market — each agent's own page is written from its listing (`app/agents/[id]`).
  agents: {
    path: '/agents',
    title: 'RXN Agents | Pick an agent. It trades for you.',
    description: 'AI trading agents built by traders, ranked by real fills on Hyperliquid. Run one with a budget you set. Creators earn 30% of the RXN fee, win or lose.',
    updated: '2026-11-06',
  },
  // rxn.gg/apps: every way to have RXN besides this tab, each a button or an honest «Coming soon».
  apps: {
    path: '/apps',
    title: 'Get RXN | Web app, Windows, Android and Telegram',
    description: 'Install RXN as a web app on any phone or computer. The Windows and Android apps and the Telegram bot each get a download button here as they ship.',
    updated: '2026-11-03',
  },
  // rxn.gg/news: pages the server writes whole (lib/news/pages.ts), not Next's; the list's date in the sitemap
  // is its newest article's, the articles have their own (lib/news/seo.ts).
  news: {
    path: '/news',
    title: 'RXN Blog | Hyperliquid markets in numbers',
    description: 'Data stories on Hyperliquid markets: HIP-3 stocks, indices and commodities, funding, listings and weekends. Every number read from the data.',
    updated: '2026-11-04',
  },
  // rxn.gg/learn: the blog's lessons by level, written whole by the server (lib/news/learn.ts); its date in the
  // sitemap is its newest lesson's.
  learn: {
    path: '/learn',
    title: 'Learn RXN | Step-by-step lessons on real screens',
    description: 'Lessons on the RXN terminal for Hyperliquid perps, level by level: a first look, Demo, a first trade with a stop, a plan, then bots and agents.',
    updated: '2026-11-14',
  },
  newsHowWeWork: {
    path: '/news/how-we-work',
    title: 'How we work | RXN Blog',
    description: 'How the RXN Blog is made: a model drafts from Hyperliquid data, code checks every number, and a person approves every article.',
    updated: '2026-11-04',
  },
  newsMethodology: {
    path: '/news/methodology',
    title: 'Methodology | RXN Blog',
    description: 'Where the numbers of the RXN Blog come from: Hyperliquid’s public API, UTC days, notional volume, rounding and weekend prices.',
    updated: '2026-11-03',
  },
  newsAuthor: {
    path: '/news/authors/rxn-data-desk',
    title: 'RXN Data Desk | RXN Blog',
    description: 'RXN Data Desk writes Hyperliquid markets in numbers: drafted by a model, every number checked by code, approved by a person.',
    updated: '2026-11-04',
  },
} as const satisfies Record<string, PublicPage>;

/** A public page's own title, description, address and preview. The preview's picture lies beside the page (scripts/og.mjs). */
export function pageMetadata({ path, title, description }: PublicPage): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { type: 'website', url: path, siteName: 'RXN', title, description, locale: 'en_US' },
    twitter: { card: 'summary_large_image', title, description },
  };
}

/**
 * Who RXN is and what this site is, for search (Organization and WebSite): only what is plainly true of the site — its
 * name, address, logo, the one profile it runs (X), where to write to it, and the languages the site is in. No rating,
 * no count of users, no founding date or people the operator has not given.
 */
export function structuredData(xUrl: string, email: string = CONTACT.email, languages: readonly string[] = LIVE_LOCALES.map((l) => LOCALE_INFO[l].tag)): Readonly<Record<string, unknown>> {
  const organization = `${SITE}/#organization`;
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': organization,
        name: 'RXN',
        alternateName: 'rxn.gg',
        url: `${SITE}/`,
        logo: { '@type': 'ImageObject', '@id': `${SITE}/#logo`, url: `${SITE}/icons/icon-512.png`, width: 512, height: 512 },
        image: { '@id': `${SITE}/#logo` },
        description: DESCRIPTION,
        email,
        contactPoint: [{ '@type': 'ContactPoint', contactType: 'customer support', email, url: `${SITE}/contact` }],
        sameAs: [xUrl, TELEGRAM_CHANNEL_URL],
      },
      { '@type': 'WebSite', '@id': `${SITE}/#website`, name: 'RXN', alternateName: 'rxn.gg', url: `${SITE}/`, description: DESCRIPTION, inLanguage: languages, publisher: { '@id': organization } },
    ],
  };
}

/**
 * How wide a line is in a search result, in Latin letters: a Chinese, Japanese or Korean sign, or a full-width one, takes
 * about two. What the length rules of titles and descriptions count, in every language.
 */
export function searchWidth(text: string): number {
  let n = 0;
  for (const c of text) n += /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60\uffe0-\uffe6]/.test(c) ? 2 : 1;
  return n;
}

/** The most of a title a result shows: about 60 Latin letters. */
export const TITLE_WIDTH = 60;

/** A page's title with the site's name after it when both fit a result; the page's own words alone when they don't. */
export const titleWith = (full: string, bare: string): string => (searchWidth(full) <= TITLE_WIDTH ? full : bare);

/** Structured data as the text of its script tag: nothing in it can close the tag. */
export function jsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}
