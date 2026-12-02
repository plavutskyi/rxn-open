import { useMemo } from 'react';
import { create } from 'zustand';
import type { Notes } from './classes.ts';
import { changePct, openInterestUsd, type Asset, type Ctx, type Dex, type Snapshot } from './hyperliquid.ts';

/**
 * The market every block follows: one chosen perp, every market of every dex and each one's day, and the live mids. Fed
 * by `feed.ts`; read by the header, the blocks and the search. `assets` is Hyperliquid's own list; `lists` holds each
 * dex's (`''` — Hyperliquid's own), read from the venue's list of dexes; `known` is every market read, a HIP-3 market
 * opened by its link included (`xyz:TSLA`); `notes` is what the venue tells of each HIP-3 market — its class among it.
 * `delisted` holds the markets the venue's own answers name as delisted — a whole dex's list among them when every market
 * of it is (Ventuals): gone from the lists, and their last figures no longer shown as a market's day (`useDay`).
 */

export type FeedStatus = 'connecting' | 'live' | 'offline';

type State = {
  coin: string;
  assets: readonly Asset[] | null;
  known: Readonly<Record<string, Asset>>;
  /** Each dex's live markets as last read, by the dex's short name; `''` — Hyperliquid's own. */
  lists: Readonly<Record<string, readonly Asset[]>>;
  /** The HIP-3 dexes read so far. */
  dexes: readonly string[];
  /** Every HIP-3 dex the venue lists, in its order, read or not. */
  dexList: readonly Dex[];
  notes: Notes;
  /** The markets a read of their dex answered as delisted, while the page was open or before it opened one by its link. */
  delisted: Readonly<Record<string, true>>;
  /** The spot token Hyperliquid's own perps are margined in, as their meta says (USDC, 0); null until read. */
  collateral: number | null;
  /**
   * The spot token each dex holds margin in, by its short name (`''` — Hyperliquid's own), as its meta says: 0 — USDC,
   * another — USDH and the like (only venues with the ticket's own token are compared). A dex whose meta does not
   * say has none here.
   */
  collaterals: Readonly<Record<string, number>>;
  ctx: Readonly<Record<string, Ctx>>;
  mids: Readonly<Record<string, number>>;
  status: FeedStatus;
  /** Markets whose live context (the mark) is followed beside the chosen one: where practice holds a position or an order. */
  held: readonly string[];
  hold: (coins: readonly string[]) => void;
  /** Which way the chosen market's price last moved. */
  dir: 'up' | 'down' | null;
  select: (coin: string) => void;
  /**
   * A list of markets read (`/info`): each market's day as the venue gave it at `snapshot.at` — except a market the socket
   * has told of since then (`day`), which keeps the newer day it has.
   */
  snapshot: (snapshot: Snapshot) => void;
  /**
   * One HIP-3 dex read: its markets become known and its list is replaced; the main list stays as it is. A list of none
   * (every market delisted) empties the dex's list and marks what it held delisted; null — a read that failed — keeps it.
   */
  dexSnapshot: (dex: string, snapshot: Snapshot | null) => void;
  /** Markets named by the venue's lists before their day is read: known — their lot, their leverage — and in no list yet. */
  knownIn: (assets: readonly Asset[]) => void;
  setDexList: (dexes: readonly Dex[]) => void;
  setNotes: (notes: Notes) => void;
  /** A market's day from the socket, as of `at` (now). */
  day: (coin: string, ctx: Ctx, at?: number) => void;
  midsIn: (mids: Readonly<Record<string, number>>) => void;
  /**
   * Marks and mids from the socket's stream of every market, as of `at` (now): only what moved — a field left out
   * stays as it is. A market's middle is its book's mid, or its mark while the book has none, as `allMids` gives it; its
   * day keeps every other figure.
   */
  fastIn: (moves: Readonly<Record<string, Readonly<{ mark?: number; mid?: number | null }>>>, at?: number) => void;
  setStatus: (status: FeedStatus) => void;
};

export const DEFAULT_COIN = 'BTC';
/** How long after the stream of every market last spoke its marks still stand over a day's. */
export const FAST_HOLDS_MS = 15_000;

/**
 * The delisted markets after one answer for a list: those it names delisted, every market the list held where it has
 * none left, less any it lists live again. The same object where nothing changes.
 */
export function delistedAfter(was: Readonly<Record<string, true>>, held: readonly Asset[] | undefined, snap: Snapshot): Readonly<Record<string, true>> {
  const gone = [...(snap.delisted ?? []), ...(snap.assets.length ? [] : (held ?? []).map((a) => a.coin))].filter((c) => !was[c]);
  const back = snap.assets.filter((a) => was[a.coin]);
  if (!gone.length && !back.length) return was;
  const next: Record<string, true> = { ...was };
  for (const c of gone) next[c] = true;
  for (const a of back) delete next[a.coin];
  return next;
}

/** A market's price on screen: its mark, the price the venue values positions at; the mid until the first mark arrives. */
const priceIn = (s: Pick<State, 'mids' | 'ctx'>, coin: string): number | null => s.ctx[coin]?.markPx ?? s.mids[coin] ?? null;

