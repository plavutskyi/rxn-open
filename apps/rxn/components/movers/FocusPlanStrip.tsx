'use client';

import { useHref, useT } from '@/i18n/client';
import { MAX_FOCUS, type FocusItem, type ProRow } from '@/engine/screener-pro';
import { formatPct, formatPrice } from '@/lib/market/hyperliquid';
import v from './screener-v2.module.css';

/**
 * Today's Focus Plan dock (1–5 pinned coins): answers "What am I trading today?" in a single glance.
 */
export function FocusPlanStrip({
  items,
  byCoin,
  selectedCoin,
  onSelect,
  onRemove,
}: {
  items: readonly FocusItem[];
  byCoin: ReadonlyMap<string, ProRow>;
  selectedCoin: string | null;
  onSelect: (coin: string) => void;
  onRemove: (coin: string) => void;
}) {
  const t = useT('movers');
  const href = useHref();
  if (items.length === 0) return null;

  return (
    <div className={v.focusDock} role="region" aria-label={t('v2.plan.title')}>
      <span className={v.focusLabel}>
        ★ {t('v2.plan.title')} ({items.length}/{MAX_FOCUS})
      </span>
      <div className={v.focusChips}>
        {items.map((item) => {
          const row = byCoin.get(item.coin);
          const sym = row?.symbol ?? item.coin;
          const livePx = row?.price ?? null;
          const moveSince =
            livePx !== null && item.refPrice !== null && item.refPrice > 0
              ? ((livePx - item.refPrice) / item.refPrice) * 100
              : row?.change24h ?? null;
          const biasCls = item.bias === 'long' ? v.biasLong : item.bias === 'short' ? v.biasShort : v.biasWatch;
          return (
            <div
              key={item.coin}
              className={`${v.focusChip} ${selectedCoin === item.coin ? v.focusChipActive : ''}`}
              onClick={() => onSelect(item.coin)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelect(item.coin);
                }
              }}
            >
              <i className={`${v.biasDot} ${biasCls}`} aria-hidden="true" />
              <strong>{sym}</strong>
              <span className={v.dim}>{t(`v2.plan.setup.${item.setup}`)}</span>
              {livePx !== null && row && <span>{formatPrice(livePx, row.szDecimals)}</span>}
              {moveSince !== null && (
                <span className={moveSince >= 0 ? v.up : v.down} style={{ fontWeight: 700 }}>
                  {formatPct(moveSince)}
                </span>
              )}
              {item.note && (
                <span className={v.focusChipNote} title={item.note}>
                  · {item.note}
                </span>
              )}
              <a
                className={v.focusChipTrade}
                href={href(`/trade?market=${item.coin}`)}
                onClick={(e) => e.stopPropagation()}
                title={t('tile.openAria', { name: sym })}
              >
                ↗
              </a>
              <button
                type="button"
                className={v.focusChipRemove}
                aria-label={t('v2.plan.remove')}
                onClick={(e) => {
                  e.stopPropagation();
                  onRemove(item.coin);
                }}
              >
                ×
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
