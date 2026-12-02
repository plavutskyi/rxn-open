'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';
import { useTradeT } from './hooks';
import s from './trading.module.css';

/**
 * A question before an action that cannot be taken back — «Panic», an order from the chart or the book without
 * one-click: a real modal dialog (`showModal`), so the keyboard and a screen reader stay inside it; Escape and «Back»
 * close it, the action is one button. `backFirst` — the question about a close: it opens on «Back», so an Enter
 * pressed twice on the key that asked it never closes the position.
 */
export function Confirm({ open, title, children, act, danger = false, busy = false, backFirst = false, onAct, onClose }: { open: boolean; title: string; children: ReactNode; act: string; danger?: boolean; busy?: boolean; backFirst?: boolean; onAct: () => void; onClose: () => void }) {
  const t = useTradeT();
  const box = useRef<HTMLDialogElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const actRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = box.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      /* Focused here rather than left to the dialog, whose own choice is whichever button comes first — and once it is
         shown: a button focused before the dialog opens loses it, and the focus would stay on the page behind. */
      (backFirst ? back : actRef).current?.focus();
    }
    if (!open && dialog.open) dialog.close();
  }, [open, backFirst]);
  return (
    <dialog ref={box} className={s.dialog} aria-labelledby={titleId} onClose={onClose}>
      {open && (
        <div className={s.dialogBody}>
          <h2 id={titleId} className={s.dialogTitle}>
            {title}
          </h2>
          <div className={s.dialogText}>{children}</div>
          <div className={s.dialogActions}>
            <button ref={back} type="button" className={s.back} onClick={onClose}>
              {t('confirm.back')}
            </button>
            <button ref={actRef} type="button" className={`${s.act} ${danger ? s.actDanger : ''}`} disabled={busy} onClick={onAct} autoFocus={!backFirst}>
              {act}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
