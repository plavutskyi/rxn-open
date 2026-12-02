import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { preconnect } from 'react-dom';
import { LIVE_LOCALES, LOCALE_INFO, localePath, type Locale } from '@/i18n/config';
import { languagesOf } from '@/i18n/meta';
import { getT } from '@/i18n/server';
import { HL, PREDICTIONS } from '@/lib/network';
import { readFirst } from '@/lib/predict-browse/first';
import { predictions2On } from '@/lib/predictions/flag';
import { PREDICTIONS_PATH } from '@/lib/places';
import { SiteFooter, SiteHeader } from '../site/Chrome';
import { PredictionsSiteDoor } from './door';
import s from './predictions.module.css';

/** The preview's picture of the page, in every language (`scripts/og.mjs`, `app/predictions/`). */
const PICTURE = '/predictions/opengraph-image.png';

/** A phone, as the request says it: the server draws the phone's page for it, and the browser checks its width. */
function phoneOf(head: Headers): boolean {
  const hint = head.get('sec-ch-ua-mobile');
  if (hint === '?1') return true;
  if (hint === '?0') return false;
  return /Mobi|Android|iPhone|iPod/i.test(head.get('user-agent') ?? '');
}

/**
 * rxn.gg/predictions: the Predictions section on its own page — its own title, words and picture for a link,
 * under the site's one header. The server reads the first screen (`readFirst`: Hyperliquid's list, the day and the first
 * cards' tops, kept a few seconds) and draws the cards with their prices; the browser takes it over from there. A build
 * that keeps Predictions «soon» has no such page: the site's 404.
 */
export async function PredictionsSitePage({ locale }: { locale: Locale }) {
  if (PREDICTIONS === 'off' || !PredictionsSiteDoor) notFound();
  preconnect(HL.api, { crossOrigin: 'anonymous' });
  const [first, head] = await Promise.all([readFirst(), headers()]);
  const t = getT(locale, 'predictions');
  return (
    <div className={s.site}>
      <style>{'html,body{height:auto;overflow-x:clip;overflow-y:visible}'}</style>
      <SiteHeader here="predictions" />
      <main className={s.siteMain}>
        <h1 className="sr-only">{t('page.heading')}</h1>
        <Suspense>
          <PredictionsSiteDoor first={first} desk={!phoneOf(head)} start={Date.now()} v2={predictions2On(process.env)} />
        </Suspense>
      </main>
      <SiteFooter locale={locale} />
    </div>
  );
}

/** The page's words to a search and a preview, in its language, with its address in every other. */
export function predictionsMetadata(locale: Locale): Metadata {
  const t = getT(locale, 'predictions');
  const url = localePath(locale, PREDICTIONS_PATH);
  const others = LIVE_LOCALES.filter((l) => l !== locale).map((l) => LOCALE_INFO[l].og);
  const picture = { url: PICTURE, width: 1200, height: 630, alt: t('page.pictureAlt') };
  return {
    title: `${t('page.title')} | RXN`,
    description: t('page.description'),
    alternates: { canonical: url, ...(LIVE_LOCALES.length > 1 ? { languages: languagesOf(PREDICTIONS_PATH) } : {}) },
    openGraph: { type: 'website', url, siteName: 'RXN', title: t('page.title'), description: t('page.description'), locale: LOCALE_INFO[locale].og, images: [picture], ...(others.length ? { alternateLocale: others } : {}) },
    twitter: { card: 'summary_large_image', title: t('page.title'), description: t('page.description'), images: [picture] },
  };
}
