import { create } from 'zustand';
import { useMarket } from '../market/store.ts';
import { SIGNAL_OFF, type Basis, type BasisPoint, type SignalState } from './basis.ts';
import type { SpotPair, SpotRead } from './pairs.ts';

/**
 * The spot beside the perps: the venue's spot list as last read, each perp's pair in it, the live middles of
 * those pairs, a day of the chosen market's basis, and its basis now with the signal. Fed by `feed.ts` (and the spot
 * middles by the market's socket, `../market/feed.ts`); read by the header, the book block, the chart, the phone and the
 * alerts. Read only.
 */

/** A day of a perp's basis, from both markets' candles; `spot` — the pair it was counted against. */
export type BasisDay = Readonly<{ spot: string; at: number; points: readonly BasisPoint[] }>;

/** The chosen market's basis now: both middles, the basis, where it usually stands, how far it is from there, the signal. */
export type LiveBasis = Readonly<{
  coin: string;
  spotCoin: string;
  perp: number;
  spot: number;
  basis: Basis;
  /** The basis's median over the day; null until there is a day to know it by. */
  reference: number | null;
  /** bps from the reference; null without one — and then no signal. */
  delta: number | null;
  signal: SignalState;
}>;

type State = {
  read: SpotRead | null;
  /** By the perp's coin. */
  pairs: ReadonlyMap<string, SpotPair>;
  /** The live middles of the pairs beside a perp, by the pair's coin («@142»). */
  mids: Readonly<Record<string, number>>;
  /** By the perp's coin. */
  days: Readonly<Record<string, BasisDay>>;
  live: LiveBasis | null;
  /**
   * The spot market page's list: the pairs it lists, by coin, and their live middles — kept at most once a
   * second, only while a page lists them.
   */
  listed: ReadonlySet<string>;
  listMids: Readonly<Record<string, number>>;
  setRead: (read: SpotRead) => void;
  setPairs: (pairs: ReadonlyMap<string, SpotPair>) => void;
  midsIn: (mids: Readonly<Record<string, number>>) => void;
  setDay: (perp: string, day: BasisDay) => void;
  setLive: (live: LiveBasis | null) => void;
  setListed: (coins: ReadonlySet<string>) => void;
};

/** The list's middles are kept at most this often: the socket brings every pair's every block, the eye needs far less. */
const LIST_EVERY_MS = 1_000;
let listAt = 0;

const samePairs = (a: ReadonlyMap<string, SpotPair>, b: ReadonlyMap<string, SpotPair>) => {
  if (a.size !== b.size) return false;
  for (const [coin, pair] of a) {
    const other = b.get(coin);
    if (!other || other.coin !== pair.coin || other.mid !== pair.mid || other.prevDay !== pair.prevDay || other.volume24h !== pair.volume24h) return false;
  }
  return true;
};

export const useSpot = create<State>((set, get) => ({
  read: null,
  pairs: new Map(),
  mids: {},
  days: {},
  live: null,
  listed: new Set(),
  listMids: {},
  setRead: (read) => set({ read }),
  setPairs: (pairs) => {
    if (!samePairs(get().pairs, pairs)) set({ pairs });
  },
  /** Only the middles of pairs beside a perp are kept: the socket sends every spot pair's, hundreds, every block. */
  midsIn: (incoming) => {
    const { pairs, mids } = get();
    let next: Record<string, number> | null = null;
    for (const pair of pairs.values()) {
      const px = incoming[pair.coin];
      if (px === undefined || mids[pair.coin] === px) continue;
      next ??= { ...mids };
      next[pair.coin] = px;
    }
    if (next) set({ mids: next });
    const listed = get().listed;
    if (listed.size === 0 || Date.now() - listAt < LIST_EVERY_MS) return;
    listAt = Date.now();
    const kept = get().listMids;
    let list: Record<string, number> | null = null;
    for (const coin of listed) {
      const px = incoming[coin];
      if (px === undefined || kept[coin] === px) continue;
      list ??= { ...kept };
      list[coin] = px;
    }
    if (list) set({ listMids: list });
  },
  setListed: (coins) => {
    const now = get().listed;
    if (now.size === coins.size && [...coins].every((c) => now.has(c))) return;
    set({ listed: coins });
  },
  setDay: (perp, day) => set({ days: { ...get().days, [perp]: day } }),
  setLive: (live) => {
    const now = get().live;
    if (live === now) return;
    if (live && now && live.coin === now.coin && live.perp === now.perp && live.spot === now.spot && live.reference === now.reference && live.signal === now.signal) return;
    set({ live });
  },
}));

export { SIGNAL_OFF };

/** A perp's spot pair (the chosen market's when no coin is given); null when it has none. */
export function useSpotPair(coin?: string): SpotPair | null {
  const chosen = useMarket((s) => coin ?? s.coin);
  return useSpot((s) => s.pairs.get(chosen) ?? null);
}

const SHOWN_KEY = 'rxn.spot.shown.v1';

/**
 * Whether the spot and the basis stand on the desk: a trader's figures, off until the person turns them on in
 * the layout menu — the header's Spot and Basis, the book's Spot tab, the scalper's Perp · Spot. Kept on this device.
 * The spot is still read while it is off: the alerts' basis signal stands on it.
 */
export const useSpotShown = create<{ on: boolean; load: () => void; set: (on: boolean) => void }>((set) => ({
  on: false,
  load: () => {
    try {
      set({ on: localStorage.getItem(SHOWN_KEY) === '1' });
    } catch {
      // Site data blocked: off, as the desk opens.
    }
  },
  set: (on) => {
    set({ on });
    try {
      if (on) localStorage.setItem(SHOWN_KEY, '1');
      else localStorage.removeItem(SHOWN_KEY);
    } catch {
      // Site data blocked: on for this visit only.
    }
  },
}));

/** Whether a perp (the chosen market when no coin is given) has a spot the desk shows: redraws only when that changes. */
export function useHasSpot(coin?: string): boolean {
  const chosen = useMarket((s) => coin ?? s.coin);
  const shown = useSpotShown((s) => s.on);
  return useSpot((s) => shown && s.pairs.has(chosen));
}

/** Whether the chosen market's basis signal is on: redraws only when that changes. */
export function useSignalOn(): boolean {
  const coin = useMarket((s) => s.coin);
  return useSpot((s) => s.live?.coin === coin && s.live.signal.on);
}

/** A pair's price now: its live middle, the list's until the first one comes. */
export function useSpotPrice(pair: SpotPair | null): number | null {
  const live = useSpot((s) => (pair ? s.mids[pair.coin] : undefined));
  return pair ? (live ?? pair.mid) : null;
}

/** The chosen market's basis now, when it is this market's. */
export function useLiveBasis(coin: string): LiveBasis | null {
  return useSpot((s) => (s.live?.coin === coin ? s.live : null));
}

/** A day of a perp's basis, counted against its pair of now. */
export function useBasisDay(coin: string): BasisDay | null {
  const pair = useSpotPair(coin);
  return useSpot((s) => {
    const day = s.days[coin];
    return day && pair && day.spot === pair.coin ? day : null;
  });
}
