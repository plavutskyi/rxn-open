'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BURST_WINDOWS,
  EMPTY_LOG,
  MINUTE_MS,
  nextLog,
  scan,
  tradesVolume,
  windowVolume,
  type BurstWindow,
  type Quote,
  type ScreenMarket,
  type ScreenRules,
  type Signal,
  type SignalLog,
} from '@/engine/screen';
import { deskBus } from '@/lib/desklink/bus';
import { holdPrints, printsOf, pulseOf, startPulse, usePulse } from '@/lib/desklink/feed';
import { useQuotes } from '../quotes/useQuotes';

/** How often the screen is counted again besides each new reading: the big prints come all the time. */
const SCAN_EVERY_MS = 2_000;
/** How long the desk has to have watched before a burst can be read at all. */
const WARM_MS = 2 * MINUTE_MS;

/** The perps whose trades are heard: the busiest of Hyperliquid's own and the HIP-3 dexes'. */
function watchedOf(quotes: readonly Quote[], most: number): string[] {
  return quotes
    .filter((q) => q.kind === 'perp')
    .sort((a, b) => b.volume - a.volume)
    .slice(0, most)
    .map((q) => q.coin);
}

/** What the screen knows of each market now: its windows' dollars — from its trades where heard long enough, else estimated from its day — and its price the move window ago. */
export function screenMarkets(quotes: readonly Quote[], rules: ScreenRules, now: number): ScreenMarket[] {
  const pulse = pulseOf();
  const prints = printsOf();
  const moveMs = rules.move.minutes * MINUTE_MS;
  const slack = Math.max(20_000, moveMs / 4);
  return quotes.map((q) => {
    const windows: Partial<Record<BurstWindow, { usd: number | null; exact: boolean }>> = {};
    if (rules.volume.on && q.volume >= rules.volume.minDayUsd) {
      const readings = pulse.readings(q.coin);
      const heard = prints.heardFrom(q.coin);
      for (const w of BURST_WINDOWS) {
        const exact = tradesVolume(prints.list(q.coin), now, w * MINUTE_MS, heard);
        windows[w] = exact !== null ? { usd: exact, exact: true } : { usd: windowVolume(readings, now, w * MINUTE_MS), exact: false };
      }
    }
    return {
      coin: q.coin,
      market: q.kind,
      base: q.base,
      price: q.price,
      dayUsd: q.volume,
      funding: q.funding,
      listedAt: q.listedAt,
      windows,
      startPrice: rules.move.on ? pulse.priceAt(q.coin, now - moveMs, slack) : null,
    };
  });
}

/**
 * The screener's signals by its rules: counted again with each reading the desk's memory takes and every two seconds,
 * kept as a log (a condition holding stays one line); each new one said on the desk's bus for the alerts, and handed to
 * `onNew` for the sound and the light — but not what already holds at the first count, which is listed quietly. The busiest `watch` perps are heard trade by trade, for the big prints and exact
 * bursts.
 */
export function useSignals(rules: ScreenRules, watch: number, onNew: (signals: readonly Signal[]) => void): Readonly<{ log: SignalLog; warming: boolean; clear: () => void }> {
  const { quotes } = useQuotes();
  const tick = usePulse((st) => st.tick);
  const [log, setLog] = useState<SignalLog>(EMPTY_LOG);
  const [started] = useState(() => Date.now());
  const [clock, setClock] = useState(0);
  const held = useRef({ log: EMPTY_LOG, lastScan: Date.now(), onNew, first: true });
  held.current.onNew = onNew;
  useEffect(() => startPulse(), []);
  useEffect(() => {
    const timer = setInterval(() => setClock((n) => n + 1), SCAN_EVERY_MS);
    return () => clearInterval(timer);
  }, []);
  const watched = useMemo(() => watchedOf(quotes, rules.trade.on || rules.volume.on ? watch : 0).join(','), [quotes, watch, rules.trade.on, rules.volume.on]);
  useEffect(() => (watched ? holdPrints(watched.split(',')) : undefined), [watched]);
  const byCoin = useMemo(() => new Map(quotes.map((q) => [q.coin, q])), [quotes]);

  useEffect(() => {
    if (!quotes.length) return;
    const now = Date.now();
    const since = held.current.lastScan - SCAN_EVERY_MS;
    held.current.lastScan = now;
    const prints = printsOf()
      .since(since)
      .map((p) => {
        const q = byCoin.get(p.coin);
        return { ...p, base: q?.base ?? p.coin, market: q?.kind ?? ('perp' as const) };
      });
    const { log: next, added } = nextLog(held.current.log, scan(screenMarkets(quotes, rules, now), prints, rules, now), now);
    held.current.log = next;
    setLog(next);
    // What already holds when the screener opens is listed quietly: only what comes after is news.
    const quiet = held.current.first;
    held.current.first = false;
    if (added.length && !quiet) {
      for (const signal of added) deskBus.emit({ type: 'signal', signal });
      held.current.onNew(added);
    }
    // `tick` and `clock` are the clocks the screen is counted by.
  }, [quotes, rules, byCoin, tick, clock]);

  return {
    log,
    warming: Date.now() - started < WARM_MS,
    clear: () => {
      held.current.log = { signals: [], seen: held.current.log.seen };
      setLog(held.current.log);
    },
  };
}
