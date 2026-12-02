import type { ReactNode } from 'react';
import { DISCIPLINE, monthStep, monthWindow, NOT_ENOUGH, type Discipline, type TradeLine } from '@/engine/discipline';
import { localePath, type Locale } from '@/i18n/config';
import { getFormat, getT } from '@/i18n/server';
import type { Answer } from '@/lib/score/serve';
import { receiptPath, SCORE_PATH, scoreApiPath, scoreCardPath, scorePath, shortAddress } from '@/lib/score/paths';
import { Info } from '../Info';
import { SiteFooter, SiteHeader } from '../site/Chrome';
import a from '../account/page.module.css';
import { dayOf, monthNameOf, pctOf, signedPct } from './format';
import { Method } from './parts';
import { Share } from './Share';
import s from './score.module.css';

type Props = Readonly<{
  locale: Locale;
  address: string;
  answer: Answer<Discipline>;
  /** The month shown, `2026-11`; null — all fills read. */
  month: string | null;
  /** This month: the tab's month, and the last one a step reaches. */
  thisMonth: string;
  site: string;
  codeOnX: boolean;
  /** Where a person's league goes once leagues are on: nothing until then. */
  league?: ReactNode;
}>;

/**
 * rxn.gg/score/<address> — the account pages' look: the section's name and the address under it, one
 * action (Share) beside them. Four numbers of one size, side by side: the share of closed trades whose stop stood from
 * the opening, the deepest drawdown, the liquidations, the trades and their period. No stars, no single score. What
 * bounds a number (part of history read, stops not known, trades still open) sits behind its own «i»; how they are
 * counted and the same numbers as JSON — behind the «i» under them. The same view for a month («Your month»). Every
 * number is the engine's (`engine/discipline.ts`); every word — `i18n/messages/en/score.ts`.
 */
