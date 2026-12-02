'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import s from './panel.module.css';

/**
 * The window's settings behind its gear, shared by the tape and the footprint: a panel over the window with rows of
 * chips, switches, amounts and colours. Escape or a click outside closes it; every change is the window's at once.
 */

export function GearButton({ open, onClick, label }: { open: boolean; onClick: () => void; label: string }) {
  return (
    <button type="button" className={s.gear} aria-label={label} title={label} aria-expanded={open} data-open={open || undefined} onClick={onClick} data-testid="window-gear">
      <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
        <path
          fill="currentColor"
          d="M9.4 1.2l.4 1.7c.4.1.8.3 1.1.5l1.5-.9 1.3 1.3-.9 1.5c.2.3.4.7.5 1.1l1.7.4v1.8l-1.7.4c-.1.4-.3.8-.5 1.1l.9 1.5-1.3 1.3-1.5-.9c-.3.2-.7.4-1.1.5l-.4 1.7H7.6l-.4-1.7c-.4-.1-.8-.3-1.1-.5l-1.5.9-1.3-1.3.9-1.5c-.2-.3-.4-.7-.5-1.1l-1.7-.4V7.6l1.7-.4c.1-.4.3-.8.5-1.1l-.9-1.5 1.3-1.3 1.5.9c.3-.2.7-.4 1.1-.5l.4-1.7h1.8zM8.5 5.6a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8z"
        />
      </svg>
    </button>
  );
}

export function Panel({ title, onClose, onReset, resetLabel, closeLabel, children }: { title: string; onClose: () => void; onReset: () => void; resetLabel: string; closeLabel: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    const down = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (ref.current && target && !ref.current.contains(target) && !(target instanceof Element && target.closest('[data-testid="window-gear"]'))) onClose();
    };
    window.addEventListener('keydown', key);
    window.addEventListener('pointerdown', down, true);
    return () => {
      window.removeEventListener('keydown', key);
      window.removeEventListener('pointerdown', down, true);
    };
  }, [onClose]);
  return (
    <div ref={ref} className={s.panel} role="dialog" aria-label={title} data-testid="window-settings">
      <div className={s.head}>
        <span className={s.title}>{title}</span>
        <button type="button" className={s.link} onClick={onReset}>
          {resetLabel}
        </button>
        <button type="button" className={s.close} onClick={onClose} aria-label={closeLabel} title={closeLabel}>
          ×
        </button>
      </div>
      <div className={s.rows}>{children}</div>
    </div>
  );
}

export function Row({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <div className={s.row}>
      <span className={s.label}>{label}</span>
      <div className={s.control}>
        {children}
        {hint ? <span className={s.hint}>{hint}</span> : null}
      </div>
    </div>
  );
}

export function Chips<T extends string | number>({ value, options, onChange, label, testId }: { value: T; options: readonly Readonly<{ value: T; label: string; title?: string }>[]; onChange: (next: T) => void; label: string; testId?: string }) {
  return (
    <div className={s.chips} role="radiogroup" aria-label={label} data-testid={testId}>
      {options.map((o) => (
        <button key={String(o.value)} type="button" role="radio" aria-checked={o.value === value} className={s.chip} title={o.title} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (next: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} className={s.toggle} onClick={() => onChange(!checked)}>
      <span className={s.knob} />
    </button>
  );
}

/** An amount typed by hand: kept as typed while the field is in use, taken when it reads as a number within its bounds. */
export function Amount({ value, onChange, min, max, label, prefix, suffix, testId }: { value: number; onChange: (next: number) => void; min: number; max: number; label: string; prefix?: string; suffix?: string; testId?: string }) {
  const id = useId();
  const [text, setText] = useState(String(value));
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    if (!editing) setText(String(value));
  }, [value, editing]);
  const take = (raw: string) => {
    const n = Number(raw.replace(/[\s,_]/g, ''));
    if (Number.isFinite(n) && n >= min && n <= max) onChange(n);
  };
  return (
    <label className={s.amount} htmlFor={id}>
      {prefix ? <span className={s.affix}>{prefix}</span> : null}
      <input
        id={id}
        className={s.input}
        inputMode="decimal"
        aria-label={label}
        value={text}
        data-testid={testId}
        onFocus={() => setEditing(true)}
        onBlur={() => {
          setEditing(false);
          take(text);
        }}
        onChange={(e) => {
          setText(e.target.value);
          take(e.target.value);
        }}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      />
      {suffix ? <span className={s.affix}>{suffix}</span> : null}
    </label>
  );
}

