/**
 * The page's chart pack (`./pack.ts`), fetched once a page opens: a page in a language the core does not speak asks for
 * its pack — one chunk of its own, some ten kilobytes, no other language's — while the rest of the terminal loads, and
 * the chart waits for it only if it is not in yet (`components/chart/lang.ts`). Pages in English and Ukrainian ask for
 * nothing. A pack that fails to come leaves the chart in English rather than without a chart; the next chart asks again.
 *
 * The page's language is read from `<html lang>`, which the server writes: this module may load before any component.
 * It imports nothing of the core itself, so the page's first code stays as light as it was (`components/Terminal.tsx`
 * asks for it at once).
 */
import { LOCALE_INFO, LOCALES, type Locale } from '@/i18n/config';
import { PACK_LOCALES, teach, type ChartPack, type PackLocale } from './pack';

/** Each pack, its own chunk. */
const PACKS: Readonly<Record<PackLocale, () => Promise<{ default: ChartPack }>>> = {
  es: () => import('./es'),
  tr: () => import('./tr'),
  ru: () => import('./ru'),
  zh: () => import('./zh'),
  ko: () => import('./ko'),
  pt: () => import('./pt'),
  vi: () => import('./vi'),
  ja: () => import('./ja'),
  id: () => import('./id'),
  fr: () => import('./fr'),
};

export const isPackLocale = (locale: string): locale is PackLocale => (PACK_LOCALES as readonly string[]).includes(locale);

type State = Readonly<{ locale: PackLocale; state: 'learning' | 'taught' | 'failed'; promise: Promise<void> }>;

let now: State | null = null;
const listeners = new Set<() => void>();
const tell = () => {
  for (const listener of listeners) listener();
};

/**
 * Whether a chart may be drawn in `locale` now: in the core's own two languages always; in another once its pack is
 * taught — or once it failed to come, in English.
 */
export const chartSpeaks = (locale: Locale): boolean => !isPackLocale(locale) || (now?.locale === locale && now.state !== 'learning');

/** Whether the core's English tables now hold a pack's words. */
export const packTaught = (): boolean => now?.state === 'taught';

export function onChartWords(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Fetches and teaches `locale`'s pack, once; a pack that failed is asked for again. */
export function learnChartWords(locale: Locale): Promise<void> {
  if (!isPackLocale(locale)) return Promise.resolve();
  if (now?.locale === locale && now.state !== 'failed') return now.promise;
  const promise = Promise.all([import('./tables'), PACKS[locale]()]).then(
    ([{ CORE_TABLES }, { default: pack }]) => {
      teach(CORE_TABLES, pack);
      now = { locale, state: 'taught', promise };
      tell();
    },
    () => {
      now = { locale, state: 'failed', promise };
      tell();
    },
  );
  now = { locale, state: 'learning', promise };
  return promise;
}

/** The page's language as its root wrote it on `<html lang>`. */
function pageLocale(): Locale | null {
  const tag = document.documentElement.lang;
  return LOCALES.find((locale) => LOCALE_INFO[locale].tag === tag) ?? null;
}

if (typeof window !== 'undefined') {
  const locale = pageLocale();
  if (locale) void learnChartWords(locale);
}
