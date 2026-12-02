import type { Locale } from '@/i18n/config';
import { messagesOf } from '@/i18n/messages';
import { SiteFooter, SiteHeader } from '../../site/Chrome';
import { PortfolioRoot, PortfolioWallet } from '../../portfolio/Wallet';
import { SpotPro } from './SpotPro';
import s from './pro.module.css';

/**
 * rxn.gg/spot as a spot market (`RXN_SPOT_PRO`), under the site's one header: drawn by the server, filled by the
 * browser (`SpotPro`). `market` — the pair the address names.
 */
export function SpotProPage({ locale, market }: { locale: Locale; market: string | null }) {
  const t = messagesOf(locale).spot.page;
  return (
    <div className={s.page}>
      <style>{'html,body{height:auto;overflow-x:clip;overflow-y:visible}'}</style>
      <SiteHeader here="trade" wallet={<PortfolioWallet />} />
      <PortfolioRoot />
      <main className={s.main}>
        <h1 className={s.hidden}>{t.title}</h1>
        <SpotPro market={market} />
      </main>
      <SiteFooter locale={locale} />
    </div>
  );
}
