'use client';

import { useState } from 'react';
import { formatPrice } from '@/lib/market/hyperliquid';
import { useMarket } from '@/lib/market/store';
import { gridLinesOf, gridTotals, pausePracticeGrid, runGrids, startPracticeGrid, stopPracticeGrid, type StartProblem } from '@/lib/practice/grid';
import { dropGrid, followView, usePracticeGrid } from '@/lib/practice/grid-store';
import { practiceFees, practiceOpens, RXN_PRACTICE_ALGO_RATE } from '@/lib/practice/rules';
import { usePractice } from '@/lib/practice/store';
import { useTicket } from '@/lib/ticket';
import { GridPanel, type GridRunView } from '../grid/GridPanel';
import { usePracticeMarket } from './hooks';

/* The runner comes with practice's own code: a grid kept from the last visit goes on as soon as practice is back. */
runGrids();

/** A coin as a person reads it: a HIP-3 market's own symbol, without its dex. */
const coinName = (coin: string) => (coin.includes(':') ? coin.slice(coin.indexOf(':') + 1) : coin);

/**
 * The grid in practice: the shared panel on the market's live paper book — no money, Hyperliquid's live prices,
 * Hyperliquid's maker rate and RXN's algorithm rate on each fill.
 */
export function PracticeGrid() {
  const coin = useMarket((st) => st.coin);
  const side = useTicket((st) => st.side);
  const market = usePracticeMarket(coin);
  const price = useMarket((st) => st.ctx[coin]?.midPx ?? st.ctx[coin]?.markPx ?? st.mids[coin] ?? null);
  const mark = useMarket((st) => st.ctx[coin]?.markPx ?? null);
  const replay = usePractice((st) => st.replay?.coin === coin);
  const free = usePractice((st) => st.account.free);
  const paper = usePractice((st) => st.books[coin] ?? null);
  const grid = usePracticeGrid((st) => st.grids[coin] ?? null);
  const [refused, setRefused] = useState<StartProblem | null>(null);
  if (!market) return null;
  const px = (v: number | null) => (v === null || !Number.isFinite(v) || v <= 0 ? '—' : formatPrice(v, market.szDecimals));
  const fees = practiceFees();

  let run: GridRunView | null = null;
  if (grid) {
    const resting = gridLinesOf(paper).length;
    run = {
      state: grid.state,
      end: grid.end,
      plan: grid.plan,
      slots: grid.slots,
      leverage: grid.leverage,
      maxLoss: grid.maxLoss,
      floor: grid.floor,
      pairs: grid.pairs,
      outside: grid.outside,
      totals: gridTotals(grid, mark),
      mark: grid.state === 'stopped' ? (grid.final?.mark ?? null) : mark,
      resting: grid.state === 'stopped' ? 0 : resting,
      waiting: grid.state === 'stopped' ? 0 : Math.max(0, grid.plan.lines.length - 1 - resting),
      /* The range it leads — its last move or what it waits for, said on the panel. */
      follow: followView(grid.follow),
    };
  }
  const blocked = !practiceOpens(coin) ? 'MARKET' : replay ? 'REPLAY' : !paper ? 'NO_BOOK' : !paper.flat ? 'NOT_FLAT' : refused;

  return (
    <GridPanel
      practice
      coin={coin}
      name={coinName(coin)}
      szDecimals={market.szDecimals}
      maxLeverage={market.marketMax}
      price={price}
      side={side}
      rates={{ maker: fees.grid, venue: fees.hyperliquidMaker, rxn: RXN_PRACTICE_ALGO_RATE }}
      free={free}
      run={run}
      blocked={blocked}
      px={px}
      onStart={(start) => setRefused(startPracticeGrid({ coin, ...start }))}
      onStop={() => stopPracticeGrid(coin, 'HAND')}
      onResume={() => pausePracticeGrid(coin, false)}
      onDismiss={() => {
        setRefused(null);
        dropGrid(coin);
      }}
    />
  );
}
