import { create } from 'zustand';
import { parseAccount } from '../../engine/info.ts';
import { mergeFeeds, type WireItem } from '../calendar/wire.ts';
import { INFO_URL } from '../market/hyperliquid.ts';
import { hlFetch } from '../market/info.ts';
import { useMarket } from '../market/store.ts';
import { useMe } from '../points/me.ts';
import { usePractice } from '../practice/store.ts';
import { itemsNow, WIRE_STALE_MS, type WireAnswer, type WireEntry } from './line.ts';

export { isStale, itemsNow, lineItemOf, lineStateOf, missedOf, nextOf, noneRead, type LineState } from './line.ts';

/**
 * The market wire in the page: each market's answer of `/api/wire`, read when the line asks for it and kept a
 * minute on this page (`WIRE_PAGE.freshMs`) — the CDN keeps it a minute too, so a page left open asks the server at most
 * once in `WIRE_PAGE.everyMs` and Hyperliquid not at all. «All my positions» reads each market held, at most
 * `WIRE_PAGE.heldMost`: Demo's from practice's own books; Live's from the connected account's public positions —
 * Hyperliquid's `clearinghouseState` on each dex the page already lists (weight 2 each), kept a minute.
 */

export const WIRE_PAGE = {
  freshMs: 60_000,
  /** The line asks again this often while the page is in sight. */
  everyMs: 120_000,
  /** A failed read waits this long before the next try. */
  failedMs: 30_000,
  heldMost: 8,
  heldFreshMs: 60_000,
  /** An answer older than this is not shown (`line.ts`). */
  staleMs: WIRE_STALE_MS,
} as const;

type Entry = WireEntry;

type State = {
  entries: Readonly<Record<string, Entry>>;
  /** The markets held, as last read: null — not read yet. */
  held: Readonly<{ at: number; coins: readonly string[]; owner: string | null; demo: boolean }> | null;
};

export const useWire = create<State>(() => ({ entries: {}, held: null }));

const keyOf = (coin: string, lang: string) => `${lang}|${coin}`;

/** Reads a market's wire unless this page holds a fresh one (or one is on its way). */
export function ensureWire(coin: string, lang: string, now = Date.now()): void {
  const key = keyOf(coin, lang);
  const entry = useWire.getState().entries[key];
  /* A failed read, or an answer with a part unread, is asked again sooner than a whole one. */
  const holed = entry?.status === 'failed' || (entry?.answer?.unread.length ?? 0) > 0;
  if (entry && (entry.status === 'loading' || now - entry.at < (holed ? WIRE_PAGE.failedMs : WIRE_PAGE.freshMs))) return;
  const set = (next: Entry) => useWire.setState((st) => ({ entries: { ...st.entries, [key]: next } }));
  /* Asked again after a read that failed: the answer held stays marked as not the last word until this one comes back. */
  const missed = Boolean(entry?.answer) && (entry?.status === 'failed' || entry?.missed === true);
  set({ at: now, status: 'loading', answer: entry?.answer ?? null, missed });
  void fetch(`/api/wire?coin=${encodeURIComponent(coin)}&lang=${encodeURIComponent(lang)}`)
    .then(async (response) => {
      if (!response.ok) throw new Error(String(response.status));
      const answer = (await response.json()) as WireAnswer;
      if (answer?.coin !== coin || !Array.isArray(answer.items)) throw new Error('not a wire');
      set({ at: Date.now(), status: 'ready', answer });
    })
    .catch(() => set({ at: Date.now(), status: 'failed', answer: entry?.answer ?? null, missed: Boolean(entry?.answer) }));
}

/** A market's wire as this page holds it: its answer (null while none came), and whether one is on its way. */
export function useWireOf(coin: string, lang: string): Entry | null {
  return useWire((st) => st.entries[keyOf(coin, lang)] ?? null);
}

/** The markets Demo holds: practice's own books with a position. */
function practiceHeld(): readonly string[] {
  const books = usePractice.getState().books;
  return Object.entries(books)
    .filter(([, book]) => book?.position && Number(book.position.size) !== 0)
    .map(([coin]) => coin);
}

/** The markets a public account holds: its positions on Hyperliquid's own dex and each HIP-3 dex the page lists. */
async function accountHeld(owner: string): Promise<readonly string[]> {
  const dexes = ['', ...useMarket.getState().dexList.map((d) => d.name)];
  const bodies = await Promise.all(
    dexes.map((dex) =>
      hlFetch(INFO_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dex ? { type: 'clearinghouseState', user: owner, dex } : { type: 'clearinghouseState', user: owner }) })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ),
  );
  return bodies.flatMap((body) => parseAccount(body)?.positions.filter((p) => p.size !== 0).map((p) => p.coin) ?? []);
}

/** Reads the markets held — Demo's at once, Live's from Hyperliquid — unless this page read them a moment ago for the same account. */
export async function readHeld(now = Date.now()): Promise<void> {
  const demo = usePractice.getState().on;
  const owner = useMe.getState().address;
  const held = useWire.getState().held;
  /* Demo's books are on this page: read every time. An account's positions: once a minute for the same account. */
  if (!demo && held && !held.demo && held.owner === owner && now - held.at < WIRE_PAGE.heldFreshMs) return;
  const coins = demo ? practiceHeld() : owner ? await accountHeld(owner).catch(() => [] as readonly string[]) : [];
  useWire.setState({ held: { at: Date.now(), coins: [...new Set(coins)].slice(0, WIRE_PAGE.heldMost), owner, demo } });
}

/** The feed of several markets as one — each happening once, coming soonest first, then newest first. */
export function feedOfMany(entries: Readonly<Record<string, Entry>>, coins: readonly string[], lang: string, now: number): readonly WireItem[] {
  return mergeFeeds(
    coins.map((coin) => itemsNow(entries[keyOf(coin, lang)]?.answer ?? null, now)),
    now,
  );
}
