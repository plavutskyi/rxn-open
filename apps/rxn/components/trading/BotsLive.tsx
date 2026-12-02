'use client';

import dynamic from 'next/dynamic';
import { useEffect, useMemo, useState } from 'react';
import type { LiveStartDca, LiveStartGrid } from '@/lib/bots/live-start';
import { serverHands, useServerBots } from '@/lib/bots/server-state';
import { doneShare, whereRuns } from '@/lib/phone-bots';
import { useAlgos } from '@/lib/trading/algo/store';
import { serverHandsOf } from '@/lib/trading/bots-server';
import { useTrading } from '@/lib/trading/store';
import { useWallet } from '@/lib/wallet/store';
import { coinName, Mine, type Running } from '../phone/bots/parts';
import { OwnCardsDoor } from './door';

/* The live grid's parts, in a build that has it (`RXN_GRID`): the condition is written out, so without the flag the
   bundler drops them together with the grid's store. */
const GridCards = process.env.NEXT_PUBLIC_RXN_GRID === 'on' ? dynamic(() => import('./BotsGrid').then((m) => m.GridCards), { ssr: false }) : null;
const GridStart = process.env.NEXT_PUBLIC_RXN_GRID === 'on' ? dynamic(() => import('./BotsGrid').then((m) => m.GridStart), { ssr: false }) : null;
const GridLiveStart = process.env.NEXT_PUBLIC_RXN_GRID === 'on' ? dynamic(() => import('./BotsGrid').then((m) => m.GridLiveStart), { ssr: false }) : null;
const DcaLiveStart = process.env.NEXT_PUBLIC_RXN_PILOT === 'on' ? dynamic(() => import('./DcaLiveStart').then((m) => m.DcaLiveStart), { ssr: false }) : null;

/**
 * What runs on the connected account, as the Bots page's cards: the grids and the chases this browser drives,
 * and Hyperliquid's own TWAPs — each with the stop its own panel in the ticket has (the grids' store, the algorithms' store,
 * `stopTwap`). A grid's figure is its result so far at the mark; a TWAP's, how much of it is done. A TWAP whose id
 * Hyperliquid has not said yet is listed without a stop: it cannot be named to cancel. Where the build has RXN's own TWAP
 * and trailing stop, their runs are cards here too, every market's, and «Stop all» stops them with the rest.
 */
function LiveMine() {
  const chases = useAlgos((st) => st.chases);
  const twaps = useTrading((st) => st.twaps);
  const [grids, setGrids] = useState<readonly Running[]>([]);
  const [own, setOwn] = useState<readonly Running[]>([]);
  const bots = useMemo(() => {
    const list: Running[] = [...grids, ...own];
    for (const c of chases) {
      if (c.state !== 'running' && c.state !== 'paused') continue;
      list.push({ id: `chase:${c.id}`, kind: 'chase', market: coinName(c.plan.coin), state: c.stopping ? 'stopping' : c.state, where: whereRuns('chase', false), demo: false, stop: () => void useAlgos.getState().stop(c.id) });
    }
    for (const x of twaps ?? []) {
      if (!x.running) continue;
      const id = x.twapId;
      list.push({
        id: `twap:${x.coin}:${id ?? x.startedAt}`,
        kind: 'twap',
        market: coinName(x.coin),
        state: 'running',
        where: whereRuns('twap', false),
        demo: false,
        result: { words: 'done', share: doneShare(x.executed, x.size) },
        ...(id !== null ? { stop: () => void useTrading.getState().stopTwap(x.coin, id) } : {}),
      });
    }
    return list;
  }, [grids, own, chases, twaps]);
  return (
    <>
      {GridCards && <GridCards onCards={setGrids} />}
      {OwnCardsDoor && <OwnCardsDoor place="live" onCards={setOwn} />}
      <Mine bots={bots} />
    </>
  );
}

/**
 * RXN's bots on RXN's server: the connected account handed to the bots' pages, and the acts its wallet signs —
 * a start, a pause, a stop, «Turn off 24/7» (`lib/trading/bots-server.ts`) — handed to them as this code loads; the
 * wallet is read at each act. Only where the page's server is not off (`useServerBots` `mode`); draws nothing.
 */
function ServerHands() {
  const address = useWallet((st) => st.address);
  const mode = useServerBots((st) => st.mode);
  useEffect(() => {
    if (mode === 'off') return;
    serverHands.current = serverHandsOf(() => {
      const st = useWallet.getState();
      return st.wallet && st.address ? { provider: st.wallet.provider, owner: st.address } : null;
    });
    return () => {
      serverHands.current = null;
    };
  }, [mode]);
  useEffect(() => {
    if (mode === 'off') return;
    const account = address?.toLowerCase() ?? null;
    if (useServerBots.getState().account !== account) useServerBots.setState({ account, read: null, failed: false, said: null });
  }, [address, mode]);
  return null;
}

/**
 * The Bots page's live parts, through the one door to trading code: `mine` — what runs; `grid` — the grid's start;
 * `start` — the new grid's start window over its screen, the grid it counted handed in. The window holds no
 * server hands of its own: the page's `mine` part keeps them.
 */
export default function BotsLive(
  props:
    | Readonly<{ part: 'mine' | 'grid' }>
    | Readonly<{ part: 'start'; grid: LiveStartGrid; onClose: () => void }>
    | Readonly<{ part: 'dca-start'; dca: LiveStartDca; onClose: () => void }>,
) {
  if (props.part === 'start') return GridLiveStart ? <GridLiveStart grid={props.grid} onClose={props.onClose} /> : null;
  if (props.part === 'dca-start') return DcaLiveStart ? <DcaLiveStart dca={props.dca} onClose={props.onClose} /> : null;
  return (
    <>
      <ServerHands />
      {props.part === 'mine' ? <LiveMine /> : GridStart ? <GridStart /> : null}
    </>
  );
}
