import type { Locale } from '@/i18n/config';
import { SiteFooter, SiteHeader } from '../site/Chrome';
import s from '../account/page.module.css';
import { monitorOn } from '@/lib/monitor/live';
import { Body } from './Body';
import { PortfolioRoot, PortfolioWallet } from './Wallet';
import { FollowRunsSlot } from '../agents/FollowSlots';

/**
 * rxn.gg/portfolio: a wallet's whole Hyperliquid account on one page — value and PnL over time, balances,
 * positions, orders, trades, funding, money in and out, predictions — read only, under the site's one header. The page
 * is drawn whole by the server; the browser fills in the account (`Body`).
 */
/** Whether the build trades (`next.config.ts` always defines it): then the bar's wallet is the terminal's own, here. */
const TRADES = process.env.NEXT_PUBLIC_RXN_TRADING === 'on';

export function Portfolio({ locale }: { locale: Locale }) {
  return (
    <div className={s.page}>
      {/* The terminal holds the window still (globals.css); this is a page that scrolls — for as long as it is drawn. */}
      <style>{'html,body{height:auto;overflow-x:clip;overflow-y:visible}'}</style>
      <SiteHeader here="portfolio" wallet={TRADES ? <PortfolioWallet /> : undefined} />
      {TRADES && <PortfolioRoot />}
      <main className={s.main}>
        {/* The Monitor's «Connect Telegram»: read per request, only where the deployment has it live. */}
        <Body monitor={monitorOn(process.env)} />
        {/* «Follow»: the person's copies and their own «Copyable» — through the trading door, only with `RXN_FOLLOW`. */}
        <FollowRunsSlot />
      </main>
      <SiteFooter locale={locale} />
    </div>
  );
}
