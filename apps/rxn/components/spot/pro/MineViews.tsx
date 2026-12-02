'use client';

import type { ReactNode } from 'react';
import { holdingFigures, isSmallBalance } from '../../../engine/spot-holdings.ts';
import { useFormat, useT } from '@/i18n/client';
import { formatPrice } from '@/lib/market/hyperliquid';
import { useSpotDesk } from '@/lib/spot/desk';
import { coinDigits } from '@/lib/spot/digits';
import type { SpotOrderStatus } from '@/lib/spot/account';
import type { ListedPair } from '@/lib/spot/list';
import { Info } from '../../Info';
import s from './pro.module.css';

/**
 * What the account holds and did on spot, as tables — the same for a live account and for practice: the
 * balances with their value, average buy and result; the open orders with their Cancel; the trades and the orders as
 * they ended; and the transfers' own rows. Every figure is the engine's (`engine/spot-holdings.ts`); the rows come from
 * whoever holds the account.
 */

/** A token held, as the balances read it: its pair on the list (to price it, and to buy or sell it), its total and cost. */
export type Held = Readonly<{ token: string; pair: ListedPair | null; total: number; free: number; cost: number | null; price: number | null; dollar: boolean }>;

/** A balance's row: the token, its figures. */
type BalanceRow = Held & ReturnType<typeof holdingFigures> & Readonly<{ name: string }>;

/** A resting order. */
export type OpenRow = Readonly<{ id: number; pair: ListedPair | null; coin: string; side: 'buy' | 'sell'; price: number; size: number; filled: number; time: number; cancelling?: boolean }>;

/** A trade. */
export type TradeRow = Readonly<{ id: string; pair: ListedPair | null; coin: string; side: 'buy' | 'sell'; price: number; size: number; value: number; fee: number | null; pnl: number | null; time: number }>;

/** An order as it ended. */
export type PastRow = Readonly<{ id: number; pair: ListedPair | null; coin: string; side: 'buy' | 'sell'; type: string; price: number; size: number; filled: number; status: SpotOrderStatus; time: number }>;

const nameOf = (pair: ListedPair | null, fallback: string) => pair?.name ?? fallback;

/** Opens the ticket on a pair with a side: the pair chosen, the side handed over — on a phone, the ticket opened. */
export function handTo(pair: ListedPair, side: 'buy' | 'sell', choose: (pair: ListedPair) => void, phone: boolean) {
  choose(pair);
  useSpotDesk.getState().hand({ side }, phone);
}

/** The time of a row: the clock today, the day before. */
function useWhen(): (ms: number) => string {
  const f = useFormat();
  return (ms) => {
    const day = new Date(ms).toDateString() === new Date().toDateString();
    return f.date(ms, day ? { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: undefined } : { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: undefined });
  };
}

