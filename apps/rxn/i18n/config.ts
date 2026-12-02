/**
 * The languages of rxn.gg. English is the source and lives at the root (`/trade`); every other language under its
 * own prefix (`/uk/trade`). A language is served — built, linked by `hreflang`, put in the sitemap, suggested — only once it
 * is `live`: its dictionary is whole and a native speaker has read it. Pure: read by the server, the
 * browser, the middleware and the tests (relative imports only).
 */

import { COMPANY_PAGES } from '../lib/company/pages.ts';
import { LEGAL_PAGES } from '../lib/legal/pages.ts';

export const LOCALES = ['en', 'uk', 'es', 'tr', 'ru', 'zh', 'ko', 'pt', 'vi', 'ja', 'id', 'fr'] as const;
export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = 'en';

export type LocaleInfo = Readonly<{
  /** The language's own name, as a person looking for it reads it. */
  name: string;
  /** `<html lang>` and `hreflang`: BCP 47. */
  tag: string;
  /** `og:locale`. */
  og: string;
  /** What `Intl` formats numbers and dates with. */
  intl: string;
  /** Served on rxn.gg: whole and reviewed. */
  live: boolean;
}>;

export const LOCALE_INFO: Readonly<Record<Locale, LocaleInfo>> = {
  en: { name: 'English', tag: 'en', og: 'en_US', intl: 'en-US', live: true },
  uk: { name: 'Українська', tag: 'uk', og: 'uk_UA', intl: 'uk-UA', live: true },
  es: { name: 'Español', tag: 'es', og: 'es_LA', intl: 'es-419', live: true },
  tr: { name: 'Türkçe', tag: 'tr', og: 'tr_TR', intl: 'tr-TR', live: true },
  ru: { name: 'Русский', tag: 'ru', og: 'ru_RU', intl: 'ru-RU', live: true },
  zh: { name: '简体中文', tag: 'zh-Hans', og: 'zh_CN', intl: 'zh-CN', live: true },
  ko: { name: '한국어', tag: 'ko', og: 'ko_KR', intl: 'ko-KR', live: true },
  pt: { name: 'Português (Brasil)', tag: 'pt-BR', og: 'pt_BR', intl: 'pt-BR', live: true },
  vi: { name: 'Tiếng Việt', tag: 'vi', og: 'vi_VN', intl: 'vi-VN', live: true },
  ja: { name: '日本語', tag: 'ja', og: 'ja_JP', intl: 'ja-JP', live: true },
  id: { name: 'Bahasa Indonesia', tag: 'id', og: 'id_ID', intl: 'id-ID', live: true },
  fr: { name: 'Français', tag: 'fr', og: 'fr_FR', intl: 'fr-FR', live: true },
};

/** The languages served, English first. */
export const LIVE_LOCALES: readonly Locale[] = LOCALES.filter((locale) => LOCALE_INFO[locale].live);

/** The languages served under a prefix: every live one but English. */
export const PREFIXED_LOCALES: readonly Locale[] = LIVE_LOCALES.filter((locale) => locale !== DEFAULT_LOCALE);

/** The cookie that keeps the person's own choice of language: set only when they choose (`i18n/choice.ts`). */
export const LOCALE_COOKIE = 'rxn_locale';

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value);
}

export function isLiveLocale(value: unknown): value is Locale {
  return isLocale(value) && LOCALE_INFO[value].live;
}

/**
 * The pages that exist in every live language — with every market's own, `/markets/<market>`, and the blog's
 * (`LOCALIZED_PATTERN`, `isLocalizedPath`). The services (`/window`, `/desktop`, `/offline`, `/admin`) are not on it until
 * they are translated.
 */
export const LOCALIZED_PAGES: readonly string[] = [
  '/',
  '/trade',
  '/docs',
  '/points',
  '/leaderboard',
  '/referrals',
  '/rewards',
  '/portfolio',
  '/agents',
  '/apps',
  '/autopilot',
  '/markets',
  '/bridge',
  // The lessons by level: written whole by the server, like the blog.
  '/learn',
  // The sections' and the growth pages (219, 220, 225, 226, 227, 228, 229, 230), each in every language: the bar
  // links them in the page's language and the language menu keeps the page. Each still answers 404 while its own switch is
  // off.
  '/spot',
  '/earn',
  '/elysium',
  '/rewards/hub',
  '/rewards/cashback',
  '/rewards/missions',
  '/rewards/league',
  '/daily',
  '/daily/league',
  // The Community Cup's table and rules; a team's page is `/c/<code>`, already every language's.
  '/cup',
  '/cup/rules',
  '/score',
  '/score/feed',
  // The bots' page and its new grid, and the agents' arena, Versus and connect: the phone's Bots tab
  // and the bar lead to them in the page's language, and the language menu keeps the page.
  '/bots',
  '/bots/new/grid',
  '/bots/new/dca',
  '/bots/new/mm',
  '/agents/arena',
  '/agents/arena/versus',
  '/agents/connect',
  // The professional desk and its windows out on another monitor, behind their own switch: each is written in
  // every language (`scripts/locales.mjs`), so the language menu opens the desk in the language chosen — left off this
  // list, the menu kept /desk in English whatever was chosen.
  '/desk',
  '/desk/popout',
  // The trader journal, written in every language: the language menu opens it, a trade's card with its query, in
  // the language chosen, and an address in English leads whom chose another language to theirs.
  '/journal',
  // The screener, written in every language: left off this list, the language menu kept /screener in English
  // whatever was chosen, and an English address did not lead whom chose another language to theirs.
  '/screener',
  // Today, written in every language: the language menu keeps it, and an English address leads whom chose
  // another language to theirs.
  '/today',
  // Predictions on a page of their own, written in every language: the bar links it in the page's language.
  '/predictions',
  ...COMPANY_PAGES,
  ...LEGAL_PAGES,
];

