'use client';

import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { startFeed } from '@/lib/market/feed';
import { usePractice } from '@/lib/practice/store';
import { PHONE_TO } from '@/lib/window/geometry';
import { enterPractice, PracticeFrame } from '../practice/PracticeFrame';

/**
 * What the bots' pages run: the market's feed — the marks their figures are counted at, each market's lot and
 * leverage — and, while Demo is on in this tab, Demo's own runners, so a bot goes on here as it does in the terminal
 * and a Stop or a Pause acts at once. Demo comes on only by the person's act, as in the terminal (`PracticeFrame`): the
 * link, this tab's own mode, the gear's «Start in practice», or «Try in Demo».
 */
export function BotsRuntime() {
  useEffect(() => startFeed(), []);
  const on = usePractice((st) => st.on && !st.elsewhere);
  useEffect(() => {
    if (!on) return;
    void Promise.all([import('@/lib/practice/grid'), import('@/lib/practice/bots')]).then(([g, b]) => {
      g.runGrids();
      b.runBots();
    });
  }, [on]);
  return <PracticeFrame />;
}

/**
 * How many bots the board shows — null until it is drawn. The head's «New bot» stands only beside bots: on an empty
 * page the one orange action is the grid's own start.
 */
export const useBotsShown = create<Readonly<{ count: number | null }>>(() => ({ count: null }));

/** Demo turned off here: the paper account stays as it stands, and comes back as it was. */
export function leaveDemo(): void {
  void import('@/lib/practice/engine').then((m) => m.stopPractice());
}

export { enterPractice };

/**
 * Whether the page stands on a phone's screen: 480 px and under, the terminal's own line (`PHONE_TO`). Read in the browser;
 * false until then, so the server's drawing and the first one agree.
 */
export function usePhoneWidth(): boolean {
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    const query = matchMedia(`(max-width: ${PHONE_TO}px)`);
    const read = () => setPhone(query.matches);
    read();
    query.addEventListener('change', read);
    return () => query.removeEventListener('change', read);
  }, []);
  return phone;
}

/** The time now, again every `ms`: what «Runs» and seven days are counted to. */
export function useNow(ms = 15_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(timer);
  }, [ms]);
  return now;
}
