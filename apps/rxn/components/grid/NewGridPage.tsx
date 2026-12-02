import type { Metadata } from 'next';
import { languagesOf } from '@/i18n/meta';
import { LIVE_LOCALES, LOCALE_INFO, localePath, type Locale } from '@/i18n/config';
import type { ServerMode } from '@/lib/bots/server';
import { messagesOf } from '@/i18n/messages';
import { NEW_GRID_PATH } from '@/lib/bots/paths';
import { SiteFooter, SiteHeader } from '../site/Chrome';
import { PortfolioRoot, PortfolioWallet } from '../portfolio/Wallet';
import s from '../account/page.module.css';
import { NewGridBody } from './NewGrid';

/**
 * rxn.gg/bots/new/grid: a new grid on one screen — the grid on the price chart beside everything it is set by
 * and a test of the range on the last 30 days — under the site's header with the terminal's wallet. Drawn by the server;
 * the market, its candles and the grid by the browser (`NewGrid.tsx`). `server` — how the deployment stands toward RXN's
 * server (`lib/bots/server-mode.ts`): «24/7 on RXN» only where it is `on`.
 */
export function NewGridPage({ locale, server = 'off' }: { locale: Locale; server?: ServerMode }) {
  return (
    <div className={s.page}>
      <style>{'html,body{height:auto;overflow-x:clip;overflow-y:visible}'}</style>
      <SiteHeader here="bots" wallet={<PortfolioWallet />} />
      <PortfolioRoot />
      <NewGridBody server={server} />
      <SiteFooter locale={locale} />
    </div>
  );
}

/** The page's own words to a search and a preview, in its language, with its address in every other. */
export function newGridMetadata(locale: Locale): Metadata {
  const t = messagesOf(locale).grid.new;
  const url = localePath(locale, NEW_GRID_PATH);
  const others = LIVE_LOCALES.filter((l) => l !== locale).map((l) => LOCALE_INFO[l].og);
  return {
    title: t.metaTitle,
    description: t.metaDescription,
    alternates: { canonical: url, ...(LIVE_LOCALES.length > 1 ? { languages: languagesOf(NEW_GRID_PATH) } : {}) },
    openGraph: { type: 'website', url, siteName: 'RXN', title: t.metaTitle, description: t.metaDescription, locale: LOCALE_INFO[locale].og, ...(others.length ? { alternateLocale: others } : {}) },
  };
}
