import type { Locale } from '@/i18n/config';
import { SiteFooter, SiteHeader } from '../site/Chrome';
import s from '../account/page.module.css';
import { JournalBody } from './JournalBody';
import j from './journal-page.module.css';
import { PortfolioRoot, PortfolioWallet } from './Wallet';

/** Whether the build trades (`next.config.ts` always defines it): then the bar's wallet is the terminal's own, here. */
const TRADES = process.env.NEXT_PUBLIC_RXN_TRADING === 'on';

/**
 * rxn.gg/journal: the trader journal under the site's one header — the page is drawn whole by the server, the
 * browser reads the account's trades and the Demo account's (`JournalBody`).
 */
export function JournalPage({ locale }: { locale: Locale }) {
  return (
    <div className={s.page}>
      {/* The terminal holds the window still (globals.css); this is a page that scrolls — for as long as it is drawn. */}
      <style>{'html,body{height:auto;overflow-x:clip;overflow-y:visible}'}</style>
      <SiteHeader here="journal" wallet={TRADES ? <PortfolioWallet /> : undefined} />
      {TRADES && <PortfolioRoot />}
      {/* A page of data: the window less its margins (`j.wide`), not the account pages' narrow field. */}
      <main className={`${s.main} ${j.wide}`}>
        <JournalBody />
      </main>
      <SiteFooter locale={locale} />
    </div>
  );
}
