import type { Metadata } from 'next';
import { languagesOf } from '@/i18n/meta';
import { LIVE_LOCALES, LOCALE_INFO, localePath, type Locale } from '@/i18n/config';
import { messagesOf } from '@/i18n/messages';
import { CANONICAL_EXIT_DAYS, ELYSIUM, ELYSIUM_MAX_LOSS_PCT, elysiumOn } from '@/lib/bridge/elysium';
import { ELYSIUM_PATH, type ElysiumTab } from '@/lib/elysium/switch';
import { BRIDGE } from '@/lib/network';
import { SiteFooter, SiteHeader } from '../site/Chrome';
import a from '../account/page.module.css';
import { Hub } from './Hub';
import { Hex } from './parts';
import s from './hub.module.css';

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

/**
 * rxn.gg/elysium: Elysium's own section on RXN — the radar of new tokens, the checked swap, the board
 * of its traders, and the tabs that open later — under the site's one header. The server writes the head and hands the
 * section's words to its live half once; the figures are read by the browser from `/api/elysium`, and moving money is
 * RXN's bridge's (rxn.gg/bridge) — offered here only where this deployment's bridge serves Elysium.
 */
export function ElysiumPage({ locale, tab, token }: { locale: Locale; tab: ElysiumTab; token: string | null }) {
  const words = messagesOf(locale).elysium;
  const move = { on: BRIDGE && elysiumOn(process.env), exitDays: CANONICAL_EXIT_DAYS, maxLossPct: ELYSIUM_MAX_LOSS_PCT };
  return (
    <div className={a.page}>
      <style>{'html,body{height:auto;overflow-x:clip;overflow-y:visible}'}</style>
      <SiteHeader here={null} />
      <main className={a.main}>
        <div className={s.head}>
          <div className={s.brand}>
            <span className={s.logo}>
              <Hex size={26} />
            </span>
            <div>
              <h1 className={s.h1}>{words.title}</h1>
              <p className={s.sub}>{words.sub}</p>
            </div>
          </div>
          <span className={s.pill}>{words.chain.replace('{id}', String(ELYSIUM))}</span>
        </div>
        <Hub words={words} tab={tab} token={token && ADDRESS.test(token) ? token.toLowerCase() : null} move={move} />
      </main>
      <SiteFooter locale={locale} />
    </div>
  );
}

/** The page's own words to a search and a preview, in its language, with its address in every other. */
export function elysiumMetadata(locale: Locale): Metadata {
  const t = messagesOf(locale).elysium;
  const url = localePath(locale, ELYSIUM_PATH);
  const others = LIVE_LOCALES.filter((l) => l !== locale).map((l) => LOCALE_INFO[l].og);
  return {
    title: t.metaTitle,
    description: t.metaDescription,
    alternates: { canonical: url, ...(LIVE_LOCALES.length > 1 ? { languages: languagesOf(ELYSIUM_PATH) } : {}) },
    openGraph: { type: 'website', url, siteName: 'RXN', title: t.metaTitle, description: t.metaDescription, locale: LOCALE_INFO[locale].og, ...(others.length ? { alternateLocale: others } : {}) },
  };
}
