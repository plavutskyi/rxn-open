'use client';

import { useEffect } from 'react';
import { create } from 'zustand';
import { useT } from '@/i18n/client';
import { Info } from '../Info';
import s from './beginner.module.css';

const STORAGE_KEY = 'rxn.predictions.guide.v1';

/**
 * Whether the guide is closed: `null` until this browser's choice is read. A person's choice is kept in the browser;
 * without one, a desk shows the line and a phone keeps it closed — its first screen is the events. «More» opens it again.
 */
export const useGuide = create<{ hidden: boolean | null; read: () => void; hide: () => void; show: () => void }>((set) => ({
  hidden: null,
  read: () => {
    let dismissed: boolean;
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      dismissed = saved === '1' || (saved === null && window.innerWidth < 640);
    } catch {
      dismissed = window.innerWidth < 640;
    }
    set({ hidden: dismissed });
  },
  hide: () => {
    set({ hidden: true });
    try {
      localStorage.setItem(STORAGE_KEY, '1');
    } catch {
      /* private storage: closed for this visit */
    }
  },
  show: () => {
    set({ hidden: false });
    try {
      localStorage.setItem(STORAGE_KEY, '0');
    } catch {
      /* private storage: open for this visit */
    }
  },
}));

/**
 * How predictions work, in one line: Yes or No, the price is the chance, a right answer pays $1 a share. The
 * three steps behind its «i»; a × closes it for good. Drawn by the server where a desk is guessed — the line is there
 * from the first drawing, nothing jumps — and on a phone only once asked for.
 */
export function BeginnerStrip({ desk }: { desk: boolean }) {
  const t = useT('predictPro');
  const hidden = useGuide((st) => st.hidden);
  useEffect(() => {
    if (useGuide.getState().hidden === null) useGuide.getState().read();
  }, []);
  if (hidden ?? !desk) return null;
  return (
    <section className={s.strip} aria-label={t('beginner.toggle')} data-beginner-strip="">
      <span className={s.mark} aria-hidden="true">
        ?
      </span>
      <p className={s.line}>
        <b>{t('beginner.lead')}</b> <span>{t('beginner.line')}</span>
      </p>
      <Info label={t('beginner.toggle')} wide align="end">
        <span className={s.steps}>
          {([1, 2, 3] as const).map((n) => (
            <span key={n} className={s.step}>
              <b>{t(`beginner.step${n}Title`)}</b>
              <span>{t(`beginner.step${n}Body`)}</span>
            </span>
          ))}
        </span>
      </Info>
      <button type="button" className={s.close} onClick={() => useGuide.getState().hide()} aria-label={t('beginner.hide')} title={t('beginner.hide')} data-guide-close="">
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
          <path d="M4.5 4.5l7 7M11.5 4.5l-7 7" />
        </svg>
      </button>
    </section>
  );
}
