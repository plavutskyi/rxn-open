import { create } from 'zustand';
import { PREDICT_DAY } from '@/lib/network';
import { dayOf, type Day } from './day.ts';

/**
 * The day's board in the browser: RXN's own route (`/api/predictions/day`), never the venue directly — once when
 * the storefront shows, then every ten minutes while it is in sight. A build without the board (`PREDICT_DAY`) never asks;
 * a deployment whose server says off (`on: false`) is asked no more on this visit. Until the first answer — for six
 * seconds at most — the band keeps its place (`read` false); nothing to show, or no answer — the band is not drawn.
 */

const EVERY_MS = 10 * 60_000;
/** How long the band keeps its place for a first answer: a slow route never leaves empty plates standing. */
const WAIT_MS = 6_000;

type State = { day: Day | null; off: boolean; read: boolean };

export const useDay = create<State>(() => ({ day: null, off: !PREDICT_DAY, read: false }));

let holders = 0;
let timer: ReturnType<typeof setInterval> | null = null;
let lastAt = 0;

async function read(): Promise<void> {
  if (useDay.getState().off) return;
  lastAt = Date.now();
  const late = setTimeout(() => useDay.setState({ read: true }), WAIT_MS);
  try {
    const res = await fetch('/api/predictions/day', { cache: 'no-store' });
    if (!res.ok) return void useDay.setState({ read: true });
    const body = (await res.json()) as unknown;
    if (body && typeof body === 'object' && (body as { on?: unknown }).on === false) {
      useDay.setState({ day: null, off: true, read: true });
      return;
    }
    useDay.setState({ day: dayOf(body), read: true });
  } catch {
    // Offline or refused: what was shown stays until the next read.
    useDay.setState({ read: true });
  } finally {
    clearTimeout(late);
  }
}

const due = () => typeof document !== 'undefined' && document.visibilityState === 'visible' && Date.now() - lastAt >= EVERY_MS;
const onSight = () => {
  if (due()) void read();
};

/** Holds the board while the storefront is on screen; the returned function lets go. Without the board: nothing at all. */
export function holdDay(): () => void {
  if (!PREDICT_DAY) return () => {};
  holders += 1;
  if (holders === 1) {
    if (lastAt === 0 || Date.now() - lastAt >= EVERY_MS) void read();
    timer = setInterval(onSight, 60_000);
    document.addEventListener('visibilitychange', onSight);
  }
  return () => {
    holders -= 1;
    if (holders > 0) return;
    if (timer) clearInterval(timer);
    timer = null;
    document.removeEventListener('visibilitychange', onSight);
  };
}
