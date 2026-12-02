import { NOT_ENOUGH } from '@/engine/discipline';
import { localePath, type Locale } from '@/i18n/config';
import { getFormat, getT } from '@/i18n/server';
import { HONEST_FEED } from '@/lib/network';
import { ADDRESS_PARAM, FEED_PATH, SCORE_PATH, shortAddress } from '@/lib/score/paths';
import { SiteFooter, SiteHeader } from '../site/Chrome';
import a from '../account/page.module.css';
import { SCORE_EXAMPLES } from './examples';
import { pctOf } from './format';
import { MyWallet } from './MyWallet';
import { Method } from './parts';
import s from './score.module.css';

/**
 * rxn.gg/score — the account pages' look: the section's name and one line under it, one field and its
 * one orange action. Paste any Hyperliquid address, see its numbers; with a wallet connected, «Use my wallet» goes there
 * at once. Under it, three made-up accounts marked «Example» show what an address gets — static, nothing read. How the
 * numbers are counted sits behind the «i». The form works without a script: the server reads `?address=` and sends the
 * browser on (`app/(site)/score/page.tsx`). Every word — `i18n/messages/en/score.ts`.
 */
export function ScoreSearch({ locale, bad = false, value = '' }: { locale: Locale; bad?: boolean; value?: string }) {
  const t = getT(locale, 'score');
  const f = getFormat(locale);
  return (
    <div className={a.page}>
      {/* The terminal holds the window still (globals.css); this is a page that scrolls — for as long as it is drawn. */}
      <style>{'html,body{height:auto;overflow-x:clip;overflow-y:visible}'}</style>
      <SiteHeader here={null} />
      <main className={a.main}>
        <div className={a.top}>
          <div>
            <h1 className={a.h1}>{t('eyebrow')}</h1>
            <p className={a.sub}>{t('sub')}</p>
          </div>
        </div>

        <form className={s.search} action={localePath(locale, SCORE_PATH)} method="get" role="search">
          <label className={a.label} htmlFor="score-address">
            {t('field')}
          </label>
          <div className={s.row}>
            <input id="score-address" className={a.input} name={ADDRESS_PARAM} defaultValue={value} placeholder="0x…" autoComplete="off" autoCapitalize="off" spellCheck={false} inputMode="text" required pattern="\s*0[xX][0-9a-fA-F]{40}\s*" aria-invalid={bad || undefined} aria-describedby={bad ? 'score-bad' : 'score-hint'} />
            <button className={a.go} type="submit">
              {t('go')}
            </button>
          </div>
          {bad ? (
            <p id="score-bad" className={a.wrong} role="alert">
              {t('bad')}
            </p>
          ) : null}
          <MyWallet hint={bad ? null : t('example')} />
        </form>

        <section aria-labelledby="score-examples">
          <h2 id="score-examples" className={s.h2}>
            {t('examples.title')}
          </h2>
          <div className={s.examples}>
            {SCORE_EXAMPLES.map((e) => (
              <article key={e.id} className={`${a.card} ${s.example}`}>
                <header className={s.exampleHead}>
                  <span className={s.pill}>
                    {t('examples.tag')}
                  </span>
                  <span className={s.address}>{shortAddress(e.address)}</span>
                </header>
                <h3 className={s.exampleName}>{t(`examples.${e.id}`)}</h3>
                <dl className={s.exampleFigures}>
                  <div>
                    <dt>{t('figures.stops')}</dt>
                    <dd className={e.share === NOT_ENOUGH ? s.words : undefined}>{e.share === NOT_ENOUGH ? t('figures.notEnough') : pctOf(f, e.share)}</dd>
                  </div>
                  <div>
                    <dt>{t('figures.drawdown')}</dt>
                    <dd>{pctOf(f, e.drawdown)}</dd>
                  </div>
                  <div>
                    <dt>{t('figures.liquidations')}</dt>
                    <dd>{f.number(e.liquidations)}</dd>
                  </div>
                  <div>
                    <dt>{t('figures.trades')}</dt>
                    <dd>{f.number(e.trades)}</dd>
                  </div>
                </dl>
              </article>
            ))}
          </div>
        </section>

        {HONEST_FEED ? (
          <p className={s.next}>
            <a className={a.ghost} href={localePath(locale, FEED_PATH)}>
              {t('feed.eyebrow')} →
            </a>
            <span>{t('feedLine')}</span>
          </p>
        ) : null}

        <Method locale={locale} />
      </main>
      <SiteFooter locale={locale} />
    </div>
  );
}
