'use client';

import { Hex } from './parts';
import { useWords } from './words';
import s from './hub.module.css';

/** A tab that opens later: what it will be, in a line, marked Soon — never a figure in its place. */
export function Soon({ kind }: { kind: 'vaults' | 'agents' | 'perps' }) {
  const t = useWords();
  return (
    <div className={`${s.card} ${s.soonCard}`}>
      <span className={s.logo}>
        <Hex size={26} />
      </span>
      <h2>{t(`soon.${kind}.title`)}</h2>
      <p>{t(`soon.${kind}.line`)}</p>
      <span className={s.soon}>{t('soon.badge')}</span>
    </div>
  );
}
