import type { Metadata } from 'next';
import { languagesOf } from '@/i18n/meta';
import { LIVE_LOCALES, LOCALE_INFO, localePath, type Locale } from '@/i18n/config';
import { messagesOf } from '@/i18n/messages';
import { BRIDGE2 } from '@/lib/network';
import { BRIDGE_PATH } from '@/lib/places';
import { SiteFooter, SiteHeader } from '../site/Chrome';
import { PortfolioRoot, PortfolioWallet } from '../portfolio/Wallet';
import s from '../account/page.module.css';
import p from './page.module.css';
import { BridgeBody } from './BridgeBody';

/**
 * rxn.gg/bridge: Relay's swaps and bridges on a page of RXN's own, under the site's one header — the wallet of
 * the bar is the terminal's, so a wallet connects right here. The page is drawn by the server; the browser fills in the
 * form (`components/trading/Bridge.tsx`, through the trading door).
 */
export function BridgePage({ locale }: { locale: Locale }) {
  const t = messagesOf(locale).bridge;
  return (
    <div className={s.page}>
      <style>{'html,body{height:auto;overflow-x:clip;overflow-y:visible}'}</style>
      <SiteHeader here="bridge" wallet={<PortfolioWallet />} />
      <PortfolioRoot />
      <main className={s.main}>
        {BRIDGE2 ? (
          /* «Move money» (`RXN_BRIDGE2`): the title alone, as wide as the form, with the slot the form puts its
             transfers and settings in. */
          <div className={`${p.head} ${p.wide}`}>
            <h1 className={s.h1}>{t.move.title}</h1>
            <div id="bridge-tools" className={p.tools} />
          </div>
        ) : (
          <div className={p.head}>
            <h1 className={s.h1}>{t.title}</h1>
            <p className={s.sub}>{t.sub}</p>
          </div>
        )}
        <BridgeBody />
      </main>
      <SiteFooter locale={locale} />
    </div>
  );
}

/** The page's own words to a search and a preview, in its language, with its address in every other. */
export function bridgeMetadata(locale: Locale): Metadata {
  const t = messagesOf(locale).bridge;
  const url = localePath(locale, BRIDGE_PATH);
  const others = LIVE_LOCALES.filter((l) => l !== locale).map((l) => LOCALE_INFO[l].og);
  return {
    title: t.metaTitle,
    description: t.metaDescription,
    alternates: { canonical: url, ...(LIVE_LOCALES.length > 1 ? { languages: languagesOf(BRIDGE_PATH) } : {}) },
    openGraph: { type: 'website', url, siteName: 'RXN', title: t.metaTitle, description: t.metaDescription, locale: LOCALE_INFO[locale].og, ...(others.length ? { alternateLocale: others } : {}) },
  };
}
