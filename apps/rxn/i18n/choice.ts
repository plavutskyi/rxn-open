/**
 * The person's own choice of language: a cookie, written only when they choose — the switch in the header, or a
 * yes or no to the one suggestion (`LanguageHint.tsx`). With it, an address without a language opens in theirs
 * (`middleware.ts`); without it nothing moves anyone, so a crawler reads every language at its own address.
 */
import { LOCALE_COOKIE, switchPath, type Locale } from './config.ts';

/** A year: the choice outlives a visit. */
const YEAR_S = 365 * 24 * 60 * 60;

export function localeCookie(locale: Locale, secure: boolean): string {
  return `${LOCALE_COOKIE}=${locale}; Path=/; Max-Age=${YEAR_S}; SameSite=Lax${secure ? '; Secure' : ''}`;
}

/** The choice already made in this browser, as written (the caller checks it is a language served). */
export function chosenHere(): string | null {
  if (typeof document === 'undefined') return null;
  const pair = document.cookie.split('; ').find((c) => c.startsWith(`${LOCALE_COOKIE}=`));
  return pair ? pair.slice(LOCALE_COOKIE.length + 1) : null;
}

/** Keeps `locale` as this browser's language, without moving. */
export function rememberLocale(locale: Locale): void {
  if (typeof document === 'undefined') return;
  document.cookie = localeCookie(locale, location.protocol === 'https:');
}

/**
 * The language switch: keeps the choice and opens this same page in `locale` — the market, the tab and the place on the
 * page travel with it. What the header's globe calls.
 */
export function chooseLocale(locale: Locale): void {
  rememberLocale(locale);
  location.assign(switchPath(location.pathname + location.search + location.hash, locale));
}
