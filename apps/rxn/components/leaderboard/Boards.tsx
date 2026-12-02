'use client';

import { useEffect, useMemo, useState } from 'react';
import { useFormat, useHref, useT } from '@/i18n/client';
import { TERMINAL } from '@/lib/places';
import { boardFileName, BOARDS_URL, METRICS, parseBoards, PERIODS, shareLink, traderCardWords, traderLines, traderPlace, traderPost, type Boards as Tables, type Metric, type Period } from '@/lib/leaderboard/view';
import { SEASON_OPEN, seasonWord, shortAddress, weekWord } from '@/lib/points/view';
import { useAccount } from '../account/useAccount';
import { CardShare } from '../points/PointsShare';
import s from '../account/page.module.css';
import l from './leaderboard.module.css';

/** Rows a page at a time. */
const PAGE = 25;

type Read = { state: 'reading' } | { state: 'none' } | { state: 'ok'; boards: Tables };

function Trophy() {
  return (
    <svg className={s.glyph} viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path d="M15 8h18v9a9 9 0 0 1-18 0V8Z" />
      <path d="M15 11H8v3a7 7 0 0 0 7 7M33 11h7v3a7 7 0 0 1-7 7M24 26v7M17 40h14M19 33h10l1 7H18l1-7Z" />
    </svg>
  );
}

/** Before the season's first scored week: one honest card — when the first standings come, and the way onto them. */
function NotYet() {
  const t = useT('leaderboard');
  const p = useT('points');
  const f = useFormat();
  const href = useHref();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => setNow(Date.now()), []);
  return (
    <section className={s.card}>
      <div className={s.empty} style={{ padding: '72px 20px' }}>
        <Trophy />
        <h2 className={s.emptyTitle}>{now === null || SEASON_OPEN === null ? ' ' : seasonWord(now, { t: p, f }, SEASON_OPEN)}</h2>
        <p>{t('notYetLine')}</p>
        <a className={s.go} href={href(TERMINAL)} data-ref>
          {t('openTerminal')}
        </a>
      </div>
    </section>
  );
}

/**
 * The part of rxn.gg/leaderboard the browser fills in: the traders' tables read once, the metric and the period,
 * the person's own place pinned on top, a search over the rows. No file yet — the first week is not scored — is one
 * honest card, never rows of dashes.
 */
