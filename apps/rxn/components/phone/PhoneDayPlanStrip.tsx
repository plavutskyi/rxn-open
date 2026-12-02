'use client';

import { useEffect } from 'react';
import { useHref, useT } from '@/i18n/client';
import { marketName } from '@/lib/market/hyperliquid';
import { useMarket } from '@/lib/market/store';
import { FOCUS_PLAN_KEY, useFocusPlan } from '@/lib/movers/focus-plan';
import { SCREENER, TODAY } from '@/lib/network';
import { SCREENER_PATH, TODAY_PATH } from '@/lib/places';
import s from './phone.module.css';

/**
 * Compact 1-tap `★` Day Plan switcher strip on mobile `/trade`:
 * - Renders zero pixels when no coins are pinned, keeping first-time screens completely clean;
 * - Syncs automatically from Desktop `/screener` or `/today` via RXN Cloud Sync (`PhoneCloudBridge`) or
 *   same-browser `storage` events; its star leads to Today where that page is served, else to the screener;
 * - One thumb tap switches the active perp chart & ticket directly to that pinned coin.
 */
export function PhoneDayPlanStrip() {
  const t = useT('movers');
  const tc = useT('chrome');
  const href = useHref();
  const coin = useMarket((m) => m.coin);
  const select = useMarket((m) => m.select);
  const items = useFocusPlan((st) => st.items);
  const load = useFocusPlan((st) => st.load);

  useEffect(() => {
    load();
    const onStorage = (e: StorageEvent) => {
      if (e.key === FOCUS_PLAN_KEY) {
        useFocusPlan.setState({ loaded: false });
        useFocusPlan.getState().load();
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [load]);

  if ((!SCREENER && !TODAY) || items.length === 0) return null;

  return (
    <div className={s.dayPlanBar} role="region" aria-label={t('v2.plan.title')} data-testid="phone-day-plan-strip">
      <a className={s.dayPlanStar} href={href(TODAY ? TODAY_PATH : SCREENER_PATH)} title={TODAY ? tc('nav.today') : t('v2.plan.openScreener')}>
        ★
      </a>
      <div className={s.dayPlanChips}>
        {items.map((item) => {
          const active = item.coin.toUpperCase() === coin.toUpperCase();
          const glyph = item.bias === 'long' ? '↑' : item.bias === 'short' ? '↓' : '●';
          const cls = item.bias === 'long' ? s.up : item.bias === 'short' ? s.down : '';
          return (
            <button
              key={item.coin}
              type="button"
              className={`${s.dayPlanChip} ${active ? s.dayPlanChipOn : ''}`}
              aria-pressed={active}
              onClick={() => select(item.coin)}
              data-testid={`phone-plan-coin-${item.coin}`}
            >
              <span className={cls} aria-hidden="true">
                {glyph}
              </span>
              <span>{marketName(item.coin)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