export function ScorePage({ locale, address, answer, month, thisMonth, site, codeOnX, league }: Props) {
  const t = getT(locale, 'score');
  const f = getFormat(locale);
  const at = (path: string) => localePath(locale, path);
  const shown = month ?? thisMonth;
  const w = monthWindow(shown);
  const d = answer.ok ? answer.value : null;
  const url = `${site}${at(scorePath(address, month))}`;
  const card = `${site}${scoreCardPath(address, month)}`;
  return (
    <div className={a.page}>
      {/* The terminal holds the window still (globals.css); this is a page that scrolls — for as long as it is drawn. */}
      <style>{'html,body{height:auto;overflow-x:clip;overflow-y:visible}'}</style>
      <SiteHeader here={null} back={at(SCORE_PATH)} />
      <main className={a.main}>
        <div className={a.top}>
          <div>
            <h1 className={a.h1}>{t('eyebrow')}</h1>
            <p className={`${a.sub} ${s.address}`}>{address}</p>
          </div>
          {d ? (
            <div className={a.actions}>
              <Share url={url} card={card} text={t('share.scoreText', { who: shortAddress(address) })} codeOnX={codeOnX} />
            </div>
          ) : null}
        </div>

        <nav className={s.view} aria-label={t('eyebrow')}>
          <span className={a.seg}>
            <a className={s.segLink} href={at(scorePath(address))} aria-current={month ? undefined : 'page'}>
              {t('tabs.all')}
            </a>
            <a className={s.segLink} href={at(scorePath(address, month ?? thisMonth))} aria-current={month ? 'page' : undefined}>
              {t('tabs.month')}
            </a>
          </span>
          {month && w ? (
            <span className={s.months}>
              <a className={`${a.ghost} ${s.step}`} href={at(scorePath(address, monthStep(month, -1)))} aria-label={t('month.prev')} aria-disabled={month <= '2023-01' || undefined}>
                ‹
              </a>
              <span className={s.monthName}>{monthNameOf(f, w.from)}</span>
              <a className={`${a.ghost} ${s.step}`} href={at(scorePath(address, monthStep(month, 1)))} aria-label={t('month.next')} aria-disabled={month >= thisMonth || undefined}>
                ›
              </a>
            </span>
          ) : null}
        </nav>

        {!answer.ok ? <p className={`${a.card} ${s.message}`}>{t(answer.why === 'busy' ? 'history.busy' : 'history.down')}</p> : null}
        {d && d.trades === 0 && d.open === 0 && !d.period && !month ? <p className={`${a.card} ${s.message}`}>{t('history.empty')}</p> : null}

        {d ? (
          <>
            <Figures d={d} locale={locale} />

            {league ? (
              <section aria-label={t('league.title')}>
                <h2 className={s.h2}>{t('league.title')}</h2>
                {league}
              </section>
            ) : null}

            {d.recent.length ? (
              <section aria-labelledby="score-trades">
                <div className={s.head}>
                  <h2 id="score-trades" className={s.h2}>
                    {t('trades.title')}
                  </h2>
                  <span className={s.headNote}>{t('trades.afterFees')}</span>
                </div>
                <ul className={`${a.card} ${s.trades}`}>
                  {d.recent.map((line) => (
                    <li key={line.key}>
                      <TradeRow line={line} href={at(receiptPath(address, line.key))} locale={locale} />
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </>
        ) : null}

        <Method locale={locale} json={d ? scoreApiPath(address, month) : undefined} />
      </main>
      <SiteFooter locale={locale} />
    </div>
  );
}

/** The four figures, each a card of the site's: its label (and «i», where something bounds it), the number, one line. */
function Figures({ d, locale }: { d: Discipline; locale: Locale }) {
  const t = getT(locale, 'score');
  const f = getFormat(locale);
  const share = d.stops.share !== NOT_ENOUGH ? pctOf(f, d.stops.share) : null;
  const stopsNote = d.stops.unknown > 0 ? t('history.orders', { n: d.stops.unknown }) : null;
  const tradesNote = [d.history.seenFrom !== null ? t('history.seenFrom', { day: dayOf(f, d.history.seenFrom) }) : null, d.open > 0 && !d.window.month ? t('history.open', { n: d.open }) : null].filter((x): x is string => x !== null).join(' ') || null;
  const usd = (n: number) => f.usd(n, { maximumFractionDigits: 0 });
  return (
    <dl className={s.figures}>
      <Figure label={t('figures.stops')} note={stopsNote} value={share ?? t('figures.notEnough')} words={share === null} line={share !== null ? t('figures.stopsOf', { n: d.stops.fromOpen, of: d.stops.known }) : t('figures.notEnoughLine', { n: d.stops.known, min: DISCIPLINE.minTrades })} />
      <Figure
        label={t('figures.drawdown')}
        value={d.drawdown ? (d.drawdown.pct !== null ? pctOf(f, d.drawdown.pct) : usd(d.drawdown.usd)) : '—'}
        line={d.drawdown ? t('figures.drawdownUsd', { usd: usd(d.drawdown.usd) }) : t('figures.drawdownNone')}
      />
      <Figure label={t('figures.liquidations')} value={f.number(d.liquidations)} line={t('figures.liquidationsOf', { n: d.trades })} />
      <Figure label={t('figures.trades')} note={tradesNote} value={f.number(d.trades)} line={d.period ? t('figures.period', { from: dayOf(f, d.period.first), to: dayOf(f, d.period.last) }) : t('figures.noTrades')} />
    </dl>
  );
}

function Figure({ label, note = null, value, words = false, line }: { label: string; note?: string | null; value: string; words?: boolean; line: string }) {
  return (
    <div className={`${a.card} ${s.figure}`}>
      <dt className={a.label}>
        {label}
        {note ? (
          <Info label={label} wide>
            {note}
          </Info>
        ) : null}
      </dt>
      <dd>
        <span className={`${a.figure} ${s.big} ${words ? s.words : ''}`}>{value}</span>
        <span className={s.small}>{line}</span>
      </dd>
    </div>
  );
}

function TradeRow({ line, href, locale }: { line: TradeLine; href: string; locale: Locale }) {
  const t = getT(locale, 'score');
  const f = getFormat(locale);
  return (
    <a className={s.trade} href={href}>
      <span>
        <span className={s.coin}>{line.coin}</span> <span className={s.side}>{t(line.side === 'long' ? 'trades.long' : 'trades.short')}</span>
        <span className={s.when}>{dayOf(f, line.closedAt)}</span>
      </span>
      <span className={`${s.result} ${line.net > 0 ? s.up : line.net < 0 ? s.down : ''}`}>{signedPct(f, line.netPct)}</span>
      <span className={s.tag}>
        {t(`trades.stop.${line.stop}`)} · {t(`trades.end.${line.end}`)}
      </span>
      <span className={s.arrow} aria-hidden="true">
        {t('trades.receipt')} →
      </span>
    </a>
  );
}
