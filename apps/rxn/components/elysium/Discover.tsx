'use client';

import { useMemo, useState } from 'react';
import { useFormat, useHref } from '@/i18n/client';
import { INTO_ELYSIUM, OUT_OF_ELYSIUM } from './Balance';
import { Flags, Hex, Loading, Partial, Refused, SourceLine, TokenDot, useAge } from './parts';
import type { Move, Radar, RadarToken } from './types';
import type { ReadState } from './useRead';
import { useWords } from './words';
import s from './hub.module.css';

type Order = 'newest' | 'volume' | 'fewest';

const ORDERS: readonly Order[] = ['newest', 'volume', 'fewest'];

function ordered(tokens: readonly RadarToken[], order: Order): RadarToken[] {
  const list = [...tokens];
  if (order === 'volume') return list.sort((a, b) => (b.volume24hUsd ?? -1) - (a.volume24hUsd ?? -1));
  /* Rows with a check not read come after every row read in full: «fewest red flags» never puts an unread row first. */
  if (order === 'fewest') return list.sort((a, b) => Number(a.unchecked.length > 0) - Number(b.unchecked.length > 0) || a.risk - b.risk || (b.liquidityUsd ?? -1) - (a.liquidityUsd ?? -1));
  return list;
}

/**
 * Discover: Elysium's new tokens as the radar reads them — age, liquidity, 24h volume, holders and the flags as
 * facts — with the chain's totals above, and one way on from each: «Check» opens the checked swap with that token.
 */
