import { create } from 'zustand';
import { holdBook } from '../predictions/feed.ts';
import { clockSkew } from '../predictions/radar.ts';
import { PREDICT_SCREENER_API } from './flag.ts';
import { liveOf, type LiveBook } from './rows.ts';
import { wireOf, type ScreenWire } from './wire.ts';

/**
 * The prediction screener's reads in the browser — nothing signed, nothing sent but reads:
 *
 * - **The snapshot** — RXN's own route (`/api/predictions/screener`), never the venue: every `POLL_MS` while the page is
 *   in sight, at once when it comes back into sight; the edge answers most of them from its cache.
 * - **Books of the rows in sight** — on the page's one socket (`holdBook`), at most `MAX_BOOKS`, let go as a row leaves
 *   the screen: their top and depth stay live between two snapshots. Never every market's book.
 *
 * What a book brings is gathered and handed to the page once a second, so a busy book never redraws the table each tick.
 */

export const POLL_MS = 10_000;
export const MAX_BOOKS = 16;
const FLUSH_MS = 1_000;

export type ScreenStatus = 'reading' | 'live' | 'down';

type State = {
  wire: ScreenWire | null;
  status: ScreenStatus;
  /** The server's clock less this device's (ms), from the last answer's `Date` and `Age`. */
  skew: number;
  live: Readonly<Record<string, LiveBook>>;
};

export const useScreen = create<State>(() => ({ wire: null, status: 'reading', skew: 0, live: {} }));

async function readOnce(): Promise<void> {
  try {
    const res = await fetch(PREDICT_SCREENER_API, { headers: { accept: 'application/json' } });
    if (!res.ok) throw new Error(String(res.status));
    const wire = wireOf(await res.json());
    if (!wire) throw new Error('not a snapshot');
    useScreen.setState({ wire, status: 'live', skew: clockSkew(res.headers.get('date'), res.headers.get('age'), Date.now()) });
  } catch {
    /* What was read stays on screen, said as paused; nothing read yet — the page says the venue did not answer. */
    useScreen.setState({ status: 'down' });
  }
}

let running: { users: number; stop: () => void } | null = null;

/** Reads the snapshot while anyone holds it; returns the release. */
export function startScreen(): () => void {
  if (running) running.users += 1;
  else {
    let timer: ReturnType<typeof setTimeout> | null = null;
    let stopped = false;
    const tick = async () => {
      if (stopped) return;
      if (document.visibilityState === 'visible') await readOnce();
      if (!stopped) timer = setTimeout(tick, POLL_MS);
    };
    const back = () => {
      if (document.visibilityState !== 'visible' || stopped) return;
      if (timer) clearTimeout(timer);
      void tick();
    };
    document.addEventListener('visibilitychange', back);
    void tick();
    running = {
      users: 1,
      stop: () => {
        stopped = true;
        if (timer) clearTimeout(timer);
        document.removeEventListener('visibilitychange', back);
      },
    };
  }
  let released = false;
  return () => {
    if (released || !running) return;
    released = true;
    running.users -= 1;
    if (running.users <= 0) {
      running.stop();
      running = null;
    }
  };
}

const held = new Map<string, () => void>();
let pending: Record<string, LiveBook> = {};
let flushTimer: ReturnType<typeof setTimeout> | null = null;

const flush = () => {
  flushTimer = null;
  const add = pending;
  pending = {};
  useScreen.setState((s) => ({ live: { ...s.live, ...add } }));
};

/**
 * Holds the books of exactly these first sides (the rows in sight), at most `MAX_BOOKS`: new ones taken, those gone let
 * go and forgotten. Call with an empty list to let all go.
 */
export function holdScreenBooks(coins: readonly string[]): void {
  const want = new Set(coins.slice(0, MAX_BOOKS));
  for (const [coin, release] of held) {
    if (want.has(coin)) continue;
    release();
    held.delete(coin);
    delete pending[coin];
    useScreen.setState((s) => {
      if (!(coin in s.live)) return s;
      const live = { ...s.live };
      delete live[coin];
      return { live };
    });
  }
  for (const coin of want) {
    if (held.has(coin)) continue;
    held.set(
      coin,
      holdBook(coin, (book) => {
        /* The venue stamps a book in its own time, as the server's read is stamped; a book without one, now by the server's clock. */
        pending[coin] = liveOf(book, book.time || Date.now() + useScreen.getState().skew);
        flushTimer ??= setTimeout(flush, FLUSH_MS);
      }),
    );
  }
}
