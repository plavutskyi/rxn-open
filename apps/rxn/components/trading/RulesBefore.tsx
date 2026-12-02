'use client';

import { useEffect, useState } from 'react';
import type { IntentOrder, IntentSpec } from '../../engine/intent.ts';
import type { PerpAccount } from '../../engine/info.ts';
import type { VenueNote } from '../../engine/venue-order.ts';
import { useT } from '@/i18n/client';
import { VENUE_RULES } from '@/lib/network';
import { useTrading } from '@/lib/trading/store';
import { heldIn } from '@/lib/trading/tools/tools';
import { noteWords } from '@/lib/venue-rules/words';
import s from './trading.module.css';

/** How long the ticket waits for the orders to settle before it asks the rules: a figure typed is not a read each key. */
const ASK_AFTER_MS = 400;

/**
 * What Hyperliquid's own rules will do to the ticket's order (`RXN_VENUE_RULES`), said before it goes: «goes as
 * reduce-only» and why, or the rule that refuses it. Asked of the trade tools (`venueNotes`) with the position the page
 * already holds — nothing is signed and, for an order that only reduces, nothing is read. Without the rules it draws
 * nothing and asks nothing.
 */
export function RulesBefore({ orders, grouping, coin, account }: Readonly<{ orders: readonly IntentOrder[] | null | undefined; grouping: Extract<IntentSpec, { kind: 'place' }>['grouping'] | undefined; coin: string; account: PerpAccount | null }>) {
  const t = useT('venueRules');
  const [said, setSaid] = useState<Readonly<{ key: string; ok: boolean; notes: readonly VenueNote[] }> | null>(null);
  const key = orders ? orders.map((o) => `${o.coin}:${o.isBuy ? 'b' : 's'}:${o.size}:${o.reduceOnly ? 'r' : ''}`).join('|') : '';
  useEffect(() => {
    if (!VENUE_RULES || !orders || orders.length === 0 || !grouping) return;
    let gone = false;
    const timer = setTimeout(() => {
      const tools = useTrading.getState().tools();
      void tools
        ?.venueNotes(orders, grouping, heldIn(account, coin))
        .then((r) => !gone && setSaid(r ? { key, ...r } : null))
        .catch(() => undefined);
    }, ASK_AFTER_MS);
    return () => {
      gone = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the orders by what they are, not by their object
  }, [key, grouping, coin, account]);
  if (!VENUE_RULES || !said || said.key !== key) return null;
  const words = [...new Set(said.notes.filter((n) => !said.ok || n.send === 'reduceOnly' || n.leg !== undefined).map((n) => noteWords(n, t)))];
  if (words.length === 0) return null;
  return (
    <p className={said.ok ? s.flip : s.why} role="note" data-testid="ticket-venue-rules">
      {words.join(' ')}
    </p>
  );
}
