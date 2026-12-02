import type { Metadata } from 'next';
import { languagesOf } from '@/i18n/meta';
import { LIVE_LOCALES, LOCALE_INFO, localePath, type Locale } from '@/i18n/config';
import type { ServerMode } from '@/lib/bots/server';
import { messagesOf } from '@/i18n/messages';
import { NEW_DCA_PATH } from '@/lib/bots/paths';
import { SiteFooter, SiteHeader } from '../site/Chrome';
import { PortfolioRoot, PortfolioWallet } from '../portfolio/Wallet';
import s from '../account/page.module.css';
import { NewDcaBody } from './NewDca';

/**
 * rxn.gg/bots/new/dca: a new DCA on one screen — its ready DCAs, each tested on the market's last 30 days, the
 * buys on the price chart beside everything it is set by — under the site's header with the terminal's wallet. Real money
 * runs 24/7 on RXN's server where it takes starts (`server` `on`); elsewhere the DCA starts in Demo.
 */
export function NewDcaPage({ locale, server = 'off' }: { locale: Locale; server?: ServerMode }) {
  return (
    <div className={s.page}>
      <style>{'html,body{height:auto;overflow-x:clip;overflow-y:visible}'}</style>
      <SiteHeader here="bots" wallet={<PortfolioWallet />} />
      <PortfolioRoot />
      <NewDcaBody server={server} />
      <SiteFooter locale={locale} />
    </div>
  );
}

/** The page's own words to a search and a preview, in its language, with its address in every other. */
export function newDcaMetadata(locale: Locale): Metadata {
  const t = messagesOf(locale).bots.newDca;
  const url = localePath(locale, NEW_DCA_PATH);
  const others = LIVE_LOCALES.filter((l) => l !== locale).map((l) => LOCALE_INFO[l].og);
  return {
    title: t.metaTitle,
    description: t.metaDescription,
    alternates: { canonical: url, ...(LIVE_LOCALES.length > 1 ? { languages: languagesOf(NEW_DCA_PATH) } : {}) },
    openGraph: { type: 'website', url, siteName: 'RXN', title: t.metaTitle, description: t.metaDescription, locale: LOCALE_INFO[locale].og, ...(others.length ? { alternateLocale: others } : {}) },
  };
}
