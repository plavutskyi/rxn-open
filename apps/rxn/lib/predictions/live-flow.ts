import { create } from 'zustand';
import { chartSocket } from '../chart/socket.ts';
import type { PredictionEvent } from './hip4.ts';

/**
 * Live Whale & Trade Flow for Hyperliquid HIP-4 Predictions:
 * Subscribes to public Hyperliquid `trades` streams for the top liquid outcome markets while the
 * Live Flow sidebar is open. Zero wallet or trading code; pure public socket stream.
 */

export const WHALE_USD = 500;
const MAX_PRINTS = 80;
const MAX_COINS = 16;

export type FlowPrint = Readonly<{
  id: string;
  coin: string;
  eventId: string;
  title: string;
  sideLabel: string;
  /** 'B' = buy (bullish on this side), 'A' = sell. */
  dir: 'B' | 'A';
  price: number;
  shares: number;
  usd: number;
  at: number;
  whale: boolean;
}>;

type FlowState = {
  prints: readonly FlowPrint[];
  watching: number;
  push(items: readonly FlowPrint[]): void;
  setWatching(n: number): void;
  clear(): void;
};

export const useLiveFlow = create<FlowState>((set, get) => ({
  prints: [],
  watching: 0,
  push: (items) => {
    if (items.length === 0) return;
    const cur = get().prints;
    const seen = new Set(cur.map((p) => p.id));
    const added: FlowPrint[] = [];
    for (const item of items) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      added.push(item);
    }
    if (added.length === 0) return;
    const merged = [...added, ...cur].sort((a, b) => b.at - a.at).slice(0, MAX_PRINTS);
    set({ prints: merged });
  },
  setWatching: (watching) => {
    if (get().watching !== watching) set({ watching });
  },
  clear: () => set({ prints: [], watching: 0 }),
}));

/** Subscribe to live Hyperliquid trades for the top liquid outcome markets; returns cleanup function. */
export function startLiveFlow(events: readonly PredictionEvent[]): () => void {
  const hip = events
    .filter((e) => !e.agg && e.markets.some((m) => !m.fallback && m.mid !== null))
    .sort((a, b) => (b.volume ?? 0) - (a.volume ?? 0));

  const targets: { coin: string; eventId: string; title: string; sideLabel: string }[] = [];
  const used = new Set<string>();
  for (const ev of hip) {
    const m = ev.markets.find((mk) => !mk.fallback && mk.mid !== null) ?? ev.markets[0];
    if (!m || used.has(m.yes.coin)) continue;
    used.add(m.yes.coin);
    targets.push({
      coin: m.yes.coin,
      eventId: ev.id,
      title: ev.title,
      sideLabel: ev.kind === 'multi' ? m.label : m.yes.label,
    });
    if (targets.length >= MAX_COINS) break;
  }

  useLiveFlow.getState().setWatching(targets.length);
  if (targets.length === 0) return () => undefined;

  const sock = chartSocket();
  const releases = targets.map((target) =>
    sock.hold({ type: 'trades', coin: target.coin }, (data) => {
      if (!Array.isArray(data)) return;
      const batch: FlowPrint[] = [];
      for (const raw of data as unknown[]) {
        const t = raw as { px?: unknown; sz?: unknown; side?: unknown; time?: unknown; tid?: unknown; hash?: unknown } | null;
        const price = Number(t?.px);
        const shares = Number(t?.sz);
        const at = Number(t?.time);
        if (!Number.isFinite(price) || price <= 0 || price >= 1 || !Number.isFinite(shares) || shares <= 0 || !Number.isFinite(at)) {
          continue;
        }
        const usd = price * shares;
        const dir: 'B' | 'A' = t?.side === 'A' ? 'A' : 'B';
        const id = t?.tid != null ? `${target.coin}:${String(t.tid)}` : `${target.coin}:${at}:${price}:${shares}:${dir}`;
        batch.push({
          id,
          coin: target.coin,
          eventId: target.eventId,
          title: target.title,
          sideLabel: target.sideLabel,
          dir,
          price,
          shares,
          usd,
          at,
          whale: usd >= WHALE_USD,
        });
      }
      if (batch.length > 0) useLiveFlow.getState().push(batch);
    }),
  );

  return () => {
    for (const rel of releases) rel();
    useLiveFlow.getState().setWatching(0);
  };
}
