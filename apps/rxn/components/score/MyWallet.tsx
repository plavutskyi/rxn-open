'use client';

import { useHref, useT } from '@/i18n/client';
import { scorePath, shortAddress } from '@/lib/score/paths';
import { useAccount } from '../account/useAccount';
import a from '../account/page.module.css';
import s from './score.module.css';

/**
 * Under the trader score's field: «Use my wallet» once this browser has a wallet connected, or the account the
 * terminal had — straight to its numbers, nothing typed. Until then, or with none, the quiet hint of where one's own
 * address is. Asks the wallet silently (`useAccount`): nothing here connects, signs or reads the venue.
 */
export function MyWallet({ hint }: { hint: string | null }) {
  const t = useT('score');
  const href = useHref();
  const { whose } = useAccount();
  const mine = whose && whose.how !== 'lookup' ? whose.address : null;
  if (mine) {
    return (
      <a className={`${a.ghost} ${s.mine}`} href={href(scorePath(mine))}>
        {t('mine')} <small>{shortAddress(mine)}</small>
      </a>
    );
  }
  return hint ? (
    <p id="score-hint" className={s.hint}>
      {hint}
    </p>
  ) : null;
}
