'use client';

import { useT } from '@/i18n/client';
import { Info } from '../../Info';
import m from './mine.module.css';

/**
 * AGG's made-up money, said quietly beside its figures: one word, «Paper», on a row and by a sum — while the
 * positions were read on AGG's paper trading, or in money not known to be real. By a sum (`long`) what it means is behind
 * «i»; on a row the word's title says it.
 */
export function Paper({ long = false }: { long?: boolean }) {
  const t = useT('predictMine');
  return (
    <span className={m.paper} title={long ? undefined : t('paper.about')} data-testid="mine-paper">
      {t('paper.tag')}
      {long && (
        <Info label={t('paper.tag')} align="end">
          {t('paper.about')}
        </Info>
      )}
    </span>
  );
}