export function BalancesView({ held, choose, phone = false, empty }: { held: readonly Held[]; choose: (pair: ListedPair) => void; phone?: boolean; empty?: ReactNode }) {
  const t = useT('spot');
  const f = useFormat();
  const hideSmall = useSpotDesk((st) => st.hideSmall);
  const usd = (v: number) => f.usd(v, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const rows: BalanceRow[] = held
    .map((h) => ({ ...h, name: h.dollar ? h.token : nameOf(h.pair, h.token), ...holdingFigures({ total: h.total, entryNtl: h.cost, price: h.price, dollar: h.dollar }) }))
    .filter((r) => r.total > 0 && (!hideSmall || !isSmallBalance(r.value, r.total)))
    .sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
  const toggle = (
    <label className={s.hideSmall}>
      <input type="checkbox" checked={hideSmall} onChange={(e) => useSpotDesk.getState().setHideSmall(e.target.checked)} data-testid="spot-hide-small" />
      {t('mine.hideSmall')}
    </label>
  );
  if (empty) return <>{empty}</>;
  return (
    <div className={s.tableBox} data-testid="spot-balances">
      <div className={s.tableTools}>{toggle}</div>
      {rows.length === 0 ? (
        <p className={s.quiet}>{t('mine.noBalances')}</p>
      ) : (
        <table className={`${s.table} ${phone ? s.tablePhone : ''}`}>
          <thead>
            <tr>
              <th>{t('mine.coin')}</th>
              <th>{t('mine.total')}</th>
              <th>{t('mine.value')}</th>
              {!phone && (
                <th>
                  {t('mine.avg')}{' '}
                  <Info label={t('mine.avgLabel')} align="start" side="below">
                    {t('mine.avgText')}
                  </Info>
                </th>
              )}
              <th>{t('mine.pnl')}</th>
              <th aria-label={t('mine.actions')} />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.token} data-testid={`spot-balance-${r.name}`}>
                <td>
                  <b>{r.name}</b>
                </td>
                <td>{f.number(r.total, r.dollar ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : coinDigits(r.total, r.pair?.szDecimals ?? 4))}</td>
                <td>{r.value !== null ? usd(r.value) : '—'}</td>
                {!phone && <td>{r.average !== null && r.pair ? formatPrice(r.average, r.pair.pxSz) : '—'}</td>}
                <td className={r.pnl === null ? '' : r.pnl < 0 ? s.down : s.up}>
                  {r.pnl !== null && r.pnlShare !== null ? (
                    <>
                      {r.pnl < 0 ? '−' : '+'}
                      {usd(Math.abs(r.pnl))}
                      <small> {f.percent(r.pnlShare, { maximumFractionDigits: 2, signDisplay: 'exceptZero' })}</small>
                    </>
                  ) : (
                    '—'
                  )}
                </td>
                <td className={s.rowActs}>
                  {r.pair && !r.dollar && (
                    <>
                      <button type="button" className={`${s.act} ${s.actBuy}`} onClick={() => handTo(r.pair!, 'buy', choose, phone)}>
                        {t('mine.buy')}
                      </button>
                      <button type="button" className={`${s.act} ${s.actSell}`} onClick={() => handTo(r.pair!, 'sell', choose, phone)}>
                        {t('mine.sell')}
                      </button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

export function OrdersView({ rows, onCancel, phone = false }: { rows: readonly OpenRow[]; onCancel: (row: OpenRow) => void; phone?: boolean }) {
  const t = useT('spot');
  const f = useFormat();
  const when = useWhen();
  if (rows.length === 0) return <p className={s.quiet} data-testid="spot-orders-empty">{t('mine.noOrders')}</p>;
  return (
    <div className={s.tableBox} data-testid="spot-orders">
      <table className={`${s.table} ${phone ? s.tablePhone : ''}`}>
        <thead>
          <tr>
            <th>{t('mine.pair')}</th>
            <th>{t('mine.side')}</th>
            <th>{t('mine.price')}</th>
            <th>{t('mine.amount')}</th>
            {!phone && <th>{t('mine.filled')}</th>}
            {!phone && <th>{t('mine.time')}</th>}
            <th aria-label={t('mine.cancel')} />
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>
                <b>{nameOf(r.pair, r.coin)}</b>
                {r.pair && <small>/{r.pair.quote}</small>}
              </td>
              <td className={r.side === 'buy' ? s.up : s.down}>{t(`mine.${r.side}`)}</td>
              <td>{r.pair ? formatPrice(r.price, r.pair.pxSz) : r.price}</td>
              <td>{f.number(r.size, { maximumFractionDigits: Math.max(0, r.pair?.szDecimals ?? 4) })}</td>
              {!phone && <td>{f.percent(r.size > 0 ? r.filled / r.size : 0, { maximumFractionDigits: 0 })}</td>}
              {!phone && <td>{when(r.time)}</td>}
              <td className={s.rowActs}>
                <button type="button" className={s.act} disabled={r.cancelling} onClick={() => onCancel(r)} data-testid={`spot-cancel-${r.id}`}>
                  {t('mine.cancel')}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function TradesView({ rows, phone = false }: { rows: readonly TradeRow[]; phone?: boolean }) {
  const t = useT('spot');
  const f = useFormat();
  const when = useWhen();
  const usd = (v: number) => f.usd(v, { minimumFractionDigits: 2, maximumFractionDigits: v !== 0 && Math.abs(v) < 0.01 ? 4 : 2 });
  if (rows.length === 0) return <p className={s.quiet} data-testid="spot-trades-empty">{t('mine.noTrades')}</p>;
  return (
    <div className={s.tableBox} data-testid="spot-history-trades">
      <table className={`${s.table} ${phone ? s.tablePhone : ''}`}>
        <thead>
          <tr>
            <th>{t('mine.pair')}</th>
            <th>{t('mine.side')}</th>
            <th>{t('mine.price')}</th>
            <th>{t('mine.amount')}</th>
            {!phone && <th>{t('mine.value')}</th>}
            {!phone && <th>{t('mine.fee')}</th>}
            <th>{t('mine.time')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>
                <b>{nameOf(r.pair, r.coin)}</b>
                {r.pair && <small>/{r.pair.quote}</small>}
              </td>
              <td className={r.side === 'buy' ? s.up : s.down}>{t(`mine.${r.side}`)}</td>
              <td>{r.pair ? formatPrice(r.price, r.pair.pxSz) : r.price}</td>
              <td>{f.number(r.size, { maximumFractionDigits: Math.max(0, r.pair?.szDecimals ?? 4) })}</td>
              {!phone && <td>{usd(r.value)}</td>}
              {!phone && <td>{r.fee !== null ? usd(r.fee) : '—'}</td>}
              <td>{when(r.time)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function PastView({ rows, phone = false }: { rows: readonly PastRow[]; phone?: boolean }) {
  const t = useT('spot');
  const f = useFormat();
  const when = useWhen();
  if (rows.length === 0) return <p className={s.quiet}>{t('mine.noPast')}</p>;
  return (
    <div className={s.tableBox} data-testid="spot-history-orders">
      <table className={`${s.table} ${phone ? s.tablePhone : ''}`}>
        <thead>
          <tr>
            <th>{t('mine.pair')}</th>
            <th>{t('mine.side')}</th>
            <th>{t('mine.price')}</th>
            {!phone && <th>{t('mine.amount')}</th>}
            {!phone && <th>{t('mine.filled')}</th>}
            <th>{t('mine.statusHead')}</th>
            {!phone && <th>{t('mine.time')}</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>
                <b>{nameOf(r.pair, r.coin)}</b>
                {r.pair && <small>/{r.pair.quote}</small>}
              </td>
              <td className={r.side === 'buy' ? s.up : s.down}>{t(`mine.${r.side}`)}</td>
              <td>{r.pair ? formatPrice(r.price, r.pair.pxSz) : r.price}</td>
              {!phone && <td>{f.number(r.size, { maximumFractionDigits: Math.max(0, r.pair?.szDecimals ?? 4) })}</td>}
              {!phone && <td>{f.percent(r.size > 0 ? r.filled / r.size : 0, { maximumFractionDigits: 0 })}</td>}
              <td>{t(`mine.status.${r.status}`)}</td>
              {!phone && <td>{when(r.time)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * What a guest sees in place of empty tables: one row as it will look — clearly an example — and one action. Never a
 * zero and never an empty table.
 */
export function ExampleRows({ action, line }: { action: ReactNode; line: string }) {
  const t = useT('spot');
  const f = useFormat();
  return (
    <div className={s.example} data-testid="spot-example">
      <table className={s.table} aria-hidden="true">
        <thead>
          <tr>
            <th>{t('mine.coin')}</th>
            <th>{t('mine.total')}</th>
            <th>{t('mine.value')}</th>
            <th>{t('mine.avg')}</th>
            <th>{t('mine.pnl')}</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <b>BTC</b> <span className={s.exampleTag}>{t('mine.example')}</span>
            </td>
            <td>{f.number(0.0125)}</td>
            <td>{f.usd(1_250, { minimumFractionDigits: 2 })}</td>
            <td>{f.number(96_000)}</td>
            <td className={s.up}>+{f.usd(50, { minimumFractionDigits: 2 })}</td>
          </tr>
        </tbody>
      </table>
      <div className={s.exampleAct}>
        <p>{line}</p>
        {action}
      </div>
    </div>
  );
}
