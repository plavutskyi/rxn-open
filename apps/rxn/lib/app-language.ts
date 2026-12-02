/**
 * RXN for Android opens in the phone's own language. The app starts at an address without a language
 * (`/trade?app=android`); on a phone in Ukrainian that was the English terminal. A first launch — the app's word in the
 * address, no language chosen yet — opens the same page in the phone's language where RXN has it, and keeps that as the
 * person's choice (`rxn_locale`), so every launch after it does too. A choice already made is never overridden: the
 * language switch in Me stays the last word.
 *
 * Only in the app. On the site nobody is moved by the browser's language: a crawler reads each language at its own
 * address, and a reader is only ever offered theirs (`i18n/LanguageHint.tsx`).
 *
 * Pure: tested by `tests/app-language.test.mjs`. Relative imports only.
 */

import { DEFAULT_LOCALE, isLiveLocale, isLocalizedPath, localePath, splitLocale, suggestedLocale, type Locale } from '../i18n/config.ts';
import { ANDROID_APP, APP_PARAM } from './app-shell.ts';

/** The languages a request asks for, in its order: `uk-UA,uk;q=0.9,en;q=0.8` → `uk-UA`, `uk`, `en`. */
export function acceptedLanguages(header: string | null | undefined): readonly string[] {
  return (header ?? '')
    .split(',')
    .map((part) => part.split(';')[0]!.trim())
    .filter((tag) => /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(tag));
}

/**
 * The language the app's first launch opens in, or null to leave the page as it is: `app` — this load is the app's own
 * (its word in the address, or the app as the referrer); `chosen` — the cookie as written; `pathname` — the address;
 * `languages` — the phone's, in its order (`navigator.languages`, or the request's `Accept-Language`). Null for a page
 * already in a language, a page that has none, a choice already made, and a phone whose first language RXN has not.
 */
export function appLanguageOf({ app, chosen, pathname, languages }: Readonly<{ app: boolean; chosen: string | null | undefined; pathname: string; languages: readonly string[] }>): Locale | null {
  if (!app || isLiveLocale(chosen)) return null;
  const { locale, path } = splitLocale(pathname);
  if (locale !== DEFAULT_LOCALE || !isLocalizedPath(path)) return null;
  const theirs = suggestedLocale(languages);
  return theirs && theirs !== DEFAULT_LOCALE ? theirs : null;
}

/**
 * Where a request goes for the app's first launch, before the page is drawn — so the terminal is never seen in English
 * first: the same address in the phone's language, the app's word and the rest of the query kept. `target` — where the
 * request is going, query and all (`/trade?app=android&market=ETH`): the address the front door chose for it where it
 * chose one, so an old link that names a market opens the terminal on it, in the phone's language. Null — the request
 * goes on as it is.
 */
export function appLanguageDoorOf(target: string, chosen: string | null | undefined, acceptLanguage: string | null | undefined): Readonly<{ to: string; locale: Locale }> | null {
  const cut = target.indexOf('?');
  const pathname = cut === -1 ? target : target.slice(0, cut);
  const app = new URLSearchParams(cut === -1 ? '' : target.slice(cut)).get(APP_PARAM) === ANDROID_APP;
  const locale = appLanguageOf({ app, chosen, pathname, languages: acceptedLanguages(acceptLanguage) });
  return locale ? { to: localePath(locale, target), locale } : null;
}
