import type { Metadata } from 'next';
import { languagesOf } from '@/i18n/meta';
import { LIVE_LOCALES, LOCALE_INFO, localePath, type Locale } from '@/i18n/config';
import { messagesOf } from '@/i18n/messages';
import { PILOT, SHADOW } from '@/lib/network';
import { AUTOPILOT_PATH } from '@/lib/places';
import { SiteFooter, SiteHeader } from '../site/Chrome';
import { PortfolioRoot, PortfolioWallet } from '../portfolio/Wallet';
import s from '../account/page.module.css';
import { SentenceSlot } from '../sentence/door';
import { PilotBody } from './PilotBody';

/**
 * rxn.gg/autopilot: the person's bots on their computer, under the site's one header — the wallet of the bar is
 * the terminal's, so a wallet connects right here. The page is drawn by the server; the browser fills in the bots, «Stop
 * all» and the five steps (`components/pilot/`, through the trading door). Never in a search while it is behind its flag.
 * With «one sentence → a bot» (`RXN_SENTENCE`) it opens on one field, above the autopilot's own part — and is
 * that field alone in a build with neither the autopilot nor shadow.
 */
export function PilotPage({ locale }: { locale: Locale }) {
  const t = messagesOf(locale).pilot;
  /* Shadow alone (`RXN_SHADOW` without `RXN_PILOT`): nothing trades here, and the page says so. */
  const sub = PILOT ? t.sub : SHADOW ? messagesOf(locale).shadow.pageSub : messagesOf(locale).sentence.pageSub;
  return (
    <div className={s.page}>
      <style>{'html,body{height:auto;overflow-x:clip;overflow-y:visible}'}</style>
      <SiteHeader here={null} wallet={<PortfolioWallet />} />
      <PortfolioRoot />
      <main className={s.main}>
        <div className={s.top}>
          <div>
            <h1 className={s.h1}>{t.title}</h1>
            <p className={s.sub}>{sub}</p>
          </div>
        </div>
        <SentenceSlot />
        <PilotBody />
      </main>
      <SiteFooter locale={locale} />
    </div>
  );
}

/** The page's own words to a preview, in its language, with its address in every other — and no search while it is behind its flag. */
export function pilotMetadata(locale: Locale): Metadata {
  const t = messagesOf(locale).pilot;
  const url = localePath(locale, AUTOPILOT_PATH);
  const others = LIVE_LOCALES.filter((l) => l !== locale).map((l) => LOCALE_INFO[l].og);
  return {
    title: t.metaTitle,
    description: t.metaDescription,
    robots: { index: false, follow: false },
    alternates: { canonical: url, ...(LIVE_LOCALES.length > 1 ? { languages: languagesOf(AUTOPILOT_PATH) } : {}) },
    openGraph: { type: 'website', url, siteName: 'RXN', title: t.metaTitle, description: t.metaDescription, locale: LOCALE_INFO[locale].og, ...(others.length ? { alternateLocale: others } : {}) },
  };
}
