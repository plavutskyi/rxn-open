'use client';

import { useState } from 'react';
import { logoOf, monogramOf, plateOf } from '@/lib/market/names';
import s from './page.module.css';

/**
 * A market's mark on the bots page: the venue's own logo over the ticker's letters — the letters while the picture comes
 * and wherever it does not, never an empty circle. A dark mark with no ground of its own stands on a light plate.
 * Decorative: the market's name stands beside it.
 */
export function Coin({ coin, size = 36 }: { coin: string; size?: number }) {
  const src = coin ? logoOf(coin) : null;
  const [shown, setShown] = useState(false);
  const [gone, setGone] = useState(false);
  return (
    <span className={s.coin} style={{ width: size, height: size }} aria-hidden="true">
      {!shown && (
        <span className={s.coinLetters} style={{ fontSize: Math.round(size * 0.34) }}>
          {coin ? monogramOf(coin) : '·'}
        </span>
      )}
      {src && !gone && (
        <img
          ref={(img) => {
            if (img?.complete && img.naturalWidth > 0) setShown(true);
          }}
          className={s.coinImg}
          data-plate={plateOf(coin) ? '' : undefined}
          data-wait={shown ? undefined : ''}
          src={src}
          alt=""
          width={size}
          height={size}
          decoding="async"
          onLoad={() => setShown(true)}
          onError={() => setGone(true)}
        />
      )}
    </span>
  );
}
