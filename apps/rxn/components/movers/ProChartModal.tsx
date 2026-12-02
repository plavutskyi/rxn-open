'use client';

import { useEffect, useState } from 'react';
import type { AiCoinBreakdown } from '@/engine/ai-analyst';
import type { CoinRegime, FormationHit } from '@/engine/workspace-day';
import { useHref, useT } from '@/i18n/client';
import '@/lib/chart/words/load';
import { SuperChart } from '@/components/chart/SuperChart';
import { formatPct, formatPrice, marketName } from '@/lib/market/hyperliquid';
import { useMarket } from '@/lib/market/store';
import { PRO_DESK } from '@/lib/network';
import { openSecondMonitorChart, subscribeScreenerCoin } from '@/lib/movers/sync';
import v from './screener-v2.module.css';

/**
 * Full-power Pro SuperChart overlay & 2nd-Monitor Popout view:
 * Dynamically loaded ONLY when the user clicks "Expand Pro chart" or opens the synchronized 2nd-monitor popout
 * (`/screener?popout=1&coin=...`), so the default screener page bundle stays lightweight and passes all levels-gating
 * invariants. Gives full 17 indicators, drawing tools, auto-levels, timeframes, big-trade ghosts, and optional AI HUD.
 */
export function ProChartModal({
  coin,
  popout = false,
  regime = null,
  formation = null,
  aiOn = false,
  aiBreakdown = null,
  aiLoading = false,
  onAskAiCoin,
  onSelectCoin,
  onClose,
}: {
  coin: string;
  popout?: boolean;
  regime?: CoinRegime | null;
  formation?: FormationHit | null;
  aiOn?: boolean;
  aiBreakdown?: AiCoinBreakdown | null;
  aiLoading?: boolean;
  onAskAiCoin?: () => void;
  onSelectCoin?: (coin: string) => void;
  onClose?: () => void;
}) {
  const t = useT('movers');
  const href = useHref();
  const ctx = useMarket((st) => st.ctx[coin]);
  const mid = useMarket((st) => st.mids[coin] ?? st.ctx[coin]?.markPx ?? null);
  const szDecimals = useMarket((st) => st.known[coin]?.szDecimals ?? 2);
  const [aiBarOpen, setAiBarOpen] = useState(true);

  // Point RXN's SuperChart store to the inspected coin immediately.
  useEffect(() => {
    if (coin) useMarket.getState().select(coin);
  }, [coin]);

  // In 2nd-monitor popout mode, listen to coin changes from Monitor 1 / Desk over BroadcastChannel.
  useEffect(() => {
    if (!popout || !onSelectCoin) return;
    return subscribeScreenerCoin((nextCoin) => {
      onSelectCoin(nextCoin);
    });
  }, [popout, onSelectCoin]);

  // Close modal on Escape key.
  useEffect(() => {
    if (popout || !onClose) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [popout, onClose]);

  const symbol = marketName(coin);
  const change24h = ctx && ctx.prevDayPx > 0 && mid !== null ? ((mid - ctx.prevDayPx) / ctx.prevDayPx) * 100 : null;
  const isGrid = regime?.kind === 'range_grid';

  const inner = (
    <div className={popout ? v.popoutShell : v.proModalCard}>
      <header className={v.proModalHead}>
        <div className={v.proModalLeft}>
          <span className={v.inspectCoin}>{symbol}</span>
          {mid !== null && <span className={v.inspectPx}>{formatPrice(mid, szDecimals)}</span>}
          {change24h !== null && (
            <span className={`${v.inspectChg} ${change24h < 0 ? v.down : v.up}`}>{formatPct(change24h)}</span>
          )}
          {regime && (
            <span className={`${v.regimePill} ${regime.kind === 'trend_up' ? v.heatUpSoft : regime.kind === 'trend_down' ? v.heatDownSoft : regime.kind === 'range_grid' ? v.heatViolet : v.dimPill}`}>
              {t(`v2.regime.${regime.kind}`)}
            </span>
          )}
          {formation && (
            <span className={`${v.heat} ${formation.side === 'up' ? v.heatUpSoft : formation.side === 'down' ? v.heatDownSoft : v.heatGold}`}>
              {t(`v2.formation.${formation.kind}`)} · {formation.frame}
            </span>
          )}
          {formation && formation.kind !== 'grid_channel' && (
            <span className={v.invalidPill} title={t('v2.inspect.invalidTitle')}>
              ✕ {formatPrice(formation.invalidationPx, szDecimals)}
            </span>
          )}
          {popout && (
            <span className={v.syncPill}>
              <span className={v.pulseDot} aria-hidden="true" />
              {t('v2.pro.synced')}
            </span>
          )}
        </div>

        <div className={v.proModalActions}>
          {aiOn && onAskAiCoin && (
            <button
              type="button"
              className={`${v.aiBtnSmall} ${aiBreakdown ? v.aiBtnActive : ''}`}
              onClick={() => {
                setAiBarOpen(true);
                onAskAiCoin();
              }}
              disabled={aiLoading}
              title={t('v2.ai.coinTitle')}
            >
              <span aria-hidden="true">✦</span>
              <span>{aiLoading ? '…' : t('v2.ai.coinBtn')}</span>
            </button>
          )}
          {!popout && (
            <button
              type="button"
              className={v.setupBtn}
              onClick={() => openSecondMonitorChart(href, coin)}
              title={t('v2.pro.secondMonitorTitle')}
            >
              ↗ {t('v2.pro.secondMonitor')}
            </button>
          )}
          {isGrid && (
            <a className={v.setupBtn} href={href(`/trade?market=${coin}&tab=bots`)}>
              {t('v2.brief.openGrid')} ↗
            </a>
          )}
          {PRO_DESK && (
            <a className={v.setupBtn} href={href(`/desk?market=${coin}`)}>
              {t('v2.inspect.openDesk')}
            </a>
          )}
          <a className={`${v.setupBtn} ${v.setupBtnPrimary}`} href={href(`/trade?market=${coin}`)}>
            {t('v2.inspect.openTrade')} ↗
          </a>
          {!popout && onClose && (
            <button type="button" className={v.proModalClose} onClick={onClose} aria-label={t('v2.inspect.close')}>
              ×
            </button>
          )}
        </div>
      </header>

      {aiBreakdown && aiBarOpen && (
        <div className={v.proAiHud}>
          <div className={v.proAiCells}>
            <span><b>{t('v2.ai.now')}:</b> {aiBreakdown.now}</span>
            <span><b>{t('v2.ai.structure')}:</b> {aiBreakdown.structure}</span>
            <span><b>{t('v2.ai.workflow')}:</b> {aiBreakdown.workflow}</span>
            <span className={v.proAiRisk}><b>{t('v2.ai.risk')}:</b> {aiBreakdown.risk}</span>
          </div>
          <button type="button" className={v.iconBtn} onClick={() => setAiBarOpen(false)} aria-label={t('v2.brief.hide')}>
            ×
          </button>
        </div>
      )}

      <div className={v.proModalChart}>
        <SuperChart place="research" />
      </div>
    </div>
  );

  if (popout) return inner;

  return (
    <div className={v.proModalBackdrop} role="dialog" aria-modal="true" aria-label={`${symbol} ${t('v2.pro.short')}`} onClick={onClose}>
      <div className={v.proModalWrap} onClick={(e) => e.stopPropagation()}>
        {inner}
      </div>
    </div>
  );
}

export default ProChartModal;
