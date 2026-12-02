/**
 * The tick chart's market data (on Hyperliquid’s socket): one trade of the market, anyone's,
 * as the line, the dots, the rings and the tape read it. Every price is the venue's own; nothing is made up or smoothed —
 * the easing of the line is drawing only.
 */

export type FillSide = 'buy' | 'sell';

/** One trade on the market: when (ms, on the playback clock), at what price, how many dollars, and the taker's side. */
export type MarketFill = Readonly<{
  id: string;
  t: number;
  price: number;
  usd: number;
  /** Hyperliquid names the taker's side of every trade; null stays for a source that does not, drawn neutral. */
  side: FillSide | null;
}>;

/** `live` — the socket is up and the market has traded; `stale` — the socket dropped, the last trades stay; `cold` — nothing heard yet. */
export type FeedState = 'live' | 'stale' | 'cold';