export function Boards() {
  const t = useT('leaderboard');
  const p = useT('points');
  const f = useFormat();
  const say = useMemo(() => ({ t, p, f }), [t, p, f]);
  const [read, setRead] = useState<Read>({ state: 'reading' });
  const [metric, setMetric] = useState<Metric>('volume');
  const [period, setPeriod] = useState<Period>('week');
  const [find, setFind] = useState('');
  const [sharing, setSharing] = useState(false);
  const account = useAccount();
  const me = account.whose?.address ?? null;

  useEffect(() => {
    let live = true;
    fetch(BOARDS_URL, { cache: 'no-cache' })
      .then((r) => (r.status === 200 ? r.json() : null))
      .catch(() => null)
      .then((raw) => {
        const boards = parseBoards(raw);
        if (live) setRead(boards?.periods ? { state: 'ok', boards } : { state: 'none' });
      });
    return () => {
      live = false;
    };
  }, []);

  const boards = read.state === 'ok' ? read.boards : null;
  const lines = useMemo(() => (boards ? traderLines(boards, period, metric, f) : []), [boards, period, metric, f]);
  const mine = useMemo(() => (boards && me ? traderPlace(boards, period, metric, me, f) : null), [boards, period, metric, me, f]);
  // Both figures on every row: the table's own, and the same wallet's other figure of the period where it has one.
  const other = useMemo(() => new Map(boards ? traderLines(boards, period, metric === 'volume' ? 'pnl' : 'volume', f).map((x) => [x.address, x] as const) : []), [boards, period, metric, f]);
  // The other figure stands as a column only where most rows have it: a column of blanks reads as broken data.
  const both = lines.length > 0 && lines.filter((x) => other.has(x.address)).length * 2 >= lines.length;
  const [n, setN] = useState(PAGE);
  useEffect(() => setN(PAGE), [period, metric]);
  const q = find.trim().toLowerCase();
  const found = q ? lines.filter((x) => x.address.includes(q)) : lines;
  const shown = found.slice(0, n);

  if (read.state === 'reading')
    return (
      <div className={`${s.card} ${l.board}`} aria-busy="true">
        <div className={s.wait} style={{ height: 120 }} />
      </div>
    );
  if (!boards) return <NotYet />;

  const of = boards.periods![period][metric].of;
  return (
    <>
      <div className={l.controls}>
        <div className={s.seg} role="tablist" aria-label={t('table')}>
          {METRICS.map((m) => (
            <button key={m} type="button" role="tab" aria-selected={metric === m} onClick={() => setMetric(m)}>
              {t(m)}
            </button>
          ))}
        </div>
        <div className={s.seg} aria-label={t('period')}>
          {PERIODS.map((p) => (
            <button key={p} type="button" aria-pressed={period === p} onClick={() => setPeriod(p)}>
              {t(p)}
            </button>
          ))}
        </div>
        <input className={`${s.input} ${l.search}`} value={find} onChange={(e) => setFind(e.target.value)} placeholder={t('search')} aria-label={t('searchLabel')} spellCheck={false} autoComplete="off" autoCapitalize="off" />
      </div>

      <section className={`${s.card} ${l.board}`}>
        {me && (
          <div className={l.me}>
            <span className={l.rank}>{mine ? `#${mine.rank.toLocaleString('en-US')}` : ''}</span>
            <span className={l.who}>
              {t('you')} <small>{shortAddress(me)}</small>
            </span>
            {mine ? (
              <>
                <b className={mine.line.up === true ? s.up : mine.line.up === false ? s.down : undefined}>{mine.line.figure}</b>
                <button type="button" className={s.ghost} onClick={() => setSharing(true)} aria-haspopup="dialog">
                  {t('share')}
                </button>
              </>
            ) : (
              <span className={s.dim}>{t('notOn')}</span>
            )}
          </div>
        )}
        <div className={`${l.head} ${both ? '' : l.one}`} aria-hidden="true">
          <span>{t('rank')}</span>
          <span>{t('trader')}</span>
          {METRICS.filter((m) => both || m === metric).map((m) => (
            <span key={m} className={`${l.num} ${m === metric ? l.on : ''}`}>
              {t(m)}
            </span>
          ))}
        </div>
        {shown.length > 0 ? (
          <ol className={l.rows}>
            {shown.map((x) => {
              const o = other.get(x.address);
              const cells = both ? (metric === 'volume' ? [x, o] : [o, x]) : [x];
              return (
                <li key={x.address} className={`${x.address === me ? l.mine : ''} ${both ? '' : l.one}`}>
                  <span className={l.rank}>{x.rank}</span>
                  <span className={l.who}>{shortAddress(x.address)}</span>
                  {cells.map((c, i) => (
                    <span key={i} className={`${l.num} ${!both || METRICS[i] === metric ? l.on : ''}`}>
                      {c && (
                        <>
                          <b className={c.up === true ? s.up : c.up === false ? s.down : undefined}>{c.figure}</b>
                          {c.aside && <small>{c.aside}</small>}
                        </>
                      )}
                    </span>
                  ))}
                </li>
              );
            })}
          </ol>
        ) : (
          <div className={s.empty}>
            <Trophy />
            <p>{q ? t('noMatch') : t('noOne')}</p>
          </div>
        )}
        {found.length > shown.length && (
          <div className={s.foot}>
            <span>
              {shown.length} / {found.length}
            </span>
            <button type="button" className={s.ghost} onClick={() => setN((v) => v + PAGE)}>
              {t('showMore')}
            </button>
          </div>
        )}
        <div className={s.foot}>
          <span>
            {of ? `${of > lines.length ? t('top', { shown: lines.length, of }) : t('ranked', { n: of })} · ` : ''}
            {weekWord(boards, { t: p, f })}
          </span>
          <details className={l.how}>
            <summary>
              <span className={s.i} aria-hidden="true">
                i
              </span>
              {t('how')}
            </summary>
            <ul>
              {(['rule1', 'rule2', 'rule3', 'rule4'] as const).map((k) => (
                <li key={k}>{t(k)}</li>
              ))}
            </ul>
          </details>
        </div>
      </section>

      {sharing && mine && <CardShare words={traderCardWords(boards, period, metric, mine, say)} post={traderPost(boards, period, metric, mine, say)} link={shareLink('points')} fileName={(format) => boardFileName(boards, 'points', format).replace('-points-', `-${metric}-${period}-`)} onClose={() => setSharing(false)} />}
    </>
  );
}
