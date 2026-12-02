'use client';

import { useEffect, useMemo } from 'react';
import { askOwnAlgosStop } from '@/lib/bots-where';
import { handles } from '@/lib/bots/live-state';
import { registerLiveAlgos } from '@/lib/algos/live';
import { registerPracticeAlgos } from '@/lib/algos/practice';
import { useOwnAlgos } from '@/lib/algos/store';
import { useTrading } from '@/lib/trading/store';
import type { AlgoPlace } from '@/lib/algos/types';
import { doneShare } from '@/lib/phone-bots';
import { coinName, type Running } from '../phone/bots/parts';

/**
 * RXN's own TWAPs and trailing stops of a place as the Bots cards: every market's, each with its Stop — the same Stop as
 * on the ticket, and the one «Stop all» over the cards reaches. Draws nothing itself: the cards go to the list that shows
 * them (`onCards`). The place's door is registered here too, so this tab finds and drives the runs it kept — and, with
 * real money, the bots' board's «Stop all» is handed the way to stop them (`handles.own`): this tab's runs, and every
 * other tab's of this browser that drives the account's, told on their channel.
 */
export function OwnCards({ place, onCards }: { place: AlgoPlace; onCards: (cards: readonly Running[]) => void }) {
  const runs = useOwnAlgos((st) => st.runs);
  useEffect(() => (place === 'live' ? registerLiveAlgos() : registerPracticeAlgos()), [place]);
  const cards = useMemo(
    () =>
      runs
        .filter((r) => r.place === place && r.state === 'running')
        .map(
          (r): Running => ({
            id: `own:${r.id}`,
            kind: r.kind === 'twap' ? 'twap' : 'trail',
            market: coinName(r.coin),
            state: 'running',
            where: 'open',
            demo: place === 'practice',
            ...(r.kind === 'twap' ? { result: { words: 'done' as const, share: doneShare(r.filled, r.plan.total) } } : {}),
            stop: () => useOwnAlgos.getState().stop(r.id),
          }),
        ),
    [runs, place],
  );
  useEffect(() => {
    if (place !== 'live') return;
    const mine = {
      stopAll: () => {
        const owner = useTrading.getState().owner;
        if (owner) askOwnAlgosStop(owner);
        useOwnAlgos.getState().stopAll('live', 'HAND');
      },
    };
    handles.own = mine;
    return () => {
      if (handles.own === mine) handles.own = null;
    };
  }, [place]);
  useEffect(() => onCards(cards), [cards, onCards]);
  useEffect(() => () => onCards([]), [onCards]);
  return null;
}
