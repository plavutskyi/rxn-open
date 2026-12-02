'use client';

import { useT } from '@/i18n/client';
import { marketName } from '@/lib/market/hyperliquid';
import { nameOf } from '@/lib/market/names';
import s from './delisted.module.css';

/**
 * A ticket's place for a market its venue delisted (`useDelisted`) — the live tickets' and Demo's alike: one line saying it no longer trades, in place of the
 * form — never a form counted on the last figures it had. A whole dex's list goes this way when every market of it is
 * delisted while the page is open.
 */
export function Delisted({ coin }: { coin: string }) {
  const t = useT('desk');
  return (
    <p className={s.delisted} role="status" data-testid="ticket-delisted">
      {t('delisted.ticket', { name: nameOf(coin) ?? marketName(coin) })}
    </p>
  );
}
