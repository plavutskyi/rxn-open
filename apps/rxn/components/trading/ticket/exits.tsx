'use client';

import { useEffect, useState } from 'react';
import type { PerpOrder, PerpPosition } from '../../../engine/info.ts';
import { useT } from '@/i18n/client';
import { typed, typing } from '@/lib/trading/form';
import { LADDER_MAX } from '@/lib/trading/algo/position';
import { useTrading } from '@/lib/trading/store';
import { firstToFire, standingExits, type ExitKind } from '@/lib/trading/tools/exits';
import { useDexAccount, useTradeT } from '../hooks';
import s from '../trading.module.css';

/**
 * A position's own TP and SL: the editor its row in Positions opens — and the ticket of its market, which offers
 * it on its own while a position is held there, so a TP or SL needs neither a new order nor free margin. One editor, one
 * pair of actions (`positionTpsl`, `ladder` in `lib/trading/store.ts`), wherever it is opened. Words: the editor's are
 * Positions' (`trade.ts` `positions.exits`), the ticket's line its own (`i18n/messages/*\/exits.ts`).
 */

/** Fields opened on a row come into sight: in a low band they would stand under its foot. */
const bringUp = (field: HTMLElement | null) => field?.scrollIntoView({ block: 'nearest' });

/**
 * A position's TP or SL as its line says it: the one the price reaches first, and how many more stand beside it — the
 * Guard is said on its own line; a bracket's legs wait for their order.
 */
export function exitWord(orders: readonly PerpOrder[] | null, position: PerpPosition, kind: ExitKind, price: (coin: string, value: number | null) => string): string {
  const exits = standingExits(orders ?? [], position.coin, position.size, kind);
  const first = firstToFire(exits, position.size, kind);
  return first ? `${price(position.coin, first.triggerPrice)}${exits.length > 1 ? ` +${exits.length - 1}` : ''}` : '—';
}

