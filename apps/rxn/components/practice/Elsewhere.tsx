'use client';

import { useT } from '@/i18n/client';
import { startPractice } from '@/lib/practice/engine';
import s from './practice.module.css';

/** Practice runs in another tab of this browser: this one stands by, and can take it back. */
export function Elsewhere() {
  const t = useT('practice');
  return (
    <div className={s.enter}>
      <p className={s.quiet}>{t('pill.elsewhereLine')}</p>
      <button type="button" className={s.ghost} onClick={() => startPractice()}>
        {t('pill.here')}
      </button>
    </div>
  );
}
