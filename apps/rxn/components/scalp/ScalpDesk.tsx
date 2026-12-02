'use client';

import '@ryntra/core/chart/scalp.css';
import { ScalpBook, ScalpTape, type useBookAge } from '@ryntra/core/chart/scalp';
import type { ChartLang } from '@ryntra/core/chart';
import { useEffect, useState, type ReactNode } from 'react';
import { useMarket } from '@/lib/market/store';
import { DOM, MULTI, PRIORITY, SPEED } from '@/lib/network';
import { useChartLang } from '../chart/lang';
import { useBookTab } from '../blocks/book-tab';
import { useDeskFeed, useDeskView } from './desk';
import { DomDesk } from './DomDesk';
import { Latency } from './Latency';
import { MultiDesk } from './MultiDesk';
import { Priority } from './Priority';
import s from './scalp.module.css';

/** Where the desk's book leaves its age for the keys (`useBookAge` of the core). */
export type BookAge = ReturnType<typeof useBookAge>;

/**
 * The Scalp view's book block: the core's scalper book (`@ryntra/core/chart/scalp`) — the book on a step the person
 * picks among the venue's groupings, with the trades at each price, how far it is visible and the venue's cut, its age
 * in ms, and the large orders within 1 % and 2 % of the price — over the tape with its large trades. Both count the
 * desk's one store of trades, as the chart's bars of trades and its buying and selling do. Read only: on a build that
 * trades, the keys around it come through the door (`../trading/door`).
 *
 * With `RXN_MULTI` the block holds several markets: the desk's and the ones the person pinned, each its own
 * book and tape (`MultiDesk.tsx`); the keys around it trade the desk's market, whose book tells them its age.
 *
 * With `RXN_SPEED` its first line says how long a click takes to Hyperliquid's answer (`Latency.tsx`).
 *
 * With `RXN_PRIORITY` a line under it holds the switch for Hyperliquid's order priority and its whole fee
 * (`Priority.tsx`).
 *
 * With `RXN_DOM` the block is the ladder of the chart's market on the desk of trading ladders (`DomDesk.tsx`), and every
 * market the person pinned is a ladder in a window of its own; their hand — Practice's paper account (`paper-hand.ts`), or
 * on a build that trades the trading code's, lent from behind the door — stands once for the desk (`DomHost`).
 */
export function ScalpDesk({ ageOut = null }: { ageOut?: BookAge | null }) {
  const zone = useZone();
  const lang = useChartLang();
  const head =
    SPEED || PRIORITY ? (
      <>
        {SPEED ? <Latency /> : null}
        {PRIORITY ? <Priority /> : null}
      </>
    ) : null;
  /* The desk of ladders keeps the speed meter and the priority in its own bar (`DomBar`). */
  if (DOM) return <DomDesk ageOut={ageOut} />;
  /* The book and the tape are drawn once they speak the page's language (`../chart/lang.ts`). */
  if (!lang) return null;
  return MULTI ? <MultiDesk ageOut={ageOut} lang={lang} zone={zone} head={head} /> : <OneDesk ageOut={ageOut} lang={lang} zone={zone} head={head} />;
}

/**
 * The desk of one market, the one every block follows. While the chart beside it draws its ladder, one of the two shows
 *: the book or the tape, the Order book block's tab (`useBookTab`, the tabs in `blocks/Blocks.tsx`) — the book
 * stays drawn out of sight, so the keys keep its age.
 */
function OneDesk({ ageOut, lang, zone, head }: { ageOut: BookAge | null; lang: ChartLang; zone: string; head: ReactNode }) {
  const coin = useMarket((st) => st.coin);
  const feed = useDeskFeed(coin);
  const ladder = useDeskView((st) => st.ladder);
  const tab = useBookTab((st) => st.tab);
  if (!feed) return null;
  return (
    <div className={s.desk} data-pane={ladder ? (tab === 'trades' ? 'tape' : 'book') : undefined}>
      {head}
      <ScalpBook key={coin} className={s.book} source={feed.source} instrument={coin} flow={feed.flow} lang={lang} timezone={zone} ageOut={ageOut} />
      <ScalpTape key={`${coin}:tape`} className={s.tape} source={feed.source} instrument={coin} flow={feed.flow} lang={lang} timezone={zone} />
    </div>
  );
}

/** The person's own zone, as the chart beside the desk tells time — read once the page is in the browser. */
function useZone(): string {
  const [zone, setZone] = useState('UTC');
  useEffect(() => {
    const own = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (own) setZone(own);
  }, []);
  return zone;
}
