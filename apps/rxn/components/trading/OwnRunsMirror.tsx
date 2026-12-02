'use client';

import { useEffect } from 'react';
import { sliceProgress } from '../../engine/slices.ts';
import { useOwnAlgos } from '@/lib/algos/store';
import { useOwnRunLines, type OwnRunLine } from '@/lib/practice/own-runs';

/**
 * RXN's own algorithms running in Demo, handed to Demo's Bots tab (`lib/practice/own-runs.ts`) with the way to stop one:
 * Demo's own code reaches them only through this door. Draws nothing.
 */
export default function OwnRunsMirror() {
  const runs = useOwnAlgos((st) => st.runs);
  useEffect(() => {
    const lines: OwnRunLine[] = runs
      .filter((r) => r.place === 'practice' && r.state === 'running')
      .map((r) => ({ id: r.id, kind: r.kind, coin: r.coin, side: r.side, done: r.kind === 'twap' ? sliceProgress(r.plan, r.filled, r.made).share : null }));
    useOwnRunLines.setState({ lines, stop: (id) => useOwnAlgos.getState().stop(id) });
  }, [runs]);
  useEffect(() => () => useOwnRunLines.setState({ lines: [], stop: null }), []);
  return null;
}
