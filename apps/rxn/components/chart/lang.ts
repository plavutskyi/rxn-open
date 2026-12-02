'use client';

import { TRADING_WORDS, type ChartLang } from '@ryntra/core/chart';
import { useEffect, useSyncExternalStore } from 'react';
import { useLocale } from '@/i18n/client';
import en from '@/i18n/messages/en/chartTrading';
import uk from '@/i18n/messages/uk/chartTrading';
import { chartSpeaks, isPackLocale, learnChartWords, onChartWords, packTaught } from '@/lib/chart/words/load';
import { teachForeign } from '@/lib/chart/words/pack';

// RXN's note on an order placed outside RXN, in the core's own two languages: the core's names another
// product. A page in any other language has the note in its pack, which may already be taught: then it stands.
if (typeof window !== 'undefined') teachForeign(TRADING_WORDS, { en: packTaught() ? TRADING_WORDS.en.foreign : en.foreign, uk: uk.foreign });

/**
 * The language the chart core is handed (its toolbar, states, intervals, indicators, drawing tools, trading layer, the
 * scalper's book and tape, practice): Ukrainian on a page in Ukrainian; `en` on every other page — the core's English
 * tables, which on a page in another language hold that language's words once its pack is taught
 * (`lib/chart/words/load.ts`). Null while that pack is still on its way: the chart is drawn once it can speak the page's
 * language, never in English first. It is asked for as the page opens, so a chart rarely waits.
 */
export function useChartLang(): ChartLang | null {
  const locale = useLocale();
  const speaks = useSyncExternalStore(
    onChartWords,
    () => chartSpeaks(locale),
    () => !isPackLocale(locale),
  );
  useEffect(() => {
    if (!speaks) void learnChartWords(locale);
  }, [locale, speaks]);
  if (!speaks) return null;
  return locale === 'uk' ? 'uk' : 'en';
}
