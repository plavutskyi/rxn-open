'use client';

import { useEffect, type RefObject } from 'react';
import { create } from 'zustand';
import { keptMe } from '@/lib/points/me';

/**
 * Who never waits for the first screen: a person with an account on this device, whose wallet, position and Panic come
 * as the page wakes, and a link that asks for the wallet (`?connect=1`, every page's Connect in the bar).
 */
const noWait = (): boolean => typeof location !== 'undefined' && (keptMe() !== null || new URLSearchParams(location.search).get('connect') === '1');

/**
 * Whether the phone's first screen stands: the market's chart drawn, then a still moment. What the first screen
 * does not need — the trading code (the wallet, the RXN key, the account), the sheets — comes then, so a weak phone draws
 * the market and its chart first. Only someone with no account yet waits for it (`noWait`). The terminal reads it for its
 * trading root; the desk never waits for it.
 */
export const useFirstScreen = create<{ stood: boolean }>(() => ({ stood: noWait() }));

/** However the chart fares (a network that never answers), the rest comes after this long. */
const AT_MOST_MS = 8_000;

/** The phone marks its first screen standing once a canvas is drawn in `chart`, and the page is still. */
export function useStand(chart: RefObject<HTMLElement | null>): boolean {
  const stood = useFirstScreen((st) => st.stood);
  useEffect(() => {
    if (stood) return;
    const stand = () => useFirstScreen.setState({ stood: true });
    let idle: number | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const still = () => {
      if (idle !== null || timer !== null) return;
      if ('requestIdleCallback' in window) idle = window.requestIdleCallback(stand, { timeout: 2_000 });
      else timer = setTimeout(stand, 800);
    };
    const box = chart.current;
    const drawn = () => box?.querySelector('canvas') != null;
    const watch = new MutationObserver(() => drawn() && still());
    if (box) watch.observe(box, { childList: true, subtree: true });
    if (drawn()) still();
    const latest = setTimeout(stand, AT_MOST_MS);
    return () => {
      watch.disconnect();
      clearTimeout(latest);
      if (idle !== null) window.cancelIdleCallback(idle);
      if (timer !== null) clearTimeout(timer);
    };
  }, [stood, chart]);
  return stood;
}
