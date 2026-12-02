'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { classOf, preIpoOf } from '@/lib/market/classes';
import { formatPct, formatPrice, formatUsdCompact, marketName } from '@/lib/market/hyperliquid';
import { useT } from '@/i18n/client';
import { venueCandidates, venuesNow } from '@/lib/market/markets';
import { titleOf, venueOf } from '@/lib/market/names';
import { useAllMarkets, useMarket } from '@/lib/market/store';
import { Info } from '../Info';
import { CoinLogo } from '../markets/MarketList';
import s from './venues.module.css';

/**
 * A market as the header names it, and the same market on other venues: `NVIDIA` on XYZ and on EntropyIO is one
 * name with a venue switch beside it, the difference of their prices under its «i». The tickers the venue knows stay as
 * they are: only what a person reads changes.
 */

/**
 * The chosen market's title: the name a person knows and under it the ticker («Pre-IPO» for a venue's pre-IPO contract,
 * of a company listed since too — EntropyIO's Anthropic); the pair (`BTC-USD`) where RXN has no name.
 */
export function useTitle(coin: string) {
  const t = useT('desk');
  const notes = useMarket((st) => st.notes);
  return useMemo(() => {
    const cls = classOf(coin, notes);
    const title = titleOf(coin, cls);
    const sub = title.named ? [title.ticker, preIpoOf(coin, notes) ? t('markets.classOne.preipo') : null].filter(Boolean).join(' · ') : '';
    return { name: title.named ? title.name : marketName(coin), sub, title };
  }, [coin, notes, t]);
}

/** The logo, the name and — small under it — the ticker: the market button of a desk's header and a phone's. */
export function MarketTitle({ coin, size = 22 }: { coin: string; size?: number }) {
  const { name, sub } = useTitle(coin);
  return (
    <>
      <CoinLogo coin={coin} size={size} eager />
      <span className={s.title}>
        <b>{name}</b>
        {sub && <small>{sub}</small>}
      </span>
    </>
  );
}

/**
 * Every market listed under the same name as `coin` (itself among them), in the line's own unit; just `coin` for a market
 * alone. The candidates by names and words, worked out again only when the lists or the words change; their prices split
 * them as they move — read through the store's selector, so a line first drawn before any price splits as soon as the
 * prices come, and redrawn only when the line itself changes.
 */
export function useVenues(coin: string): readonly string[] {
  const assets = useAllMarkets();
  const notes = useMarket((st) => st.notes);
  const candidates = useMemo(() => venueCandidates(assets, notes, coin), [assets, notes, coin]);
  // The one rule of a line (`lines.ts`): RXN's names and the venues' words for a company, never two units in one.
  const line = useMarket((st) => venuesNow(candidates, coin, st.mids, st.ctx));
  return useMemo(() => line.split(' '), [line]);
}

/** Why one market has several prices: what the venue switch's «i» says. */
export function VenuesNote({ name }: { name: string }) {
  const t = useT('desk');
  return <>{t('venues.note', { name })}</>;
}

/**
 * The venue switch beside a market's name, only where the same market stands on several venues: the venue open now,
 * and in its menu each venue with its price, day and volume.
 */
export function VenuePicker({ coin, align = 'start' }: { coin: string; align?: 'start' | 'end' }) {
  const same = useVenues(coin);
  const dexList = useMarket((st) => st.dexList);
  const known = useMarket((st) => st.known);
  const t = useT('desk');
  const { title } = useTitle(coin);
  // The venues as the menu opened: the busiest first by the day's volume, held while it is open so no row moves under
  // the hand; null while closed.
  const [order, setOrder] = useState<readonly string[] | null>(null);
  const open = order !== null;
  const setOpen = (next: boolean | ((was: boolean) => boolean)) => {
    const want = typeof next === 'function' ? next(open) : next;
    if (!want) return setOrder(null);
    const ctx = useMarket.getState().ctx;
    setOrder([...same].sort((a, b) => (ctx[b]?.dayNtlVlm ?? 0) - (ctx[a]?.dayNtlVlm ?? 0)));
  };
  // The figures move only while the menu is open: a closed switch redraws for nothing but the market.
  const ctx = useMarket((st) => (open ? st.ctx : null));
  const notes = useMarket((st) => st.notes);
  // A pre-IPO contract among a listed company's venues: its price counts a unit of its own, said beside it — never one to compare.
  const ownUnit = (c: string) => preIpoOf(c, notes) && classOf(c, notes) !== 'preipo';
  const venues = order ?? same;
  // Another market picked while the menu is open (a key, an alert): the menu goes, never showing the last one's venues.
  useEffect(() => setOrder(null), [coin]);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => !box.current?.contains(event.target as Node) && !(event.target as Element | null)?.closest?.('[role="note"]') && setOpen(false);
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      setOpen(false);
    };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', key);
    };
  }, [open]);
  if (venues.length < 2) return null;
  const dexOf = (c: string) => (c.includes(':') ? c.slice(0, c.indexOf(':')) : '');
  const here = venueOf(dexOf(coin), dexList);
  return (
    <div ref={box} className={`${s.wrap} ${align === 'end' ? s.end : ''}`}>
      <button type="button" className={s.button} aria-haspopup="menu" aria-expanded={open} aria-label={t('venues.button', { venue: here, n: venues.length, name: title.name })} onClick={() => setOpen((v) => !v)}>
        <span className={s.on}>{t('venues.on')}</span> {here}
        <svg width="10" height="10" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path d="M4 6l4 4 4-4" />
        </svg>
      </button>
      {open && (
        <div className={s.menu} role="menu" aria-label={t('venues.menu', { name: title.name })}>
          <p className={s.head}>
            {t('venues.head', { name: title.name, n: venues.length })}
            <Info label={t('venues.why')} align="end" wide>
              <VenuesNote name={title.name} />
            </Info>
          </p>
          {venues.map((c) => {
            const day = ctx?.[c];
            const asset = known[c];
            const px = day ? (day.midPx ?? day.markPx) : null;
            const change = day && px && day.prevDayPx > 0 ? ((px - day.prevDayPx) / day.prevDayPx) * 100 : null;
            return (
              <button
                key={c}
                type="button"
                role="menuitemradio"
                aria-checked={c === coin}
                className={s.item}
                onClick={() => {
                  useMarket.getState().select(c);
                  setOpen(false);
                }}
              >
                <span className={s.venue}>
                  <b>{venueOf(dexOf(c), dexList)}</b>
                  <small>{ownUnit(c) ? `${c.slice(c.indexOf(':') + 1)} · ${t('venues.ownUnit')}` : c.slice(c.indexOf(':') + 1)}</small>
                </span>
                <span className={s.figure}>{px !== null && asset ? formatPrice(px, asset.szDecimals) : '—'}</span>
                <span className={`${s.figure} ${change === null ? '' : change < 0 ? s.down : s.up}`}>{change === null ? '—' : formatPct(change)}</span>
                <span className={`${s.figure} ${s.dim}`}>{day ? formatUsdCompact(day.dayNtlVlm) : '—'}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
