'use client';

import { useEffect, useState } from 'react';
import { useT } from '@/i18n/client';
import { bindable, deskKeyLabel, DOM_HOLDS, DOM_KEY_ACTIONS, useDomKeys, type DomKeyAction } from './dom-keys';
import s from './desk.module.css';

/**
 * The desk's keys as a list: each action with its key — a click on the key, then a key, changes it; Backspace takes it
 * away, Esc leaves it. A key the browser or the system takes for itself is not taken (`dom-keys.ts`). It stands in the
 * desk's «Keys» and in the terminal's own list of keys (`?`), so a person changes them in either place.
 */
export function DomKeysList({ editable = true }: { editable?: boolean }) {
  const t = useT('dom');
  const keys = useDomKeys((st) => st.keys);
  const [binding, setBinding] = useState<DomKeyAction | null>(null);
  const [refused, setRefused] = useState(false);
  useEffect(() => useDomKeys.getState().load(), []);
  /* A key held with the click says so: «V + click». */
  const capOf = (action: DomKeyAction) => (DOM_HOLDS.includes(action) && keys[action] ? t('keys.held', { key: deskKeyLabel(keys[action]) }) : deskKeyLabel(keys[action]));
  useEffect(() => {
    if (!binding) return;
    const press = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.code === 'Escape') return setBinding(null);
      if (event.code === 'Backspace' || event.code === 'Delete') {
        useDomKeys.getState().bind(binding, null);
        return setBinding(null);
      }
      if (/^(Shift|Control|Alt|Meta)/.test(event.code)) return;
      if (!bindable({ code: event.code, ctrl: event.ctrlKey, alt: event.altKey, meta: event.metaKey, shift: event.shiftKey })) return setRefused(true);
      useDomKeys.getState().bind(binding, event.code);
      setRefused(false);
      setBinding(null);
    };
    window.addEventListener('keydown', press, true);
    return () => window.removeEventListener('keydown', press, true);
  }, [binding]);
  return (
    <div className={s.keysBox} data-testid="dom-keys">
      <ul className={s.keysList}>
        {DOM_KEY_ACTIONS.map((action) => (
          <li key={action}>
            <span>{t(`keys.action.${action}`)}</span>
            {editable ? (
              <button
                type="button"
                className={s.keyCap}
                aria-pressed={binding === action}
                aria-label={t('keys.change', { action: t(`keys.action.${action}`), key: deskKeyLabel(keys[action]) })}
                onClick={() => {
                  setRefused(false);
                  setBinding(binding === action ? null : action);
                }}
              >
                {binding === action ? t('keys.press') : capOf(action)}
              </button>
            ) : (
              <span className={s.keyCap}>{capOf(action)}</span>
            )}
          </li>
        ))}
      </ul>
      {refused ? <p className={s.keysNote}>{t('keys.refused')}</p> : null}
      {editable ? (
        <button type="button" className={s.textBtn} onClick={() => useDomKeys.getState().reset()}>
          {t('keys.defaults')}
        </button>
      ) : null}
    </div>
  );
}

/** The desk's keys as a section of the terminal's own list (`?`): a head and the list, changed in place. */
export function DomKeysSection({ headClass }: { headClass?: string }) {
  const t = useT('dom');
  return (
    <>
      <p className={headClass}>{t('keys.desk')}</p>
      <DomKeysList />
    </>
  );
}