/**
 * The pages with a name of their own that exist in every live language: each market's, and rxn.gg/news — the
 * list, an article (shown in English, marked so, until it is translated), a section, the author, how the desk works and
 * its method — and each chapter of the docs (`/docs/fees`, in its language's words or in English with a mark) and the API reference beside them (`/docs/api`), and
 * a community's competition (`/c/<code>`), and a HIP-3 venue's page (`/dex/<name>`), and a trade's replay (`/replay/<id>`). Its pictures, feeds and sitemap are not pages: they stay at one address. One source, for the server and the
 * bar's script (`lib/bar/script.ts`).
 */
export const LOCALIZED_PATTERN = '^/(?:c/[a-z0-9][a-z0-9-]{1,19}|dex/[a-z0-9]{1,16}|replay/[A-Za-z0-9_-]{16}|markets/[a-z0-9][a-z0-9._-]*|news(?:/category/[a-z0-9-]+|/authors/[a-z0-9-]+|/[a-z0-9-]+)?|docs/(?:api|map|start|account|trading|markets|tools|portfolio|predictions|season|automation|agents|arena|assistant|apps|developers|build|fees|security|partners|faq))$';
const LOCALIZED_RE = new RegExp(LOCALIZED_PATTERN);

/** Whether an address of the English site (no query) exists in every live language. */
export function isLocalizedPath(path: string): boolean {
  return LOCALIZED_PAGES.includes(path) || LOCALIZED_RE.test(path);
}

/** `path` (an address of the English site, `/` or `/trade?x`) in `locale`: `/uk/trade?x`, `/uk`; English keeps it as it is. */
export function localePath(locale: Locale, path: string): string {
  if (locale === DEFAULT_LOCALE) return path;
  if (!path.startsWith('/')) return path;
  const rest = path.replace(/^\/(?=[?#]|$)/, '');
  return `/${locale}${rest}`;
}

/** The locale an address names and the address without it: `/uk/trade` → `uk`, `/trade`; `/trade` → `en`, `/trade`. */
export function splitLocale(pathname: string): { locale: Locale; path: string } {
  const match = pathname.match(/^\/([a-z]{2})(?=\/|$)(.*)$/);
  if (match && match[1] !== DEFAULT_LOCALE && isLocale(match[1])) return { locale: match[1], path: match[2] || '/' };
  return { locale: DEFAULT_LOCALE, path: pathname };
}

/** The same page in another language: what a language switch opens. Query and fragment travel with it. */
export function switchPath(current: string, to: Locale): string {
  const cut = current.search(/[?#]/);
  const [pathname, tail] = cut === -1 ? [current, ''] : [current.slice(0, cut), current.slice(cut)];
  return localePath(to, splitLocale(pathname).path) + tail;
}

/**
 * The live language closest to what the browser asks for (`navigator.languages`), or null. Chinese only in its
 * simplified script: a reader of Traditional is not offered it.
 */
/**
 * The one language a page suggests (`LanguageHint.tsx`), or none: only on an English page every language has, never on
 * the terminal (`/trade` — its order buttons stand where the card would), only to a reader who has not chosen yet and
 * whose browser reads a live language other than English. A page already in a language never offers another.
 */
/**
 * Set on `<html>` by the bar's script (`lib/bar/script.ts`) before the page is first drawn, to the language the page will
 * suggest: the strip's place is kept from the start, so the page never jumps down when the strip comes.
 */
export const HINT_ATTR = 'data-lang-hint';

/**
 * The pages that never suggest a language though every language has them: the terminal and the professional desk fill
 * the screen to its edge — a strip above them would push the order buttons and the windows down.
 */
export const NO_HINT_PAGES: readonly string[] = ['/trade', '/desk', '/desk/popout'];

export function hintOn(locale: Locale, path: string, languages: readonly string[], chosen: string | null): Locale | null {
  if (isLiveLocale(chosen) || locale !== DEFAULT_LOCALE || NO_HINT_PAGES.includes(path) || !isLocalizedPath(path)) return null;
  const theirs = suggestedLocale(languages);
  return theirs && theirs !== DEFAULT_LOCALE ? theirs : null;
}

export function suggestedLocale(languages: readonly string[]): Locale | null {
  for (const raw of languages) {
    const tag = raw.toLowerCase();
    const [base] = tag.split('-');
    if (base === 'zh' && /-(tw|hk|mo|hant)\b/.test(tag)) continue;
    if (isLiveLocale(base)) return base;
  }
  return null;
}
