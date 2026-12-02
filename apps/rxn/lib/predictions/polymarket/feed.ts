'use client';

/**
 * Shared client store for direct Polymarket V2 catalog, live CLOB books, dynamic Builder fee
 * configuration, and cached wallet balances/positions (populated by the trading door).
 *
 * Strictly gated behind `PREDICT_POLYMARKET !== 'off'`. Zero viem or wallet imports here so
 * non-trading builds stay completely free of signing code.
 */

import { create } from 'zustand';
import { RXN_PM_DEFAULT_MAKER_BPS, RXN_PM_DEFAULT_TAKER_BPS } from '@/engine/polymarket-quote';
import { PREDICT_POLYMARKET } from '@/lib/network';
import type { PredictionEvent } from '../hip4';
import type { PmHistoryPoint, PmOrderBook } from './clob';
import type { PolymarketMode } from './switch';
import { usePredictions } from '../store';

export type PmRuntimeConfig = Readonly<{
  mode: PolymarketMode;
  builderReady: boolean;
  builderCode: string | null;
  takerBps: number;
  makerBps: number;
  feesLive: boolean;
}>;

export type PmWalletSnapshot = Readonly<{
  depositWallet: `0x${string}`;
  deployed: boolean;
  pusdRaw: bigint;
  usdceRaw: bigint;
  pusdUsd: number;
  usdceUsd: number;
  totalUsd: number;
}>;

export type PmPositionSnapshot = Readonly<{
  conditionId: string;
  assetId: string;
  title: string;
  outcome: string;
  size: number;
  avgPrice: number;
  curPrice: number;
  valueUsd: number;
  pnlUsd: number;
  redeemable: boolean;
}>;

type PmState = {
  config: PmRuntimeConfig;
  status: 'idle' | 'loading' | 'live' | 'error';
  events: readonly PredictionEvent[];
  books: Readonly<Record<string, PmOrderBook>>;
  histories: Readonly<Record<string, readonly PmHistoryPoint[]>>;
  wallet: PmWalletSnapshot | null;
  walletLoading: boolean;
  positions: readonly PmPositionSnapshot[];
  load(): Promise<void>;
  loadBook(tokenId: string, interval?: '6h' | '1d' | '1w' | 'max'): Promise<PmOrderBook | null>;
  setWallet(wallet: PmWalletSnapshot | null, positions?: readonly PmPositionSnapshot[]): void;
  setWalletLoading(loading: boolean): void;
};

const DEFAULT_CONFIG: PmRuntimeConfig = {
  mode: PREDICT_POLYMARKET,
  builderReady: false,
  builderCode: null,
  takerBps: RXN_PM_DEFAULT_TAKER_BPS,
  makerBps: RXN_PM_DEFAULT_MAKER_BPS,
  feesLive: false,
};

let lastLoadAt = 0;

export const usePolymarket = create<PmState>((set, get) => ({
  config: DEFAULT_CONFIG,
  status: 'idle',
  events: [],
  books: {},
  histories: {},
  wallet: null,
  walletLoading: false,
  positions: [],

  async load() {
    if (PREDICT_POLYMARKET === 'off') return;
    const now = Date.now();
    if (get().status === 'loading' || (get().events.length > 0 && now - lastLoadAt < 30_000)) return;
    set({ status: 'loading' });
    lastLoadAt = now;
    try {
      const [cfgRes, evRes] = await Promise.all([
        fetch('/api/predictions/polymarket/config').catch(() => null),
        fetch('/api/predictions/polymarket/events').catch(() => null),
      ]);

      let nextConfig = get().config;
      if (cfgRes?.ok) {
        const c = (await cfgRes.json().catch(() => null)) as Partial<PmRuntimeConfig> & { ok?: boolean } | null;
        if (c?.ok) {
          nextConfig = {
            mode: c.mode ?? PREDICT_POLYMARKET,
            builderReady: Boolean(c.builderReady),
            builderCode: c.builderCode ?? null,
            takerBps: typeof c.takerBps === 'number' ? c.takerBps : RXN_PM_DEFAULT_TAKER_BPS,
            makerBps: typeof c.makerBps === 'number' ? c.makerBps : RXN_PM_DEFAULT_MAKER_BPS,
            feesLive: Boolean(c.feesLive),
          };
        }
      }

      let events: readonly PredictionEvent[] = [];
      if (evRes?.ok) {
        const body = (await evRes.json().catch(() => null)) as { ok?: boolean; events?: PredictionEvent[] } | null;
        if (body?.ok && Array.isArray(body.events)) events = body.events;
      }

      set({ config: nextConfig, events, status: events.length > 0 ? 'live' : 'error' });

      // Seed top-of-book & events into shared Predictions store so Browse, Screener, Radar, AI work seamlessly.
      if (events.length > 0) {
        const st = usePredictions.getState();
        st.setPm(events);
        const topsPatch: Record<string, { bid: number | null; ask: number | null }> = {};
        for (const ev of events) {
          for (const mk of ev.markets) {
            const bid = mk.pm?.bestBid ?? (mk.mid !== null ? Math.max(0.01, mk.mid - 0.005) : null);
            const ask = mk.pm?.bestAsk ?? (mk.mid !== null ? Math.min(0.99, mk.mid + 0.005) : null);
            topsPatch[mk.yes.coin] = { bid, ask };
            topsPatch[mk.no.coin] = {
              bid: ask !== null ? Number((1 - ask).toFixed(4)) : null,
              ask: bid !== null ? Number((1 - bid).toFixed(4)) : null,
            };
          }
        }
        st.seedPmTops(topsPatch);
      }
    } catch {
      set({ status: 'error' });
    }
  },

  async loadBook(tokenId, interval = '1w') {
    if (PREDICT_POLYMARKET === 'off' || !tokenId) return null;
    try {
      const res = await fetch(
        `/api/predictions/polymarket/book?tokenId=${encodeURIComponent(tokenId)}&interval=${encodeURIComponent(interval)}`,
      );
      if (!res.ok) return null;
      const body = (await res.json().catch(() => null)) as {
        ok?: boolean;
        book?: PmOrderBook;
        history?: PmHistoryPoint[];
      } | null;
      if (!body?.ok || !body.book) return null;
      const book = body.book;
      set((s) => ({
        books: { ...s.books, [tokenId]: book },
        ...(body.history ? { histories: { ...s.histories, [`${tokenId}:${interval}`]: body.history } } : {}),
      }));
      const coin = `pm:${tokenId}`;
      usePredictions.getState().seedPmTops({
        [coin]: { bid: book.bestBid, ask: book.bestAsk },
      });
      return book;
    } catch {
      return null;
    }
  },

  setWallet(wallet, positions) {
    set((s) => ({
      wallet,
      ...(positions ? { positions } : {}),
      walletLoading: false,
      ...(wallet === null ? { positions: [] } : { positions: positions ?? s.positions }),
    }));
  },

  setWalletLoading(walletLoading) {
    set({ walletLoading });
  },
}));
