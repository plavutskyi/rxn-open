import { useMarket } from '../market/store.ts';
import { deskInstrumentOf, deskWindowOf, isListedIn } from '../movers/desk.ts';
import { windowsOfPage } from './model.ts';
import { useDesk } from './store.ts';

/**
 * Bidirectional multi-monitor coin sync between RXN Screener (`/screener`, `BroadcastChannel('rxn.screener.sync')`)
 * and RXN Pro Scalper Terminal (`/desk`):
 * - Clicking any coin in Screener v2 (e.g. on Monitor 2 or via `Ctrl+Shift+S` in RXN Desktop) immediately switches
 *   the active Pro Scalper DOM & Chart group on Monitor 1 to that coin.
 * - Switching coins in `/desk` broadcasts `{ type: 'select', coin, source: 'desk' }` on the same channel so a
 *   popped-out Screener 2nd-monitor Pro Chart (`/screener?popout=1`) stays in lockstep without echo loops.
 */

export const SCREENER_SYNC_CHANNEL = 'rxn.screener.sync';

export type ScreenerSyncMessage = Readonly<{
  type: 'select';
  coin: string;
  source?: 'desk';
}>;

/** Pure parser for incoming Screener sync messages; ignores invalid payloads and Desk's own broadcasts. */
export function parseScreenerSync(raw: unknown): string | null {
  if (!raw || typeof raw !== 'object') return null;
  const d = raw as Partial<ScreenerSyncMessage>;
  if (d.type !== 'select' || d.source === 'desk') return null;
  if (typeof d.coin !== 'string') return null;
  const coin = d.coin.trim();
  return coin.length > 0 && coin.length <= 40 ? coin : null;
}

function activeDeskWindow(): Readonly<{ id: string; coin: string | null }> | null {
  const ws = useDesk.getState().ws;
  if (!ws) return null;
  const page = ws.pages.find((p) => p.id === ws.active);
  if (!page) return null;
  const id = deskWindowOf(windowsOfPage(page), (w) => ws.windows[w]?.type);
  if (!id) return null;
  return { id, coin: ws.windows[id]?.instrument.coin ?? null };
}

export function connectDeskScreenerSync(): () => void {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return () => undefined;
  let ch: BroadcastChannel;
  try {
    ch = new BroadcastChannel(SCREENER_SYNC_CHANNEL);
  } catch {
    return () => undefined;
  }

  let lastCoin = activeDeskWindow()?.coin ?? null;
  let applyingRemote = false;

  const onMessage = (ev: MessageEvent<unknown>) => {
    const coin = parseScreenerSync(ev.data);
    if (!coin) return;
    if (!isListedIn(useMarket.getState().known, coin)) return;
    const target = activeDeskWindow();
    if (!target || target.coin === coin) return;
    applyingRemote = true;
    lastCoin = coin;
    try {
      useDesk.getState().dispatch({ t: 'instrument', id: target.id, instrument: deskInstrumentOf(coin) });
    } finally {
      applyingRemote = false;
    }
  };

  ch.addEventListener('message', onMessage);

  const unsubDesk = useDesk.subscribe(() => {
    if (applyingRemote) return;
    const coin = activeDeskWindow()?.coin ?? null;
    if (!coin || coin === lastCoin) return;
    lastCoin = coin;
    try {
      ch.postMessage({ type: 'select', coin, source: 'desk' } satisfies ScreenerSyncMessage);
    } catch {
      /* Channel closed. */
    }
  });

  return () => {
    unsubDesk();
    ch.removeEventListener('message', onMessage);
    try {
      ch.close();
    } catch {
      /* Already closed. */
    }
  };
}
