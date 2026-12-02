/**
 * Numbers, money and dates in the reader's language: the language's own separators and words, never a format
 * written by hand. A market's price as the venue quotes it stays the venue's (`lib/` formats it); this is for everything a
 * page says about it. Pure (relative imports only).
 */
import { LOCALE_INFO, type Locale } from './config.ts';

const cache = new Map<string, Intl.NumberFormat | Intl.DateTimeFormat | Intl.RelativeTimeFormat>();

function cached<T extends Intl.NumberFormat | Intl.DateTimeFormat | Intl.RelativeTimeFormat>(key: string, make: () => T): T {
  let f = cache.get(key) as T | undefined;
  if (!f) cache.set(key, (f = make()));
  return f;
}

export type Format = Readonly<{
  locale: Locale;
  /** `1,234.5` / `1 234,5`. */
  number(n: number, options?: Intl.NumberFormatOptions): string;
  /** `$1,234.50` / `1 234,50 $`: dollars, as USDC and the venue count them — the bare `$` in every language, never `US$`. */
  usd(n: number, options?: Intl.NumberFormatOptions): string;
  /** `1.2K`, `3.4B`, `1,2 тис.`, `12亿`. */
  compact(n: number, options?: Intl.NumberFormatOptions): string;
  /** A share given as a fraction: `0.025` → `2.5%` / `2,5 %`. */
  percent(fraction: number, options?: Intl.NumberFormatOptions): string;
  /** A day and time; UTC unless the options say otherwise. */
  date(d: Date | number | string, options?: Intl.DateTimeFormatOptions): string;
  /** «in 3 days», «2 hours ago». */
  relative(value: number, unit: Intl.RelativeTimeFormatUnit): string;
}>;

export function formatOf(locale: Locale): Format {
  const intl = LOCALE_INFO[locale].intl;
  const num = (key: string, options: Intl.NumberFormatOptions) => cached(`n|${intl}|${key}`, () => new Intl.NumberFormat(intl, options));
  return {
    locale,
    number: (n, options = {}) => num(JSON.stringify(options), options).format(n),
    // A trader reads dollars with the sign in front in every language, as the exchanges write them: «$1 234,50», not «1 234,50 $».
    usd: (n, options = {}) => {
      const said = num(`usd${JSON.stringify(options)}`, { style: 'currency', currency: 'USD', currencyDisplay: 'narrowSymbol', ...options }).format(n);
      const behind = said.match(/^([-−+]?)(.*?)\s*\$$/);
      return behind ? `${behind[1]}$${behind[2]}` : said.replace(/\$\s+/, '$');
    },
    compact: (n, options = {}) => num(`c${JSON.stringify(options)}`, { notation: 'compact', maximumFractionDigits: 1, ...options }).format(n),
    // No space before the sign, as the exchanges write it in every language: «0,02%», not «0,02 %».
    percent: (fraction, options = {}) => num(`p${JSON.stringify(options)}`, { style: 'percent', maximumFractionDigits: 2, ...options }).format(fraction).replace(/\s+%/, '%'),
    date: (d, options = { dateStyle: 'medium' }) => {
      const full = { timeZone: 'UTC', ...options };
      return cached(`d|${intl}|${JSON.stringify(full)}`, () => new Intl.DateTimeFormat(intl, full)).format(new Date(d));
    },
    relative: (value, unit) => cached(`r|${intl}`, () => new Intl.RelativeTimeFormat(intl, { numeric: 'auto' })).format(value, unit),
  };
}
