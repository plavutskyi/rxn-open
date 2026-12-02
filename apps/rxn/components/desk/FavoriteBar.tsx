'use client';

import { useEffect, useMemo } from 'react';
import { useT } from '@/i18n/client';
import { useFavourites } from '@/lib/market/favourites';
import { changePct, formatPct, formatPrice } from '@/lib/market/hyperliquid';
import { useMarket } from '@/lib/market/store';
import { useFavBar } from '@/lib/market/favbar';
import s from './desk.module.css';

const STARTER_FAVS = ['BTC', 'ETH', 'SOL', 'HYPE', 'XRP', 'DOGE'] as const;

const tickerOf = (coin: string) => (coin.includes(':') ? coin.slice(coin.indexOf(':') + 1) : coin);

/**
 * Thin 28px live Favorite Pairs ribbon right under the desk market row:
 * 1-click switching between the trader's starred markets (falls back to top liquid defaults until the first star),
 * showing live price + 24h change in theme-aware long/short colours.
 */
export function FavoriteBar() {
  const t = useT('desk');
  const shown = useFavBar((st) => st.on);
  const favs = useFavourites((st) => st.coins);
  const active = useMarket((st) => st.coin);
  const ctx = useMarket((st) => st.ctx);
  const mids = useMarket((st) => st.mids);
  const known = useMarket((st) => st.known);

  useEffect(() => {
    useFavourites.getState().load();
    useFavBar.getState().load();
  }, []);

  const coins = useMemo(() => {
    const starred = [...favs];
    if (starred.length > 0) return starred;
    return [...STARTER_FAVS];
  }, [favs]);

  if (!shown) return null;

  return (
    <div className={s.favBar} role="navigation" aria-label={t('favBar.label')} data-testid="favorite-pairs-bar">
      <span className={s.favTag} aria-hidden="true">
        ★
      </span>
      <div className={s.favScroll}>
        {coins.map((coin) => {
          const c = ctx[coin];
          const price = c?.markPx ?? mids[coin] ?? null;
          const pct = c && price !== null ? changePct(price, c.prevDayPx) : null;
          const sz = known[coin]?.szDecimals ?? 2;
          const on = coin === active;
          return (
            <button
              key={coin}
              type="button"
              className={`${s.favChip} ${on ? s.favChipOn : ''}`}
              aria-current={on ? 'true' : undefined}
              onClick={() => useMarket.getState().select(coin)}
            >
              <span className={s.favName}>{tickerOf(coin)}</span>
              {price !== null && <span className={s.favPrice}>{formatPrice(price, sz)}</span>}
              {pct !== null && <span className={pct < 0 ? s.down : s.up}>{formatPct(pct)}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
