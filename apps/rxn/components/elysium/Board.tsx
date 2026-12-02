'use client';

import { useState } from 'react';
import { useFormat } from '@/i18n/client';
import { Loading, Partial, Refused, SourceLine } from './parts';
import type { Board as BoardData } from './types';
import type { ReadState } from './useRead';
import { short, useWords } from './words';
import s from './hub.module.css';

type Order = 'volume' | 'realized';

/**
 * Elysium's traders, ranked by the swaps of its busiest pools: volume, trades, and what the round trips in the
 * window left — a loss shown as plainly as a gain, «—» where a trader has none. The window and how much was read are
 * said under the table.
 */
export function Board({ board }: { board: ReadState<BoardData> }) {
  const t = useWords();
  const f = useFormat();
  const [order, setOrder] = useState<Order>('volume');
  const [copied, setCopied] = useState<string | null>(null);
  const data = board.data;
  const rows = data ? (order === 'volume' ? data.byVolume : data.byRealized) : [];
  const money = (n: number) => f.usd(n, { notation: 'compact', maximumFractionDigits: 1 });
  const realized = (n: number | null) => (n === null ? <span className={s.faint}>—</span> : <span className={n > 0 ? s.up : n < 0 ? s.down : s.dim}>{f.usd(n, { signDisplay: 'exceptZero', notation: Math.abs(n) >= 10_000 ? 'compact' : 'standard', maximumFractionDigits: Math.abs(n) >= 10_000 ? 1 : 2 })}</span>);
  const copy = (address: string) => {
    void navigator.clipboard?.writeText(address).then(() => {
      setCopied(address);
      setTimeout(() => setCopied(null), 1_500);
    });
  };
  const time = (iso: string) => f.date(iso, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });

  return (
    <section aria-labelledby="ely-board">
      <Refused refusal={board.refusal} failed={board.failed && !data} onRetry={board.reload} />
      {data && <Partial missing={data.missing} stale={data.stale} />}
      <div className={s.listHead}>
        <div>
          <h2 id="ely-board">{t('board.title')}</h2>
          <p className={s.dim} style={{ margin: '4px 0 0', fontSize: 13 }}>
            {t('board.line')}
          </p>
        </div>
        <div className={s.chips} role="group" aria-label={t('board.order')}>
          {(['volume', 'realized'] as const).map((o) => (
            <button key={o} type="button" className={s.chip} aria-pressed={order === o} onClick={() => setOrder(o)}>
              {t(`board.${o}`)}
            </button>
          ))}
        </div>
      </div>
      {!data && board.loading && <Loading />}
      {data && rows.length === 0 && <p className={s.dim}>{order === 'realized' && data.trades > 0 ? t('board.noRealized') : t('board.none')}</p>}
      {rows.length > 0 && (
        <>
          <table className={`${s.table} ${s.wide}`}>
            <thead>
              <tr>
                <th>{t('board.rank')}</th>
                <th>{t('board.trader')}</th>
                <th className={s.r}>{t('board.volume')}</th>
                <th className={s.r}>{t('board.trades')}</th>
                <th className={s.r}>{t('board.realized')}</th>
                <th className={s.r}>{t('board.tokens')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr key={row.trader}>
                  <td className={`${s.num} ${s.faint}`}>{i + 1}</td>
                  <td>
                    <button type="button" className={s.link} style={{ fontWeight: 500, fontFamily: 'var(--font-mono, ui-monospace), monospace' }} onClick={() => copy(row.trader)} title={t('board.copy')} aria-label={`${t('board.copy')}: ${row.trader}`}>
                      {copied === row.trader ? t('board.copied') : short(row.trader)}
                    </button>
                  </td>
                  <td className={`${s.num} ${s.r}`}>{money(row.volumeUsd)}</td>
                  <td className={`${s.num} ${s.r}`} title={t('board.buysSells', { buys: row.buys, sells: row.sells })}>
                    {f.number(row.trades)}
                  </td>
                  <td className={`${s.num} ${s.r}`}>{realized(row.realizedUsd)}</td>
                  <td className={`${s.num} ${s.r} ${s.dim}`}>{row.tokens}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className={s.cards}>
            {rows.map((row, i) => (
              <div key={row.trader} className={s.item}>
                <div className={s.itemTop}>
                  <span className={s.num}>
                    <span className={s.faint}>{`${i + 1}. `}</span>
                    <button type="button" className={s.link} onClick={() => copy(row.trader)} aria-label={`${t('board.copy')}: ${row.trader}`}>
                      {copied === row.trader ? t('board.copied') : short(row.trader)}
                    </button>
                  </span>
                  <b className={s.num}>{realized(row.realizedUsd)}</b>
                </div>
                <div className={s.figures}>
                  <div>
                    <small>{t('board.volume')}</small>
                    <b>{money(row.volumeUsd)}</b>
                  </div>
                  <div>
                    <small>{t('board.trades')}</small>
                    <b>{f.number(row.trades)}</b>
                  </div>
                  <div>
                    <small>{t('board.tokens')}</small>
                    <b>{row.tokens}</b>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
      {data && data.trades > 0 && data.from && data.to && (
        <p className={s.note}>{t('board.window', { trades: f.number(data.trades), traders: f.number(data.traders), pools: data.pools.filter((p) => p.read > 0).length, from: time(data.from), to: time(data.to) })}</p>
      )}
      {data && data.cut && <p className={s.note}>{t('board.cut', { cap: 300 })}</p>}
      {data && <p className={s.note}>{t('board.realizedLine')}</p>}
      {data && <p className={s.note}>{t('board.who')}</p>}
      {data && <SourceLine sources={['GeckoTerminal', 'Elysium RPC']} asOf={data.asOf} block={data.block} />}
    </section>
  );
}
