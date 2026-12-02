import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { LIVE_LOCALES, LOCALE_INFO, localePath, type Locale } from '@/i18n/config';
import { languagesOf } from '@/i18n/meta';
import { messagesOf } from '@/i18n/messages';
import { AGENTS } from '@/lib/docs';
import { CONNECT_PATH, connectOpen } from '@/lib/agents/connect';
import { AGENTS_PATH } from '@/lib/places';
import spaceDesk from '@/public/landing/space-desk.jpg';
import spacePhone from '@/public/landing/space-phone.jpg';
import { Art } from '../landing/Art';
import { PortfolioRoot, PortfolioWallet } from '../portfolio/Wallet';
import { SiteFooter, SiteHeader } from '../site/Chrome';
import { ConnectBody } from './ConnectBody';
import s from './agents.module.css';

/**
 * rxn.gg/agents/connect — «Connect an agent»: the page's head, written by the server, and the flow itself in
 * the browser through the trading door (`components/trading/AgentConnect.tsx`). The bar carries the terminal's wallet,
 * so a wallet connects right here, as on rxn.gg/bridge. While it is closed (`connectOpen`), the address sends to «Create
 * agent» on rxn.gg/agents. Every word — `i18n/messages/en/connect.ts`.
 */
export function ConnectPage({ locale }: { locale: Locale }) {
  const t = messagesOf(locale).connect;
  // Closed, the page is no page: nothing links here, and an old link lands on «Create agent» on the agents' page — where
  // an AI is given its goal and limits today — never on a big heading over «soon».
  if (!connectOpen()) redirect(localePath(locale, `${AGENTS_PATH}#create`));
  return (
    <div className={s.page}>
      <style>{'html,body{height:auto;overflow-x:clip;overflow-y:visible}'}</style>
      <SiteHeader here="agents" wallet={<PortfolioWallet />} />
      <PortfolioRoot />

      <div className={`${s.hero} ${s.heroSmall}`}>
        <div className={s.sky} aria-hidden="true">
          <Art desk={spaceDesk} phone={spacePhone} alt="" sizes={['100vw', '100vw']} priority />
        </div>
        <div className={s.heroIn}>
          <p className={s.eyebrow}>
            <a href={localePath(locale, AGENTS_PATH)}>{t.eyebrow}</a>
          </p>
          <h1 className={s.h1}>{t.title}</h1>
          <p className={s.sub}>{t.sub}</p>
        </div>
      </div>

      <main className={s.main}>
        <ConnectBody pkg={AGENTS.package} />
      </main>

      <SiteFooter locale={locale} />
    </div>
  );
}

/** The page's own words to a search and a preview, in its language: a step of the person's own, never indexed. */
export function connectMetadata(locale: Locale): Metadata {
  const t = messagesOf(locale).connect;
  const url = localePath(locale, CONNECT_PATH);
  const others = LIVE_LOCALES.filter((l) => l !== locale).map((l) => LOCALE_INFO[l].og);
  return {
    title: t.metaTitle,
    description: t.metaDescription,
    robots: { index: false, follow: true },
    alternates: { canonical: url, ...(LIVE_LOCALES.length > 1 ? { languages: languagesOf(CONNECT_PATH) } : {}) },
    openGraph: { type: 'website', url, siteName: 'RXN', title: t.metaTitle, description: t.metaDescription, locale: LOCALE_INFO[locale].og, ...(others.length ? { alternateLocale: others } : {}) },
  };
}
