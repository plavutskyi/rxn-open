'use client';

import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { DESK_PATH, SPOT_PATH, TERMINAL } from '@/lib/places';

/** The recorder comes only to the pages that trade, in its own chunk with the stores it reads. */
const JournalRecorder = dynamic(() => import('./JournalRecorder'), { ssr: false });

const TRADING = [TERMINAL, DESK_PATH, SPOT_PATH];

/**
 * Where the trader journal listens: the terminal, the scalper's desk and Spot, in every language — the pages a
 * position is opened and closed on. Elsewhere nothing of it loads.
 */
export function JournalEar() {
  const path = (usePathname() ?? '/').replace(/^\/(?:es|fr|id|ja|ko|pt|ru|tr|uk|vi|zh)(?=\/|$)/, '') || '/';
  return TRADING.some((p) => path === p || path.startsWith(`${p}/`)) ? <JournalRecorder /> : null;
}
