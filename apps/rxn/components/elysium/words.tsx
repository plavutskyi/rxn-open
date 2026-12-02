'use client';

import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useLocale } from '@/i18n/client';
import type { Messages } from '@/i18n/messages';
import { translator, type T } from '@/i18n/t';

/**
 * The section's words in the browser: the server hands them to the page's root once (`ElysiumPage`), so they
 * ride on this page alone, not in every page's dictionary.
 */
const Words = createContext<Messages['elysium'] | null>(null);

export function ElysiumWords({ words, children }: { words: Messages['elysium']; children: ReactNode }) {
  return <Words.Provider value={words}>{children}</Words.Provider>;
}

export function useWords(): T<'elysium'> {
  const words = useContext(Words);
  const locale = useLocale();
  return useMemo(() => translator(locale, { elysium: words ?? {} } as unknown as Messages, 'elysium'), [locale, words]);
}

/** An address cut short for a row: `0x1234…abcd`. */
export const short = (address: string) => `${address.slice(0, 6)}…${address.slice(-4)}`;
