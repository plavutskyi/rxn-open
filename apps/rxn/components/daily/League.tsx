import type { Locale } from '@/i18n/config';
import type { LeagueView, LeagueWords, TableRow } from '@/lib/daily/league/page';
import { SiteFooter, SiteHeader } from '../site/Chrome';
import s from '../account/page.module.css';
import { Forecast } from './Forecast';
import d from './daily.module.css';
import l from './league.module.css';

/**
 * rxn.gg/daily/league — the forecasters' league: name a chance on a live market and the reader's own score
 * (the browser's part, `Forecast.tsx`); under them RXN's crowd against the market on the markets settled last, the free
 * and the money league's tables, the rules behind «i». From the first day it says that forecasts are taken now and the
 * tables fill in later; the day's prize only when one is set. The server draws everything but the reader's own
 * (`lib/daily/league/page.ts`). No trade is asked for anywhere on it.
 */
function Table({ rows, view, money }: { rows: readonly TableRow[]; view: LeagueView; money: boolean }) {
  if (!rows.length) return <p className={d.empty}>{view.noTable}</p>;
  // The free league: the beat of the market, the raw Brier and the market's beside it. The money league: the mean edge and the status.
  return (
    <div className={l.scroll}>
      <table className={l.table}>
        <thead>
          <tr>
            <th scope="col">#</th>
            <th scope="col">{view.cols.wallet}</th>
            <th scope="col">{money ? view.cols.edge : view.cols.beat}</th>
            {money ? (
              <th scope="col">{view.cols.status}</th>
            ) : (
              <>
                <th scope="col">{view.cols.brier}</th>
                <th scope="col">{view.cols.market}</th>
              </>
            )}
            <th scope="col">{view.cols.markets}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.wallet}>
              <td>{r.place}</td>
              <td className={l.wallet}>{r.wallet}</td>
              <td className={`${l.num} ${l.ranked}`}>{r.lead}</td>
              {money ? (
                <td>{r.status ?? '—'}</td>
              ) : (
                <>
                  <td className={l.num}>{r.brier ?? '—'}</td>
                  <td className={l.num}>{r.market ?? '—'}</td>
                </>
              )}
              <td className={l.num}>{r.n}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function League({ view, words, locale }: { view: LeagueView; words: LeagueWords; locale: Locale }) {
  return (
    <div className={s.page}>
      {/* The terminal holds the window still (globals.css); this is a page that scrolls — for as long as it is drawn. */}
      <style>{'html,body{height:auto;overflow-x:clip;overflow-y:visible}'}</style>
      <SiteHeader here={null} quiet />

      <main className={s.main}>
        <header className={d.head}>
          <p className={d.kicker}>
            <a href={view.dailyHref} className={l.kickerLink}>
              {view.dailyLabel}
            </a>
          </p>
          <h1 className={d.title}>{view.title}</h1>
          <p className={l.lead}>{view.lead}</p>
          {/* From the first day: forecasts are taken now, the tables fill in as markets settle. */}
          <p className={l.openNow}>{view.openNow}</p>
          {view.prize && (
            <p className={l.prize}>
              {view.prize.text}
              {view.prize.url && (
                <>
                  {' · '}
                  <a href={view.prize.url} target="_blank" rel="noopener noreferrer">
                    {view.prize.terms}
                  </a>
                </>
              )}
            </p>
          )}
        </header>

        <Forecast view={view} words={words} />

        <section className={`${s.card} ${d.pad} ${l.crowd}`} aria-label={view.crowdTitle}>
          <h2 className={d.h2}>{view.crowdTitle}</h2>
          <p className={d.line}>{view.crowdLine}</p>
          {view.crowd.length ? (
            <ul className={l.cards}>
              {view.crowd.map((c) => (
                <li key={c.id} className={l.card}>
                  <p className={l.cardTitle}>{c.title}</p>
                  <p className={l.count}>{c.count}</p>
                  <p className={l.versus}>
                    <span className={l.ours}>{c.crowd}</span>
                    {c.market && <span>{c.market}</span>}
                  </p>
                  <p className={l.cardFacts}>
                    <span>{c.outcome}</span>
                    <span>{c.score}</span>
                  </p>
                  {c.closer && <p className={l.closer}>{c.closer}</p>}
                </li>
              ))}
            </ul>
          ) : (
            <p className={d.empty}>{view.noCrowd}</p>
          )}
          {view.crowdSum && <p className={d.fine}>{view.crowdSum}</p>}
          {view.pending && <p className={d.fine}>{view.pending}</p>}
        </section>

        <div className={d.lower}>
          <section className={`${s.card} ${d.pad}`} aria-label={view.freeTitle}>
            <h2 className={d.h2}>{view.freeTitle}</h2>
            <p className={d.line}>{view.freeLine}</p>
            <Table rows={view.free} view={view} money={false} />
            <p className={d.fine}>{view.freeCount}</p>
          </section>
          <section className={`${s.card} ${d.pad}`} aria-label={view.moneyTitle}>
            <h2 className={d.h2}>{view.moneyTitle}</h2>
            <p className={d.line}>{view.moneyLine}</p>
            <Table rows={view.money} view={view} money />
            <p className={d.fine}>{view.moneyCount}</p>
          </section>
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
      </main>

      <SiteFooter locale={locale} />
    </div>
  );
}