export const useMarket = create<State>((set, get) => {
  /** The chosen market's price moved: remember which way. */
  const moved = (before: number | null, after: number | null) => {
    if (before === null || after === null || before === after) return get().dir;
    return after > before ? 'up' : 'down';
  };
  /** When the socket last told of each market's day, ms. */
  const live = new Map<string, number>();
  /** What the stream of every market last told of each market's mark and mid, and when it last spoke at all. */
  const fast = new Map<string, { mark?: number; mid?: number | null }>();
  let fastAt = -Infinity;
  /**
   * A list's days over the ones held. The reader of `/info` may hand a list it kept — its last answer through a 429, up to
   * ten minutes old; a list kept longer on a busy minute — and such a day must not take the place of a newer one from the
   * socket: the chosen market's mark would step back until the socket's next word, and a grid weighs its stops by it
   * (`lib/trading/algo/grid-store.ts`, `markOf`).
   */
  const merged = (held: Readonly<Record<string, Ctx>>, snap: Snapshot): Readonly<Record<string, Ctx>> => {
    const at = snap.at ?? Date.now();
    /* While the stream of every market speaks, its marks and mids are the newest there are: a day — up to a minute old,
       or read again with the lists — brings its volume, funding and the rest, never an older mark. */
    const fastOn = at - fastAt <= FAST_HOLDS_MS;
    const next = { ...held };
    for (const [coin, day] of Object.entries(snap.ctx)) {
      if (held[coin] && (live.get(coin) ?? -Infinity) > at) continue;
      const told = fastOn ? fast.get(coin) : undefined;
      next[coin] = told ? { ...day, markPx: told.mark ?? day.markPx, midPx: told.mid === undefined ? day.midPx : told.mid } : day;
    }
    return next;
  };
  return {
    coin: DEFAULT_COIN,
    assets: null,
    known: {},
    lists: {},
    dexes: [],
    dexList: [],
    notes: {},
    delisted: {},
    collateral: null,
    collaterals: {},
    ctx: {},
    mids: {},
    status: 'connecting',
    held: [],
    hold: (coins) => {
      const next = [...new Set(coins)].sort();
      const now = get().held;
      if (next.length !== now.length || next.some((c, i) => c !== now[i])) set({ held: next });
    },
    dir: null,
    select: (coin) => {
      if (coin === get().coin) return;
      set({ coin, dir: null });
    },
    snapshot: (snap) => {
      const now = get();
      // Hyperliquid's own list is never read as gone whole: an answer of none only names what it delisted.
      if (!snap.assets.length) return set({ delisted: delistedAfter(now.delisted, [], snap) });
      const before = priceIn(now, now.coin);
      const ctx = merged(now.ctx, snap);
      const known = { ...now.known, ...Object.fromEntries(snap.assets.map((a) => [a.coin, a])) };
      const collateral = snap.collateralToken ?? now.collateral;
      const collaterals = collateral === null ? now.collaterals : { ...now.collaterals, '': collateral };
      set({ assets: snap.assets, known, lists: { ...now.lists, '': snap.assets }, ctx, collateral, collaterals, delisted: delistedAfter(now.delisted, now.lists[''], snap), dir: moved(before, priceIn({ mids: now.mids, ctx }, now.coin)) });
    },
    dexSnapshot: (dex, snap) => {
      const now = get();
      const dexes = now.dexes.includes(dex) ? now.dexes : [...now.dexes, dex];
      if (!snap) return set({ dexes, lists: now.lists[dex] ? now.lists : { ...now.lists, [dex]: [] } });
      const known = { ...now.known, ...Object.fromEntries(snap.assets.map((a) => [a.coin, a])) };
      const token = snap.collateralToken;
      const collaterals = token === null || token === undefined ? now.collaterals : { ...now.collaterals, [dex]: token };
      set({ known, dexes, lists: { ...now.lists, [dex]: snap.assets }, ctx: merged(now.ctx, snap), collaterals, delisted: delistedAfter(now.delisted, now.lists[dex], snap) });
    },
    knownIn: (assets) => {
      const now = get().known;
      const fresh = assets.filter((a) => !now[a.coin]);
      if (fresh.length) set({ known: { ...now, ...Object.fromEntries(fresh.map((a) => [a.coin, a])) } });
    },
    setDexList: (dexList) => set({ dexList }),
    setNotes: (notes) => set({ notes }),
    day: (coin, day, at = Date.now()) => {
      live.set(coin, at);
      const now = get();
      const ctx = { ...now.ctx, [coin]: day };
      const dir = coin === now.coin ? moved(priceIn(now, coin), priceIn({ mids: now.mids, ctx }, coin)) : now.dir;
      set({ ctx, dir });
    },
    midsIn: (incoming) => {
      const now = get();
      const mids = { ...now.mids, ...incoming };
      set({ mids, dir: moved(priceIn(now, now.coin), priceIn({ mids, ctx: now.ctx }, now.coin)) });
    },
    fastIn: (moves, at = Date.now()) => {
      const now = get();
      let ctx: Record<string, Ctx> | null = null;
      let mids: Record<string, number> | null = null;
      fastAt = Math.max(fastAt, at);
      for (const coin of Object.keys(moves)) {
        const move = moves[coin]!;
        const day = now.ctx[coin];
        const told = fast.get(coin) ?? {};
        if (move.mark !== undefined) told.mark = move.mark;
        if (move.mid !== undefined) told.mid = move.mid;
        fast.set(coin, told);
        /* The middle: the book's mid; while the book has none, the mark — this message's, the stream's last, the day's. A
           market with neither has no middle: the last one is not kept as if it were still the book's. */
        const bookless = move.mid === null || (move.mid === undefined && told.mid === null && move.mark !== undefined);
        const middle = typeof move.mid === 'number' ? move.mid : bookless ? (move.mark ?? told.mark ?? day?.markPx) : undefined;
        if (middle !== undefined && middle !== now.mids[coin]) (mids ??= { ...now.mids })[coin] = middle;
        else if (middle === undefined && bookless && coin in now.mids) delete (mids ??= { ...now.mids })[coin];
        if (!day) continue;
        const markPx = move.mark ?? day.markPx;
        const midPx = move.mid === undefined ? day.midPx : move.mid;
        if (markPx === day.markPx && midPx === day.midPx) continue;
        (ctx ??= { ...now.ctx })[coin] = { ...day, markPx, midPx };
        live.set(coin, at);
      }
      if (!ctx && !mids) return;
      const next = { mids: mids ?? now.mids, ctx: ctx ?? now.ctx };
      set({ ...next, dir: moved(priceIn(now, now.coin), priceIn(next, now.coin)) });
    },
    setStatus: (status) => {
      if (status !== get().status) set({ status });
    },
  };
});

