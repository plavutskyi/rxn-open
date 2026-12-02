'use client';

import { goLive } from '@/lib/practice/engine';
import { placed } from '@/lib/window/layout';
import { useWindows } from '@/lib/window/store';

/**
 * «Go live» from anywhere practice shows it: practice ends where it stands (kept for later) and the ticket comes forward —
 * on a build that trades, at the wallet step with the wallets of this browser open; on rxn.gg's preview, at
 * «Trading opens soon». Nothing here signs.
 */
export function goLiveHere(coin: string): void {
  goLive(coin);
  const windows = useWindows.getState();
  if (windows.desk && placed(windows.layout, 'trade')) windows.raise('trade');
}
