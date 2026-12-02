'use client';

import { useEffect, useMemo, useRef } from 'react';
import { useLocale, useT } from '@/i18n/client';
import { localePath } from '@/i18n/config';
import { startFeed } from '@/lib/market/feed';
import { useMarket } from '@/lib/market/store';
import { startSpot } from '@/lib/spot/feed';
import { useSpot } from '@/lib/spot/store';
import { SPOT_PATH } from '@/lib/spot/switch';
import type { SpotPair } from '@/lib/spot/pairs';
import { SpotPageDoor } from '../trading/door';
import { SpotPane } from './Spot';
import p from './page.module.css';

/**
 * rxn.gg/spot in the browser: the market's data started as the terminal starts it, the spot list beside it, and
 * the pairs it pairs with Hyperliquid's own perps as chips, the most traded first. The address names the pair
 * (`/spot/HYPE`); a pair picked changes it in place. The chosen pair's row, book and trades are the book block's own
 * Spot tab (`SpotPane`); its ticket comes through the trading door.
 */
export function SpotBody({ market }: { market: string | null }) {
  const t = useT('spotTicket');
  const locale = useLocale();
  const coin = useMarket((st) => st.coin);
  const pairs = useSpot((st) => st.pairs);
  const read = useSpot((st) => st.read);
  const asked = useRef(market);
  useEffect(() => {
    const stopFeed = startFeed();
    const stopSpot = startSpot();
    return () => {
      stopSpot();
      stopFeed();
    };
  }, []);
  const list = useMemo(() => [...pairs.values()].sort((a, b) => (b.volume24h ?? 0) - (a.volume24h ?? 0)), [pairs]);
  /* The pair the address asked for, once the list pairs it — by its perp («HYPE») or its token («UBTC»); else the most traded. */
  useEffect(() => {
    if (list.length === 0) return;
    const wanted = asked.current;
    const found = wanted ? list.find((pair) => pair.perp.toUpperCase() === wanted || pair.base.toUpperCase() === wanted) : null;
    asked.current = null;
    const pick = found ?? (pairs.has(coin) ? null : list[0]!);
    if (pick && pick.perp !== coin) useMarket.getState().select(pick.perp);
  }, [list, pairs, coin]);
  const choose = (pair: SpotPair) => {
    useMarket.getState().select(pair.perp);
    window.history.replaceState(null, '', `${localePath(locale, SPOT_PATH)}/${encodeURIComponent(pair.perp)}`);
  };
  const chosen = pairs.get(coin) ?? null;
  if (list.length === 0) return <p className={p.quiet}>{read ? t('page.none') : t('page.reading')}</p>;
  return (
    <div className={p.body}>
      <div className={p.pairs} role="radiogroup" aria-label={t('page.pairs')} data-testid="spot-pairs">
        {list.map((pair) => (
          <button key={pair.coin} type="button" role="radio" aria-checked={pair.perp === coin} className={p.pair} onClick={() => choose(pair)} data-testid={`spot-pair-${pair.perp}`}>
            {pair.pair}
          </button>
        ))}
      </div>
      <div className={p.grid}>
        <section className={p.ticket} aria-label={chosen?.pair ?? t('page.title')}>
          {chosen && SpotPageDoor && <SpotPageDoor coin={chosen.perp} />}
        </section>
        <section className={p.market}>
          {chosen && <SpotPane />}
          {chosen && (
            <a className={p.perp} href={`${localePath(locale, '/trade')}?market=${encodeURIComponent(chosen.perp)}`} data-testid="spot-perp">
              {t('page.perp', { coin: chosen.perp })}
            </a>
          )}
        </section>
      </div>
    </div>
  );
}
