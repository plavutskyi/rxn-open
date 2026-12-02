'use client';

import type { RyntraChartApi, RyntraChartProps } from '@ryntra/core/chart';
import { TradeFlow, withTradeBars } from '@ryntra/core/chart/scalp';
import { useEffect, useMemo } from 'react';
import { create } from 'zustand';
import type { ChartSource } from '@/lib/chart/contract';
import { chartFeed } from '@/lib/chart/feed';
import type { ChartPlace } from '@/lib/chart/prefs';
import { DOM, LADDER } from '@/lib/network';

/**
 * The scalper's desk, shared by the blocks of the Scalp view: one store of trades per market (`TradeFlow` of
 * `@ryntra/core/chart/scalp`) that the book's trades at each price, the tape, the bars of a count of trades and the
 * buying and selling under the candles all count — the same trades from the same moment — and the chart source with
 * those bars built from it; the desk's market and each pinned one (`MultiDesk.tsx`) have their own. Everything
 * comes from the page's one feed (`chartFeed()`): no socket of its own.
 *
 * A store listens while a block holds it and a few seconds after (a view switched and back keeps its count); then it
 * goes, and the next one starts afresh — a store that stopped listening would count across a hole.
 */

export type DeskFeed = Readonly<{ coin: string; flow: TradeFlow; source: ChartSource }>;

type Held = { feed: DeskFeed; holders: number; stop: (() => void) | null; linger: ReturnType<typeof setTimeout> | null; made: number };

const held = new Map<string, Held>();
const LINGER_MS = 15_000;
/**
 * A store no block has held this long was made by a draw that never committed. Younger ones are kept: several markets
 * drawn in one pass (the pinned markets) each make theirs before any block holds one, and the chart and a pinned
 * market of the same coin share one store.
 */
const UNHELD_MS = 5_000;

function entryOf(coin: string): Held {
  let entry = held.get(coin);
  if (!entry) {
    const now = Date.now();
    // Stores no block ever held (a draw that never committed) go when another market's is made.
    for (const [other, e] of held) if (!e.holders && !e.stop && now - e.made > UNHELD_MS) held.delete(other);
    const base = chartFeed().source;
    const flow = new TradeFlow();
    entry = { feed: { coin, flow, source: withTradeBars(base, { flow }) }, holders: 0, stop: null, linger: null, made: now };
    held.set(coin, entry);
  }
  return entry;
}

/** Holds the very store a block drew with — back in the list if it had gone, listening again if it had stopped. */
function hold(entry: Held): () => void {
  const coin = entry.feed.coin;
  if (held.get(coin) !== entry) held.set(coin, entry);
  if (entry.linger !== null) clearTimeout(entry.linger);
  entry.linger = null;
  entry.holders += 1;
  entry.stop ??= entry.feed.flow.connect(chartFeed().source, coin);
  let on = true;
  return () => {
    if (!on) return;
    on = false;
    entry.holders -= 1;
    if (entry.holders > 0) return;
    entry.linger = setTimeout(() => {
      entry.linger = null;
      if (entry.holders > 0) return;
      entry.stop?.();
      entry.stop = null;
      if (held.get(coin) === entry) held.delete(coin);
    }, LINGER_MS);
  };
}

/** The desk's store and source for a market, held while the block is on screen; null while `on` is false. */
export function useDeskFeed(coin: string, on = true): DeskFeed | null {
  const entry = useMemo(() => (on ? entryOf(coin) : null), [coin, on]);
  useEffect(() => (entry ? hold(entry) : undefined), [entry]);
  return entry?.feed ?? null;
}

/** The Scalp view's chart as its keys reach it: what the core chart's `onReady` gave, null while it is not on screen. */
export const useDeskChart = create<{ chart: RyntraChartApi | null; setChart: (chart: RyntraChartApi | null) => void }>((set) => ({
  chart: null,
  setChart: (chart) => set({ chart }),
}));

/**
 * The Scalp view with its ladder: while the chart draws the ladder, the book block shows one of the desk's two —
 * the scalper's book or the tape — a tab each, as the Order book block on Trade does (`blocks/book-tab.ts`: the book
 * first, the choice kept); the one out of sight stays drawn, so the keys keep the book's age. `ladder` — the chart draws
 * it now (`useLadderShown`, from the chart).
 */
export const useDeskView = create<{ ladder: boolean; setLadder: (on: boolean) => void }>((set) => ({
  ladder: false,
  setLadder: (ladder) => set({ ladder }),
}));

/** The Scalp chart tells the desk whether its ladder stands (null elsewhere: another place's chart says nothing). */
export function useLadderShown(on: boolean | null): void {
  useEffect(() => {
    if (on === null) return;
    useDeskView.getState().setLadder(on);
    return () => useDeskView.getState().setLadder(false);
  }, [on]);
}

/** As many prices as the ladder may show: it shows fewer, as many as its height holds. */
const LADDER_ROWS = 60;

/**
 * The core's ladder on the Scalp view (its own flag `RXN_LADDER`, off by default): the core's price ladder
 * beside the candles — the book at the venue's step, the person's orders and the position's entry on their rows. A click
 * on a row's buy side drafts a buy there, on its sell side a sell — a limit where the price rests, a stop where it
 * waits — of the ticket's size, through the chart's own trading layer: the same checks as the chart's «+», Review unless
 * one-click is on, the paper account in Practice; nothing is placed from a book older than the limit for orders. The
 * core draws it only with a trading layer (a build that trades, or Practice). Null elsewhere: on Trade, Research and the
 * phone the chart stays as it is.
 */
export function deskLadder(place: ChartPlace): RyntraChartProps['ladder'] {
  return CHART_LADDER && place === 'scalp' ? { rows: LADDER_ROWS } : null;
}

/**
 * Whether the Scalp chart draws the core's ladder beside its candles: `RXN_LADDER`, unless the desk's own trading ladder
 * (`RXN_DOM`, `Dom.tsx`) stands in the book block — one ladder on the view, never two. The desk's layout reads
 * it too (`lib/blocks.ts` `presetOf`): without the chart's ladder the book block keeps its own width.
 */
export const CHART_LADDER: boolean = LADDER && !DOM;
