'use client';

import { useMarket } from '../market/store.ts';
import { deskInstrumentOf, deskWindowOf, isListedIn } from '../movers/desk.ts';
import { windowsOfPage } from '../workspace/model.ts';
import { useDesk } from '../workspace/store.ts';
import { LEVEL_COLORS, useSignalLevels } from './levels.ts';
import { parseSetupSearch } from './setup-share.ts';

const WAIT_MS = 15_000;

function clearSetupParams(): void {
  const url = new URL(window.location.href);
  url.searchParams.delete('market');
  url.searchParams.delete('tag');
  url.searchParams.delete('levels');
  url.searchParams.delete('color');
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
}

/**
 * Receiver for RXN Squad Alert («Рупор») links (`/desk?market=SOL&tag=breakout&levels=184.5,186.2`):
 * switches the active Desk group to the shared coin AND immediately draws every shared signal level on both DOM and Chart.
 */
export function applyAddressSetup(onApplied?: (info: Readonly<{ coin: string; tag: string | null; count: number }>) => void): () => void {
  if (typeof window === 'undefined') return () => undefined;
  const setup = parseSetupSearch(window.location.search);
  if (!setup) return () => undefined;
  let done = false;
  const tryApply = () => {
    if (done || !isListedIn(useMarket.getState().known, setup.coin)) return;
    done = true;
    clearSetupParams();
    if (useMarket.getState().coin !== setup.coin) {
      useMarket.getState().select(setup.coin);
    }
    const desk = useDesk.getState();
    const ws = desk.ws;
    const page = ws?.pages.find((p) => p.id === ws.active);
    if (ws && page) {
      const id = deskWindowOf(windowsOfPage(page), (w) => ws.windows[w]?.type);
      if (id) desk.dispatch({ t: 'instrument', id, instrument: deskInstrumentOf(setup.coin) });
    }
    let added = 0;
    if (setup.levels.length > 0) {
      useSignalLevels.getState().load();
      added = useSignalLevels.getState().upsertBatch(
        setup.coin,
        setup.levels.map((price) => ({
          price,
          label: setup.tag ? setup.tag.toUpperCase() : 'ALERT',
          color: setup.color ?? LEVEL_COLORS[0],
        })),
      );
    }
    onApplied?.({ coin: setup.coin, tag: setup.tag, count: added || setup.levels.length });
  };
  tryApply();
  const stop = useMarket.subscribe(tryApply);
  const timer = setTimeout(() => {
    if (!done) clearSetupParams();
    done = true;
    stop();
  }, WAIT_MS);
  return () => {
    stop();
    clearTimeout(timer);
  };
}
