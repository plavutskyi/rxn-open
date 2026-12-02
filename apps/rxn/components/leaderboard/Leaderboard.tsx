import { redirect } from 'next/navigation';
import { REWARDS_HUB_PATH } from '@/lib/earn/switch';
import { REWARDS_HUB } from '@/lib/network';
import { SEASON, SEASON_OPEN } from '@/lib/points/view';
import { SeasonNav } from '../points/Season';
import { SeasonSoonPage } from '../points/SeasonSoonPage';
import { localePath, type Locale } from '@/i18n/config';
import { getT } from '@/i18n/server';
import { SiteFooter, SiteHeader } from '../site/Chrome';
import s from '../account/page.module.css';
import { Boards } from './Boards';
import l from './leaderboard.module.css';

/**
 * rxn.gg/leaderboard: the traders of RXN by volume and PnL, over the week, the last four weeks and the
 * season, with the person's own place pinned — a table of its own, apart from rxn.gg/points. Whole as the server draws
 * it but the part that reads the tables (`Boards`). The site's one header and footer; the notes under the page.
 * Every table here is the season's (its weeks, its last four, the whole of it), so before the season opens
 * (`SEASON_OPEN`) the address leads to the Rewards page where the build serves it; elsewhere the page is the season's one
 * card (`SeasonSoonPage`) and reads no table.
 */
/** Languages whose sentences follow each other with no space between them (Chinese, Japanese). */
const CLOSE_UP: ReadonlySet<Locale> = new Set(['zh', 'ja']);

export function Leaderboard({ locale }: { locale: Locale }) {
  const t = getT(locale, 'leaderboard');
  const p = getT(locale, 'points');
  // Before the season opens there is nothing to show here: the address leads to the Rewards page where this build serves
  // it (the menu, the footer and the sitemap link neither page until then); elsewhere, the season's one card.
  if (!SEASON_OPEN) {
    if (REWARDS_HUB) redirect(localePath(locale, REWARDS_HUB_PATH));
    return <SeasonSoonPage locale={locale} />;
  }
  return (
    <div className={s.page}>
      {/* The terminal holds the window still (globals.css); this is a page that scrolls — for as long as it is drawn. */}
      <style>{'html,body{height:auto;overflow-x:clip;overflow-y:visible}'}</style>
      <SiteHeader here="leaderboard" quiet />

      <main className={s.main}>
        <div className={s.top}>
          <div>
            <h1 className={s.h1}>{t('title')}</h1>
            <p className={s.sub}>{t('sub', { n: SEASON.n })}</p>
          </div>
          <div className={`${s.actions} ${l.season}`}>
            <SeasonNav here="leaderboard" />
          </div>
        </div>
        <Boards />
        <p className={l.note}>{`${p('disclaimer')}${CLOSE_UP.has(locale) ? '' : ' '}${t('past')}`}</p>
      </main>

      <SiteFooter locale={locale} />
    </div>
  );
}
