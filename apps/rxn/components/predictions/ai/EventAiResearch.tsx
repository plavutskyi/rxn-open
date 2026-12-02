'use client';

import { useEffect, useMemo, useState } from 'react';
import { useLocale, useT } from '@/i18n/client';
import type { PredictAiEvent as AiEventResult, PredictAiEventRequest, PredictAiLocale, PredictAiToolFit } from '@/engine/outcome-ai';
import { useEventBrief } from '@/lib/predictions/brief/use-brief';
import { hlMarkets } from '@/lib/predictions/bots/hl';
import type { PredictionEvent } from '@/lib/predictions/hip4';
import { usePredictions } from '@/lib/predictions/store';
import { BOTS } from '../ladder-door';
import { PredictCopilot } from './PredictCopilot';
import s from './ai.module.css';

const HOUR = 3_600_000;

function fitTone(fit: PredictAiToolFit): string {
  if (fit === 'direct_bet') return s.fitMint;
  if (fit === 'ladder_bot') return s.fitViolet;
  if (fit === 'perp_hedge') return s.fitAmber;
  return s.fitDim;
}

/**
 * On-demand AI Event Research card on every Hyperliquid Event Page:
 * Translates live odds, book depth, perp reach, and settlement rules into 5 ultra-scannable
 * plain-English blocks (In plain English · Odds signal · Exit reality · Best RXN tool · Main trap).
 */
export function EventAiResearch({ event, amount }: { event: PredictionEvent; amount: number | null }) {
  const t = useT('predictPro');
  const locale = useLocale();
  /* Always read live breakdown figures for the AI snapshot, independent of PREDICT_BRIEF visibility. */
  const data = useEventBrief(event, amount, null, null, true);
  const [result, setResult] = useState<AiEventResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /* Reset when switching event or side. */
  const sideKey = `${event.id}:${data?.market.outcome ?? 0}:${data?.side ?? 0}`;
  useEffect(() => {
    setResult(null);
    setError(null);
  }, [sideKey]);

  const ladderEligible = useMemo(() => BOTS && !event.agg && hlMarkets([event], Date.now()).length > 0, [event]);

  const snapshot = useMemo<PredictAiEventRequest | null>(() => {
    if (!data || event.agg) return null;
    const { brief, terms, market, side, perp } = data;
    const sideLabel = side === 0 ? market.yes.label : market.no.label;
    const spreadCents =
      brief.cost && brief.cost.exitNow && brief.cost.best > 0
        ? Math.max(0, (brief.cost.best - brief.cost.exitNow.net / Math.max(1, brief.cost.shares)) * 100)
        : null;
    return {
      locale: locale as PredictAiLocale,
      id: event.id,
      title: event.title,
      cls: event.cls,
      sideLabel,
      chance: brief.price?.now ?? null,
      move1h: brief.price?.hour != null ? brief.price.hour * 100 : null,
      move24h: brief.price?.day != null ? brief.price.day * 100 : null,
      move7d: brief.price?.week != null ? brief.price.week * 100 : null,
      volume24h: event.volume,
      spreadCents,
      passesUsd: brief.cost?.notional ?? null,
      hoursLeft: brief.clock.left !== null ? brief.clock.left / HOUR : null,
      stakeUsd: Math.round(brief.cost?.usd ?? (amount && amount > 0 ? amount : 100)),
      payoutUsd: brief.cost?.payout ?? null,
      exitLossPct: brief.cost?.exitNow ? brief.cost.exitNow.lossShare * 100 : null,
      perpCoin: perp,
      perpSpot:
        terms.price?.level != null && brief.reach && brief.reach.need > -0.99
          ? Math.round((terms.price.level / (1 + brief.reach.need)) * 100) / 100
          : null,
      perpTarget: terms.price?.level ?? null,
      reachSharePct: brief.reach?.yesShare != null ? brief.reach.yesShare * 100 : null,
      externalSource: terms.external ? (event.subject.source ?? 'external oracle') : null,
      ladderEligible,
      resolution: event.resolution ?? null,
    };
  }, [amount, data, event, ladderEligible, locale]);

  if (!data || !snapshot || event.agg) return null;

  const ask = async () => {
    if (loading) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/predictions/ai-event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(snapshot),
      });
      const json = (await res.json().catch(() => null)) as { ok?: boolean; research?: AiEventResult; error?: string } | null;
      if (!res.ok || !json?.ok || !json.research) {
        setError(res.status === 429 ? t('ai.rateLimit') : t('ai.error'));
        return;
      }
      setResult(json.research);
    } catch {
      setError(t('ai.error'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
    <section className={s.panel} aria-label={t('ai.eventTitle')} data-predict-ai-event="">
      <div className={s.head}>
        <div className={s.headLeft}>
          <span className={s.badge}>
            <span aria-hidden="true">✦</span>
            <span>{t('ai.badge')}</span>
          </span>
          {result ? (
            <>
              <span className={`${s.fitTag} ${fitTone(result.toolFit)}`}>{t(`ai.fit.${result.toolFit}`)}</span>
              <b className={s.eventHeadTitle}>{t('ai.eventTitle')}</b>
            </>
          ) : (
            <div className={s.idleCopy}>
              <b>{t('ai.eventTitle')}</b>
              <span>{t('ai.eventSub')}</span>
            </div>
          )}
        </div>
        <div className={s.actions}>
          <button type="button" className={s.primaryBtn} onClick={ask} disabled={loading}>
            <span aria-hidden="true">✦</span>
            <span>{loading ? t('ai.thinking') : result ? t('ai.refresh') : t('ai.eventBtn')}</span>
          </button>
          {ladderEligible && result && (
            <button
              type="button"
              className={s.ghostBtn}
              onClick={() => usePredictions.getState().openLadderFor(event.id)}
            >
              {t('ladderAction.run')}
            </button>
          )}
        </div>
      </div>

      {error && (
        <p className={s.error} role="alert">
          {error}
        </p>
      )}

      {result && (
        <>
          <div className={s.eventGrid}>
            <div className={`${s.cell} ${s.cellLead}`}>
              <span className={s.cellLabel}>{t('ai.blocks.simple')}</span>
              <p className={s.cellText}>{result.simple}</p>
            </div>
            <div className={s.cell}>
              <span className={s.cellLabel}>{t('ai.blocks.signal')}</span>
              <p className={s.cellText}>{result.signal}</p>
            </div>
            <div className={s.cell}>
              <span className={s.cellLabel}>{t('ai.blocks.liquidity')}</span>
              <p className={s.cellText}>{result.liquidity}</p>
            </div>
            <div className={s.cell}>
              <span className={s.cellLabel}>{t('ai.blocks.strategy')}</span>
              <p className={s.cellText}>{result.strategy}</p>
            </div>
            <div className={`${s.cell} ${s.cellRisk}`}>
              <span className={s.cellLabel}>{t('ai.blocks.risk')}</span>
              <p className={s.cellText}>{result.risk}</p>
            </div>
          </div>
          <div className={s.foot}>
            <span className={s.disclaimer}>{t('ai.disclaimer')}</span>
          </div>
        </>
      )}
    </section>
    <PredictCopilot focusEvent={snapshot} compact />
    </>
  );
}
