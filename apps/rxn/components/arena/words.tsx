'use client';

import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useLocale } from '@/i18n/client';
import type { Messages } from '@/i18n/messages';
import { translator, type T } from '@/i18n/t';

/**
 * A bot page's words in the browser: the browser carries no dictionary of them (`i18n/messages/index.ts`
 * `browserMessages`), so the server hands the page's language's whole set to the parts that say them — the copy and the
 * shelf — and they say them with the site's own `t()`, ICU and plurals included.
 */
export type ArenaWords = Messages['arenaBots'];

const Words = createContext<ArenaWords | null>(null);

export function ArenaWordsProvider({ words, children }: { words: ArenaWords; children: ReactNode }) {
  return <Words.Provider value={words}>{children}</Words.Provider>;
}

/** `t()` of the bot page's words in the page's language; a key with no word handed says the key itself. */
export function useArena(): T<'arenaBots'> {
  const locale = useLocale();
  const words = useContext(Words);
  return useMemo(() => translator(locale, { arenaBots: words ?? {} } as unknown as Messages, 'arenaBots'), [locale, words]);
}
