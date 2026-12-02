'use client';

import { useMemo } from 'react';
import type { ProKind } from '../../engine/prodom.ts';
import type { Instrument } from '../workspace/contract.ts';
import { useWire } from '../workspace/market.ts';
import type { Venue } from '../workspace/wire.ts';

/**
 * Which market a pro order book window shows, from the desk's instrument — the asset's name, its kind and a
 * HIP-3 perp's dex — by the desk's one rule of names (`lib/workspace/wire.ts`): the perp's coin («BTC», «xyz:TSLA»),
 * or the spot pair the spot page lists under that name («BTC» → UBTC/USDC, «@142»). Read only: the venue's public lists.
 */

export type ProMarketInfo = Readonly<{
  kind: ProKind;
  /** What the book and the orders name: «BTC», «xyz:TSLA», «@142». */
  coin: string;
  /** As the head writes it: «BTC-USD», «TSLA-USD · xyz», «UBTC/USDC». */
  label: string;
  base: string;
  quote: string;
  szDecimals: number;
  /** Spot's order id (10000 + index); null on a perpetual. */
  asset: number | null;
  /** The perpetual a spot pair stands beside (the spot ticket's name for it); the coin itself on a perpetual. */
  perp: string;
  /** The finest unit a price is kept in: the market's most decimals. */
  decimals: number;
  /** HIP-3: the dex; null on Hyperliquid's own list and on spot. */
  dex: string | null;
}>;

/** A venue's market as the book trades it; null while the venue has not named it. */
export function proMarketOf(v: Venue): ProMarketInfo | null {
  if (!v.coin || v.szDecimals === null || v.decimals === null) return null;
  const label = v.kind === 'perp' && v.dex ? `${v.name} · ${v.dex}` : v.name;
  return { kind: v.kind, coin: v.coin, label, base: v.base, quote: v.quote, szDecimals: v.szDecimals, asset: v.asset, perp: v.perp, decimals: v.decimals, dex: v.dex };
}

/** The market a window shows, once the venue's list names it; null while it is being read or when it lists no such market. */
export function useProMarket(instrument: Instrument): Readonly<{ market: ProMarketInfo | null; missing: boolean }> {
  const wire = useWire(instrument);
  /* One market object while the venue's name stands: the book's canvas and its hand key on it. */
  const market = useMemo(
    () => proMarketOf(wire),
    // The venue's name and lot, not the lists' identity: a list read again with the same pair is the same market.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [wire.kind, wire.coin, wire.name, wire.base, wire.quote, wire.szDecimals, wire.decimals, wire.asset, wire.perp, wire.dex],
  );
  return { market, missing: !market && !wire.reading };
}
