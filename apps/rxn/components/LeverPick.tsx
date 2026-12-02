'use client';

import { useEffect, useRef, useState } from 'react';
import { useT } from '@/i18n/client';
import { Info } from './Info';
import s from './lever-pick.module.css';

/**
 * The leverage, one figure beside the margin mode: a trader sets it once and reads it on every order, so its choice comes
 * up on a press and takes no row of the ticket — a slider and a field for any whole number up to the market's maximum
 * (the last step, Hyperliquid's own), and the steps as chips. A press elsewhere or Escape closes them — in the document it stands in, as a
 * block on another monitor runs in the main window's code.
 */
export function LeverPick({ steps, value, onChange }: { steps: readonly number[]; value: number; onChange: (step: number) => void }) {
  const t = useT('desk');
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const max = Math.max(1, ...steps);
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value, open]);
  /* What is typed is taken on Enter or on leaving the field — never the «5» on the way to «50» — held to 1 … the maximum. */
  const take = () => {
    const n = Number(draft);
    if (!Number.isInteger(n) || draft === '') return setDraft(String(value));
    const held = Math.max(1, Math.min(max, n));
    setDraft(String(held));
    if (held !== value) onChange(held);
  };
  useEffect(() => {
    if (!open) return;
    const page = box.current?.ownerDocument ?? document;
    const away = (event: PointerEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    const key = (event: KeyboardEvent) => {
      // Tabbed out of the steps: they do not stay open behind the keyboard.
      if (event.key === 'Tab') requestAnimationFrame(() => !box.current?.contains(page.activeElement) && setOpen(false));
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      setOpen(false);
      opener.current?.focus();
    };
    page.addEventListener('pointerdown', away, true);
    page.addEventListener('keydown', key);
    return () => {
      page.removeEventListener('pointerdown', away, true);
      page.removeEventListener('keydown', key);
    };
  }, [open]);
  return (
    <div ref={box} className={s.lever}>
      <button ref={opener} type="button" className={s.now} aria-expanded={open} aria-label={t('lever.now', { value: String(value) })} onClick={() => setOpen(!open)}>
        {value}×
        <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
          <path d="M2.5 4.5 6 8l3.5-3.5" />
        </svg>
      </button>
      {open && (
        <div className={s.steps} role="group" aria-label={t('lever.label')}>
          <div className={s.pick}>
            <input
              type="range"
              className={s.slider}
              min={1}
              max={max}
              step={1}
              value={Math.min(value, max)}
              aria-label={t('lever.label')}
              aria-valuetext={`${value}×`}
              onChange={(event) => onChange(Number(event.target.value))}
            />
            <label className={s.field}>
              <input
                inputMode="numeric"
                aria-label={t('lever.field', { max: String(max) })}
                value={draft}
                onChange={(event) => setDraft(event.target.value.replace(/[^0-9]/g, '').slice(0, 3))}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter') return;
                  event.preventDefault();
                  take();
                }}
                onBlur={take}
              />
              ×
            </label>
          </div>
          <div className={s.chips}>
            {steps.map((step) => (
              <button
                key={step}
                type="button"
                className={s.step}
                aria-pressed={step === value}
                onClick={() => {
                  onChange(step);
                  setOpen(false);
                  opener.current?.focus();
                }}
              >
                {step}×
              </button>
            ))}
          </div>
          <p className={s.max}>
            {t('lever.upTo', { max: String(max) })}
            <Info label={t('lever.about')} align="end">
              {t('lever.aboutText', { max: String(max) })}
            </Info>
          </p>
        </div>
      )}
    </div>
  );
}
