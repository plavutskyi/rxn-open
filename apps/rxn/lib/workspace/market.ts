import { useEffect, useMemo, useState } from 'react';
import { marketName } from '../market/hyperliquid.ts';
import { readDex } from '../market/feed.ts';
import { useMarket } from '../market/store.ts';
import { readSpotList } from '../spot/feed.ts';
import { useSpot } from '../spot/store.ts';
import type { Instrument } from './contract.ts';
import { perpCoin, venueOf, type Venue } from './wire.ts';

/**
 * A desk window's market as the venue names it: every window holds a coin and a kind (`contract.ts`); its book,
 * trades, candles and orders are asked by the venue's own name — the perp's coin («BTC», «xyz:TSLA») or its spot pair's
 * («@142»). The rule is `wire.ts`, one for every window type: a book, a tape, clusters, the quotes and the chart read
 * the same name. This hook reads it from the page's market data, and asks the venue for a HIP-3 dex's list or the spot
 * list the first time a window needs it.
 */

export type Wire = Venue;

/** The venue's market of a window's instrument, from the market data on the page. */
export function useWire(instrument: Instrument): Wire {
  const key = perpCoin(instrument);
  const dex = instrument.kind === 'perp' ? (instrument.dex ?? null) : null;
  const perp = useMarket((s) => (instrument.kind === 'perp' ? s.known[key] : undefined));
  const listed = useMarket((s) => s.assets !== null);
  const dexes = useMarket((s) => s.dexes);
  const pairs = useSpot((s) => s.pairs);
  const read = useSpot((s) => (instrument.kind === 'spot' ? s.read : null));
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
    if (instrument.kind === 'spot') {
      if (!useSpot.getState().read) void readSpotList().catch(() => setFailed(true));
      return;
    }
    if (dex && !useMarket.getState().known[key]) void readDex(dex).catch(() => setFailed(true));
  }, [instrument.kind, key, dex]);
  return useMemo(() => {
    const venue = venueOf(instrument, { known: perp ? { [key]: perp } : {}, listed, dexes, read, pairs });
    return failed && venue.reading ? { ...venue, reading: false } : venue;
    // The instrument is its kind, coin and dex.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [instrument.kind, instrument.coin, instrument.dex, key, perp, listed, dexes, read, pairs, failed]);
}

/** A market the search offers: a perp of any dex, or a spot pair; its 24-hour volume orders the list. */
export type Choice = Readonly<{ instrument: Instrument; name: string; volume: number; price: number | null; change: number | null }>;

/** Every perp the venue trades now, of every dex the page has read, by the day's volume. */
export function usePerpChoices(): readonly Choice[] {
  const lists = useMarket((s) => s.lists);
  const ctx = useMarket((s) => s.ctx);
  const mids = useMarket((s) => s.mids);
  return useMemo(() => {
    const out: Choice[] = [];
    const seen = new Set<string>();
    // The live lists of every dex: a market the venue no longer trades is in none of them; a market listed twice, once.
    for (const asset of Object.values(lists).flat()) {
      const key = asset.coin;
      if (seen.has(key)) continue;
      seen.add(key);
      const colon = key.indexOf(':');
      const instrument: Instrument = colon > 0 ? { coin: key.slice(colon + 1), kind: 'perp', dex: key.slice(0, colon) } : { coin: key, kind: 'perp' };
      const c = ctx[key];
      const price = mids[key] ?? c?.markPx ?? null;
      const prev = c?.prevDayPx ?? null;
      out.push({ instrument, name: marketName(key), volume: c?.dayNtlVlm ?? 0, price, change: price !== null && prev ? ((price - prev) / prev) * 100 : null });
    }
    return out.sort((a, b) => b.volume - a.volume);
  }, [lists, ctx, mids]);
}

/** Every spot pair against USDC the page has read, by the day's volume, named by its base token. */
export function useSpotChoices(): readonly Choice[] {
  const read = useSpot((s) => s.read);
  return useMemo(() => {
    if (!read) return [];
    const best = new Map<string, Choice>();
    for (const m of read.markets) {
      if (m.quote !== 'USDC') continue;
      // Unit's tokens go by the coin they bring over: UBTC is BTC's spot.
      const coin = /^U[A-Z]{2,}$/.test(m.base) ? m.base.slice(1) : m.base;
      if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,23}$/.test(coin)) continue;
      const choice: Choice = { instrument: { coin, kind: 'spot' }, name: m.pair, volume: m.volume24h ?? 0, price: m.mid ?? m.mark, change: m.change24h };
      const kept = best.get(coin);
      if (!kept || choice.volume > kept.volume) best.set(coin, choice);
    }
    return [...best.values()].sort((a, b) => b.volume - a.volume);
  }, [read]);
}

/** Choices a search keeps: the coin's name starting with what was typed first, then the rest that holds it. */
export function searchChoices(choices: readonly Choice[], text: string, limit = 60): Choice[] {
  const q = text.trim().toUpperCase();
  if (!q) return choices.slice(0, limit);
  const starts: Choice[] = [];
  const holds: Choice[] = [];
  for (const c of choices) {
    const coin = c.instrument.coin.toUpperCase();
    const name = c.name.toUpperCase();
    if (coin.startsWith(q) || name.startsWith(q)) starts.push(c);
    else if (coin.includes(q) || name.includes(q)) holds.push(c);
    if (starts.length >= limit) break;
  }
  return [...starts, ...holds].slice(0, limit);
}
