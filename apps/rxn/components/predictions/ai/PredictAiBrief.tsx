'use client';

import { useMemo, useState } from 'react';
import { useLocale, useT } from '@/i18n/client';
import type { PredictAiBrief as AiBriefResult, PredictAiLens, PredictAiToolFit } from '@/engine/outcome-ai';
import type { ScreenRow } from '@/lib/predict-screener/rows';
import { usePredictions } from '@/lib/predictions/store';
import { BOTS } from '../ladder-door';
import s from './ai.module.css';

const HOUR = 3_600_000;

function fitTone(fit: PredictAiToolFit): string {
  if (fit === 'direct_bet') return s.fitMint;
  if (fit === 'ladder_bot') return s.fitViolet;
  if (fit === 'perp_hedge') return s.fitAmber;
  return s.fitDim;
}

/**
 * On-demand AI Market Scan for the Predictions Screener:
 * Reads up to 10 top live Hyperliquid rows from the current lens and returns a plain-English
 * market regime headline + 2–4 clean setups with workflow fit badges and 1-click actions.
 */
export function PredictAiBrief({
  rows,
  lens,
  totalMarkets,
  totalVolume,
  onOpenEvent,
}: {
  rows: readonly ScreenRow[];
  lens: PredictAiLens;
  totalMarkets: number;
  totalVolume: number;
  onOpenEvent: (eventId: string, coin: string) => void;
}) {
  const t = useT('predictPro');
  const locale = useLocale();
  const [brief, setBrief] = useState<AiBriefResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState(false);

  const rowByEvent = useMemo(() => {
    const map = new Map<string, ScreenRow>();
    for (const r of rows) if (!map.has(r.wire.event)) map.set(r.wire.event, r);
    return map;
  }, [rows]);

  const ask = async () => {
    if (loading || rows.length === 0) return;
    setLoading(true);
    setError(null);
    setCollapsed(false);
    try {
      const now = Date.now();
      const candidates = rows.slice(0, 10).map((r) => ({
        id: r.wire.event,
        coin: r.sideCoin,
        title: r.wire.title,
        cls: r.cls,
        sideLabel: r.sideLabel,
        chance: r.figures.chance,
        move1h: r.figures.move1h,
        move24h: r.figures.move24h,
        volume24h: r.figures.volume,
        surge: r.figures.surge,
        spreadCents: r.figures.spread,
        passesUsd: r.figures.passes,
        hoursLeft: r.wire.closesAt !== null ? Math.max(0, (r.wire.closesAt - now) / HOUR) : null,
        perpGapPts: r.figures.perpGap,
        ladderEligible: Boolean(r.wire.price && r.wire.closesAt !== null && r.wire.closesAt - now > 120_000 && r.wire.closesAt - now <= 24 * HOUR),
      }));
      const res = await fetch('/api/predictions/ai-brief', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ locale, lens, totalMarkets, totalVolume24h: totalVolume, candidates }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; brief?: AiBriefResult; error?: string } | null;
      if (!res.ok || !data?.ok || !data.brief) {
        setError(res.status === 429 ? t('ai.rateLimit') : t('ai.error'));
        return;
      }
      setBrief(data.brief);
    } catch {
      setError(t('ai.error'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className={s.panel} aria-label={t('ai.scanTitle')} data-predict-ai-brief="">
      <div className={s.head}>
        <div className={s.headLeft}>
          <span className={s.badge}>
            <span aria-hidden="true">✦</span>
            <span>{t('ai.badge')}</span>
          </span>
          {brief ? (
            <>
              <span className={s.regime}>{t(`ai.regime.${brief.regime}`)}</span>
              <p className={s.headline}>{brief.headline}</p>
            </>
          ) : (
            <div className={s.idleCopy}>
              <b>{t('ai.scanTitle')}</b>
              <span>{t('ai.scanSub')}</span>
            </div>
          )}
        </div>
        <div className={s.actions}>
          <button type="button" className={s.primaryBtn} onClick={ask} disabled={loading}>
            <span aria-hidden="true">✦</span>
            <span>{loading ? t('ai.thinking') : brief ? t('ai.refresh') : t('ai.scanBtn')}</span>
          </button>
          {brief && (
            <button
              type="button"
              className={s.iconBtn}
              aria-expanded={!collapsed}
              aria-label={collapsed ? t('ai.expand') : t('ai.collapse')}
              onClick={() => setCollapsed((v) => !v)}
            >
              {collapsed ? '▾' : '▴'}
            </button>
          )}
        </div>
      </div>

      {error && (
        <p className={s.error} role="alert">
          {error}
        </p>
      )}

      {brief && !collapsed && (
        <>
          <div className={s.picks}>
            {brief.picks.map((pick) => {
              const row = rowByEvent.get(pick.id);
              const canLadder = BOTS && pick.fit === 'ladder_bot' && row !== undefined;
              return (
                <article key={pick.id} className={s.pickCard}>
                  <div className={s.pickTop}>
                    <b className={s.pickTitle}>{pick.title}</b>
                    <span className={`${s.fitTag} ${fitTone(pick.fit)}`}>{t(`ai.fit.${pick.fit}`)}</span>
                  </div>
                  <p className={s.pickPlain}>{pick.plain}</p>
                  <p className={s.pickEdge}>{pick.edge}</p>
                  <p className={s.pickTrap}>
                    <span>{t('ai.trapLabel')}:</span> {pick.trap}
                  </p>
                  {row && (
                    <div className={s.pickActions}>
                      <button
                        type="button"
                        className={s.openBtn}
                        onClick={() => onOpenEvent(row.wire.event, row.sideCoin)}
                      >
                        <span>{t('ai.openEvent')}</span>
                        <span aria-hidden="true">→</span>
                      </button>
                      {canLadder && (
                        <button
                          type="button"
                          className={s.ghostBtn}
                          onClick={() => usePredictions.getState().openLadderFor(row.wire.event)}
                        >
                          {t('ladderAction.short')}
                        </button>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
          <div className={s.foot}>
            <span className={s.caution}>{brief.caution}</span>
            <span className={s.disclaimer}>{t('ai.disclaimer')}</span>
          </div>
        </>
      )}
    </section>
  );
}
