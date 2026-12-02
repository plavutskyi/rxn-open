'use client';

import { useMemo, useRef, useState } from 'react';
import { useHref, useT } from '@/i18n/client';
import type { ProRow, ProSort, ProSortKey } from '@/engine/screener-pro';
import type { StrategyEvaluation } from '@/engine/strategies';
import type { CoinRegime, FormationHit, WorkspaceCols } from '@/engine/workspace-day';
import { formatPct, formatPrice, formatUsdCompact } from '@/lib/market/hyperliquid';
import v from './screener-v2.module.css';

function Sparkline({ points, up }: { points: readonly number[]; up: boolean }) {
  if (points.length < 2) return <span className={v.dim}>—</span>;
  let min = Infinity;
  let max = -Infinity;
  for (const p of points) {
    if (p < min) min = p;
    if (p > max) max = p;
  }
  const span = max - min || 1;
  const w = 62;
  const h = 22;
  const d = points
    .map((p, i) => {
      const x = (i / (points.length - 1)) * w;
      const y = h - 2 - ((p - min) / span) * (h - 4);
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  const stroke = up ? 'var(--long)' : 'var(--short)';
  return (
    <svg className={v.sparkSvg} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <path d={d} fill="none" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function heatPctClass(n: number | null, strong = 6, soft = 1.5): string {
  if (n === null) return v.dim;
  if (n >= strong) return `${v.heat} ${v.heatUpStrong}`;
  if (n >= soft) return `${v.heat} ${v.heatUpSoft}`;
  if (n <= -strong) return `${v.heat} ${v.heatDownStrong}`;
  if (n <= -soft) return `${v.heat} ${v.heatDownSoft}`;
  return n > 0 ? v.up : n < 0 ? v.down : v.dim;
}

function sortGlyph(sort: ProSort, key: ProSortKey): string {
  if (sort.key !== key) return '';
  if (sort.dir === 'abs_desc') return '|↓|';
  return sort.dir === 'desc' ? '↓' : '↑';
}

function fmtFunding(rate: number | null): string {
  if (rate === null) return '—';
  // Same sign glyphs as every other percent in the row (a true minus, not a hyphen).
  return formatPct(rate * 100, 4);
}

/**
 * Dense, heat-coded Obsidian Screener Table:
 * - 3-state column sort (`↓`, `↑`, and `|↓|` absolute magnitude like VolumeScreener)
 * - Automatic row-order freeze while pointer hovers inside table body so rows never jump under the cursor
 * - Inline 24h sparklines, 24h range mini-bar, RS vs BTC (its correlation on hover), volume burst `×`, NATR, OI, funding,
 *   level % (its touches on hover)
 */
export function ScreenerTable({
  rows,
  sort,
  selectedCoin,
  refActive,
  showLevelsCol,
  cols,
  regimes,
  formations,
  strategyEvals,
  onSort,
  onSelect,
  onToggleFocus,
  onToggleStar,
}: {
  rows: readonly ProRow[];
  sort: ProSort;
  selectedCoin: string | null;
  refActive: boolean;
  showLevelsCol: boolean;
  cols?: WorkspaceCols;
  regimes?: ReadonlyMap<string, CoinRegime>;
  formations?: ReadonlyMap<string, readonly FormationHit[]>;
  strategyEvals?: ReadonlyMap<string, StrategyEvaluation>;
  onSort: (key: ProSortKey) => void;
  onSelect: (coin: string) => void;
  onToggleFocus: (coin: string, price: number | null) => void;
  onToggleStar: (coin: string) => void;
}) {
  const t = useT('movers');
  const d = useT('desk');
  const lv = useT('levels');
  const href = useHref();
  const showCol = (k: keyof WorkspaceCols) => (cols ? cols[k] : k !== 'regime');

  const [hoverFrozen, setHoverFrozen] = useState(false);
  const frozenOrder = useRef<readonly string[]>([]);
  const [limit, setLimit] = useState(60);

  const displayRows = useMemo(() => {
    if (!hoverFrozen || frozenOrder.current.length === 0) {
      frozenOrder.current = rows.map((r) => r.coin);
      return rows;
    }
    const byCoin = new Map(rows.map((r) => [r.coin, r]));
    const kept: ProRow[] = [];
    for (const c of frozenOrder.current) {
      const hit = byCoin.get(c);
      if (hit) {
        kept.push(hit);
        byCoin.delete(c);
      }
    }
    for (const extra of byCoin.values()) kept.push(extra);
    return kept;
  }, [rows, hoverFrozen]);

  const visible = displayRows.slice(0, limit);

  const Head = ({ id, label, left, hideMobile, hideNarrow }: { id: ProSortKey; label: string; left?: boolean; hideMobile?: boolean; hideNarrow?: boolean }) => {
    const active = sort.key === id;
    return (
      <th className={`${left ? v.left : ''} ${hideMobile ? v.hideMobile : ''} ${hideNarrow ? v.hideNarrow : ''}`}>
        <button type="button" className={`${v.sortBtn} ${active ? v.sortActive : ''}`} onClick={() => onSort(id)}>
          <span>{label}</span>
          {active && <span className={v.sortMark}>{sortGlyph(sort, id)}</span>}
        </button>
      </th>
    );
  };

  return (
    <div className={v.tableCard}>

      <div className={v.tableScroll}>
        <table className={v.table}>
          <thead>
            <tr>
              <th className={v.left} style={{ width: 42 }} />
              <Head id="symbol" label={t('v2.cols.market')} left />
              {showCol('spark') && <th className={v.hideMobile}>{t('v2.cols.chart')}</th>}
              <Head id="price" label={t('v2.cols.price')} />
              {refActive ? (
                <Head id="refMove" label={t('v2.cols.refMove')} />
              ) : (
                showCol('m5') && <Head id="change5m" label={t('v2.cols.m5')} hideMobile />
              )}
              {showCol('h1') && <Head id="change1h" label={t('v2.cols.h1')} hideMobile />}
              <Head id="change24h" label={t('v2.cols.h24')} />
              {showCol('rsBtc') && <Head id="rsVsBtc" label={t('v2.cols.rsBtc')} hideMobile />}
              <Head id="volume" label={t('v2.cols.volume')} />
              {showCol('burst') && <Head id="burst" label={t('v2.cols.burst')} hideMobile />}
              {showCol('natr') && <Head id="natr" label={t('v2.cols.natr')} hideMobile />}
              {showCol('oi') && <Head id="openInterest" label={t('v2.cols.oi')} hideMobile hideNarrow />}
              {showCol('funding') && <Head id="funding" label={t('v2.cols.funding')} hideMobile />}
              {showLevelsCol && showCol('level') && <Head id="nearLevel" label={t('v2.cols.level')} hideMobile />}
              {showCol('regime') && <th className={v.hideMobile}>{t('v2.cols.regime')}</th>}
              <Head id="inPlay" label={t('v2.cols.inPlay')} hideMobile />
              <th className={v.hideMobile} style={{ width: 30 }} />
            </tr>
          </thead>
          <tbody
            onMouseEnter={() => {
              frozenOrder.current = rows.map((r) => r.coin);
              setHoverFrozen(true);
            }}
            onMouseLeave={() => setHoverFrozen(false)}
          >
            {visible.map((r) => {
              const selected = r.coin === selectedCoin;
              const isUp24 = (r.change24h ?? 0) >= 0;
              return (
                <tr
                  key={r.coin}
                  className={`${v.row} ${selected ? v.rowSelected : ''}`}
                  data-coin={r.coin}
                  onClick={() => onSelect(r.coin)}
                >
                  <td className={v.left} onClick={(e) => e.stopPropagation()}>
                    <span className={v.pinCell}>
                      <button
                        type="button"
                        className={`${v.iconBtn} ${r.pinned ? v.iconBtnPinned : ''}`}
                        title={r.pinned ? t('v2.plan.unpin') : t('v2.plan.pin')}
                        aria-pressed={r.pinned}
                        onClick={() => onToggleFocus(r.coin, r.price)}
                      >
                        {r.pinned ? '●' : '+'}
                      </button>
                      <button
                        type="button"
                        className={`${v.iconBtn} ${v.hideMobile} ${r.favourite ? v.iconBtnStar : ''}`}
                        title={r.favourite ? t('tile.unstar') : t('tile.star')}
                        aria-pressed={r.favourite}
                        onClick={() => onToggleStar(r.coin)}
                      >
                        {r.favourite ? '★' : '☆'}
                      </button>
                    </span>
                  </td>

                  <td className={v.left}>
                    <div className={v.coinCell}>
                      <span className={v.coinTicker}>{r.symbol}</span>
                      {r.cls && r.cls !== 'crypto' && (
                        <span className={v.clsBadge}>{d(`markets.classOne.${r.cls as 'stocks'}`)}</span>
                      )}
                      {r.fresh && <span className={`${v.clsBadge} ${v.heatViolet}`}>{t('views.new')}</span>}
                    </div>
                  </td>

                  {showCol('spark') && (
                    <td className={v.hideMobile}>
                      <Sparkline points={r.spark} up={isUp24} />
                    </td>
                  )}

                  <td>
                    <div className={v.priceStack}>
                      <span className={v.priceVal}>{r.price !== null ? formatPrice(r.price, r.szDecimals) : '—'}</span>
                      {r.rangePos !== null && (
                        <span className={v.rangeTrack} title={`${Math.round(r.rangePos * 100)}%`}>
                          <i className={v.rangeThumb} style={{ left: `${Math.round(r.rangePos * 100)}%` }} />
                        </span>
                      )}
                    </div>
                  </td>

                  {refActive ? (
                    <td>
                      <span className={heatPctClass(r.refMove, 4, 0.8)}>
                        {r.refMove !== null ? formatPct(r.refMove) : '—'}
                      </span>
                    </td>
                  ) : (
                    showCol('m5') && (
                      <td className={v.hideMobile}>
                        <span className={heatPctClass(r.change5m, 1.5, 0.35)}>
                          {r.change5m !== null ? formatPct(r.change5m) : '—'}
                        </span>
                      </td>
                    )
                  )}

                  {showCol('h1') && (
                    <td className={v.hideMobile}>
                      <span className={heatPctClass(r.change1h, 3, 0.8)}>
                        {r.change1h !== null ? formatPct(r.change1h) : '—'}
                      </span>
                    </td>
                  )}

                  <td>
                    <span className={heatPctClass(r.change24h, 8, 2)}>
                      {r.change24h !== null ? formatPct(r.change24h) : '—'}
                    </span>
                  </td>

                  {showCol('rsBtc') && (
                    <td className={v.hideMobile} title={r.corrBtc !== null ? `${t('v2.cols.corr')} ${r.corrBtc < 0 ? '−' : ''}${Math.abs(r.corrBtc).toFixed(2)}` : undefined}>
                      {r.rsVsBtc !== null ? (
                        <span className={heatPctClass(r.rsVsBtc, 6, 2)}>{formatPct(r.rsVsBtc, 1)}</span>
                      ) : (
                        <span className={v.dim}>—</span>
                      )}
                    </td>
                  )}

                  <td>{formatUsdCompact(r.volume)}</td>

                  {showCol('burst') && (
                    <td className={v.hideMobile}>
                      {r.burst !== null ? (
                        <span className={r.burst >= 2.5 ? `${v.heat} ${v.heatGold}` : r.burst >= 1.6 ? v.up : v.dim}>
                          ×{r.burst.toFixed(1)}
                        </span>
                      ) : (
                        <span className={v.dim}>—</span>
                      )}
                    </td>
                  )}

                  {showCol('natr') && (
                    <td className={v.hideMobile}>
                      {r.natr !== null ? (
                        <span className={r.natr >= 0.8 ? `${v.heat} ${v.heatViolet}` : undefined}>{r.natr.toFixed(2)}%</span>
                      ) : (
                        <span className={v.dim}>—</span>
                      )}
                    </td>
                  )}

                  {showCol('oi') && (
                    <td className={`${v.hideMobile} ${v.hideNarrow}`}>
                      <span>{formatUsdCompact(r.openInterest)}</span>
                      {r.oiChange !== null && (
                        <span className={`${v.subVal} ${r.oiChange > 0 ? v.up : r.oiChange < 0 ? v.down : ''}`}>
                          {formatPct(r.oiChange)}
                        </span>
                      )}
                    </td>
                  )}

                  {showCol('funding') && (
                    <td className={v.hideMobile}>
                      <span
                        className={
                          r.squeeze === 'short'
                            ? `${v.heat} ${v.heatUpStrong}`
                            : r.squeeze === 'long'
                              ? `${v.heat} ${v.heatDownStrong}`
                              : v.dim
                        }
                      >
                        {fmtFunding(r.funding)}
                      </span>
                    </td>
                  )}

                  {showLevelsCol && showCol('level') && (
                    <td className={v.hideMobile}>
                      {r.nearLevel ? (
                        <span
                          className={r.nearLevel.pct <= 1.5 ? `${v.heat} ${v.heatGold}` : v.dim}
                          title={t(r.nearLevel.side === 'at' ? 'tile.atLevelTitle' : r.nearLevel.side === 'below' ? 'tile.levelBelowTitle' : 'tile.levelAboveTitle', {
                            pct: `${r.nearLevel.pct.toFixed(2)}%`,
                            touches: lv('touches', { n: r.nearLevel.touches }),
                          })}
                        >
                          {r.nearLevel.side === 'at'
                            ? t('tile.atLevel')
                            : `${r.nearLevel.side === 'below' ? '−' : '+'}${r.nearLevel.pct.toFixed(2)}%`}
                        </span>
                      ) : (
                        <span className={v.dim}>—</span>
                      )}
                    </td>
                  )}

                  {showCol('regime') && (
                    <td className={v.hideMobile}>
                      {(() => {
                        const reg = regimes?.get(r.coin);
                        const fm = formations?.get(r.coin)?.[0] ?? null;
                        if (fm) {
                          return (
                            <>
                              <span
                                className={`${v.regimePill} ${
                                  fm.side === 'up' ? v.heatUpSoft : fm.side === 'down' ? v.heatDownSoft : fm.kind === 'grid_channel' ? v.heatViolet : v.heatGold
                                }`}
                              >
                                {t(`v2.formation.${fm.kind}`)}
                              </span>
                              {reg && <span className={v.subVal}>{t(`v2.regime.${reg.kind}`)}</span>}
                            </>
                          );
                        }
                        if (!reg) return <span className={v.dim}>—</span>;
                        return (
                          <span
                            className={`${v.regimePill} ${
                              reg.kind === 'trend_up' ? v.heatUpSoft : reg.kind === 'trend_down' ? v.heatDownSoft : reg.kind === 'range_grid' ? v.heatViolet : v.dimPill
                            }`}
                          >
                            {t(`v2.regime.${reg.kind}`)}
                          </span>
                        );
                      })()}
                    </td>
                  )}

                  <td className={v.hideMobile}>
                    <div className={v.scoreStack}>
                      {(() => {
                        const ev = strategyEvals?.get(r.coin);
                        if (!ev || ev.total === 0) return null;
                        const blocked = ev.blockedBy.length > 0;
                        const cls = blocked ? v.stratBadgeBlock : ev.fullMatch ? v.stratBadgeFull : ev.nearMatch ? v.stratBadgeNear : v.stratBadgeLow;
                        return (
                          <span
                            className={`${v.stratBadge} ${cls}`}
                            title={t('v2.strategy.matchTitle', { passed: String(ev.passed), total: String(ev.total) })}
                            data-testid="strategy-match-badge"
                          >
                            {blocked ? `✕ ${ev.passed}/${ev.total}` : `${ev.passed}/${ev.total}`}
                          </span>
                        );
                      })()}
                      <span className={`${v.scorePill} ${r.inPlay >= 65 ? v.scoreHot : r.inPlay >= 40 ? v.scoreMid : v.scoreLow}`}>
                        {r.inPlay}
                      </span>
                    </div>
                  </td>

                  <td className={v.hideMobile} onClick={(e) => e.stopPropagation()}>
                    <a className={v.tradeGo} href={href(`/trade?market=${r.coin}`)} aria-label={t('tile.openAria', { name: r.symbol })}>
                      ↗
                    </a>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {rows.length > limit && (
        <div style={{ padding: 12, textAlign: 'center' }}>
          <button type="button" className={v.setupBtn} onClick={() => setLimit((n) => n + 60)}>
            {t('more')} ({rows.length - limit})
          </button>
        </div>
      )}
    </div>
  );
}
