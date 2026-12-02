'use client';

import { useEffect, useState } from 'react';
import { formatPrice } from '@/lib/market/hyperliquid';
import { useMarket } from '@/lib/market/store';
import { guardNote } from '@/lib/pwa/notes';
import { notify } from '@/lib/pwa/notify';
import { closedSide, historyRows, newGuardCloses, type HistoryFill, type HistoryRow } from '@/lib/trading/history';
import { useTrading } from '@/lib/trading/store';
import { coinWord } from '@/lib/trading/words';
import { rich } from '@/i18n/rich';
import { useTradeT } from './hooks';
import { usd } from './parts';
import s from './trading.module.css';

/** How far this device's clock may run ahead of Hyperliquid's without a Guard's close going unsaid. */
const CLOCK_SLACK_MS = 120_000;

/** The Guard's orders among fills the page already holds. */
const heldGuards = (fills: readonly HistoryFill[] | null): number[] => (fills ?? []).filter((f) => f.guard === true).map((f) => f.orderId);

/**
 * The Guard fired while the page was open: a line that stays until the person closes it — the market, the side,
 * the size, the price and the result — and the device's notification when the person turned them on, under
 * the same tag as the one said from the order gone, so it is said once. Read from the fills the page reads after what
 * is held changed: a Guard order with a fill since the page began to watch the account, said once, as the whole order —
 * one that fired before is in History and is never said.
 */
export function GuardFired() {
  const t = useTradeT();
  const [shown, setShown] = useState<HistoryRow | null>(null);
  const known = useMarket((st) => st.known);

  useEffect(() => {
    /* The first fills this account shows here — held at mount, or the first read after it — are what was: never said. After
       them, a Guard order with a fill since the page began to watch (Hyperliquid's clock against this device's, so with
       slack for a device a little fast) is said once. */
    let owner = useTrading.getState().owner;
    let since = Date.now() - CLOCK_SLACK_MS;
    let based = useTrading.getState().fills !== null;
    const said = new Set<number>(heldGuards(useTrading.getState().fills));
    return useTrading.subscribe((state, before) => {
      if (state.owner !== owner) {
        owner = state.owner;
        since = Date.now() - CLOCK_SLACK_MS;
        based = state.fills !== null;
        said.clear();
        for (const oid of heldGuards(state.fills)) said.add(oid);
        setShown(null);
      }
      if (!state.owner || !state.fills || state.fills === before.fills) return;
      if (!based) {
        based = true;
        for (const oid of heldGuards(state.fills)) said.add(oid);
        return;
      }
      const fired = newGuardCloses(since, said, state.fills);
      for (const row of fired) {
        said.add(row.orderId);
        void notify(guardNote({ coin: row.coin, side: closedSide(row), price: null, oid: row.orderId, filled: { size: row.size, price: row.price, pnl: row.closedPnl } }));
      }
      if (fired[0]) setShown(fired[0]);
      /* The rest of an order said one read earlier: the line grows to the whole order, said no second time. */
      else setShown((now) => (now ? (historyRows(state.fills!.filter((f) => f.guard === true && f.orderId === now.orderId))[0] ?? now) : now));
    });
  }, []);

  if (!shown) return null;
  const price = known[shown.coin] ? formatPrice(shown.price, known[shown.coin].szDecimals) : String(shown.price);
  return (
    <div className={s.guardFired} role="alert">
      <p>
        {rich(t('guardFired.line', { coin: coinWord(shown.coin), side: closedSide(shown), size: String(Number(shown.size.toFixed(8))), price, pnl: `${shown.closedPnl > 0 ? '+' : ''}${usd(shown.closedPnl)}` }), {
          head: (words) => <strong>{words}</strong>,
          pnl: (words) => <span className={shown.closedPnl < 0 ? s.short : s.long}>{words}</span>,
        })}
      </p>
      <p className={s.dim}>{t('guardFired.note')}</p>
      <button type="button" className={s.guardFiredClose} aria-label={t('guardFired.close')} onClick={() => setShown(null)}>
        ×
      </button>
    </div>
  );
}
