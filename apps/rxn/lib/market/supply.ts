import { create } from 'zustand';
import { capAt, mergeSupplies, parseSupplies, supplyFor, type Supplies, type Supply } from './cap.ts';
import { parseCapsAnswer } from './caps.ts';
import { INFO_URL } from './hyperliquid.ts';
import { useMarket } from './store.ts';
import { hlFetch } from './info.ts';

/**
 * The supplies behind the market cap: Hyperliquid's own tokens from the venue's spot list (`cap.ts`),
 * and every other coin and US company from RXN's server (`/api/market/caps`, `caps.ts`) — each read once when a page
 * first asks and again while one keeps asking: the venue's every ten minutes (the read weighs 20 of its 1200 a minute),
 * the server's every half hour (a supply moves slowly; the page multiplies it by the live price). Nothing is kept on the
 * device. A read that fails is asked again a minute later; until then its markets show «—».
 */

const EVERY_MS: Readonly<Record<Part, number>> = { spot: 10 * 60_000, crypto: 30 * 60_000, stocks: 30 * 60_000 };
const RETRY_MS = 60_000;

type Part = 'spot' | 'crypto' | 'stocks';
type Read = Readonly<{ supplies: Supplies; readAt: number; reading: boolean; answered: boolean }>;
const EMPTY: Read = { supplies: {}, readAt: 0, reading: false, answered: false };

type State = {
  parts: Readonly<Record<Part, Read>>;
  /** Every market's supply, merged: what the cap is computed from. */
  supplies: Supplies;
  /** Every source has answered once (or failed): «—» from now on means no source has it. */
  settled: boolean;
  want: () => void;
};

function readPart(part: Part): Promise<Supplies> {
  if (part === 'spot') {
    return hlFetch(INFO_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'spotMetaAndAssetCtxs' }), cache: 'no-store' }).then(async (res) => {
      if (!res.ok) throw new Error(`Hyperliquid answered ${res.status}`);
      return parseSupplies(await res.json(), Date.now());
    });
  }
  return fetch(`/api/market/caps?set=${part}`).then(async (res) => {
    if (!res.ok) throw new Error(`RXN answered ${res.status}`);
    return parseCapsAnswer(await res.json());
  });
}

export const useSupply = create<State>((set, get) => {
  const settle = (part: Part, next: Read) => {
    const parts = { ...get().parts, [part]: next };
    set({ parts, supplies: mergeSupplies(parts.spot.supplies, { ...parts.crypto.supplies, ...parts.stocks.supplies }), settled: Object.values(parts).every((p) => p.answered) });
  };
  return {
    parts: { spot: EMPTY, crypto: EMPTY, stocks: EMPTY },
    supplies: {},
    settled: false,
    want: () => {
      for (const part of ['spot', 'crypto', 'stocks'] as const) {
        const now = get().parts[part];
        if (now.reading || Date.now() - now.readAt < EVERY_MS[part]) continue;
        settle(part, { ...now, reading: true });
        readPart(part)
          .then((supplies) => settle(part, { supplies, readAt: Date.now(), reading: false, answered: true }))
          // No answer: what was read before still serves; asked again a minute later.
          .catch(() => settle(part, { ...get().parts[part], reading: false, answered: true, readAt: Date.now() - EVERY_MS[part] + RETRY_MS }));
      }
    },
  };
});

/** A market's supply now, if it has one (the venue's own token: its mark must stand with its spot pair's price). */
export function useSupplyOf(coin: string): Supply | null {
  const supplies = useSupply((st) => st.supplies);
  const mark = useMarket((st) => st.ctx[coin]?.markPx ?? st.mids[coin] ?? null);
  return supplyFor(supplies, coin, mark);
}

export { capAt };
