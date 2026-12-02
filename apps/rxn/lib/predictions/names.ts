/**
 * The name of the market an outcome follows: `Crude oil (WTI)` for `xyz:CL`, `S&P 500` for `xyz:SP500`;
 * Hyperliquid's own perps keep their tickers (`BTC`, `HYPE`), and a symbol RXN has no sure name for stands as it is,
 * the dex left out.
 *
 * TODO: one dictionary for every market lands in `lib/market/names.ts` (`nameOf`); once it is on `rxn`, this
 * map goes and `underlyingName` reads `nameOf(coin) ?? symbol`. Until then only the underlyings Hyperliquid's outcome
 * markets name today, written as the screener writes them.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

const BY_SYMBOL: Readonly<Record<string, string>> = {
  ANT: 'Anthropic',
  ANTH: 'Anthropic',
  BRENTOIL: 'Crude oil (Brent)',
  CL: 'Crude oil (WTI)',
  COIN: 'Coinbase',
  CRCL: 'Circle',
  GOLD: 'Gold',
  INTC: 'Intel',
  KORU: 'South Korea 3× ETF',
  META: 'Meta',
  MU: 'Micron',
  NVDA: 'NVIDIA',
  SILVER: 'Silver',
  SKHX: 'SK hynix',
  SNDK: 'SanDisk',
  SOXL: 'Semiconductor 3× ETF',
  SP500: 'S&P 500',
  TSLA: 'Tesla',
  XYZ100: 'Nasdaq 100',
};

/** An underlying as a person names it: «xyz:CL» → «Crude oil (WTI)», «xyz:DRAM» → «DRAM», «BTC» → «BTC». */
export function underlyingName(coin: string | undefined): string {
  const value = (coin ?? '').trim();
  const dex = /^[a-z0-9]+:/.exec(value);
  const symbol = dex ? value.slice(dex[0].length) : value;
  if (!symbol) return '—';
  return (dex ? BY_SYMBOL[symbol.toUpperCase()] : undefined) ?? symbol;
}
