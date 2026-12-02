import { tickerOf, type Quote } from '../../engine/screen.ts';
import type { Instrument } from '../workspace/contract.ts';

/**
 * The desk's navigation and the window contract: the quotes, the screener and the alerts list the venue's
 * markets as quotes (`engine/screen.ts`: a quote's `coin` is the venue's own name — «BTC», «xyz:TSLA», «@142»), and every
 * window holds a market as the desk does (`lib/workspace/contract.ts`: the asset's name, its kind and a HIP-3 perp's dex
 * — «BTC» spot, «TSLA» perp on «xyz»). This module is the one bridge between the two, and the ticker's catalog:
 *
 * - **a quote as a window's market** (`instrumentOfQuote`): a perp by its asset and dex, a spot pair by the name the spot
 *   page lists it under (BTC for UBTC/USDC);
 * - **a window's market as a quote** (`quoteOf`): the row a list lights for the group's market;
 * - **a ticker** typed on the desk (`resolveTicker`): the coin's perp and its spot pair, as the desk opens them.
 *
 * What a pick does to a link group — every window of the colour to the coin, each in its kind while locked — is the
 * desk's model (`lib/workspace/model.ts` `setInstrument`, `openTicker`, `openPair`): one link for the whole desk.
 * Pure: tested by `link.test.mjs`.
 */

/** A quote as a window holds its market: a perp by its asset and dex, a spot pair by the name its list gives it. */
export function instrumentOfQuote(q: Pick<Quote, 'coin' | 'kind' | 'dex' | 'base'>): Instrument {
  if (q.kind === 'spot') return { coin: q.base, kind: 'spot' };
  const colon = q.coin.indexOf(':');
  const coin = colon > 0 ? q.coin.slice(colon + 1) : q.coin;
  return q.dex ? { coin, kind: 'perp', dex: q.dex } : { coin, kind: 'perp' };
}

const upper = (text: string): string => text.toUpperCase();

/** The quote a window's market is: the perp of that asset (on its dex), or the spot pair listed under that name. */
export function quoteOf(instrument: Instrument | null, catalog: Catalog): Quote | null {
  if (!instrument) return null;
  if (instrument.kind === 'perp') return catalog.byCoin.get(instrument.dex ? `${instrument.dex}:${instrument.coin}` : instrument.coin) ?? null;
  return catalog.byBase.get(upper(instrument.coin))?.spot ?? null;
}

// ---------- The catalog ----------

/** A coin's markets: its perp (Hyperliquid's own, else its busiest HIP-3 market) and its spot pair (USDC first, then the busiest). */
export type CoinMarkets = Readonly<{ base: string; perp: Quote | null; spot: Quote | null }>;

/** Every market by its coin and by what a person calls it. */
export type Catalog = Readonly<{ byCoin: ReadonlyMap<string, Quote>; byBase: ReadonlyMap<string, CoinMarkets> }>;

/** Which market of a type stands for a coin: Hyperliquid's own perp over a HIP-3 one, a USDC pair over another; then the busiest. */
function better(a: Quote, b: Quote | null): boolean {
  if (!b) return true;
  if (a.kind === 'perp' && !a.dex !== !b.dex) return !a.dex;
  if (a.kind === 'spot' && (a.quote === 'USDC') !== (b.quote === 'USDC')) return a.quote === 'USDC';
  return a.volume > b.volume;
}

export function catalogOf(quotes: readonly Quote[]): Catalog {
  const byCoin = new Map<string, Quote>();
  const byBase = new Map<string, { base: string; perp: Quote | null; spot: Quote | null }>();
  for (const q of quotes) {
    byCoin.set(q.coin, q);
    const key = upper(q.base);
    const held = byBase.get(key) ?? { base: q.base, perp: null, spot: null };
    if (q.kind === 'perp' ? better(q, held.perp) : better(q, held.spot)) held[q.kind] = q;
    byBase.set(key, held);
  }
  return { byCoin, byBase };
}

/** A coin's perp and spot as a ticker names them: `BTC`, `btc-usd`, `UBTC` (its spot pair's token), `xyz:TSLA` (that dex's perp alone). */
export function resolveTicker(text: string, catalog: Catalog): CoinMarkets | null {
  const ticker = tickerOf(text);
  if (!ticker) return null;
  if (ticker.includes(':')) {
    const q = catalog.byCoin.get(ticker);
    return q && q.kind === 'perp' ? { base: q.base, perp: q, spot: null } : null;
  }
  const found = catalog.byBase.get(ticker);
  if (found && (found.perp || found.spot)) return found;
  // A spot token's own name: Unit's UBTC is BTC.
  for (const q of catalog.byCoin.values()) if (q.kind === 'spot' && upper(q.name.split('/')[0] ?? '') === ticker) return catalog.byBase.get(upper(q.base)) ?? null;
  return null;
}

/**
 * What a typed ticker opens on the desk — the model's `ticker` action: the coin by its perp's name (its asset and a HIP-3
 * dex) or, for a token with no perp, its spot name, and which of the two the venue has. Null for a ticker it lists not.
 */
export function tickerPlan(text: string, catalog: Catalog): Readonly<{ instrument: Instrument; perp: boolean; spot: boolean }> | null {
  const found = resolveTicker(text, catalog);
  if (!found) return null;
  if (found.perp) {
    const perp = instrumentOfQuote(found.perp);
    const spot = found.spot ? instrumentOfQuote(found.spot) : null;
    /* A spot pair goes by the perp's name when the spot page pairs it so (BTC for UBTC/USDC); another name is another coin. */
    return { instrument: perp, perp: true, spot: Boolean(spot && !perp.dex && upper(spot.coin) === upper(perp.coin)) };
  }
  if (found.spot) return { instrument: { coin: instrumentOfQuote(found.spot).coin, kind: 'perp' }, perp: false, spot: true };
  return null;
}
