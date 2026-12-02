'use client';

import { useEffect, useState } from 'react';
import { keptMe, useMe } from '@/lib/points/me';
import { usePractice } from '@/lib/practice/store';

/**
 * Whether the positions block has nothing to show: no account on this device — no wallet connected now or
 * kept from before — and Demo holding no position and no order. The desk then stands the block at its least and gives
 * the height to the chart and the book (`lib/blocks.ts` `presetOf`).
 *
 * Once there is something — a wallet, a Demo position or order — the answer stays «not quiet» for the page's life: the
 * band grows when the first position opens and never jumps back under a chart someone is reading.
 */
let held = false;

const holdsNow = (): boolean => {
  if (useMe.getState().address !== null || keptMe() !== null) return true;
  const practice = usePractice.getState();
  return practice.on && Object.values(practice.books).some((book) => book.position || book.lines.length > 0);
};

/** Read where it is asked: in an effect or a handler of the desk, never while a page is drawn on the server. */
export function quietNow(): boolean {
  if (!held && holdsNow()) held = true;
  return !held;
}

/**
 * The same answer for the desk's drawing, following the wallet and Demo. Null until the browser has looked: the desk
 * stands as its first effect stood it, so a kept wallet's band is not shrunk and grown back on every load.
 */
export function useQuietBand(): boolean | null {
  const [quiet, setQuiet] = useState<boolean | null>(null);
  useEffect(() => {
    const read = () => setQuiet(quietNow());
    read();
    const offMe = useMe.subscribe(read);
    const offPractice = usePractice.subscribe(read);
    return () => {
      offMe();
      offPractice();
    };
  }, []);
  return quiet;
}
