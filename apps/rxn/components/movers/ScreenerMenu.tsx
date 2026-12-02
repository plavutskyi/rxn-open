'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useT } from '@/i18n/client';
import v from './screener-v2.module.css';

/**
 * One «More» menu for everything past the market list: the screener's other views, the market filters, the trading
 * style, the reference point and the tools (strategies, alerts, layout). It closes on a click outside or on Escape; on a
 * phone it opens as a sheet from the bottom, drawn at the page's root: the header's glass would otherwise hold it.
 */
export function ScreenerMenu({
  open,
  onToggle,
  onClose,
  badge,
  hot,
  children,
}: {
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  /** How many settings differ from a first visit's: shown on the button so nothing changed stays out of sight. */
  badge: number;
  /** An alert fired that the person has not seen yet. */
  hot: boolean;
  children: ReactNode;
}) {
  const t = useT('movers');
  const boxRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const [phone, setPhone] = useState(false);

  useEffect(() => {
    const query = window.matchMedia('(max-width: 720px)');
    const take = () => setPhone(query.matches);
    take();
    query.addEventListener('change', take);
    return () => query.removeEventListener('change', take);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (boxRef.current?.contains(target) || sheetRef.current?.contains(target)) return;
      onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  return (
    <div ref={boxRef} className={v.customAnchor}>
      <button
        type="button"
        className={`${v.customTrigger} ${v.menuTrigger} ${open ? v.customTriggerOpen : ''}`}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={onToggle}
        data-testid="screener-menu"
      >
        <span className={v.menuGlyph} aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <span>{t('v2.menu.btn')}</span>
        {badge > 0 && <span className={v.modeBadge}>{badge}</span>}
        {hot && <span className={v.menuHot} aria-hidden="true" />}
      </button>
      {open && !phone && (
        <div className={v.menuPopover} role="dialog" aria-label={t('v2.menu.title')} data-testid="screener-menu-panel">
          {children}
        </div>
      )}
      {open &&
        phone &&
        createPortal(
          <div ref={sheetRef} className={v.menuSheetRoot}>
            <div className={v.menuScrim} onClick={onClose} aria-hidden="true" />
            <div className={v.menuPopover} role="dialog" aria-modal="true" aria-label={t('v2.menu.title')} data-testid="screener-menu-panel">
              {children}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}

/** One group of the menu: a small label over its controls. */
export function MenuGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={v.menuGroup}>
      <span className={v.fieldLabel}>{label}</span>
      <div className={v.menuRow}>{children}</div>
    </div>
  );
}
