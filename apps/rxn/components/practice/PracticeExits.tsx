'use client';

import { useEffect, useId, useState } from 'react';
import { useT } from '@/i18n/client';
import { formatPrice } from '@/lib/market/hyperliquid';
import { venuePrice } from '@/lib/practice/drafts';
import { setExits } from '@/lib/practice/engine';
import { typed, typing } from '@/lib/practice/form';
import { usePaperState } from '@/lib/practice/store';
import type { PaperState } from '@/lib/practice/types';
import s from './practice.module.css';

/**
 * The paper position's own TP and SL, as the practice account's row and the practice ticket both say them: the exits that
 * stand on the position, not a leg waiting for its order to fill.
 */
export function paperExitsOf(state: PaperState): Readonly<{ tp: string; sl: string }> {
  const exits = state.lines.filter((l) => l.reduce_only && !state.lines.some((x) => x.intent_id === l.intent_id && x.leg === 0));
  return { tp: exits.find((l) => l.role === 'take_profit')?.trigger ?? '', sl: exits.find((l) => l.role === 'stop_loss')?.trigger ?? '' };
}

/** A typed price as Hyperliquid takes it (`venuePrice`: five significant figures), or the text as it is when no price. */
export function onGrid(text: string, szDecimals: number): string {
  const n = typed(text);
  return n === null ? text : venuePrice(n, szDecimals);
}

/** Whether a typed price moves once put as Hyperliquid takes it. */
export function offGrid(text: string, szDecimals: number): boolean {
  const n = typed(text);
  return n !== null && Number(venuePrice(n, szDecimals)) !== n;
}

/**
 * Sets a paper position's TP and SL as typed — once both stand as Hyperliquid takes them. A price that would move is
 * moved in its field first, never silently: the field shows it (as it does when it is left), and the next press sets it.
 * True once set.
 */
export function setTyped(coin: string, szDecimals: number, tp: string, sl: string, show: (tp: string, sl: string) => void): boolean {
  if (offGrid(tp, szDecimals) || offGrid(sl, szDecimals)) {
    show(onGrid(tp, szDecimals), onGrid(sl, szDecimals));
    return false;
  }
  const take = typed(tp);
  const stop = typed(sl);
  return setExits(coin, take ? venuePrice(take, szDecimals) : null, stop ? venuePrice(stop, szDecimals) : null).ok;
}

/**
 * The practice ticket's line for the paper position held on its market (the live ticket's `ticket/exits.tsx`, on paper):
 * its TP and SL as they stand, and one tap to set them on the whole position — the same paper action as the account's
 * row (`setExits`), no new order. The two fields share a row, Set takes the row under them (as the live ticket's). Nothing
 * without a paper position here.
 */
export function PracticeExits({ coin, szDecimals }: { coin: string; szDecimals: number }) {
  const t = useT('practice');
  const te = useT('exits');
  const id = useId();
  const state = usePaperState(coin);
  const [open, setOpen] = useState(false);
  const [tp, setTp] = useState('');
  const [sl, setSl] = useState('');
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
  if (!state?.position) return null;
  const now = paperExitsOf(state);
  const px = (v: string) => (v ? formatPrice(Number(v), szDecimals) : '—');
  const start = () => {
    setTp(now.tp);
    setSl(now.sl);
    setOpen(true);
  };
  const show = (take: string, stop: string) => {
    setTp(take);
    setSl(stop);
  };
  const set = () => setTyped(coin, szDecimals, tp, sl, show) && setOpen(false);
  return (
    <div className={s.heldExits} data-testid="practice-position-exits">
      <div className={s.heldExitsHead}>
        <span>
          <b>{te('label')}</b> <span className={s.heldExitsLine}>{te('line', { tp: px(now.tp), sl: px(now.sl) })}</span>
        </span>
        <button type="button" className={s.heldExitsOpen} aria-expanded={open} onClick={() => (open ? setOpen(false) : start())}>
          {open ? t('position.cancel') : now.tp || now.sl ? te('change') : te('add')}
        </button>
      </div>
      {open && (
        <div className={s.heldExitsEdit}>
          <span className={s.field}>
            <label htmlFor={`${id}-tp`}>{t('position.tp')}</label>
            <input id={`${id}-tp`} inputMode="decimal" autoComplete="off" value={tp} onChange={(e) => setTp(typing(e.target.value))} onBlur={() => setTp(onGrid(tp, szDecimals))} />
          </span>
          <span className={s.field}>
            <label htmlFor={`${id}-sl`}>{t('position.sl')}</label>
            <input id={`${id}-sl`} inputMode="decimal" autoComplete="off" value={sl} onChange={(e) => setSl(typing(e.target.value))} onBlur={() => setSl(onGrid(sl, szDecimals))} />
          </span>
          {/* A press keeps the field's focus: a price that would move is shown moved in its field before anything is set. */}
          <button type="button" className={s.ghost} disabled={typed(tp) === null && typed(sl) === null && !now.tp && !now.sl} onMouseDown={(e) => e.preventDefault()} onClick={set}>
            {t('position.set')}
          </button>
        </div>
      )}
    </div>
  );
}
