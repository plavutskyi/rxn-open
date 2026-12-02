import { LIVE_LOCALES, LOCALE_INFO, type Locale } from '@/i18n/config';
import { getFormat, getT } from '@/i18n/server';
import { MARKET_CLASSES } from '@/lib/market/classes';
import { AGENT_ARENA, EMBED } from '@/lib/network';
import { PARTNER, termMonthsOf } from '@/lib/partners/rules';
import { SiteFooter, SiteHeader } from '../site/Chrome';
import s from '../account/page.module.css';
import { Cabinet } from './Cabinet';
import { Rules } from './Rules';
import type { WidgetWords } from './Widgets';

/** The builder's words, in the page's language: the server's alone, handed to the cabinet only here. */
function widgetWords(locale: Locale): WidgetWords {
  const t = getT(locale, 'embed');
  const desk = getT(locale, 'desk');
  return {
    title: t('builder.title'),
    line: t('builder.line'),
    widget: t('builder.widget'),
    kinds: { button: t('builder.kinds.button'), market: t('builder.kinds.market'), screener: t('builder.kinds.screener'), calendar: t('builder.kinds.calendar'), weekend: t('builder.kinds.weekend'), arena: t('builder.kinds.arena') },
    market: t('builder.market'),
    marketHint: t('builder.marketHint'),
    side: t('builder.side'),
    sides: { none: t('builder.sides.none'), long: t('builder.sides.long'), short: t('builder.sides.short') },
    cls: t('builder.class'),
    classes: MARKET_CLASSES.map((c) => [c, desk(`markets.classes.${c}`)] as const),
    theme: t('builder.theme'),
    themes: { dark: t('builder.themes.dark'), light: t('builder.themes.light'), auto: t('builder.themes.auto') },
    language: t('builder.language'),
    languages: LIVE_LOCALES.map((l) => [l, LOCALE_INFO[l].name] as const),
    preview: t('builder.preview'),
    frame: t('builder.frame'),
    link: t('builder.link'),
    badge: t('builder.badge'),
    markdown: t('builder.markdown'),
    copy: t('builder.copy'),
    copied: t('builder.copied'),
    counted: t('builder.counted'),
    safe: t('builder.safe'),
    trade: t('widget.trade'),
    tradeMarket: t('widget.tradeMarket', { market: '{market}' }),
  };
}

/**
 * rxn.gg/referrals — the partner programme under its one name: the figures over the page, the link and
 * its code a tap away, the payouts beside them, the rules behind «i». When the programme is not open on this deployment
 * the card says so and asks nothing. rxn.gg/partners leads here; rxn.gg/r/<code> works as it always did.
 */
export function Referrals({ open, locale }: { open: boolean; locale: Locale }) {
  const t = getT(locale, 'referrals');
  return (
    <div className={s.page}>
      <style>{'html,body{height:auto;overflow-x:clip;overflow-y:visible}'}</style>

      <SiteHeader here="referrals" quiet />

      <main className={s.main}>
        <div className={s.top}>
          <div>
            <h1 className={s.h1}>{t('title')}</h1>
            <p className={s.sub}>{t('sub', { share: getFormat(locale).percent(PARTNER.shareBps / 10_000), months: termMonthsOf(process.env) })}</p>
          </div>
        </div>
        <Cabinet open={open} months={termMonthsOf(process.env)} widgets={EMBED ? { words: widgetWords(locale), arena: AGENT_ARENA } : null} />
        <Rules locale={locale} />
      </main>

      <SiteFooter locale={locale} />
    </div>
  );
}
