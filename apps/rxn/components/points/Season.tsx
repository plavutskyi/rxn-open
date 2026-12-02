'use client';

import { useFormat, useHref, useT } from '@/i18n/client';
import { useEffect, useState } from 'react';
import { TERMINAL_PATH } from '@/lib/route';
import { SEASON, SEASON_OPEN, seasonWord } from '@/lib/points/view';
import a from '../account/page.module.css';
import s from './points.module.css';
import ss from './season.module.css';

/** The season's two pages, each a link to the other: rxn.gg/points and rxn.gg/leaderboard. */
export function SeasonNav({ here }: { here: 'points' | 'leaderboard' }) {
  const t = useT('points');
  const soon = useT('season');
  const href = useHref();
  return (
    <nav className={s.seasonNav} aria-label={SEASON_OPEN ? t('season', { n: SEASON.n }) : soon('soon', { n: SEASON.n })}>
      <a href={href('/points')} aria-current={here === 'points' ? 'page' : undefined}>
        {t('points')}
      </a>
      <a href={href('/leaderboard')} aria-current={here === 'leaderboard' ? 'page' : undefined}>
        {t('leaderboard')}
      </a>
    </nav>
  );
}

function Trophy() {
  return (
    <svg className={a.glyph} viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path d="M15 8h18v9a9 9 0 0 1-18 0V8Z" />
      <path d="M15 11H8v3a7 7 0 0 0 7 7M33 11h7v3a7 7 0 0 1-7 7M24 26v7M17 40h14M19 33h10l1 7H18l1-7Z" />
    </svg>
  );
}

/** The two pages the season will have, each its glyph: the points and the table. */
function Star() {
  return (
    <svg className={ss.glyph} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" />
    </svg>
  );
}
function Bars() {
  return (
    <svg className={ss.glyph} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 20V12h4.5v8M9.75 20V6h4.5v14M15.5 20v-5H20v5" />
    </svg>
  );
}

/**
 * The season before it opens: rxn.gg/points and rxn.gg/leaderboard are this one card — the two
 * pages the season will have, a line each, and one way in. No date, no week's number, no table, no standing; nothing is
 * read, and nothing is said of trades made before the season opens. Its name stands over it as the page's title
 * (`SeasonSoonPage`).
 */
export function SeasonSoon() {
  const t = useT('season');
  const p = useT('points');
  const href = useHref();
  return (
    <section className={`${a.card} ${ss.card}`} aria-label={t('soon', { n: SEASON.n })} data-season="soon">
      <Trophy />
      <ul className={ss.pages}>
        <li>
          <Star />
          <b>{p('points')}</b>
          <span>{t('points')}</span>
        </li>
        <li>
          <Bars />
          <b>{p('leaderboard')}</b>
          <span>{t('leaderboard')}</span>
        </li>
      </ul>
      <a className={a.go} href={href(TERMINAL_PATH)} data-ref>
        {p('openTerminal')}
      </a>
    </section>
  );
}

/**
 * The season before its first snapshot, as an event and not an absence (one honest card, never a table of
 * dashes): where the week stands and when the first standings come, and one way in. How points are earned stands behind
 * the page's «i». The week is the reader's own day.
 */
export function SeasonEmpty() {
  const t = useT('points');
  const f = useFormat();
  const href = useHref();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => setNow(Date.now()), []);
  return (
    <section className={a.card} aria-label={t('season', { n: SEASON.n })} style={{ maxWidth: 'none' }}>
      <div className={a.empty} style={{ padding: '64px 20px' }}>
        <Trophy />
        <h2 className={a.emptyTitle}>{now === null || SEASON_OPEN === null ? ' ' : seasonWord(now, { t, f }, SEASON_OPEN)}</h2>
        <p>{t('emptyLine')}</p>
        <a className={a.go} href={href(TERMINAL_PATH)}>
          {t('openTerminal')}
        </a>
      </div>
    </section>
  );
}
