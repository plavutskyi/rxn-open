'use client';

import { useEffect, useMemo, useState } from 'react';
import { useFormat, useT } from '@/i18n/client';
import { startLiveFlow, useLiveFlow, WHALE_USD } from '@/lib/predictions/live-flow';
import { formatAskPrice, usePredictPrefs } from '@/lib/predictions/prefs';
import { usePredictions } from '@/lib/predictions/store';
import s from './predictions.module.css';

function agoLabel(ms: number): string {
  const sec = Math.max(1, Math.floor(ms / 1000));
  if (sec < 60) return `${sec}s`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m`;
  return `${Math.floor(min / 60)}h`;
}

/**
 * Toggleable Live Whale & Trade Flow Sidebar:
 * Streams real-time trades across the top 16 liquid Hyperliquid prediction markets.
 */
export function LiveFlowDrawer() {
  const t = useT('predictPro');
  const f = useFormat();
  const open = usePredictPrefs((st) => st.liveFlowOpen);
  const toggleLiveFlow = usePredictPrefs((st) => st.toggleLiveFlow);
  const oddsFormat = usePredictPrefs((st) => st.oddsFormat);
  const events = usePredictions((st) => st.events);
  const prints = useLiveFlow((st) => st.prints);
  const watching = useLiveFlow((st) => st.watching);
  const [whalesOnly, setWhalesOnly] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const targetSig = useMemo(
    () =>
      events
        .filter((e) => !e.agg && e.markets.some((m) => !m.fallback && m.mid !== null))
        .sort((a, b) => (b.volume ?? 0) - (a.volume ?? 0))
        .slice(0, 16)
        .map((e) => e.id)
        .join(','),
    [events],
  );

  useEffect(() => {
    if (!open || !targetSig) return;
    return startLiveFlow(usePredictions.getState().events);
  }, [open, targetSig]);

  useEffect(() => {
    if (!open) return;
    const id = setInterval(() => setNow(Date.now()), 5_000);
    return () => clearInterval(id);
  }, [open]);

  if (!open) return null;

  const shown = whalesOnly ? prints.filter((p) => p.whale) : prints;

  return (
    <aside className={s.flowDrawer} aria-label={t('liveFlow.title')} data-live-flow="">
      <div className={s.flowHead}>
        <div className={s.flowTitleRow}>
          <span className={s.flowDot} aria-hidden="true" />
          <b>{t('liveFlow.title')}</b>
          {watching > 0 && <small>{t('liveFlow.watching', { n: String(watching) })}</small>}
        </div>
        <button type="button" className={s.flowClose} aria-label={t('inspector.close')} onClick={toggleLiveFlow}>
          ×
        </button>
      </div>

      <div className={s.flowTabs} role="group" aria-label={t('liveFlow.filterLabel')}>
        <button type="button" aria-pressed={!whalesOnly} onClick={() => setWhalesOnly(false)}>
          {t('liveFlow.all')}
        </button>
        <button type="button" aria-pressed={whalesOnly} onClick={() => setWhalesOnly(true)}>
          {t('liveFlow.whales', { min: `$${WHALE_USD}` })}
        </button>
      </div>

      <div className={s.flowList}>
        {shown.length === 0 ? (
          <p className={s.flowEmpty}>
            {whalesOnly ? t('liveFlow.emptyWhales', { min: `$${WHALE_USD}` }) : t('liveFlow.listening')}
          </p>
        ) : (
          shown.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`${s.flowRow} ${p.whale ? s.flowWhale : ''}`}
              onClick={() => {
                const st = usePredictions.getState();
                st.setWant({ event: p.eventId, coin: p.coin });
                st.openEvent(p.eventId);
              }}
            >
              <div className={s.flowRowTop}>
                <span className={`${s.flowDir} ${p.dir === 'B' ? s.up : s.down}`}>
                  {p.dir === 'B' ? t('liveFlow.buy') : t('liveFlow.sell')} {p.sideLabel}
                </span>
                <span className={`${s.flowUsd} ${s.num}`}>
                  {p.whale && <em className={s.whalePill}>{t('liveFlow.whaleTag')}</em>}
                  {f.usd(p.usd, { maximumFractionDigits: p.usd >= 100 ? 0 : 1 })}
                </span>
              </div>
              <span className={s.flowEvent}>{p.title}</span>
              <div className={s.flowRowFoot}>
                <span className={s.num}>{formatAskPrice(p.price, oddsFormat)}</span>
                <span className={s.dim}>{agoLabel(now - p.at)}</span>
              </div>
            </button>
          ))
        )}
      </div>
    </aside>
  );
}