/** Every live market of every dex read: Hyperliquid's own first, then each HIP-3 dex in the venue's order. */
export function allMarkets(state: Pick<State, 'lists' | 'dexList'>): Asset[] {
  const order = ['', ...state.dexList.map((d) => d.name)];
  const rest = Object.keys(state.lists).filter((dex) => !order.includes(dex));
  return [...order, ...rest].flatMap((dex) => state.lists[dex] ?? []);
}

/** Every live market, redrawn only when a dex's list changes. */
export function useAllMarkets(): Asset[] {
  const lists = useMarket((s) => s.lists);
  const dexList = useMarket((s) => s.dexList);
  return useMemo(() => allMarkets({ lists, dexList }), [lists, dexList]);
}

/** A perp's figures for the screen; null until the market is read. */
export type Day = Readonly<{
  asset: Asset;
  price: number;
  change: number | null;
  volume: number;
  openInterest: number;
  funding: number;
}>;

export function dayOf(state: Pick<State, 'known' | 'ctx' | 'mids'>, coin: string): Day | null {
  const asset = state.known[coin];
  const ctx = state.ctx[coin];
  const price = priceIn(state, coin);
  if (!asset || !ctx || price === null) return null;
  return { asset, price, change: changePct(price, ctx.prevDayPx), volume: ctx.dayNtlVlm, openInterest: openInterestUsd(ctx), funding: ctx.funding };
}

/** Whether the venue has delisted a market (the chosen one when no coin is given). */
export function useDelisted(coin?: string): boolean {
  return useMarket((s) => s.delisted[coin ?? s.coin] === true);
}

/**
 * The last price of a market its venue delisted (the chosen one when no coin is given): the mark it last gave — the mid
 * while there was no mark — with its lot's decimals; null for a market that trades, or one never priced here. Shown grey,
 * beside «Delisted — last price», never as a live figure.
 */
export function useLastPrice(coin?: string): Readonly<{ price: number; szDecimals: number }> | null {
  const chosen = useMarket((s) => coin ?? s.coin);
  const gone = useMarket((s) => s.delisted[chosen] === true);
  const price = useMarket((s) => (s.delisted[chosen] === true ? priceIn(s, chosen) : null));
  const szDecimals = useMarket((s) => s.known[chosen]?.szDecimals ?? null);
  return useMemo(() => (gone && price !== null && szDecimals !== null ? { price, szDecimals } : null), [gone, price, szDecimals]);
}

/**
 * A market's figures (the chosen one when no coin is given), redrawn only when one of its parts changes; none for a
 * market its venue delisted — its last day is no figure of a market that trades.
 */
export function useDay(coin?: string): Day | null {
  const chosen = useMarket((s) => coin ?? s.coin);
  const asset = useMarket((s) => s.known[chosen]);
  const ctx = useMarket((s) => s.ctx[chosen]);
  const gone = useMarket((s) => s.delisted[chosen] === true);
  return useMemo(() => (ctx && asset && !gone ? dayOf({ known: { [chosen]: asset }, ctx: { [chosen]: ctx }, mids: {} }, chosen) : null), [asset, ctx, chosen, gone]);
}
