'use client';

import { useEffect, useId, useState, type ReactNode } from 'react';
import { useT } from '@/i18n/client';
import { useTrading } from '@/lib/trading/store';
import i from '../info.module.css';
import d from './deposit.module.css';

/**
 * The deposit window's «i»: the same «i» as everywhere, but the details open in the window's own flow, under their line —
 * a floating note would be cut off by the window, which scrolls.
 */
export function Detail({ label, line, children, className }: { label: string; line: ReactNode; children: ReactNode; className?: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className={className}>
      <p className={d.detailLine}>
        <span>{line}</span>
        <button type="button" className={i.i} aria-label={label} aria-expanded={open} aria-controls={id} onClick={() => setOpen((v) => !v)}>
          i
        </button>
      </p>
      {open && (
        <p id={id} className={d.detailText}>
          {children}
        </p>
      )}
    </div>
  );
}

/** The honest line: who holds the money on the way, and that RXN takes nothing — the details under «i». */
export function Honest({ children, about, label }: { children: ReactNode; about: ReactNode; label: string }) {
  return (
    <Detail className={d.honest} label={label} line={children}>
      {about}
    </Detail>
  );
}

/** Whether the trading store still follows this account — it keeps the address lower-cased, the wallet writes it checksummed. */
export function isOwner(owner: string): boolean {
  return useTrading.getState().owner === owner.toLowerCase();
}

/** «Copy» beside an address: the whole of it to the clipboard, «Copied» for a moment. */
export function Copy({ value, label }: { value: string; label: string }) {
  const t = useT('wallet');
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!done) return;
    const timer = setTimeout(() => setDone(false), 1_600);
    return () => clearTimeout(timer);
  }, [done]);
  return (
    <button
      type="button"
      className={d.copy}
      aria-label={label}
      onClick={() => {
        void navigator.clipboard?.writeText(value).then(
          () => setDone(true),
          () => undefined,
        );
      }}
    >
      {done ? t('common.copied') : t('common.copy')}
    </button>
  );
}

export function AddressBox({ value, label }: { value: string; label: string }) {
  return (
    <div className={d.address}>
      <code>{value}</code>
      <Copy value={value} label={label} />
    </div>
  );
}
