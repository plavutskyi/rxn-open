'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import s from './pop.module.css';

/** How far the panel keeps from its button and from the screen's edge. */
const GAP = 6;
const EDGE = 8;

/**
 * A button that opens a small panel under it — the browser's own popover: drawn over the whole page, so a row that
 * scrolls sideways never cuts it; a tap elsewhere and Escape close it, as does a scroll or a resize under it.
 * `button` — what the button shows; `label` — its name to a screen reader; `active` — the button marked as on;
 * `align` — the panel's edge under the button's (`end`: their right edges meet).
 */
export function Pop({ label, button, children, active = false, align = 'end', className, data }: { label: string; button: ReactNode; children: (close: () => void) => ReactNode; active?: boolean; align?: 'start' | 'end'; className?: string; data?: string }) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  /* Placed under its button each time it opens, kept on the screen. */
  const place = () => {
    const b = trigger.current?.getBoundingClientRect();
    const p = panel.current;
    if (!b || !p) return;
    const width = p.offsetWidth;
    const left = align === 'end' ? b.right - width : b.left;
    p.style.left = `${Math.max(EDGE, Math.min(left, window.innerWidth - width - EDGE))}px`;
    p.style.top = `${b.bottom + GAP}px`;
    p.style.maxHeight = `${Math.max(160, window.innerHeight - b.bottom - GAP - EDGE)}px`;
  };

  useEffect(() => {
    const p = panel.current;
    if (!p) return;
    const toggled = (event: Event) => {
      const now = (event as ToggleEvent).newState === 'open';
      setOpen(now);
      if (now) place();
    };
    p.addEventListener('toggle', toggled);
    return () => p.removeEventListener('toggle', toggled);
  });

  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      if (event.type === 'scroll' && panel.current?.contains(event.target as Node)) return;
      panel.current?.hidePopover?.();
    };
    window.addEventListener('scroll', close, { capture: true, passive: true });
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('scroll', close, { capture: true });
      window.removeEventListener('resize', close);
    };
  }, [open]);

  const close = () => panel.current?.hidePopover?.();
  return (
    <>
      <button
        ref={trigger}
        type="button"
        className={`${s.trigger} ${active || open ? s.on : ''} ${className ?? ''}`}
        aria-label={label}
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={id}
        popoverTarget={id}
        data-pop={data}
      >
        {button}
      </button>
      <div ref={panel} id={id} popover="auto" className={s.panel} role="dialog" aria-label={label}>
        {children(close)}
      </div>
    </>
  );
}
