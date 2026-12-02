'use client';

import { useTrading } from '@/lib/trading/store';
import { TabCount } from '../phone/PositionStrip';
import { openCount, openFirst } from '../phone/strip';

/**
 * How many positions the live account holds on every market, beside a phone's «Positions» tab — the count the
 * positions' own tab writes (`./Positions.tsx`); nothing at nought. The panel is told what the account has open besides —
 * its orders and running TWAPs, the tab's other rows — so a tab with orders and no position opens raised, on
 * its orders.
 * Behind the trading door (`./door.tsx`).
 */
export default function PhoneCount() {
  const n = useTrading((st) => st.account?.positions.length ?? null);
  const open = useTrading((st) => openCount({ positions: st.account?.positions.length ?? null, orders: st.orders?.length ?? null, twaps: st.twaps?.filter((x) => x.running).length ?? null }));
  // The tab the positions open on: the orders, where there are orders and no position.
  const first = useTrading((st) => openFirst({ positions: st.account?.positions.length ?? null, orders: st.orders?.length ?? null, twaps: st.twaps?.filter((x) => x.running).length ?? null }));
  return <TabCount n={n ?? 0} open={open} first={first} known={n !== null} />;
}
