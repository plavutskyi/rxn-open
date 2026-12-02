'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { useT } from '@/i18n/client';
import { useChartPrefs } from '@/lib/chart/prefs';
import { formatUsdCompact } from '@/lib/market/hyperliquid';
import { useMarket } from '@/lib/market/store';
import { capAt, useSupply, useSupplyOf } from '@/lib/market/supply';
import { symbolOf } from '@/lib/market/classes';
import s from './desk.module.css';

/**
 * Price or market cap, as Axiom and DexScreener switch it: the header's figure, kept on this device with the
 * chart's look. The chart stays on the price: its axis would write a cap in eleven figures (the core chart has no compact
 * form for it), and the position's lines live in prices. The cap is the price times the coins in circulation (the shares
 * outstanding of a company) — CoinGecko's list for every coin, HYPE too, else CoinPaprika, else
 * Hyperliquid's own ledger for its tokens; the company's SEC filing for a US stock (`lib/market/caps.ts`); where
 * no source states a supply, «MCap» stands off and says why when pressed.
 */
export function useMeasure(coin: string) {
  const measure = useChartPrefs((st) => st.look.measure);
  const supply = useSupplyOf(coin);
  useEffect(() => {
    useChartPrefs.getState().load();
    useSupply.getState().want();
  }, [coin]);
  return { cap: measure === 'cap' && supply !== null, supply };
}

/** The header's figure in cap mode: the cap at the price now, and the price beside it, quiet. */
export function CapFigure({ coin, price, bare = false }: { coin: string; price: number | null; bare?: boolean }) {
  const supply = useSupplyOf(coin);
  const cap = capAt(supply, price);
  const text = cap === null ? '—' : formatUsdCompact(cap);
  return bare ? <>{text}</> : <span className={s.price}>{text}</span>;
}

export function MeasureSwitch({ align = 'start' }: { align?: 'start' | 'end' }) {
  const t = useT('desk');
  const coin = useMarket((st) => st.coin);
  const measure = useChartPrefs((st) => st.look.measure);
  const supply = useSupplyOf(coin);
  const reading = useSupply((st) => !st.settled);
  const [why, setWhy] = useState(false);
  const note = useId();
  const box = useRef<HTMLSpanElement>(null);
  const on = measure === 'cap' && supply !== null;
  const set = (m: 'price' | 'cap') => useChartPrefs.getState().setLook({ measure: m });
  useEffect(() => setWhy(false), [coin]);
  useEffect(() => {
    if (!why) return;
    const away = (event: PointerEvent) => !box.current?.contains(event.target as Node) && setWhy(false);
    const key = (event: KeyboardEvent) => event.key === 'Escape' && setWhy(false);
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', key);
    };
  }, [why]);
  const off = supply === null;
  const reason = reading ? t('measure.reading') : t('measure.none', { coin: symbolOf(coin) });
  return (
    <span ref={box} className={s.measure} role="group" aria-label={t('measure.label')}>
      <button type="button" aria-pressed={!on} onClick={() => set('price')} title={t('measure.priceTitle')}>
        {t('measure.price')}
      </button>
      <button
        type="button"
        aria-pressed={on}
        aria-disabled={off || undefined}
        aria-describedby={off ? note : undefined}
        title={off || !supply ? reason : t(`measure.capTitle.${supply.source}`, { token: supply.token, date: supply.asOf ?? '' })}
        onClick={() => (off ? setWhy((v) => !v) : set(on ? 'price' : 'cap'))}
      >
        {t('measure.cap')}
      </button>
      <span id={note} role="note" className={`${s.measureWhy} ${align === 'end' ? s.measureWhyEnd : ''}`} hidden={!why}>
        {reason}
      </span>
    </span>
  );
}
