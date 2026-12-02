import { redirect } from 'next/navigation';
import { localePath, type Locale } from '@/i18n/config';
import { getT } from '@/i18n/server';
import { REWARDS_HUB_PATH } from '@/lib/earn/switch';
import { REWARDS_HUB } from '@/lib/network';
import { RULES, SEASON, SEASON_OPEN } from '@/lib/points/view';
import { Info } from '../Info';
import a from '../account/page.module.css';
import { SiteFooter, SiteHeader } from '../site/Chrome';
import { Lookup } from './Lookup';
import { SeasonNav } from './Season';
import { SeasonSoonPage } from './SeasonSoonPage';
import s from './points.module.css';

/**
 * rxn.gg/points: the season, a wallet's points and place, the top of the table. Whole as the server draws it but
 * the part that reads the snapshot (`Lookup`), which the browser fills in. The site's one header and footer; the
 * leaderboard one tab away. The rules stand behind the «i»; the note on cash value stands under the page, always.
 * Before the season opens (`SEASON_OPEN`) the address leads to the Rewards page where the build serves it; elsewhere the
 * page is the season's one card (`SeasonSoonPage`), the same as rxn.gg/leaderboard's: it reads no snapshot and
 * says no date, week or standing.
 */
export function Points({ locale }: { locale: Locale }) {
  const t = getT(locale, 'points');
  // Before the season opens there is nothing to show here: the address leads to the Rewards page where this build serves
  // it (the menu, the footer and the sitemap link neither page until then); elsewhere, the season's one card.
  if (!SEASON_OPEN) {
    if (REWARDS_HUB) redirect(localePath(locale, REWARDS_HUB_PATH));
    return <SeasonSoonPage locale={locale} />;
  }
  return (
    <div className={a.page}>
      {/* The terminal holds the window still (globals.css); this is a page that scrolls — for as long as it is drawn. */}
      <style>{'html,body{height:auto;overflow-x:clip;overflow-y:visible}'}</style>
      <SiteHeader here="points" quiet />

      <main className={a.main}>
        {/* The account pages' one header: the title, the season beside its «i», the season's switch. */}
        <div className={a.top}>
          <div>
            <h1 className={a.h1}>{t('title')}</h1>
            <p className={`${a.sub} ${s.season}`}>
              {t('season', { n: SEASON.n })}
              <Info label={t('how')} wide>
                <span className={s.rules}>
                  {RULES.map((rule) => (
                    <span key={rule}>{t(`rules.${rule}`)}</span>
                  ))}
                  <b>{t('disclaimer')}</b>
                </span>
              </Info>
            </p>
          </div>
          <div className={`${a.actions} ${s.seasonTop}`}>
            <SeasonNav here="points" />
          </div>
        </div>
        <div className={s.body}>
          <Lookup />
        </div>
        <p className={s.note}>{t('disclaimer')}</p>
      </main>

      <SiteFooter locale={locale} />
    </div>
  );
}
