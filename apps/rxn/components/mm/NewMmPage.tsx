import type { Metadata } from 'next';
import { languagesOf } from '@/i18n/meta';
import { LIVE_LOCALES, LOCALE_INFO, localePath, type Locale } from '@/i18n/config';
import type { ServerMode } from '@/lib/bots/server';
import { messagesOf } from '@/i18n/messages';
import { NEW_MM_PATH } from '@/lib/bots/paths';
import { SiteFooter, SiteHeader } from '../site/Chrome';
import { PortfolioRoot, PortfolioWallet } from '../portfolio/Wallet';
import s from '../account/page.module.css';
import { NewMmBody } from './NewMm';

/**
 * rxn.gg/bots/new/mm: a new market maker on one screen — what it may hold, where its orders rest, its band on
 * the price chart, the most it can lose to the cent and what volume costs in fees — under the site's header with the
 * terminal's wallet. It runs only on RXN's server, 24/7, where the server takes starts (`server` `on`).
 */
export function NewMmPage({ locale, server = 'off' }: { locale: Locale; server?: ServerMode }) {
  return (
    <div className={s.page}>
      <style>{'html,body{height:auto;overflow-x:clip;overflow-y:visible}'}</style>
      <SiteHeader here="bots" wallet={<PortfolioWallet />} />
      <PortfolioRoot />
      <NewMmBody server={server} />
      <SiteFooter locale={locale} />
    </div>
  );
}

/** The page's own words to a search and a preview, in its language, with its address in every other. */
export function newMmMetadata(locale: Locale): Metadata {
  const t = messagesOf(locale).bots.newMm;
  const url = localePath(locale, NEW_MM_PATH);
  const others = LIVE_LOCALES.filter((l) => l !== locale).map((l) => LOCALE_INFO[l].og);
  return {
    title: t.metaTitle,
    description: t.metaDescription,
    alternates: { canonical: url, ...(LIVE_LOCALES.length > 1 ? { languages: languagesOf(NEW_MM_PATH) } : {}) },
    openGraph: { type: 'website', url, siteName: 'RXN', title: t.metaTitle, description: t.metaDescription, locale: LOCALE_INFO[locale].og, ...(others.length ? { alternateLocale: others } : {}) },
  };
}
