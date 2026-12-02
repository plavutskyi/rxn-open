'use client';

import { useEffect } from 'react';
import { loadKept, syncerOf, syncPractice } from '@/lib/league/client';
import { keepPracticeNow, onPracticeKept } from '@/lib/practice/engine';

/**
 * The Practice league's sync in the terminal: while Demo is open, this browser's new Demo journal lines, the
 * orders resting now and a Reset go to RXN's server as they happen — only on a device that joined the Practice league (it
 * holds a key under `rxn.league.v1`); anywhere else it does nothing at all. It asks the moment the page keeps a change (an
 * order placed, moved or cancelled, a fill), once more right after a sync on its way if something changed meanwhile, and
 * looks every few seconds besides; as the page is hidden, goes away or this view closes, it says what it has at once, in
 * an ask that outlives the page (`syncerOf`). The server asks only when something is new (`syncPractice`). One sync loop
 * a page, however many charts draw it — and one tab of the browser syncing at a time (`client.ts` `oneTab`).
 */
let running = 0;

export function LeagueSync() {
  useEffect(() => {
    running += 1;
    if (running > 1) return () => void (running -= 1);
    const syncer = syncerOf({ kept: loadKept, sync: (k, how) => syncPractice(k, Date.now(), how), flush: keepPracticeNow });
    const onVisibility = () => (document.visibilityState === 'hidden' ? syncer.urgent() : syncer.soon());
    const offKept = onPracticeKept((stored) => syncer.soon(stored));
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', syncer.urgent);
    syncer.soon();
    const every = setInterval(() => syncer.soon(), 5_000);
    return () => {
      running -= 1;
      clearInterval(every);
      offKept();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', syncer.urgent);
      syncer.urgent();
    };
  }, []);
  return null;
}
