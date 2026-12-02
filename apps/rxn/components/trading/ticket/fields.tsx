'use client';

import { useId, useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';
import { typing } from '@/lib/trading/form';
import s from '../trading.module.css';

/** The ticket's own controls: a row of choices, a figure typed, a box to tick — every form of the ticket draws with these. */

/**
 * A row of choices that its block cannot hold on one line goes on to more lines (`.seg` wraps; a choice never shrinks
 * under its words): there its choices are shared evenly — three and two, two and two, never four and one alone. The
 * natural lines are counted at each width, and the row keeps the even share only where it takes no more lines than they.
 * Laid out before the row is painted; again when its width changes or a font arrives.
 */
function useEvenLines(row: RefObject<HTMLDivElement | null>, words: string) {
  useLayoutEffect(() => {
    const el = row.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const share = (perLine: number | null) => {
      if (perLine === null) {
        delete el.dataset.perLine;
        el.style.removeProperty('--per-line');
        return;
      }
      el.dataset.perLine = String(perLine);
      el.style.setProperty('--per-line', String(perLine));
    };
    const lines = () => new Set(Array.from(el.children, (child) => (child as HTMLElement).offsetTop)).size;
    const even = () => {
      share(null);
      const natural = lines();
      if (natural < 2) return;
      share(Math.ceil(el.children.length / natural));
      if (lines() > natural) share(null);
    };
    even();
    let width = el.clientWidth;
    let frame = 0;
    /* Its own lines change its height alone: only a new width is shared again, in the next frame — never in a loop. */
    const resize = new ResizeObserver(() => {
      if (el.clientWidth === width) return;
      width = el.clientWidth;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(even);
    });
    resize.observe(el);
    const fonts = typeof document.fonts?.addEventListener === 'function' ? document.fonts : null;
    fonts?.addEventListener('loadingdone', even);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      fonts?.removeEventListener('loadingdone', even);
    };
  }, [row, words]);
}

export function Seg<T extends string | number | boolean>({ label, items, value, onChange, disabled, testId }: { label: string; items: readonly (readonly [T, string])[]; value: T; onChange: (v: T) => void; disabled?: (v: T) => boolean; testId?: string }) {
  const row = useRef<HTMLDivElement>(null);
  useEvenLines(row, items.map(([, name]) => name).join('\n'));
  return (
    <div ref={row} className={s.seg} role="group" aria-label={label} data-testid={testId}>
      {items.map(([id, name]) => (
        <button key={String(id)} type="button" aria-pressed={value === id} className={s.segItem} disabled={disabled?.(id)} data-value={String(id)} onClick={() => onChange(id)}>
          {name}
        </button>
      ))}
    </div>
  );
}

/**
 * A figure typed: its label names the input, in sight — but where the switch right above it already says the same word
 * («Margin», «Size»), for a screen reader alone (`echoes`), so the word stands once. A size by risk keeps its own word in
 * sight: the switch says «Risk», the field «Can lose». The unit switch and «Mid» stand beside it, outside the label.
 */
export function Field({ label, value, onChange, unit, hint, placeholder, end, amount = false, echoes = false, testId }: { label: string; value: string; onChange: (v: string) => void; unit?: ReactNode; hint?: string | null; placeholder?: string; end?: ReactNode; amount?: boolean; echoes?: boolean; testId?: string }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className={s.field} onClick={(e) => e.target === e.currentTarget && input.current?.focus()}>
      <label htmlFor={id} className={echoes ? 'sr-only' : s.fieldLabel}>
        {label}
      </label>
      <input ref={input} id={id} inputMode="decimal" autoComplete="off" spellCheck={false} placeholder={placeholder} value={value} data-ticket-amount={amount ? '' : undefined} data-testid={testId} onChange={(e) => onChange(typing(e.target.value))} />
      {hint && <span className={s.hint}>{hint}</span>}
      {unit && <span className={s.unit}>{unit}</span>}
      {end}
    </div>
  );
}

export function Check({ checked, onChange, children, fixed, testId }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode; fixed?: string; testId?: string }) {
  return (
    <label className={s.check} title={fixed}>
      <input type="checkbox" checked={checked} disabled={fixed !== undefined} data-testid={testId} onChange={(e) => onChange(e.target.checked)} />
      <span>{children}</span>
    </label>
  );
}
