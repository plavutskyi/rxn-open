import type { Locale } from '@/i18n/config';
import type { CardWords, PageView } from '@/lib/daily/page';
import { SiteFooter, SiteHeader } from '../site/Chrome';
import s from '../account/page.module.css';
import { Play } from './Play';
import d from './daily.module.css';

/**
 * rxn.gg/daily — Daily Call: one question a day for everyone, answered in a tap; the streak beside it; under
 * them yesterday's crowd against the settle and the board of the longest streaks, each only once it has its crowd
 * (`lib/daily/floor.ts`); the rules behind «i». The server draws the day for everyone (`lib/daily/page.ts`); the browser
 * adds only the reader's own: the answer, the streak, the pair. No trade is asked for anywhere on it.
 */
export function Daily({ view, words, locale }: { view: PageView; words: CardWords; locale: Locale }) {
  return (
    <div className={s.page}>
      {/* The terminal holds the window still (globals.css); this is a page that scrolls — for as long as it is drawn. */}
      <style>{'html,body{height:auto;overflow-x:clip;overflow-y:visible}'}</style>
      <SiteHeader here={null} quiet />

      <main className={s.main}>
        <header className={d.head}>
          <p className={d.kicker}>{view.kicker}</p>
          <h1 className={d.title}>{view.title}</h1>
        </header>

        <Play view={view} words={words} />

        {view.league && (
          <p className={d.leagueLink}>
            <a href={view.league.href}>{view.league.label} →</a>
            <span>{view.league.line}</span>
          </p>
        )}

        <div className={d.lower}>
          {/* Yesterday's crowd and the board of streaks, each only once it has its crowd (`lib/daily/floor.ts`): never a card
              that says nobody is here. With neither, the row is empty and not drawn (`.lower:empty`). */}
          {view.crowd && (
            <section className={`${s.card} ${d.pad}`} aria-label={view.crowd.title}>
              <h2 className={d.h2}>{view.crowd.title}</h2>
              <p className={d.settle}>{view.crowd.settle}</p>
              <div className={d.bars}>
                <span>{view.crowd.people}</span>
                {view.crowd.said && <span>{view.crowd.said}</span>}
                {view.crowd.right && <span>{view.crowd.right}</span>}
                {view.crowd.signed && <span>{view.crowd.signed}</span>}
              </div>
            </section>
          )}

          {view.board.length > 0 && (
            <section className={`${s.card} ${d.pad}`} aria-label={view.boardTitle}>
              <h2 className={d.h2}>{view.boardTitle}</h2>
              <p className={d.line}>{view.boardLine}</p>
              <ol className={d.board}>
                {view.board.map((r) => (
                  <li key={r.wallet}>
                    <span>{r.wallet}</span>
                    <span>{r.days}</span>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>

        <details className={s.details}>
          <summary>
            <span className={s.i} aria-hidden="true">
              i
            </span>
            {view.rulesTitle}
          </summary>
          <ul>
            {view.rules.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </details>
        {view.telegram && <p className={d.fine}>{view.telegram}</p>}
      </main>

      <SiteFooter locale={locale} />
    </div>
  );
}
