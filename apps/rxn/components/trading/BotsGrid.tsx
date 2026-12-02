'use client';

import { useEffect, useMemo } from 'react';
import { useMarket } from '@/lib/market/store';
import { whereRuns } from '@/lib/phone-bots';
import { gridNet, gridUnrealised } from '@/lib/trading/algo/grid';
import { useGrids } from '@/lib/trading/algo/grid-store';
import { useWallet } from '@/lib/wallet/store';
import { coinName, type Running } from '../phone/bots/parts';
import { LiveGrid } from './LiveGrid';
import { Connect } from './TradePanel';

/**
 * The live grids as the Bots page's cards, handed up to the list that draws them: each grid this browser
 * knows — its state, its result so far at the mark, and the stop its own panel has. Draws nothing. A module of its own,
 * loaded only in a build with the live grid (`RXN_GRID`): without the flag no code of the grid's store rides along.
 */
export function GridCards({ onCards }: { onCards: (cards: readonly Running[]) => void }) {
  const grids = useGrids((st) => st.grids);
  const ctx = useMarket((st) => st.ctx);
  const cards = useMemo(
    () =>
      grids.flatMap((g): Running[] => {
        if (g.state === 'stopped') return [];
        const unrealised = gridUnrealised(g.plan, g.slots, ctx[g.coin]?.markPx ?? null);
        return [
          {
            id: `grid:${g.coin}`,
            kind: 'grid',
            market: coinName(g.coin),
            state: g.state,
            where: whereRuns('grid', false),
            demo: false,
            result: { words: 'net', money: gridNet({ realised: g.realised + g.outside, unrealised, funding: g.funding, fees: g.fees }) },
            stop: () => void useGrids.getState().stop(g.coin, 'HAND'),
          },
        ];
      }),
    [grids, ctx],
  );
  useEffect(() => onCards(cards), [cards, onCards]);
  useEffect(() => () => onCards([]), [onCards]);
  return null;
}

/** The live grid's own panel for the market on screen: before a wallet its start is «Connect wallet», as the ticket's is. */
export function GridStart() {
  const coin = useMarket((st) => st.coin);
  const connected = useWallet((st) => st.status === 'connected');
  return <LiveGrid coin={coin} send={connected ? undefined : <Connect />} />;
}

/** The live grid's start window on the new grid's screen: in this chunk, so it rides behind `RXN_GRID` alone. */
export { GridLiveStart } from './GridLiveStart';
