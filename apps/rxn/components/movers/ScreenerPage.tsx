import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { preconnect } from 'react-dom';
import { LIVE_LOCALES, LOCALE_INFO, localePath, type Locale } from '@/i18n/config';
import { languagesOf } from '@/i18n/meta';
import { getT } from '@/i18n/server';
import { SCREENER_PATH, screenerOn } from '@/lib/movers/flag';
import { HL, SCREENER } from '@/lib/network';
import { SiteFooter, SiteHeader } from '../site/Chrome';
import { Screener } from './Screener';
import s from './movers.module.css';

/**
 * rxn.gg/screener: what to trade now, behind its server switch `RXN_SCREENER` — off, the site's 404. Drawn by
 * the server under the site's one header; the browser reads every market and its candles from Hyperliquid itself.
 */
export function ScreenerPage({ locale }: { locale: Locale }) {
  if (!screenerOn(process.env)) notFound();
  preconnect(HL.api, { crossOrigin: 'anonymous' });
  return (
    <div className={s.page}>
      <style>{'html,body{height:auto;overflow-x:clip;overflow-y:visible}'}</style>
      <SiteHeader here={SCREENER ? 'screener' : 'markets'} />
      <main className={s.main}>
        <Screener />
      </main>
      <SiteFooter locale={locale} />
    </div>
  );
}

/** The page's words to a search and a preview, in its language, with its address in every other. */
export function screenerMetadata(locale: Locale): Metadata {
  const t = getT(locale, 'movers');
  const url = localePath(locale, SCREENER_PATH);
  const others = LIVE_LOCALES.filter((l) => l !== locale).map((l) => LOCALE_INFO[l].og);
  return {
    title: `${t('metaTitle')} | RXN`,
    description: t('metaDescription'),
    alternates: { canonical: url, ...(LIVE_LOCALES.length > 1 ? { languages: languagesOf(SCREENER_PATH) } : {}) },
    openGraph: { type: 'website', url, siteName: 'RXN', title: t('metaTitle'), description: t('metaDescription'), locale: LOCALE_INFO[locale].og, ...(others.length ? { alternateLocale: others } : {}) },
  };
}
