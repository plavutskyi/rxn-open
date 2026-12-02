import type { Metadata } from 'next';
import { languagesOf } from '@/i18n/meta';
import { LIVE_LOCALES, LOCALE_INFO, localePath, type Locale } from '@/i18n/config';
import type { ServerMode } from '@/lib/bots/server';
import { messagesOf } from '@/i18n/messages';
import { BOTS_PAGE_PATH } from '@/lib/bots/paths';
import { SiteFooter, SiteHeader } from '../site/Chrome';
import { PortfolioRoot, PortfolioWallet } from '../portfolio/Wallet';
import s from '../account/page.module.css';
import { BotsBody } from './BotsBody';

/**
 * rxn.gg/bots: every bot that runs, with the four tiles over them and one «Stop all»; the bots to start under
 * them. Under the site's one header with the terminal's wallet, as rxn.gg/bridge: the page is drawn by the server, the
 * bots — kept in this browser, or run by RXN's server 24/7 (`server`: `lib/bots/server-mode.ts`) — by the browser (`BotsBody`). Agents have a page of their own; TWAP is an order of the
 * ticket, not a bot.
 */
export function BotsPage({ locale, server = 'off', mm = false }: { locale: Locale; server?: ServerMode; mm?: boolean }) {
  return (
    <div className={s.page}>
      <style>{'html,body{height:auto;overflow-x:clip;overflow-y:visible}'}</style>
      <SiteHeader here="bots" wallet={<PortfolioWallet />} />
      <PortfolioRoot />
      <BotsBody server={server} mm={mm} />
      <SiteFooter locale={locale} />
    </div>
  );
}

/** The page's own words to a search and a preview, in its language, with its address in every other. */
export function botsMetadata(locale: Locale): Metadata {
  const t = messagesOf(locale).bots.page;
  const url = localePath(locale, BOTS_PAGE_PATH);
  const others = LIVE_LOCALES.filter((l) => l !== locale).map((l) => LOCALE_INFO[l].og);
  return {
    title: t.metaTitle,
    description: t.metaDescription,
    alternates: { canonical: url, ...(LIVE_LOCALES.length > 1 ? { languages: languagesOf(BOTS_PAGE_PATH) } : {}) },
    openGraph: { type: 'website', url, siteName: 'RXN', title: t.metaTitle, description: t.metaDescription, locale: LOCALE_INFO[locale].og, ...(others.length ? { alternateLocale: others } : {}) },
  };
}