/** TP and SL on the whole position, typed in place — or one of them in parts: each part closes its share there. */
export function ExitsEditor({ position, onDone }: { position: PerpPosition; onDone: () => void }) {
  const t = useTradeT();
  const [tp, setTp] = useState('');
  const [sl, setSl] = useState('');
  const [parts, setParts] = useState(false);
  const [kind, setKind] = useState<'tp' | 'sl'>('tp');
  const [rungs, setRungs] = useState<{ price: string; pct: string }[]>([
    { price: '', pct: '50' },
    { price: '', pct: '50' },
  ]);
  const setting = useTrading((st) => st.working[`tpsl:${position.coin}`] === true);
  const ladder = rungs.map((r) => ({ price: typed(r.price), share: (typed(r.pct) ?? 0) / 100 }));
  const whole = Math.abs(ladder.reduce((sum, r) => sum + r.share, 0) - 1) < 1e-6;
  const ready = ladder.every((r) => r.price !== null && r.share > 0) && whole;
  const set = async () => {
    const outcome = parts
      ? await useTrading.getState().ladder({ coin: position.coin, kind, rungs: ladder.map((r) => ({ price: r.price!, share: r.share })) })
      : await useTrading.getState().positionTpsl(position.coin, typed(tp), typed(sl));
    if (outcome?.ok) onDone();
  };
  const edit = (at: number, change: Partial<{ price: string; pct: string }>) => setRungs(rungs.map((r, i) => (i === at ? { ...r, ...change } : r)));
  return (
    <div ref={bringUp} className={s.exitsEdit}>
      <div className={s.exitsMode}>
        <div className={s.seg} role="group" aria-label={t('positions.exits.tpAndSl')}>
          <button type="button" className={s.segItem} aria-pressed={!parts} onClick={() => setParts(false)}>
            {t('positions.exits.whole')}
          </button>
          <button type="button" className={s.segItem} aria-pressed={parts} onClick={() => setParts(true)}>
            {t('positions.exits.inParts')}
          </button>
        </div>
        {parts && (
          <div className={s.seg} role="group" aria-label={t('positions.exits.which')}>
            <button type="button" className={s.segItem} aria-pressed={kind === 'tp'} onClick={() => setKind('tp')}>
              {t('positions.exits.tp')}
            </button>
            <button type="button" className={s.segItem} aria-pressed={kind === 'sl'} onClick={() => setKind('sl')}>
              {t('positions.exits.sl')}
            </button>
          </div>
        )}
      </div>
      {parts ? (
        <>
          {rungs.map((r, at) => (
            <div key={at} className={s.inlineEdit}>
              <label className={s.field}>
                <span className={s.fieldLabel}>{t('positions.exits.part', { kind, n: String(at + 1) })}</span>
                <input inputMode="decimal" autoComplete="off" value={r.price} onChange={(e) => edit(at, { price: typing(e.target.value) })} aria-label={t('positions.exits.partPrice', { coin: position.coin, kind, n: String(at + 1) })} />
              </label>
              <label className={`${s.field} ${s.share}`}>
                <input inputMode="decimal" autoComplete="off" value={r.pct} onChange={(e) => edit(at, { pct: typing(e.target.value) })} aria-label={t('positions.exits.partShare', { coin: position.coin, n: String(at + 1) })} />
                <span className={s.unit}>%</span>
              </label>
              {rungs.length > 2 && (
                <button type="button" className={s.cancel} aria-label={t('positions.exits.remove', { n: String(at + 1) })} onClick={() => setRungs(rungs.filter((_, i) => i !== at))}>
                  ×
                </button>
              )}
            </div>
          ))}
          <div className={s.inlineEdit}>
            {rungs.length < LADDER_MAX && (
              <button type="button" className={s.textButton} onClick={() => setRungs([...rungs, { price: '', pct: '' }])}>
                {t('positions.exits.addPart')}
              </button>
            )}
            {!whole && <span className={s.dim}>{t('positions.exits.wholeShare')}</span>}
            <button type="button" className={`${s.close} ${s.push}`} disabled={setting || !ready} onClick={() => void set()}>
              {setting ? t('positions.exits.setting') : t('positions.exits.set')}
            </button>
          </div>
        </>
      ) : (
        <div className={s.inlineEdit}>
          <label className={s.field}>
            <span className={s.fieldLabel}>{t('positions.exits.tp')}</span>
            <input inputMode="decimal" autoComplete="off" value={tp} onChange={(e) => setTp(typing(e.target.value))} aria-label={t('positions.exits.tpOf', { coin: position.coin })} />
          </label>
          <label className={s.field}>
            <span className={s.fieldLabel}>{t('positions.exits.sl')}</span>
            <input inputMode="decimal" autoComplete="off" value={sl} onChange={(e) => setSl(typing(e.target.value))} aria-label={t('positions.exits.slOf', { coin: position.coin })} />
          </label>
          <button type="button" className={s.close} disabled={setting || (typed(tp) === null && typed(sl) === null)} onClick={() => void set()}>
            {setting ? t('positions.exits.setting') : t('positions.exits.set')}
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * The ticket's line for the position held on its market: its TP and SL as they stand, and one tap to set them — on the
 * whole position or in parts, with the same editor as Positions. Nothing without a position here; `px` writes a price in
 * the market's own steps.
 */
export function TicketExits({ coin, px }: { coin: string; px: (v: number | null) => string }) {
  const t = useTradeT();
  const te = useT('exits');
  const account = useDexAccount(coin);
  const orders = useTrading((st) => st.orders);
  const [open, setOpen] = useState(false);
  const position = account?.positions.find((p) => p.coin === coin && p.size !== 0) ?? null;
  /* Escape closes the editor, as it closes every other editor on the page. */
  useEffect(() => {
    if (!open) return;
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      setOpen(false);
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [open]);
  if (!position) return null;
  const price = (_: string, value: number | null) => px(value);
  const tp = exitWord(orders, position, 'tp', price);
  const sl = exitWord(orders, position, 'sl', price);
  return (
    <div className={s.heldExits} data-testid="ticket-position-exits">
      <div className={s.heldExitsHead}>
        <span>
          <b>{te('label')}</b> <span title={`${tp}${sl}`.includes('+') ? t('positions.exits.moreBeside') : undefined}>{te('line', { tp, sl })}</span>
        </span>
        <button type="button" className={s.textButton} aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? t('positions.done') : tp !== '—' || sl !== '—' ? te('change') : te('add')}
        </button>
      </div>
      {open && <ExitsEditor position={position} onDone={() => setOpen(false)} />}
    </div>
  );
}

/** The new order's TP/SL box, by its words: with a position held here, «TP/SL for this order» — not the position's. */
export function OrderExitsWord({ held }: { held: boolean }) {
  const t = useTradeT();
  const te = useT('exits');
  return <>{held ? te('forOrder') : t('ticket.tpsl')}</>;
}
