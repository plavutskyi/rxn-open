'use client';

import { useEffect } from 'react';

/**
 * Demo's hand for the pro order books, started once for every window that wants it and stopped by the last one out:
 * each window asking for its own would take the hand from the others. Loaded only while Demo is on, so the paper
 * accounts' code stays out of a Live page's first load.
 */
let users = 0;
let release: (() => void) | null = null;
let loading: Promise<void> | null = null;

export function usePaperHand(on: boolean): void {
  useEffect(() => {
    if (!on) return;
    users += 1;
    if (users === 1 && !release) {
      loading = import('@/lib/prodom/paper').then(({ startPaperHand }) => {
        loading = null;
        if (users > 0 && !release) release = startPaperHand();
      });
    }
    return () => {
      users -= 1;
      if (users > 0) return;
      const stop = () => {
        if (users > 0) return;
        release?.();
        release = null;
      };
      if (loading) void loading.then(stop);
      else stop();
    };
  }, [on]);
}
