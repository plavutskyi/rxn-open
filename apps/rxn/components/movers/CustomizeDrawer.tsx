'use client';

import { useEffect, useRef } from 'react';
import { useT } from '@/i18n/client';
import type { BlockKey, ColKey, WorkspacePrefs } from '@/engine/workspace-day';
import v from './screener-v2.module.css';

const BLOCK_KEYS: readonly BlockKey[] = ['pulse', 'brief', 'focus', 'inspect'];
const COL_KEYS: readonly ColKey[] = ['spark', 'm5', 'h1', 'rsBtc', 'burst', 'natr', 'oi', 'funding', 'level', 'regime'];

/**
 * Clean customization popover ("Налаштувати екран"): toggle any workspace section or table column on/off so the
 * trader keeps only what serves their style — zero visual clutter.
 */
export function CustomizeDrawer({
  open,
  prefs,
  showLevelsCol,
  onToggleBlock,
  onToggleCol,
  onReset,
  onClose,
}: {
  open: boolean;
  prefs: WorkspacePrefs;
  showLevelsCol: boolean;
  onToggleBlock: (key: BlockKey) => void;
  onToggleCol: (key: ColKey) => void;
  onReset: () => void;
  onClose: () => void;
}) {
  const t = useT('movers');
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) onClose();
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

  if (!open) return null;

  const colLabel = (k: ColKey): string => {
    if (k === 'spark') return t('v2.cols.chart');
    if (k === 'regime') return t('v2.cols.regime');
    return t(`v2.cols.${k}`);
  };

  return (
    <div ref={boxRef} className={v.customPopover} role="dialog" aria-label={t('v2.custom.title')}>
      <div className={v.customHead}>
        <b>{t('v2.custom.title')}</b>
        <button type="button" className={v.customReset} onClick={onReset}>
          {t('v2.custom.reset')}
        </button>
      </div>

      <div className={v.customGroup}>
        <span className={v.fieldLabel}>{t('v2.custom.blocks')}</span>
        <div className={v.customChecks}>
          {BLOCK_KEYS.map((k) => (
            <label key={k} className={v.customItem}>
              <input type="checkbox" checked={prefs.blocks[k]} onChange={() => onToggleBlock(k)} />
              <span>{t(`v2.custom.block.${k}`)}</span>
            </label>
          ))}
        </div>
      </div>

      <div className={v.customGroup}>
        <span className={v.fieldLabel}>{t('v2.custom.columns')}</span>
        <div className={v.customChecks}>
          {COL_KEYS.filter((k) => (k === 'level' ? showLevelsCol : true)).map((k) => (
            <label key={k} className={v.customItem}>
              <input type="checkbox" checked={prefs.cols[k]} onChange={() => onToggleCol(k)} />
              <span>{colLabel(k)}</span>
            </label>
          ))}
        </div>
      </div>
    </div>
  );
}
