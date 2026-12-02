import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { LIVE_LOCALES, LOCALE_INFO, localePath, type Locale } from '@/i18n/config';
import { languagesOf } from '@/i18n/meta';
import { getT } from '@/i18n/server';
import { PREDICT_SCREENER_PATH, predictScreenerOn } from '@/lib/predict-screener/flag';
import { PREDICTIONS } from '@/lib/network';
import { SiteFooter, SiteHeader } from '../../site/Chrome';
import { PredictScreener } from './PredictScreener';
import s from './screener.module.css';

/** Whether this deployment serves the page: its switch on, where the Predictions tab stands (a row opens its event there). */
export const predictScreenerServed = (): boolean => PREDICTIONS !== 'off' && predictScreenerOn(process.env);

/**
 * rxn.gg/predictions/screener: Hyperliquid's outcome markets on one screen, behind the server switch
 * `RXN_PREDICT_SCREENER` — off, the site's 404. Drawn by the server under the site's one header; the rows come from RXN's
 * own route (`/api/predictions/screener`), the books of the rows in sight from Hyperliquid's socket in the browser. The way
 * back to every prediction stands in the screener's own head.
 */
export function PredictScreenerPage({ locale }: { locale: Locale }) {
  if (!predictScreenerServed()) notFound();
  return (
    <div className={s.page}>
      <style>{'html,body{height:auto;overflow-x:clip;overflow-y:visible}'}</style>
      <SiteHeader here="predictions" />
      <main className={s.main}>
        <PredictScreener />
      </main>
      <SiteFooter locale={locale} />
    </div>
  );
}

/** The page's words to a search engine and to a shared link's card, in its language, with its address in every other. */
export function predictScreenerMetadata(locale: Locale): Metadata {
  const t = getT(locale, 'predictScreener');
  const url = localePath(locale, PREDICT_SCREENER_PATH);
  const others = LIVE_LOCALES.filter((l) => l !== locale).map((l) => LOCALE_INFO[l].og);
  return {
    title: `${t('metaTitle')} | RXN`,
    description: t('metaDescription'),
    alternates: { canonical: url, ...(LIVE_LOCALES.length > 1 ? { languages: languagesOf(PREDICT_SCREENER_PATH) } : {}) },
    openGraph: { type: 'website', url, siteName: 'RXN', title: t('metaTitle'), description: t('metaDescription'), locale: LOCALE_INFO[locale].og, ...(others.length ? { alternateLocale: others } : {}) },
  };
}
