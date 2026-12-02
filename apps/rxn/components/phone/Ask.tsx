'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';
import s from './phone.module.css';

/**
 * One question before an act, where the trading code is not — Demo's close from the position's strip, for a
 * build that does not trade has Demo too: a real modal dialog (`showModal`), so the keyboard and a screen reader stay
 * inside it; Escape and «Back» close it, the act is one button. It opens on «Back»: an Enter pressed twice on the key
 * that asked it never closes the position. Dressed as the trading code's own question (`../trading/Confirm.tsx`): a
 * close asks alike in Demo and in Live.
 */
export function Ask({ open, title, children, act, back, onAct, onClose }: { open: boolean; title: string; children: ReactNode; act: string; back: string; onAct: () => void; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  const backButton = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = box.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      backButton.current?.focus();
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog ref={box} className={s.ask} aria-labelledby={titleId} onClose={onClose}>
      {open && (
        <div className={s.askBody}>
          <h2 id={titleId} className={s.askTitle}>
            {title}
          </h2>
          <p className={s.askText}>{children}</p>
          <div className={s.askActions}>
            <button ref={backButton} type="button" className={s.askBack} onClick={onClose}>
              {back}
            </button>
            <button type="button" className={s.askAct} onClick={onAct}>
              {act}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
