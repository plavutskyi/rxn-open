'use client';

/**
 * The words in the browser. The page's root (`app/(site)/layout.tsx`, `app/<lang>/layout.tsx`) puts its
 * language's words here once — those every page says — and a section adds its own under it (`MoreWords`);
 * any client component reads them.
 *
 *   const t = useT('common');           t('notFound.heading')
 *   const locale = useLocale();         'uk'
 *   const href = useHref();             href('/trade') → '/uk/trade'
 *   const f = useFormat();              f.usd(1234.5) → '1 234,50 $'
 */
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { DEFAULT_LOCALE, localePath, type Locale } from './config.ts';
import { formatOf, type Format } from './format.ts';
import type { Messages, Namespace } from './messages/index.ts';
import { translator, type T } from './t.ts';

type Words = Readonly<{ locale: Locale; messages: Messages; provided?: true }>;

/** Outside a provider (never on a page of the site) every key reads as itself. */
const Context = createContext<Words>({ locale: DEFAULT_LOCALE, messages: {} as Messages });

export function I18nProvider({ locale, messages, children }: { locale: Locale; messages: Messages | Partial<Messages>; children: ReactNode }) {
  const value = useMemo(() => ({ locale, messages: messages as Messages, provided: true as const }), [locale, messages]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

/**
 * A section's own words under the root's: the root hands the browser only what every page says, and a
 * section's `<Words>` (components/Root.tsx) adds what its pages say, here, for everything under it. The language stays
 * the root's.
 */
export function MoreWords({ messages, children }: { messages: Partial<Messages>; children: ReactNode }) {
  const parent = useContext(Context);
  const value = useMemo(() => ({ ...parent, messages: { ...parent.messages, ...messages } as Messages }), [parent, messages]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

const unsaid = new Set<string>();

export function useLocale(): Locale {
  return useContext(Context).locale;
}

export function useT<N extends Namespace>(namespace: N): T<N> {
  const { locale, messages, provided } = useContext(Context);
  /* A namespace the page never handed the browser shows its keys: say so once, so the console names the part. */
  if (provided && !(namespace in messages) && !unsaid.has(namespace)) {
    unsaid.add(namespace);
    console.error(`i18n: this page hands the browser no «${namespace}» words (scripts/page-words.mjs)`);
  }
  return useMemo(() => translator(locale, messages, namespace), [locale, messages, namespace]);
}

export function useFormat(): Format {
  const { locale } = useContext(Context);
  return useMemo(() => formatOf(locale), [locale]);
}

/** An address of the English site in the page's language: `href('/trade')` → `/uk/trade`. */
export function useHref(): (path: string) => string {
  const { locale } = useContext(Context);
  return useMemo(() => (path: string) => localePath(locale, path), [locale]);
}
