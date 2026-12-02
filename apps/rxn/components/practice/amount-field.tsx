'use client';

import { useId, useRef, type ReactNode } from 'react';
import { typing } from '@/lib/practice/typing';
import s from './practice.module.css';

/**
 * A figure typed in Demo's ticket: its label names the input, in sight — but where the switch right above it already says
 * the same word («Margin», «Size»), for a screen reader alone (`echoes`), so the word stands once, as in the live ticket.
 */
export function Field({
  label,
  value,
  onChange,
  unit,
  hint,
  placeholder,
  end,
  amount = false,
  echoes = false,
}: {
  amount?: boolean;
  /** The label says what the switch right above it says: for a screen reader alone, so the word stands once. */
  echoes?: boolean;
  label: string;
  value: string;
  onChange: (v: string) => void;
  unit?: ReactNode;
  hint?: string | null;
  placeholder?: string;
  end?: ReactNode;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className={s.field} onClick={(e) => e.target === e.currentTarget && input.current?.focus()}>
      <label htmlFor={id} className={echoes ? 'sr-only' : undefined}>
        {label}
      </label>
      <input ref={input} id={id} inputMode="decimal" autoComplete="off" spellCheck={false} placeholder={placeholder} value={value} data-ticket-amount={amount ? '' : undefined} onChange={(e) => onChange(typing(e.target.value))} />
      {hint && <span className={s.hint}>{hint}</span>}
      {unit && <span className={s.unit}>{unit}</span>}
      {end}
    </div>
  );
}
