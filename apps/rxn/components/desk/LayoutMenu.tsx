'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useT } from '@/i18n/client';
import { BLOCKS, EXTRA_CHART_IDS, isView, MAX_CHARTS, VIEWS, type BlockId, type ViewId } from '@/lib/blocks';
import { useFavBar } from '@/lib/market/favbar';
import { captureCustomLayout, MAX_CUSTOM_LAYOUTS, readCustomLayouts, writeCustomLayouts, type CustomLayout } from '@/lib/window/custom-layouts';
import { togetherIn } from '@/lib/window/layout';
import { useWindows, type ViewPreset } from '@/lib/window/store';
import { useSpotShown } from '@/lib/spot/store';
import { BlockGlyph } from '../blocks/glyphs';
import s from './desk.module.css';

/** Each view drawn as its own layout, on a 20 × 16 grid: the blocks as the view first stands them. */
const PICTURES: Readonly<Record<ViewId, readonly (readonly [number, number, number, number])[]>> = {
  trade: [
    [1, 1, 9, 9],
    [11, 1, 3, 9],
    [1, 11, 13, 4],
    [15, 1, 4, 14],
  ],
  simple: [
    [1, 1, 13, 14],
    [15, 1, 4, 14],
  ],
  scalp: [
    [1, 1, 5, 14],
    [7, 1, 7, 8],
    [7, 10, 7, 5],
    [15, 1, 4, 14],
  ],
  multichart: [
    [1, 1, 6, 6],
    [8, 1, 6, 6],
    [1, 8, 6, 7],
    [8, 8, 6, 7],
    [15, 1, 4, 14],
  ],
  screener: [
    [1, 1, 4, 14],
    [6, 1, 8, 9],
    [6, 11, 8, 4],
    [15, 1, 4, 14],
  ],
  research: [
    [1, 1, 4, 14],
    [6, 1, 8, 14],
    [15, 1, 4, 6],
    [15, 8, 4, 7],
  ],
};

export function ViewPicture({ view }: { view: ViewId }) {
  const rects = PICTURES[isView(view) ? view : 'trade'];
  return (
    <svg viewBox="0 0 20 16" fill="none" stroke="currentColor" strokeWidth="1.1" aria-hidden="true">
      {rects.map(([x, y, w, h]) => (
        <rect key={`${x}:${y}:${w}:${h}`} x={x + 0.5} y={y + 0.5} width={w - 1} height={h - 1} rx="0.8" />
      ))}
    </svg>
  );
}

/** Toggle for the thin Favorite Pairs live ticker strip under the desk market row. */
function FavBarSwitch() {
  const t = useT('desk');
  const on = useFavBar((st) => st.on);
  return (
    <button type="button" role="menuitemcheckbox" aria-checked={on} className={s.menuItem} onClick={() => useFavBar.getState().set(!on)}>
      <span className={s.menuIcon} aria-hidden="true">
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round">
          <path d="M8 2.2l1.8 3.6 4 .6-2.9 2.8.7 4L8 11.3 4.4 13.2l.7-4-2.9-2.8 4-.6z" />
        </svg>
      </span>
      {t('favBar.toggle')}
      <span className={`${s.switch} ${on ? s.switchOn : ''}`} aria-hidden="true" />
    </button>
  );
}

/**
 * «Spot & basis»: the spot's price and the gap between it and the perp, in the header, the book and the
 * scalper's desk — a trader's figures, off until turned on here, kept on this device.
 */
function SpotSwitch() {
  const t = useT('desk');
  const on = useSpotShown((st) => st.on);
  return (
    <button type="button" role="menuitemcheckbox" aria-checked={on} className={`${s.menuItem} ${s.menuItemTall}`} onClick={() => useSpotShown.getState().set(!on)}>
      <span className={s.menuIcon}>
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
          <path d="M2 11h12M2 5h12M5 5v6M11 5v6" />
        </svg>
      </span>
      <span className={s.menuWords}>
        {t('spotSwitch.name')}
        <small>{t('spotSwitch.note')}</small>
      </span>
      <span className={`${s.switch} ${on ? s.switchOn : ''}`} aria-hidden="true" />
    </button>
  );
}