export function Discover({ radar, move, onCheck, onSwap }: { radar: ReadState<Radar>; move: Move; onCheck: (token: RadarToken) => void; onSwap: () => void }) {
  const t = useWords();
  const f = useFormat();
  const href = useHref();
  const age = useAge();
  const [order, setOrder] = useState<Order>('newest');
  const data = radar.data;
  const rows = useMemo(() => (data ? ordered(data.tokens, order) : []), [data, order]);
  const money = (n: number | null) => (n === null ? '—' : n < 1_000 ? f.usd(n, { maximumFractionDigits: 0 }) : f.usd(n, { notation: 'compact', maximumFractionDigits: 1 }));
  const network = data?.network ?? null;
  const tvlDay = network?.tvlChange24hPct ?? null;

  return (
    <>
      <Refused refusal={radar.refusal} failed={radar.failed && !data} onRetry={radar.reload} />
      {data && <Partial missing={data.missing} stale={data.stale} />}
      <div className={s.kpis}>
        <div className={`${s.card} ${s.kpi}`}>
          <small>{t('kpi.tvl')}</small>
          <b>{data ? money(network?.tvlUsd ?? null) : '—'}</b>
          {tvlDay !== null && <span className={tvlDay >= 0 ? s.up : s.down}>{t('kpi.day', { pct: f.percent(tvlDay / 100, { signDisplay: 'exceptZero', maximumFractionDigits: 1 }) })}</span>}
        </div>
        <div className={`${s.card} ${s.kpi}`}>
          <small>{t('kpi.bridge')}</small>
          <b>{data ? money(network?.bridgeUsd ?? null) : '—'}</b>
          {network?.bridgeHype != null && <span>{`${f.number(network.bridgeHype, { maximumFractionDigits: 0 })} HYPE`}</span>}
        </div>
        <div className={`${s.card} ${s.kpi}`}>
          <small>{t('kpi.block')}</small>
          <b>{data?.block ? `#${f.number(data.block.height)}` : '—'}</b>
          {data?.block?.ageSec != null && <span>{t('kpi.ago', { sec: f.number(data.block.ageSec, { maximumFractionDigits: 1 }) })}</span>}
        </div>
      </div>

      <div className={s.split}>
        <section aria-labelledby="ely-new">
          <div className={s.listHead}>
            <h2 id="ely-new">{t('discover.title')}</h2>
            <div className={s.chips} role="group" aria-label={t('discover.sort')}>
              {ORDERS.map((o) => (
                <button key={o} type="button" className={s.chip} aria-pressed={order === o} onClick={() => setOrder(o)}>
                  {t(`discover.${o}`)}
                </button>
              ))}
            </div>
          </div>
          {!data && radar.loading && <Loading />}
          {data && rows.length === 0 && <p className={s.dim}>{t('discover.none')}</p>}
          {rows.length > 0 && (
            <>
              <table className={`${s.table} ${s.wide}`}>
                <thead>
                  <tr>
                    <th>{t('discover.token')}</th>
                    <th>{t('discover.age')}</th>
                    <th className={s.r}>{t('discover.liquidity')}</th>
                    <th className={s.r}>{t('discover.volume24h')}</th>
                    <th className={s.r}>{t('discover.holders')}</th>
                    <th>{t('discover.flags')}</th>
                    <th aria-label={t('discover.check')} />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={`${row.address}:${row.pool}`}>
                      <td>
                        <span className={s.token}>
                          <TokenDot address={row.address} />
                          <span style={{ minWidth: 0 }}>
                            <b title={row.name ?? undefined}>{row.symbol ?? '?'}</b>
                            <small title={row.address}>{row.dex && row.quote ? t('discover.pool', { dex: row.dex, quote: row.quote }) : row.address}</small>
                          </span>
                        </span>
                      </td>
                      <td className={`${s.num} ${s.dim}`}>{age(row.ageMinutes)}</td>
                      <td className={`${s.num} ${s.r}`}>{money(row.liquidityUsd)}</td>
                      <td className={`${s.num} ${s.r}`}>{money(row.volume24hUsd)}</td>
                      <td className={`${s.num} ${s.r}`}>{row.holders?.count != null ? f.number(row.holders.count) : '—'}</td>
                      <td>
                        <Flags flags={row.flags} symbol={row.symbol} unchecked={row.unchecked} />
                      </td>
                      <td className={s.r}>
                        <button type="button" className={`${s.ghost} ${s.small}`} onClick={() => onCheck(row)} aria-label={t('discover.checkFull', { symbol: row.symbol ?? row.address })}>
                          {t('discover.check')}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className={s.cards}>
                {rows.map((row) => (
                  <div key={`${row.address}:${row.pool}`} className={s.item}>
                    <div className={s.itemTop}>
                      <span className={s.token}>
                        <TokenDot address={row.address} />
                        <span style={{ minWidth: 0 }}>
                          <b>{row.symbol ?? '?'}</b>
                          <small>{`${age(row.ageMinutes)}${row.dex ? ` · ${row.dex}` : ''}`}</small>
                        </span>
                      </span>
                      <button type="button" className={`${s.ghost} ${s.small}`} onClick={() => onCheck(row)} aria-label={t('discover.checkFull', { symbol: row.symbol ?? row.address })}>
                        {t('discover.check')}
                      </button>
                    </div>
                    <div className={s.figures}>
                      <div>
                        <small>{t('discover.liquidity')}</small>
                        <b>{money(row.liquidityUsd)}</b>
                      </div>
                      <div>
                        <small>{t('discover.volume24h')}</small>
                        <b>{money(row.volume24hUsd)}</b>
                      </div>
                      <div>
                        <small>{t('discover.holders')}</small>
                        <b>{row.holders?.count != null ? f.number(row.holders.count) : '—'}</b>
                      </div>
                    </div>
                    <Flags flags={row.flags} symbol={row.symbol} unchecked={row.unchecked} />
                  </div>
                ))}
              </div>
            </>
          )}
          {data && data.unread > 0 && <p className={s.note}>{t('discover.unread', { n: data.unread })}</p>}
          {data && (
            <>
              <p className={s.note}>{t('discover.foot')}</p>
              <SourceLine sources={['GeckoTerminal', 'DefiLlama', 'Elysium RPC']} asOf={data.asOf} block={data.block} />
            </>
          )}
        </section>

        <aside className={s.side}>
          <div className={s.card}>
            <h3>{t('swap.title')}</h3>
            <p>{t('swap.line')}</p>
            <button type="button" className={s.go} style={{ width: '100%' }} onClick={onSwap}>
              {t('tabs.swap')}
            </button>
          </div>
          <div className={s.card}>
            <h3>{t('move.title')}</h3>
            <div className={s.row2}>
              {move.on ? (
                <>
                  <a className={`${s.ghost} ${s.small}`} href={href(INTO_ELYSIUM)}>
                    {t('move.into')}
                  </a>
                  <a className={`${s.ghost} ${s.small}`} href={href(OUT_OF_ELYSIUM)}>
                    {t('move.back')}
                  </a>
                </>
              ) : (
                <p style={{ gridColumn: '1 / -1', margin: 0 }}>{t('balance.moveSoon')}</p>
              )}
            </div>
          </div>
        </aside>
      </div>

      <div className={`${s.card} ${s.strip}`}>
        <span className={s.logo} style={{ width: 36, height: 36, borderRadius: 10 }}>
          <Hex size={18} />
        </span>
        <div>
          <b>{t('soon.agents.title')}</b>
          <small>{t('soon.agents.line')}</small>
        </div>
        <span className={s.soon}>{t('soon.badge')}</span>
      </div>
    </>
  );
}
