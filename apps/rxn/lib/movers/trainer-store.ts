'use client';

import { create } from 'zustand';
import type { Candle } from '@/engine/movers';
import { sanitizeTrainerTrades, type TrainerTrade } from '@/engine/trainer-backtest';
import { INFO_URL } from '../market/hyperliquid';
import { hlFetch } from '../market/info';

/**
 * Browser store for Market Replay Trainer trades and read-only Hyperliquid historical candle fetcher.
 * Storage key stays strictly under the Cookie Policy `rxn.journal.*` prefix; zero trading/signing imports.
 */

export const TRAINER_TRADES_KEY = 'rxn.journal.trainer.v1';

export type TrainerInterval = '5m' | '15m' | '1h';

export const TRAINER_INTERVAL_MS: Readonly<Record<TrainerInterval, number>> = {
  '5m': 5 * 60_000,
  '15m': 15 * 60_000,
  '1h': 60 * 60_000,
};

function readJson(key: string): unknown {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* Private mode or full quota: hold in memory for this session. */
  }
}

type TrainerTradesState = {
  loaded: boolean;
  trades: readonly TrainerTrade[];
  load: () => void;
  recordTrade: (trade: TrainerTrade) => void;
  removeTrade: (id: string) => void;
  clearTrades: () => void;
};

export const useTrainerTrades = create<TrainerTradesState>((set, get) => ({
  loaded: false,
  trades: [],
  load() {
    if (get().loaded) return;
    const saved = sanitizeTrainerTrades(readJson(TRAINER_TRADES_KEY));
    set({ loaded: true, trades: saved });
  },
  recordTrade(trade) {
    const cur = get().loaded ? get().trades : sanitizeTrainerTrades(readJson(TRAINER_TRADES_KEY));
    if (cur.some((t) => t.id === trade.id)) return;
    const next = [...cur, trade].slice(-300);
    writeJson(TRAINER_TRADES_KEY, next);
    set({ loaded: true, trades: next });
  },
  removeTrade(id) {
    const next = get().trades.filter((t) => t.id !== id);
    writeJson(TRAINER_TRADES_KEY, next);
    set({ trades: next });
  },
  clearTrades() {
    writeJson(TRAINER_TRADES_KEY, []);
    set({ loaded: true, trades: [] });
  },
}));

// ---------- Public Hyperliquid Historical Candle Loader ----------

const candleCache = new Map<string, readonly Candle[]>();

function parseSnapshot(raw: unknown): Candle[] {
  if (!Array.isArray(raw)) return [];
  const byTime = new Map<number, Candle>();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const t = Number(r.t);
    const o = Number(r.o);
    const h = Number(r.h);
    const l = Number(r.l);
    const c = Number(r.c);
    const v = Number(r.v);
    const n = Number(r.n);
    if (
      !Number.isFinite(t) ||
      !Number.isFinite(o) ||
      !Number.isFinite(h) ||
      !Number.isFinite(l) ||
      !Number.isFinite(c) ||
      o <= 0 ||
      c <= 0
    ) {
      continue;
    }
    byTime.set(t, [t, o, h, l, c, Number.isFinite(v) && v >= 0 ? v : 0, Number.isFinite(n) && n >= 0 ? n : 0]);
  }
  return [...byTime.values()].sort((a, b) => a[0] - b[0]);
}

/**
 * Fetches real historical OHLCV candles from Hyperliquid public `candleSnapshot` API (read-only).
 */
export async function fetchTrainerCandles(
  coin: string,
  interval: TrainerInterval,
  startMs: number,
  endMs: number,
): Promise<readonly Candle[]> {
  const step = TRAINER_INTERVAL_MS[interval];
  const sAligned = Math.floor(startMs / step) * step;
  const eAligned = Math.floor(endMs / step) * step;
  const key = `${coin}:${interval}:${sAligned}:${eAligned}`;
  const hit = candleCache.get(key);
  if (hit) return hit;

  const res = await hlFetch(INFO_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      type: 'candleSnapshot',
      req: { coin, interval, startTime: sAligned, endTime: eAligned },
    }),
  });
  if (!res.ok) throw new Error(`candles ${res.status}`);
  const parsed = parseSnapshot(await res.json());
  if (candleCache.size >= 16) {
    const firstKey = candleCache.keys().next().value;
    if (firstKey) candleCache.delete(firstKey);
  }
  candleCache.set(key, parsed);
  return parsed;
}
