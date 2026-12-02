'use client';

import { useT } from '@/i18n/client';
import s from './windows.module.css';

/** A window whose market the venue does not list (yet): a calm line while the list is read, then why there is nothing. */
export function Waiting({ reading, line }: { reading: boolean; line: string }) {
  const t = useT('workspace');
  return (
    <div className={s.waiting} role="status">
      {reading ? <span className={s.pulse} aria-hidden="true" /> : null}
      <p>{reading ? t('market.reading') : line}</p>
    </div>
  );
}
