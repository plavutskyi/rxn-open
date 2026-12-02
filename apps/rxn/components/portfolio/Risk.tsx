'use client';

import { useEffect, useMemo, useState } from 'react';
import { stressAt } from '../../engine/risk.ts';
import { useLocale, useT } from '@/i18n/client';
import { accountComplete, FIRST_MOVE, fateOf, fundingSum, fundingWord, MOVES, moveWord, poolWord, readRiskMarkets, riskDexes, riskHead, riskOfAccount, RISK_MARKETS_MS, scopeWord, shareWord, stressView, classWord, tokenNames, unreadMarkets, venueWord, type RiskMarkets } from '@/lib/portfolio/risk';
import type { Account } from '@/lib/portfolio/read';
import { coinWord, usdWord } from '@/lib/portfolio/view';
import s from '../account/page.module.css';
import p from './portfolio.module.css';
import r from './risk.module.css';

const HOW = ['how1', 'how2', 'how3', 'how4', 'how5', 'how6'] as const;
const tone = (n: number | null) => (n === null || Math.abs(n) < 0.005 ? undefined : n > 0 ? s.up : s.down);

/**
 * The account's risk, under its value and chart: one number — how far prices may move before the first
 * liquidation — and a chip of its state; the stress test of every price or of one class, −20 … +20 %; exposure by class
 * and each position with its distance to liquidation and its funding a day; how it is counted, and the shared balances,
 * behind one tap. On a phone each row keeps its three figures that matter (`r.wide` stays on the desk): a class's net,
 * funding and its own move; a position's distance, funding and its fate — each figure in `r.v`, so the three stand on one
 * line whatever their labels wrap to. The account is the page's own read (each minute); the markets' terms are read
 * here, once and every five minutes while the page is in view — a read that fails counts as no terms, never a skeleton
 * that waits for ever. What was not read is said in one line, never by a code. Only what is: no button that trades, no
 * advice.
 */
