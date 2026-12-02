import type { Locale } from '@/i18n/config';
import { getT } from '@/i18n/server';
import { SEASON } from '@/lib/points/view';
import a from '../account/page.module.css';
import { SiteFooter, SiteHeader } from '../site/Chrome';
import { SeasonSoon } from './Season';
import s from './points.module.css';

/**
 * rxn.gg/points and rxn.gg/leaderboard while the season is «soon»: one page under one place of
 * the bar — Season, in More — the season's name as its title and one card (`SeasonSoon`). The two tables wait for the
 * season's first day (`RXN_SEASON_START`); then each page is its own again. The note on cash value stands under it.
 */
export function SeasonSoonPage({ locale }: { locale: Locale }) {
  const t = getT(locale, 'season');
  const p = getT(locale, 'points');
  return (
    <div className={a.page}>
      {/* The terminal holds the window still (globals.css); this is a page that scrolls — for as long as it is drawn. */}
      <style>{'html,body{height:auto;overflow-x:clip;overflow-y:visible}'}</style>
      <SiteHeader here="season" quiet />
      <main className={a.main}>
        <div className={a.top}>
          <h1 className={a.h1}>{t('soon', { n: SEASON.n })}</h1>
        </div>
        <SeasonSoon />
        <p className={s.note}>{p('disclaimer')}</p>
      </main>
      <SiteFooter locale={locale} />
    </div>
  );
}
