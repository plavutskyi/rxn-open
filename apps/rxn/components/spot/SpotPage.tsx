import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { languagesOf } from '@/i18n/meta';
import { LIVE_LOCALES, LOCALE_INFO, localePath, type Locale } from '@/i18n/config';
import { messagesOf } from '@/i18n/messages';
import { SPOT_TRADE, spotProOf } from '@/lib/network';
import { SPOT_PATH, SPOT_PRO_SWITCH, spotDoorOf, spotMarketOf, spotPageOn } from '@/lib/spot/switch';
import { EarlyScript } from '../EarlyScript';
import { SiteFooter, SiteHeader } from '../site/Chrome';
import { PortfolioRoot, PortfolioWallet } from '../portfolio/Wallet';
import s from '../account/page.module.css';
import p from './page.module.css';
import { SpotBody } from './SpotBody';
import { SpotProPage } from './pro/SpotProPage';

/**
 * rxn.gg/spot: the spot on a page of its own, under the site's one header — the pairs the terminal pairs with
 * its perps, the chosen pair's price, book and trades, and its ticket: Buy | Sell, Market | Limit, the amount with its
 * shares, what you get and the fee. Drawn by the server; the browser fills in the market and the ticket
 * (`SpotBody`, the ticket through the trading door). `market` — the perp or pair the address names.
 */
export function SpotPage({ locale, market }: { locale: Locale; market: string | null }) {
  const t = messagesOf(locale).spotTicket.page;
  return (
    <div className={s.page}>
      <style>{'html,body{height:auto;overflow-x:clip;overflow-y:visible}'}</style>
      <SiteHeader here="trade" wallet={<PortfolioWallet />} />
      <PortfolioRoot />
      <main className={`${s.main} ${p.main}`}>
        <div className={p.head}>
          <h1 className={s.h1}>{t.title}</h1>
          <p className={s.sub}>{t.sub}</p>
        </div>
        <SpotBody market={market} />
      </main>
      <SiteFooter locale={locale} />
    </div>
  );
}

/** The page's own words to a search and a preview, in its language, with its address in every other. */
export function spotMetadata(locale: Locale): Metadata {
  const t = messagesOf(locale).spotTicket.page;
  const url = localePath(locale, SPOT_PATH);
  const others = LIVE_LOCALES.filter((l) => l !== locale).map((l) => LOCALE_INFO[l].og);
  return {
    title: t.metaTitle,
    description: t.metaDescription,
    alternates: { canonical: url, ...(LIVE_LOCALES.length > 1 ? { languages: languagesOf(SPOT_PATH) } : {}) },
    openGraph: { type: 'website', url, siteName: 'RXN', title: t.metaTitle, description: t.metaDescription, locale: LOCALE_INFO[locale].og, ...(others.length ? { alternateLocale: others } : {}) },
  };
}

/**
 * rxn.gg/spot's answer to a request: the page, behind its server switch (`RXN_SPOT_PAGE`), on the market the
 * address names — `/spot/HYPE`, or `?market=`; off on this deployment, the same address opens the terminal on the same
 * market (a redirect, never a 404). With `RXN_SPOT_PRO` on as well, the page is drawn as a spot market.
 */
export function spotRoute(locale: Locale, segment: string | null, query: string | string[] | undefined) {
  const market = spotMarketOf(segment, typeof query === 'string' ? query : null);
  if (!spotPageOn(process.env, SPOT_TRADE)) redirect(spotDoorOf(localePath(locale, '/trade'), market));
  // The spot market's first screen and sockets, asked for while its code is on its way (`lib/market/early.ts`).
  if (spotProOf(process.env[SPOT_PRO_SWITCH], true))
    return (
      <>
        <EarlyScript page="spot" />
        <SpotProPage locale={locale} market={market} />
      </>
    );
  return <SpotPage locale={locale} market={market} />;
}
