'use client';

import { useEffect, useRef, useState } from 'react';
import { useHref, useT } from '@/i18n/client';
import { formatPrice, marketName } from '@/lib/market/hyperliquid';
import { FOCUS_PLAN_KEY, useFocusPlan } from '@/lib/movers/focus-plan';
import { SCREENER, TODAY } from '@/lib/network';
import { SCREENER_PATH, TODAY_PATH } from '@/lib/places';
import { windowsOfPage } from '@/lib/workspace/model';
import { dayPlanSnapshot, perpInstrumentOf } from '@/lib/workspace/presets';
import { pagesFull, useDesk } from '@/lib/workspace/store';
import { useUi } from './ui';
import s from './workspace.module.css';

/**
 * Compact `★` Day Plan pill in the Pro Scalp Desk (`/desk`) header:
 * - Renders zero pixels when no coins are pinned in `/screener` or `/today`, or via Cloud Sync;
 * - Click a pinned coin to switch the focused DOM/Chart group immediately;
 * - Click the 1-click layout button to open a dedicated multi-DOM Scalp page pre-loaded with all pinned coins.
 */
export function DeskDayPlanPill() {
  const tm = useT('movers');
  const tw = useT('workspace');
  const tc = useT('chrome');
  const href = useHref();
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

  if ((!SCREENER && !TODAY) || items.length === 0) return null;

  const focusCoin = (coin: string) => {
    const st = useDesk.getState();
    const ws = st.ws;
    if (!ws) return;
    const page = ws.pages.find((p) => p.id === ws.active);
    const pageIds = page ? windowsOfPage(page) : [];
    const targetId =
      (st.focused && ws.windows[st.focused] && ws.windows[st.focused]!.type !== 'positions' && ws.windows[st.focused]!.type !== 'orders'
        ? st.focused
        : null) ??
      pageIds.find((id) => ws.windows[id]?.type === 'dom' || ws.windows[id]?.type === 'chart') ??
      Object.keys(ws.windows).find((id) => ws.windows[id]?.type === 'dom' || ws.windows[id]?.type === 'chart') ??
      null;
    if (targetId) {
      st.dispatch({ t: 'instrument', id: targetId, instrument: perpInstrumentOf(coin) });
    }
    setOpen(false);
  };

  const openAllInDoms = () => {
    const st = useDesk.getState();
    if (!st.ws) return;
    const title = `★ ${tm('v2.plan.title')}`.slice(0, 38);
    const snap = dayPlanSnapshot(
      items.map((i) => i.coin),
      title,
    );
    if (pagesFull()) useUi.getState().say(tw('pages.full'));
    else st.dispatch({ t: 'open', snap, replace: null });
    setOpen(false);
  };

  return (
    <div ref={wrapRef} className={s.planWrap}>
      <button
        type="button"
        className={s.planPill}
        aria-expanded={open}
        aria-haspopup="dialog"
        title={tm('v2.plan.title')}
        data-testid="prodesk-day-plan-btn"
        onClick={() => setOpen((v) => !v)}
      >
        <span aria-hidden="true">★</span>
        <span>{items.length}</span>
      </button>

      {open && (
        <div className={s.planPop} role="dialog" aria-label={tm('v2.plan.title')} data-testid="prodesk-day-plan-pop">
          <div className={s.planHead}>
            <strong>★ {tm('v2.plan.title')}</strong>
            <a className={s.planLink} href={href(TODAY ? TODAY_PATH : SCREENER_PATH)}>
              {TODAY ? tc('nav.today') : tm('v2.plan.openScreener')} ↗
            </a>
          </div>

          <div className={s.planList}>
            {items.map((item) => {
              const biasGlyph = item.bias === 'long' ? '↑' : item.bias === 'short' ? '↓' : '●';
              const biasCls = item.bias === 'long' ? s.planUp : item.bias === 'short' ? s.planDown : '';
              return (
                <div key={item.coin} className={s.planRow}>
                  <button type="button" className={s.planPick} onClick={() => focusCoin(item.coin)}>
                    <span className={s.planSym}>
                      <b className={biasCls}>{biasGlyph}</b> {marketName(item.coin)}
                    </span>
                    <span className={s.planMeta}>
                      {tm(`v2.plan.setup.${item.setup}`)}
                      {item.refPrice ? ` · ${formatPrice(item.refPrice, 4)}` : ''}
                    </span>
                    {item.note && <span className={s.planNote}>{item.note}</span>}
                  </button>
                  <button
                    type="button"
                    className={s.planDel}
                    aria-label={tm('v2.plan.unpin')}
                    onClick={() => remove(item.coin)}
                  >
                    ×
                  </button>
                </div>
              );
            })}
          </div>

          <div className={s.planFoot}>
            <button
              type="button"
              className={s.planOpenBtn}
              onClick={openAllInDoms}
              data-testid="prodesk-day-plan-open-doms"
            >
              <span>★ {tm('v2.inspect.openDesk')}</span>
              <span>({items.length}) · {tw('layouts.asPage')} →</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
