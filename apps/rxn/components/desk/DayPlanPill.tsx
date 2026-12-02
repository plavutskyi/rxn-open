'use client';

import { useEffect, useRef, useState } from 'react';
import { useHref, useT } from '@/i18n/client';
import { formatPrice, marketName } from '@/lib/market/hyperliquid';
import { useMarket } from '@/lib/market/store';
import { FOCUS_PLAN_KEY, useFocusPlan } from '@/lib/movers/focus-plan';
import { SCREENER, TODAY } from '@/lib/network';
import { SCREENER_PATH, TODAY_PATH } from '@/lib/places';
import { CloudSyncAuto } from '../workspace/CloudSyncAuto';
import s from './desk.module.css';

/**
 * Compact pinned "Day Plan" popover button in the terminal's market header (`Header.tsx`).
 * Renders zero pixels when the trader has not pinned any coins in `/screener` or `/today`, so the terminal
 * stays completely clean until used. Syncs across tabs via `storage` events. Where Today is served, its head leads there:
 * the day's list is made on that page.
 */
export function DayPlanPill() {
  const t = useT('movers');
  const tc = useT('chrome');
  const href = useHref();
  const coin = useMarket((m) => m.coin);
  const select = useMarket((m) => m.select);
  const items = useFocusPlan((st) => st.items);
  const load = useFocusPlan((st) => st.load);
  const remove = useFocusPlan((st) => st.remove);
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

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

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!SCREENER && !TODAY) return <CloudSyncAuto />;
  if (items.length === 0) return <CloudSyncAuto />;

  const currentInPlan = items.some((i) => i.coin.toUpperCase() === coin.toUpperCase());

  return (
    <div ref={wrapRef} className={s.dayPlanWrap}>
      <CloudSyncAuto />
      <button
        type="button"
        className={`${s.dayPlanBtn} ${currentInPlan ? s.dayPlanBtnOn : ''}`}
        aria-expanded={open}
        aria-haspopup="dialog"
        data-testid="desk-day-plan-btn"
        title={t('v2.plan.title')}
        onClick={() => setOpen((v) => !v)}
      >
        <span aria-hidden="true">★</span>
        <span>{items.length}</span>
      </button>

      {open && (
        <div className={s.dayPlanPop} role="dialog" aria-label={t('v2.plan.title')} data-testid="desk-day-plan-pop">
          <div className={s.dayPlanHead}>
            <strong>★ {t('v2.plan.title')}</strong>
            <a className={s.dayPlanLink} href={href(TODAY ? TODAY_PATH : SCREENER_PATH)}>
              {TODAY ? tc('nav.today') : t('v2.plan.openScreener')} ↗
            </a>
          </div>
          <div className={s.dayPlanList}>
            {items.map((item) => {
              const active = item.coin.toUpperCase() === coin.toUpperCase();
              const biasGlyph = item.bias === 'long' ? '↑' : item.bias === 'short' ? '↓' : '●';
              const biasCls = item.bias === 'long' ? s.up : item.bias === 'short' ? s.down : '';
              return (
                <div key={item.coin} className={`${s.dayPlanRow} ${active ? s.dayPlanRowOn : ''}`}>
                  <button
                    type="button"
                    className={s.dayPlanPick}
                    onClick={() => {
                      select(item.coin);
                      setOpen(false);
                    }}
                  >
                    <span className={s.dayPlanSym}>
                      <b className={biasCls}>{biasGlyph}</b> {marketName(item.coin)}
                    </span>
                    <span className={s.dayPlanMeta}>
                      {t(`v2.plan.setup.${item.setup}`)}
                      {item.refPrice ? ` · ${formatPrice(item.refPrice, 4)}` : ''}
                    </span>
                    {item.note && <span className={s.dayPlanNote}>{item.note}</span>}
                  </button>
                  <button
                    type="button"
                    className={s.dayPlanDel}
                    aria-label={t('v2.plan.unpin')}
                    onClick={() => remove(item.coin)}
                  >
                    ×
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