export function Risk({ account }: { account: Account }) {
  const t = useT('risk');
  const locale = useLocale();
  const lang = useMemo(() => ({ t, locale }), [t, locale]);
  const [markets, setMarkets] = useState<RiskMarkets | null>(null);
  const [failed, setFailed] = useState(false);
  const [scope, setScope] = useState<string>('all');
  const [move, setMove] = useState<number>(FIRST_MOVE);
  const dexes = riskDexes(account.margin.accounts).join(',');

  useEffect(() => {
    let live = true;
    const read = () =>
      void readRiskMarkets(dexes.split(','))
        .catch(() => unreadMarkets(dexes.split(',')))
        .then((m) => {
          if (!live) return;
          setMarkets(m);
          setFailed(m.unread.length > 0);
        });
    read();
    const tick = setInterval(() => document.visibilityState === 'visible' && read(), RISK_MARKETS_MS);
    return () => {
      live = false;
      clearInterval(tick);
    };
  }, [dexes]);

  const risk = useMemo(() => riskOfAccount(account, markets), [account, markets]);
  const head = riskHead(risk, lang);
  const scopes = ['all', ...risk.classes.filter((c) => c.positions > 0 || c.gross > 0).map((c) => c.cls)];
  const shown = scopes.includes(scope) ? scope : 'all';
  const stress = stressAt(risk, shown, move);
  const view = stress ? stressView(stress, lang) : null;
  const at = moveWord(move, 0);
  const tokens = useMemo(() => tokenNames(account.margin.spot), [account.margin.spot]);
  /* What was not read, each in one line: positions (a venue, or the list of venues), the markets' terms, the HIP-3 notes. */
  const notes = [!accountComplete(account) && t('unread'), failed && t('marketsUnread'), markets !== null && !markets.notesRead && t('notesUnread')].filter((n): n is string => Boolean(n));

  /* Until the markets' terms are read, nothing is said: a figure without them would be a guess. */
  if (markets === null)
    return (
      <section id="risk" className={`${s.card} ${r.card}`} data-testid="risk" aria-busy="true">
        <div className={r.head}>
          <h2 className={p.halfTitle}>{t('title')}</h2>
        </div>
        <div className={`${s.wait} ${r.wait}`} />
      </section>
    );

  return (
    <section id="risk" className={`${s.card} ${r.card}`} data-testid="risk" data-state={risk.state}>
      <div className={r.head}>
        <h2 className={p.halfTitle}>{t('title')}</h2>
        <span className={r.chip} data-state={risk.state} data-testid="risk-chip">
          {head.chip}
        </span>
      </div>

      <div className={r.top}>
        <div>
          <p className={s.label}>{head.label}</p>
          <p className={`${s.figure} ${r.figure}`} data-testid="risk-room">
            {head.figure}
          </p>
          <p className={r.line}>{head.line}</p>
        </div>
        {risk.total.positions > 0 && (
          <dl className={r.stats}>
            <div>
              <dt>{t('exposure')}</dt>
              <dd>{usdWord(risk.total.gross, { compact: true })}</dd>
            </div>
            <div>
              <dt>{t('net')}</dt>
              <dd>{usdWord(risk.total.net, { sign: true, compact: true })}</dd>
            </div>
            <div>
              <dt>{t('fundingDay')}</dt>
              <dd className={tone(fundingSum(risk.total) === null ? null : -fundingSum(risk.total)!)}>{fundingWord(fundingSum(risk.total))}</dd>
            </div>
          </dl>
        )}
      </div>

      {risk.total.positions > 0 && view && (
        <div className={r.stress} data-testid="risk-stress">
          <h3 className={r.h3}>{t('stress')}</h3>
          <div className={r.picks}>
            <div className={`${s.seg} ${r.seg} ${r.scopes}`} role="group" aria-label={t('scopePick')}>
              {scopes.map((k) => (
                <button key={k} type="button" aria-pressed={shown === k} onClick={() => setScope(k)}>
                  {scopeWord(k, t)}
                </button>
              ))}
            </div>
            <div className={`${s.seg} ${r.seg} ${r.moves}`} role="group" aria-label={t('movePick')}>
              {MOVES.map((m) => (
                <button key={m} type="button" aria-pressed={move === m} onClick={() => setMove(m)}>
                  {moveWord(m, 0)}
                </button>
              ))}
            </div>
          </div>
          <dl className={r.result} data-testid="risk-result">
            <div>
              <dt>{t('change')}</dt>
              <dd className={view.tone === 'up' ? s.up : view.tone === 'down' ? s.down : undefined}>
                {view.change} {view.share && <span className={s.small}>{view.share}</span>}
              </dd>
            </div>
            <div>
              <dt>{t('after')}</dt>
              <dd>{view.after}</dd>
            </div>
            <div>
              <dt>{t('liquidated')}</dt>
              <dd className={stress && stress.liquidated.length > 0 ? s.down : undefined}>{view.liquidated}</dd>
            </div>
          </dl>
          <p className={r.note}>{view.line}</p>
        </div>
      )}

      {risk.classes.length > 0 && (
        <div className={r.block}>
          <h3 className={r.h3}>{t('classes')}</h3>
          <div className={s.scroll}>
            <table className={`${s.table} ${p.cards} ${r.table}`} data-testid="risk-classes">
              <thead>
                <tr>
                  <th>{t('col.cls')}</th>
                  <th className={r.wide}>{t('col.long')}</th>
                  <th className={r.wide}>{t('col.short')}</th>
                  <th>{t('col.net')}</th>
                  <th className={r.wide}>{t('col.share')}</th>
                  <th>{t('col.funding')}</th>
                  <th>{t('col.alone', { move: at })}</th>
                </tr>
              </thead>
              <tbody>
                {risk.classes.map((c) => {
                  const own = stressAt(risk, c.cls, move);
                  return (
                    <tr key={c.cls}>
                      <td>{classWord(c.cls, t)}</td>
                      <td data-label={t('col.long')} className={r.wide}>
                        <span className={r.v}>{usdWord(c.long)}</span>
                      </td>
                      <td data-label={t('col.short')} className={r.wide}>
                        <span className={r.v}>{usdWord(c.short)}</span>
                      </td>
                      <td data-label={t('col.net')}>
                        <span className={r.v}>{usdWord(c.net, { sign: true })}</span>
                      </td>
                      <td data-label={t('col.share')} className={r.wide}>
                        <span className={r.v}>{shareWord(c.share, 0)}</span>
                      </td>
                      <td data-label={t('col.funding')} className={c.positions && fundingSum(c) !== null ? tone(-fundingSum(c)!) : undefined}>
                        <span className={r.v}>{c.positions ? fundingWord(fundingSum(c)) : '—'}</span>
                      </td>
                      <td data-label={t('col.alone', { move: at })} className={own && own.liquidated.length ? s.down : tone(own?.changeUsd ?? null)}>
                        <span className={r.v}>
                          {own ? usdWord(own.changeUsd, { sign: true }) : '—'}
                          {own && own.liquidated.length > 0 && <span className={r.flag}>{t('fate.liquidated')}</span>}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {risk.total.spotUsd > 0 && <p className={r.note}>{t('spot', { usd: usdWord(risk.total.spotUsd) })}</p>}
        </div>
      )}

      {risk.positions.length > 0 && (
        <div className={r.block}>
          <h3 className={r.h3}>{t('positions')}</h3>
          <div className={s.scroll}>
            <table className={`${s.table} ${p.cards} ${r.table}`} data-testid="risk-positions">
              <thead>
                <tr>
                  <th>{t('col.market')}</th>
                  <th className={r.wide}>{t('col.value')}</th>
                  <th>{t('col.distance')}</th>
                  <th>{t('col.funding')}</th>
                  <th>{view?.title}</th>
                </tr>
              </thead>
              <tbody>
                {risk.positions.map((row) => {
                  const fate = stress ? fateOf(stress, row.coin, row.cls) : 'apart';
                  return (
                    <tr key={row.coin} data-fate={fate}>
                      <td>
                        <span className={s.mkt}>
                          <span className={`${s.side} ${row.side === 'short' ? s.short : ''}`} aria-hidden="true" />
                          {coinWord(row.coin)}
                        </span>
                        <span className={s.tag}>
                          {t(`side.${row.side}`)}
                          {row.dex ? ` · ${venueWord(row.dex)}` : ''}
                        </span>
                      </td>
                      <td data-label={t('col.value')} className={r.wide}>
                        <span className={r.v}>{usdWord(row.notional)}</span>
                      </td>
                      <td data-label={t('col.distance')} className={row.near ? s.down : undefined}>
                        <span className={r.v}>{row.distance === null ? (risk.state === 'ratio' ? '—' : t('noLiquidation')) : shareWord(row.distance)}</span>
                      </td>
                      <td data-label={t('col.funding')} className={tone(row.fundingDailyUsd === null ? null : -row.fundingDailyUsd)}>
                        <span className={r.v}>{fundingWord(row.fundingDailyUsd)}</span>
                      </td>
                      <td data-label={view?.title} className={fate === 'liquidated' ? s.down : undefined}>
                        <span className={r.v}>{t(`fate.${fate}`)}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {notes.map((note) => (
        <p key={note} className={r.note} data-testid="risk-unread">
          {note}
        </p>
      ))}

      <details className={`${s.details} ${r.more}`}>
        <summary>
          <span className={s.i} aria-hidden="true">
            i
          </span>
          {t('details')}
        </summary>
        <ul>
          {HOW.map((k) => (
            <li key={k}>{t(k)}</li>
          ))}
        </ul>
        {stress && stress.pools.length > 0 && (
          <div className={s.scroll}>
            <table className={`${s.table} ${r.table} ${r.pools}`} data-testid="risk-pools">
              <thead>
                <tr>
                  <th>{t('pools')}</th>
                  <th>{t('headroom')}</th>
                  <th>{t('headroomAfter', { move: `${scopeWord(shown, t)} ${at}` })}</th>
                </tr>
              </thead>
              <tbody>
                {stress.pools.map((pool) => (
                  <tr key={pool.pool}>
                    <td>{poolWord(pool.pool, t, tokens)}</td>
                    <td data-label={t('headroom')}>
                      <span className={r.v}>{pool.headroom === null ? t('unknown') : usdWord(pool.headroom)}</span>
                    </td>
                    <td data-label={t('headroomAfter', { move: at })} className={pool.holds === false ? s.down : undefined}>
                      <span className={r.v}>{pool.after === null ? t('unknown') : usdWord(pool.after)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </details>
    </section>
  );
}
