'use client';

import { useMarket } from '@/lib/market/store';
import s from './position-coin.module.css';

/**
 * A position's market name that opens its chart: the terminal moves to that market, as the market picker does. The
 * market already open says so and does nothing. Live positions and practice ones alike; each says its own words.
 */
export function PositionCoin({ coin, word, label }: { coin: string; word: string; label: string }) {
  const active = useMarket((st) => st.coin === coin);
  return (
    <button type="button" className={s.coin} aria-current={active ? 'true' : undefined} aria-label={label} title={active ? undefined : label} onClick={() => useMarket.getState().select(coin)}>
      <b>{word}</b>
    </button>
  );
}
