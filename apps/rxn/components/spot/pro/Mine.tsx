'use client';

import { useState, type ReactNode } from 'react';
import { useFormat, useT } from '@/i18n/client';
import { useSpotDesk } from '@/lib/spot/desk';
import type { ListedPair } from '@/lib/spot/list';
import { SpotProDoor } from '../../trading/door';
import s from './pro.module.css';

/**
 * Under the chart: Balances · Open orders · History · Transfers — the live account's or the paper account's in
 * practice, both through the door to trading code (the page stands only in a build that trades spot). On a phone the same
 * four, under «Mine».
 */

export const MINE_TABS = ['balances', 'orders', 'history', 'transfers'] as const;
export type MineTab = (typeof MINE_TABS)[number];

export function Mine({ list, choose, phone = false }: { list: readonly ListedPair[]; choose: (pair: ListedPair) => void; phone?: boolean }) {
  const t = useT('spot');
  const mode = useSpotDesk((st) => st.mode);
  const [tab, setTab] = useState<MineTab>('balances');
  return (
    <section className={`${s.mine} ${phone ? s.minePhone : ''}`} aria-label={t('mine.label')} data-testid="spot-mine">
      <div className={s.tabs} role="tablist" aria-label={t('mine.label')}>
        {MINE_TABS.map((key) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} className={s.tab} onClick={() => setTab(key)} data-testid={`spot-tab-${key}`}>
            {t(`mine.${key}`)}
          </button>
        ))}
        {mode === 'practice' && <span className={s.practiceTag}>{t('ticket.practice')}</span>}
      </div>
      <div className={s.tabBody} role="tabpanel">
        {SpotProDoor && <SpotProDoor part="mine" mode={mode} tab={tab} list={list} choose={choose} phone={phone} />}
      </div>
    </section>
  );
}

/** A way in or out through Unit: the coin, the least it takes, how long it takes, and its two buttons. */
export type UnitRow = Readonly<{ symbol: string; name: string; min: string; eta: string | null; onDeposit: () => void; onWithdraw: () => void; /** Which way is open under the row, and what it shows. */ open?: 'in' | 'out' | null; panel?: ReactNode }>;

/**
 * The transfers' tab: the move between the perps and spot (or the line that says the account has one balance), and the
 * real coins in and out through Unit, each with its minimum beside its button — under it the venue does not credit.
 */
export function TransfersView({ move, assets, note, title }: { move: ReactNode; assets: readonly UnitRow[] | null; note?: ReactNode; title?: string }) {
  const t = useT('spot');
  return (
    <div className={s.transfers} data-testid="spot-transfers">
      <div className={s.transferBlock}>
        <p className={s.transferTitle}>{title ?? t('move.title')}</p>
        {move}
      </div>
      {assets && (
        <div className={s.transferBlock}>
          <p className={s.transferTitle}>{t('unit.title')}</p>
          <ul className={s.unitRows}>
            {assets.map((a) => (
              <li key={a.symbol} className={s.unitRow} data-testid={`spot-unit-${a.symbol}`}>
                <span className={s.unitName}>
                  <b>{a.symbol}</b>
                  <small>{a.name}</small>
                </span>
                <span className={s.unitFacts}>
                  <b>{t('unit.min', { amount: a.min, symbol: a.symbol })}</b>
                  {a.eta && <small>{a.eta}</small>}
                </span>
                <span className={s.rowActs}>
                  <button type="button" className={`${s.act} ${s.actBuy}`} aria-expanded={a.open === 'in'} onClick={a.onDeposit} data-testid={`spot-deposit-${a.symbol}`}>
                    {t('unit.deposit')}
                  </button>
                  <button type="button" className={s.act} aria-expanded={a.open === 'out'} onClick={a.onWithdraw} data-testid={`spot-withdraw-${a.symbol}`}>
                    {t('unit.withdraw')}
                  </button>
                </span>
                {a.open && a.panel}
              </li>
            ))}
          </ul>
          {note}
        </div>
      )}
    </div>
  );
}

/** Perp ⇄ Spot: the direction, the dollars, one press; each side's free dollars beside it. */
export function MoveBox({ perpFree, spotFree, onMove, busy, action }: { perpFree: number | null; spotFree: number | null; onMove: (toPerp: boolean, usd: number) => void; busy: boolean; action?: ReactNode }) {
  const t = useT('spot');
  const f = useFormat();
  const [toPerp, setToPerp] = useState(false);
  const [amount, setAmount] = useState('');
  const from = toPerp ? spotFree : perpFree;
  const usd = Number(amount) || 0;
  const money = (v: number | null) => (v === null ? '—' : f.usd(v, { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  const over = from !== null && usd > from + 1e-9;
  return (
    <div className={s.moveBox}>
      <div className={s.moveWay}>
        <button type="button" className={s.moveSide} onClick={() => setToPerp((v) => !v)} aria-label={t('move.flip')} data-testid="spot-move-flip">
          <span>
            <small>{t('move.from')}</small>
            <b>{toPerp ? t('move.spot') : t('move.perp')}</b>
            <small>{money(toPerp ? spotFree : perpFree)}</small>
          </span>
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <path d="M4 5h9l-3-3M12 11H3l3 3" />
          </svg>
          <span>
            <small>{t('move.to')}</small>
            <b>{toPerp ? t('move.perp') : t('move.spot')}</b>
            <small>{money(toPerp ? perpFree : spotFree)}</small>
          </span>
        </button>
      </div>
      <div className={s.field}>
        <input inputMode="decimal" autoComplete="off" placeholder="0" value={amount} aria-label={t('move.amount')} onChange={(e) => setAmount(e.target.value.replace(',', '.').replace(/[^\d.]/g, ''))} data-testid="spot-move-amount" />
        <button type="button" className={s.fieldEnd} disabled={!(from !== null && from > 0)} onClick={() => from !== null && setAmount(String(Math.floor(from * 100) / 100))}>
          {t('move.max')}
        </button>
        <span className={s.fieldUnit}>USDC</span>
      </div>
      {over && <p className={s.bad}>{t('move.over')}</p>}
      {action ?? (
        <button type="button" className={`${s.go} ${s.goMove}`} disabled={busy || !(usd >= 0.01) || over} onClick={() => onMove(toPerp, usd)} data-testid="spot-move">
          {busy ? t('move.confirm') : t('move.act', { usd: money(usd) })}
        </button>
      )}
    </div>
  );
}
