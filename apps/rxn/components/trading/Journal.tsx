'use client';

import { useMemo } from 'react';
import { receiptsOf, type Receipt } from '../../engine/receipt.ts';
import { useAlgoRuns } from '@/lib/portfolio/algo-runs';
import { liveReceiptFills, openIds, useReceipts } from '@/lib/portfolio/receipts';
import { useTrading } from '@/lib/trading/store';
import { FILLS_SERVED, JournalLists, useDeskPrice, useNow } from '../portfolio/Journal';

/**
 * The connected account's receipts: its fills, read with the account, set against the promises this device kept
 * at each press (`lib/trading/store.ts` `place`). Read only.
 */
export function useLiveReceipts(): readonly Receipt[] | null {
  const fills = useTrading((st) => st.fills);
  const orders = useTrading((st) => st.orders);
  const owner = useTrading((st) => st.owner);
  const promises = useReceipts((st) => st.promises);
  const now = useNow();
  return useMemo(() => {
    if (!fills || !owner) return null;
    const from = fills.length >= FILLS_SERVED ? Math.min(...fills.map((f) => f.time)) : null;
    return receiptsOf({ promises, fills: liveReceiptFills(fills), place: 'live', account: owner, now: Math.max(now, Date.now()), from, open: openIds(orders) });
  }, [fills, orders, owner, promises, now]);
}

/**
 * The terminal's Journal on a build that trades: every receipt of the connected account, newest first — and every run of
 * its algorithms kept on this device, from the same fills.
 */
export default function Journal() {
  const receipts = useLiveReceipts();
  const fills = useTrading((st) => st.fills);
  const owner = useTrading((st) => st.owner);
  const runs = useAlgoRuns((st) => st.runs);
  const read = useMemo(() => (fills ? liveReceiptFills(fills) : []), [fills]);
  const price = useDeskPrice();
  return <JournalLists receipts={receipts ?? []} runs={runs} fills={read} place="live" account={owner} from={fills && fills.length >= FILLS_SERVED ? Math.min(...fills.map((f) => f.time)) : null} price={price} compact />;
}
