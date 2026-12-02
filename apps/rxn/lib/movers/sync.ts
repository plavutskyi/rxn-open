'use client';

/**
 * Multi-monitor chart & Scalp Desk synchronization for rxn.gg/screener:
 * - Selecting a coin in Screener broadcasts `{ type: 'select', coin }` over `BroadcastChannel('rxn.screener.sync')`
 *   so both a popped-out 2nd-monitor Pro Chart (`/screener?popout=1`) AND RXN Pro Scalp Desk (`/desk`) switch cleanly.
 * - Switching a coin inside `/desk` broadcasts `{ type: 'select', coin, source: 'desk' }`; `subscribeDeskCoin`
 *   listens ONLY for `source === 'desk'` so Screener's Quick-Inspect follows Desk with zero echo loops.
 */

const CHANNEL = 'rxn.screener.sync';

type SyncMessage = Readonly<{ type: 'select'; coin: string; source?: 'desk' }>;

function openChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return null;
  try {
    return new BroadcastChannel(CHANNEL);
  } catch {
    return null;
  }
}

export function broadcastScreenerCoin(coin: string): void {
  const ch = openChannel();
  if (!ch) return;
  try {
    ch.postMessage({ type: 'select', coin } satisfies SyncMessage);
  } finally {
    ch.close();
  }
}

export function subscribeScreenerCoin(onCoin: (coin: string) => void): () => void {
  const ch = openChannel();
  if (!ch) return () => undefined;
  const handler = (ev: MessageEvent<unknown>) => {
    const d = ev.data as Partial<SyncMessage> | null;
    if (d && d.type === 'select' && typeof d.coin === 'string' && d.coin.length > 0 && d.coin.length <= 40) {
      onCoin(d.coin);
    }
  };
  ch.addEventListener('message', handler);
  return () => {
    ch.removeEventListener('message', handler);
    ch.close();
  };
}

/** Subscribes ONLY to coin changes initiated from `/desk` (`source === 'desk'`) to avoid echo loops. */
export function subscribeDeskCoin(onCoin: (coin: string) => void): () => void {
  const ch = openChannel();
  if (!ch) return () => undefined;
  const handler = (ev: MessageEvent<unknown>) => {
    const d = ev.data as Partial<SyncMessage> | null;
    if (d && d.type === 'select' && d.source === 'desk' && typeof d.coin === 'string' && d.coin.length > 0 && d.coin.length <= 40) {
      onCoin(d.coin);
    }
  };
  ch.addEventListener('message', handler);
  return () => {
    ch.removeEventListener('message', handler);
    ch.close();
  };
}

/** Opens or reuses the dedicated 2nd-monitor Pro-Chart window for `coin`. */
export function openSecondMonitorChart(hrefOfPath: (path: string) => string, coin: string): boolean {
  if (typeof window === 'undefined') return false;
  const url = hrefOfPath(`/screener?popout=1&coin=${encodeURIComponent(coin)}`);
  const features = 'popup=yes,width=1360,height=860,resizable=yes,scrollbars=no';
  const win = window.open(url, 'rxn-screener-popout', features);
  if (win) {
    try {
      win.focus();
    } catch {
      /* Browser may block focus when invoked asynchronously. */
    }
    broadcastScreenerCoin(coin);
    return true;
  }
  return false;
}
