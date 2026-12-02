import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { preconnect } from 'react-dom';
import { localePath, type Locale } from '@/i18n/config';
import { getT } from '@/i18n/server';
import { HL } from '@/lib/network';
import { TODAY_PATH, todayOn } from '@/lib/today/flag';
import { PortfolioRoot, PortfolioWallet } from '../portfolio/Wallet';
import { SiteFooter, SiteHeader } from '../site/Chrome';
import { Today } from './Today';
import s from './today.module.css';

/** Whether the build trades (`next.config.ts` always defines it): then the bar's wallet is the terminal's own, here. */
const TRADES = process.env.NEXT_PUBLIC_RXN_TRADING === 'on';

/**
 * rxn.gg/today: the morning read of the market and the day's list, behind its server switch `RXN_TODAY` — off,
 * the site's 404. Drawn by the server under the site's one header; the browser reads every market and its candles from
 * Hyperliquid itself, and the wallet — where the build trades — reads the person's own rules.
 */
export function TodayPage({ locale }: { locale: Locale }) {
  if (!todayOn(process.env)) notFound();
  preconnect(HL.api, { crossOrigin: 'anonymous' });
  return (
    <div className={s.page}>
      {/* The terminal holds the window still (globals.css); this is a page that scrolls — for as long as it is drawn. */}
      <style>{'html,body{height:auto;overflow-x:clip;overflow-y:visible}'}</style>
      <SiteHeader here="today" wallet={TRADES ? <PortfolioWallet /> : undefined} />
      {TRADES && <PortfolioRoot />}
      <main className={s.main}>
        <Today />
      </main>
      <SiteFooter locale={locale} />
    </div>
  );
}

/** The page's words to a search and a preview, in its language. Not indexed while it is behind its switch. */
export function todayMetadata(locale: Locale): Metadata {
  const t = getT(locale, 'today');
  return {
    title: `${t('metaTitle')} | RXN`,
    description: t('metaDescription'),
    alternates: { canonical: localePath(locale, TODAY_PATH) },
    robots: { index: false, follow: false },
  };
}
