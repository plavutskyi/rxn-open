'use client';

import { useEffect, useMemo } from 'react';
import { useFormat, useT } from '@/i18n/client';
import type { LadderPlace } from '@/engine/bots/ladder';
import { hlSummary } from '@/engine/predict-ladder-hl';
import { cents, centsExact } from '@/lib/predictions/chance';
import { clockWords } from '@/lib/predictions/fast';
import { readHistory } from '@/lib/predictions/feed';
import type { PredictionEvent } from '@/lib/predictions/hip4';
import { mergedTop, usePredictions } from '@/lib/predictions/store';
import { formatUsdCompact } from '@/lib/market/hyperliquid';
import { useWords } from './parts';
import s from './ladder.module.css';

/**
 * Live interactive Ladder Bot studio canvas:
 * - Draws the selected Hyperliquid market's actual recent probability trajectory (or live book band if newly listed)
 * - Overlays the EXACT planned Yes (green dashed) and No (red dashed) resting buy rungs from the engine preview
 * - Marks the amber 1-minute auto-cancel safety zone before settlement
 * - Shows a clear 3-scenario settlement payoff card computed strictly from engine math (`hlSummary`)
 */
export function LadderChart({
  event,
  place,
  rate,
  now,
}: {
  event: PredictionEvent | null;
  place: readonly LadderPlace[];
  rate: number;
  now: number;
}) {
  const t = useT('predictPro');
  const tl = useT('ladderBot');
  const f = useFormat();
  const words = useWords();
  const tops = usePredictions((st) => st.tops);
  const history = usePredictions((st) => st.history);

  const market = event?.markets[0] ?? null;
  const yesCoin = market?.yes.coin ?? null;

  useEffect(() => {
    if (yesCoin) void readHistory(yesCoin);
  }, [yesCoin]);

  const top = market ? mergedTop(tops, market) : { bid: null, ask: null };
  const liveMid = top.bid !== null && top.ask !== null ? (top.bid + top.ask) / 2 : (market?.mid ?? null);
  const spread = top.bid !== null && top.ask !== null && top.ask >= top.bid ? top.ask - top.bid : null;

  const yesRungs = useMemo(
    () => place.filter((r) => r.side === 'yes').sort((a, b) => b.price - a.price),
    [place],
  );
  /* On the Yes 0–100¢ probability axis, buying No at price q corresponds to Yes price (1 − q). */
  const noRungs = useMemo(
    () => place.filter((r) => r.side === 'no').map((r) => ({ ...r, yesAxisPrice: Math.max(0.01, Math.min(0.99, 1 - r.price)) })).sort((a, b) => a.yesAxisPrice - b.yesAxisPrice),
    [place],
  );

  const chart = useMemo(() => {
    const raw = yesCoin ? (history[yesCoin] ?? []) : [];
    const pts = raw.slice(-72);
    const prices = [
      ...pts.map((pt) => pt.p),
      ...yesRungs.map((r) => r.price),
      ...noRungs.map((r) => r.yesAxisPrice),
      ...(liveMid !== null ? [liveMid] : []),
    ].filter((v) => Number.isFinite(v) && v >= 0 && v <= 1);

    const rawLo = prices.length ? Math.min(...prices) : 0.2;
    const rawHi = prices.length ? Math.max(...prices) : 0.8;
    const span = Math.max(0.14, rawHi - rawLo);
    const lo = Math.max(0.01, rawLo - span * 0.16);
    const hi = Math.min(0.99, rawHi + span * 0.16);
    const W = 560;
    const H = 224;
    const plotL = 44;
    const plotR = W - 82;
    const plotT = 16;
    const plotB = H - 22;
    const yOf = (p: number) => plotB - ((Math.min(hi, Math.max(lo, p)) - lo) / Math.max(0.02, hi - lo)) * (plotB - plotT);

    const linePts: { x: number; y: number }[] = [];
    if (pts.length >= 2) {
      const t0 = pts[0]!.t;
      const t1 = Math.max(t0 + 1, pts.at(-1)!.t);
      for (const pt of pts) {
        const x = plotL + ((pt.t - t0) / (t1 - t0)) * (plotR - plotL);
        linePts.push({ x, y: yOf(pt.p) });
      }
      if (liveMid !== null) linePts.push({ x: plotR, y: yOf(liveMid) });
    } else if (liveMid !== null) {
      const prev = market?.prevDay ?? liveMid;
      linePts.push({ x: plotL, y: yOf(prev) }, { x: plotR, y: yOf(liveMid) });
    }

    const pathD = linePts.map((pt, i) => `${i === 0 ? 'M' : 'L'}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' ');
    const areaD = linePts.length >= 2 ? `${pathD} L${linePts.at(-1)!.x.toFixed(1)},${plotB} L${linePts[0]!.x.toFixed(1)},${plotB} Z` : '';

    /* Two-pass de-overlap (top-down + bottom-up) so closely spaced top or bottom rungs never collide. */
    const rawLabels: { key: string; rawY: number; text: string; color: string }[] = [
      ...yesRungs.slice(0, 3).map((r, i) => ({
        key: `yl-${r.price}-${i}`,
        rawY: yOf(r.price),
        text: `${centsExact(r.price)} ×${r.shares}`,
        color: 'var(--long)',
      })),
      ...noRungs.slice(0, 3).map((r, i) => ({
        key: `nl-${r.price}-${i}`,
        rawY: yOf(r.yesAxisPrice),
        text: `No ${centsExact(r.price)} ×${r.shares}`,
        color: 'var(--short)',
      })),
    ].sort((a, b) => a.rawY - b.rawY);
    const minGap = 13;
    const ys = rawLabels.map((item) => Math.max(plotT + 9, Math.min(plotB - 4, item.rawY + 3)));
    for (let i = 1; i < ys.length; i += 1) {
      ys[i] = Math.max(ys[i]!, ys[i - 1]! + minGap);
    }
    if (ys.length > 0 && ys[ys.length - 1]! > plotB - 4) {
      ys[ys.length - 1] = plotB - 4;
      for (let i = ys.length - 2; i >= 0; i -= 1) {
        ys[i] = Math.max(plotT + 9, Math.min(ys[i]!, ys[i + 1]! - minGap));
      }
    }
    const labels = rawLabels.map((item, i) => ({ ...item, y: ys[i]! }));

    return { W, H, plotL, plotR, plotT, plotB, lo, hi, yOf, pathD, areaD, endPt: linePts.at(-1) ?? null, labels };
  }, [yesCoin, history, yesRungs, noRungs, liveMid, market?.prevDay]);

  /* 3 honest engine scenarios from the planned orders: both fill, only Yes fills, only No fills. */
  const scenarios = useMemo(() => {
    if (!market || place.length === 0) return null;
    const allFills = place.map((r) => ({ side: r.side, price: r.price, shares: r.shares }));
    const yesOnly = place.filter((r) => r.side === 'yes').map((r) => ({ side: r.side, price: r.price, shares: r.shares }));
    const noOnly = place.filter((r) => r.side === 'no').map((r) => ({ side: r.side, price: r.price, shares: r.shares }));
    const bothYes = hlSummary(allFills, market.feeScale, rate, 'yes');
    const bothNo = hlSummary(allFills, market.feeScale, rate, 'no');
    const bestBoth = Math.min(bothYes.settled?.netUsd ?? 0, bothNo.settled?.netUsd ?? 0);
    const maxBoth = Math.max(bothYes.settled?.netUsd ?? 0, bothNo.settled?.netUsd ?? 0);
    const onlyYesWin = hlSummary(yesOnly, market.feeScale, rate, 'yes');
    const onlyYesLose = hlSummary(yesOnly, market.feeScale, rate, 'no');
    const onlyNoWin = hlSummary(noOnly, market.feeScale, rate, 'no');
    const onlyNoLose = hlSummary(noOnly, market.feeScale, rate, 'yes');
    return {
      bothMin: bestBoth,
      bothMax: maxBoth,
      yesWin: onlyYesWin.settled?.netUsd ?? 0,
      yesLose: onlyYesLose.settled?.netUsd ?? 0,
      noWin: onlyNoWin.settled?.netUsd ?? 0,
      noLose: onlyNoLose.settled?.netUsd ?? 0,
    };
  }, [market, place, rate]);

  const fmtSigned = (n: number) => `${n >= 0 ? '+' : '−'}${f.usd(Math.abs(n))}`;

  if (!event || !market) {
    return (
      <div className={s.studioChart}>
        <p className={s.empty}>{tl('lead')}</p>
      </div>
    );
  }

  return (
    <section className={s.studioChart} aria-label={t('ladderPro.chartTitle')}>
      <header className={s.studioHead}>
        <div className={s.studioTitleWrap}>
          <span className={s.studioKicker}>{t('ladderPro.chartTitle')}</span>
          <b className={s.studioEvent}>{event.title}</b>
        </div>
        <div className={s.studioStats}>
          <span>
            <small>{market.yes.label}</small>
            <b className={`${s.num} ${s.yes}`}>{top.ask !== null ? cents(top.ask) : liveMid !== null ? cents(liveMid) : '—'}</b>
          </span>
          <span>
            <small>{market.no.label}</small>
            <b className={`${s.num} ${s.no}`}>{top.bid !== null ? cents(1 - top.bid) : liveMid !== null ? cents(1 - liveMid) : '—'}</b>
          </span>
          <span>
            <small>{t('ladderPro.spreadLabel')}</small>
            <b className={s.num}>{spread !== null ? cents(spread) : '—'}</b>
          </span>
          <span>
            <small>{t('ladderPro.volLabel')}</small>
            <b className={s.num}>{event.volume ? formatUsdCompact(event.volume) : '$0'}</b>
          </span>
          {event.closesAt !== null && (
            <span>
              <small>{tl('run.endsIn')}</small>
              <b className={s.num}>{clockWords(Math.max(0, event.closesAt - now), words)}</b>
            </span>
          )}
        </div>
      </header>

      <div className={s.studioSvgBox}>
        <svg viewBox={`0 0 ${chart.W} ${chart.H}`} className={s.studioSvg} role="img" aria-label={event.title}>
          <defs>
            <linearGradient id="rxnLadGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#9945ff" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#9945ff" stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Auto-cancel 1-minute safety zone */}
          <rect x={chart.plotR + 4} y={chart.plotT} width={chart.W - chart.plotR - 10} height={chart.plotB - chart.plotT} rx="6" className={s.sketchHold} />
          <line x1={chart.plotR + 4} x2={chart.plotR + 4} y1={chart.plotT} y2={chart.plotB} className={s.sketchStop} />

          {/* Y axis labels */}
          {[chart.hi, (chart.hi + chart.lo) / 2, chart.lo].map((lvl, idx) => (
            <g key={idx}>
              <line x1={chart.plotL} x2={chart.plotR} y1={chart.yOf(lvl)} y2={chart.yOf(lvl)} stroke="rgba(238,241,255,0.06)" strokeWidth="1" />
              <text x={chart.plotL - 8} y={chart.yOf(lvl) + 3.5} textAnchor="end" fill="rgba(238,241,255,0.45)" fontSize="10" fontWeight="600">
                {Math.round(lvl * 100)}¢
              </text>
            </g>
          ))}

          {/* Planned Yes rungs (green dashed) */}
          {yesRungs.slice(0, 6).map((r, i) => {
            const y = chart.yOf(r.price);
            return <line key={`y-${r.price}-${i}`} x1={chart.plotL} x2={chart.plotR} y1={y} y2={y} className={s.sketchYes} />;
          })}

          {/* Planned No rungs mapped onto Yes axis (red dashed) */}
          {noRungs.slice(0, 6).map((r, i) => {
            const y = chart.yOf(r.yesAxisPrice);
            return <line key={`n-${r.price}-${i}`} x1={chart.plotL} x2={chart.plotR} y1={y} y2={y} className={s.sketchNo} />;
          })}

          {/* Non-overlapping right-edge rung labels */}
          {chart.labels.map((lbl) => (
            <text key={lbl.key} x={chart.plotR + 10} y={lbl.y} fill={lbl.color} fontSize="9.5" fontWeight="700">
              {lbl.text}
            </text>
          ))}

          {/* Real probability trajectory */}
          {chart.areaD && <path d={chart.areaD} fill="url(#rxnLadGrad)" />}
          {chart.pathD && <path d={chart.pathD} fill="none" stroke="#eef1ff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />}
          {chart.endPt && (
            <>
              <circle cx={chart.endPt.x} cy={chart.endPt.y} r="7" fill="rgba(153,69,255,0.35)" />
              <circle cx={chart.endPt.x} cy={chart.endPt.y} r="3.5" fill="#eef1ff" />
            </>
          )}
        </svg>
        <p className={s.studioLegend}>{t('ladderPro.chartHint')}</p>
      </div>

      {/* Live planned rungs side-by-side preview */}
      {place.length > 0 && (
        <div className={s.studioRungGrid}>
          <div className={s.studioRungCol}>
            <span className={s.yes}>{t('ladderPro.yesBids')} ({yesRungs.length})</span>
            <div className={s.studioRungChips}>
              {yesRungs.slice(0, 5).map((r) => (
                <span key={r.price} className={`${s.rungChip} ${s.rungChipYes}`}>
                  {centsExact(r.price)} · ×{r.shares}
                </span>
              ))}
            </div>
          </div>
          <div className={s.studioRungCol}>
            <span className={s.no}>{t('ladderPro.noBids')} ({noRungs.length})</span>
            <div className={s.studioRungChips}>
              {noRungs.slice(0, 5).map((r) => (
                <span key={r.price} className={`${s.rungChip} ${s.rungChipNo}`}>
                  {centsExact(r.price)} · ×{r.shares}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Honest 3-scenario Payoff Matrix */}
      {scenarios && (
        <div className={s.scenarioCard}>
          <b className={s.scenarioTitle}>{t('ladderPro.scenariosTitle')}</b>
          <div className={s.scenarioRows}>
            <div className={s.scenarioRow}>
              <span>{t('ladderPro.scenBoth')}</span>
              <b className={`${s.num} ${scenarios.bothMin >= 0 ? s.yes : s.no}`}>
                {scenarios.bothMin === scenarios.bothMax
                  ? fmtSigned(scenarios.bothMax)
                  : `${fmtSigned(scenarios.bothMin)} … ${fmtSigned(scenarios.bothMax)}`}
              </b>
            </div>
            <div className={s.scenarioRow}>
              <span>{t('ladderPro.scenYes')}</span>
              <b className={s.num}>
                <em className={s.yes}>{fmtSigned(scenarios.yesWin)}</em> / <em className={s.no}>{fmtSigned(scenarios.yesLose)}</em>
              </b>
            </div>
            <div className={s.scenarioRow}>
              <span>{t('ladderPro.scenNo')}</span>
              <b className={s.num}>
                <em className={s.yes}>{fmtSigned(scenarios.noWin)}</em> / <em className={s.no}>{fmtSigned(scenarios.noLose)}</em>
              </b>
            </div>
          </div>
          <small className={s.scenarioNote}>{t('ladderPro.scenNote')}</small>
        </div>
      )}
    </section>
  );
}
