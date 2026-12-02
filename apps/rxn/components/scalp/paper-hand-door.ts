'use client';

import { useEffect } from 'react';

/**
 * Practice's hand for the trading ladder (`paper-hand.ts`), loaded only while it is wanted: the paper account's code
 * stays out of the desk's first load, as Practice's own does.
 */
export function usePaperHand(on: boolean): void {
  useEffect(() => {
    if (!on) return;
    let release: (() => void) | null = null;
    let live = true;
    void import('./paper-hand').then(({ startPaperHand }) => {
      if (live) release = startPaperHand();
    });
    return () => {
      live = false;
      release?.();
    };
  }, [on]);
}