/**
 * PRO Layout Menu: 6 visual layout presets (Trade · Simple · Scalp · Multi-chart · Screener · Research),
 * «+ Save current» custom workspace snapshots, «+ Add chart (N/4)», panel toggles, Snap together, Reset, Lock,
 * Favorite pairs strip toggle, and Spot & basis.
 */
export function LayoutMenu({
  onView,
  onBlock,
  onReset,
  onAddChart,
  onLoadCustom,
  preset,
}: {
  onView: (view: ViewId) => void;
  onBlock: (id: BlockId) => void;
  onReset: () => void;
  onAddChart: () => void;
  onLoadCustom: (saved: CustomLayout) => void;
  preset: () => ViewPreset;
}) {
  const t = useT('desk');
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveName, setSaveName] = useState('');
  const [customs, setCustoms] = useState<CustomLayout[]>([]);
  const view = useWindows((st) => st.view) as ViewId;
  const viewName = t(`views.${isView(view) ? view : 'trade'}`);
  const locked = useWindows((st) => st.locked);
  const openIds = useWindows((st) => st.layout.windows.map((w) => w.id).join(' '));
  const together = useWindows((st) => st.layout.windows.length < 2 || togetherIn(st.layout));
  const shown = useMemo(() => new Set(openIds ? openIds.split(' ') : []), [openIds]);
  const chartCount = (shown.has('chart') ? 1 : 0) + EXTRA_CHART_IDS.filter((id) => shown.has(id)).length;
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      setSaving(false);
      return;
    }
    setCustoms(readCustomLayouts());
    const away = (event: PointerEvent) => !box.current?.contains(event.target as Node) && setOpen(false);
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        event.preventDefault();
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', key);
    };
  }, [open]);

  const commitSave = () => {
    const st = useWindows.getState();
    const label = saveName.trim() || `${viewName} ${customs.length + 1}`;
    const snap = captureCustomLayout(label, st.view, st.layout);
    if (!snap) return;
    const next = [snap, ...customs].slice(0, MAX_CUSTOM_LAYOUTS);
    writeCustomLayouts(next);
    setCustoms(next);
    setSaveName('');
    setSaving(false);
  };

  const removeCustom = (id: string) => {
    const next = customs.filter((c) => c.id !== id);
    writeCustomLayouts(next);
    setCustoms(next);
  };

  return (
    <div ref={box} className={s.menuWrap}>
      <button
        type="button"
        className={`${s.layoutButton} ${open ? s.layoutOpen : ''}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t(locked ? 'layout.labelLocked' : 'layout.label', { view: viewName })}
        title={t('layout.title', { view: viewName })}
        data-testid="layout-menu-btn"
        onClick={() => setOpen((v) => !v)}
      >
        <span className={s.layoutPicture}>
          <ViewPicture view={view} />
        </span>
        {locked && (
          <svg className={s.lockBadge} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <rect x="3" y="7" width="10" height="7" rx="1" />
            <path d="M5 7V5a3 3 0 0 1 6 0v2" />
          </svg>
        )}
        <svg className={s.chevron} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
          <path d="M4 6l4 4 4-4" />
        </svg>
      </button>
      {open && (
        <div className={`${s.menu} ${s.layoutMenuWide}`} role="menu" aria-label={t('layout.menu')} data-testid="layout-menu">
          <p className={s.menuHead}>{t('layout.view')}</p>
          <div className={s.views} role="group" aria-label={t('layout.view')}>
            {VIEWS.map((v) => (
              <button
                key={v}
                type="button"
                role="menuitemradio"
                aria-checked={view === v}
                data-view-choice={v}
                className={`${s.viewCard} ${view === v ? s.viewOn : ''}`}
                onClick={() => {
                  onView(v);
                  setOpen(false);
                }}
              >
                <ViewPicture view={v} />
                {t(`views.${v}`)}
              </button>
            ))}
          </div>

          {!saving ? (
            <button type="button" className={s.saveCardBtn} disabled={customs.length >= MAX_CUSTOM_LAYOUTS} onClick={() => setSaving(true)} data-testid="save-layout-btn">
              + {t('layout.saveCurrent')}
            </button>
          ) : (
            <form
              className={s.saveForm}
              onSubmit={(e) => {
                e.preventDefault();
                commitSave();
              }}
            >
              <input
                type="text"
                className={s.saveInput}
                value={saveName}
                maxLength={28}
                placeholder={t('layout.savePlaceholder')}
                autoFocus
                onChange={(e) => setSaveName(e.target.value)}
              />
              <button type="submit" className={s.saveSubmit}>
                {t('layout.save')}
              </button>
            </form>
          )}

          {customs.length > 0 && (
            <div className={s.customList}>
              {customs.map((c) => (
                <div key={c.id} className={s.customRow}>
                  <button
                    type="button"
                    className={s.customLoad}
                    disabled={locked}
                    onClick={() => {
                      onLoadCustom(c);
                      setOpen(false);
                    }}
                  >
                    {c.name}
                  </button>
                  <button type="button" className={s.customDel} aria-label={t('layout.deleteSaved', { name: c.name })} onClick={() => removeCustom(c.id)}>
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className={s.menuRule} role="separator" />
          <p className={s.menuHead}>{t('layout.blocks')}</p>
          <div className={s.blockPills}>
            {BLOCKS.map((id) => (
              <button
                key={id}
                type="button"
                role="menuitemcheckbox"
                aria-checked={shown.has(id)}
                className={`${s.blockPill} ${shown.has(id) ? s.blockPillOn : ''}`}
                disabled={locked}
                onClick={() => onBlock(id)}
              >
                <span className={s.blockPillIcon}>
                  <BlockGlyph id={id} />
                </span>
                {t(`blocks.${id}`)}
              </button>
            ))}
          </div>

          <button
            type="button"
            role="menuitem"
            className={s.addChartBtn}
            disabled={locked || chartCount >= MAX_CHARTS}
            data-testid="add-chart-btn"
            onClick={() => {
              onAddChart();
              setOpen(false);
            }}
          >
            <span>+ {t('layout.addChart')}</span>
            <small>
              {chartCount}/{MAX_CHARTS}
            </small>
          </button>

          <div className={s.menuRule} role="separator" />
          {!locked && !together && (
            <button type="button" role="menuitem" className={s.menuItem} onClick={() => useWindows.getState().grid(preset())}>
              <span className={s.menuIcon}>
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                  <path d="M2 2.5h7v6H2zM10.5 2.5H14v6h-3.5zM2 10h12v3.5H2z" />
                </svg>
              </span>
              {t('layout.snap')}
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            className={s.menuItem}
            disabled={locked}
            onClick={() => {
              onReset();
              setOpen(false);
            }}
          >
            <span className={s.menuIcon}>
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
                <path d="M3 8a5 5 0 1 0 1.5-3.6M3 2.5v2.5h2.5" />
              </svg>
            </span>
            {t('layout.reset')}
          </button>
          <button type="button" role="menuitemcheckbox" aria-checked={locked} className={s.menuItem} onClick={() => useWindows.getState().setLocked(!locked)}>
            <span className={s.menuIcon}>
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                <rect x="3" y="7" width="10" height="7" rx="1" />
                <path d={locked ? 'M5 7V5a3 3 0 0 1 6 0v2' : 'M5 7V5a3 3 0 0 1 5.6-1.5'} />
              </svg>
            </span>
            {t('layout.lock')}
            <span className={`${s.switch} ${locked ? s.switchOn : ''}`} aria-hidden="true" />
          </button>
          <div className={s.menuRule} role="separator" />
          <FavBarSwitch />
          <SpotSwitch />
        </div>
      )}
    </div>
  );
}
