import type { MarketClass } from './classes.ts';
import type { Dex } from './hyperliquid.ts';
import { LOGOS } from './logos.ts';
import { ON_LIGHT } from './plates.ts';

/**
 * A market by a name a person knows: `NVIDIA` for `xyz:NVDA`, `Crude oil (WTI)` for `xyz:CL`, `Anthropic` for
 * `io:ANTH`, `S&P 500` for `xyz:SP500`. One dictionary for the terminal, its screener and search, the phone and the
 * pages under rxn.gg/markets. Venues list HIP-3 markets under symbols of their own choosing and their notes give at most
 * the symbol again (`displayName: "SNDK"`), so the names are RXN's — only for what each market follows beyond doubt;
 * a symbol RXN has no sure name for stands as it is. The tickers the venue knows never change: only what a person
 * reads. Pure: tested by `names.test.mjs`.
 */

/** Names by symbol, the dex left out: one name wherever a venue lists it. */
const BY_SYMBOL: Readonly<Record<string, string>> = {
  // Stocks
  AAOI: 'Applied Optoelectronics',
  AAPL: 'Apple',
  AMAT: 'Applied Materials',
  AMD: 'AMD',
  AMZN: 'Amazon',
  ARM: 'Arm Holdings',
  ASML: 'ASML',
  AVGO: 'Broadcom',
  BABA: 'Alibaba',
  BB: 'BlackBerry',
  BE: 'Bloom Energy',
  BIRD: 'Allbirds',
  BMNR: 'BitMine',
  // The US listings below as Nasdaq Trader's directory names them, the venue's words matching (`lib/calendar/earnings.ts`).
  BOT: 'RoboStrategy',
  BX: 'Blackstone',
  CAMBRICON: 'Cambricon',
  CBRS: 'Cerebras',
  CIEN: 'Ciena',
  CIFR: 'Cipher Mining',
  COHR: 'Coherent',
  COIN: 'Coinbase',
  COST: 'Costco',
  CRCL: 'Circle',
  CRDO: 'Credo',
  CRWD: 'CrowdStrike',
  CRWV: 'CoreWeave',
  CVX: 'Chevron',
  CXMT: 'CXMT',
  DELL: 'Dell',
  DKNG: 'DraftKings',
  EBAY: 'eBay',
  GEV: 'GE Vernova',
  GIGADEV: 'GigaDevice',
  GLW: 'Corning',
  GME: 'GameStop',
  GOOGL: 'Alphabet',
  GPRO: 'GoPro',
  HIMS: 'Hims & Hers',
  HOOD: 'Robinhood',
  HYUNDAI: 'Hyundai Motor',
  IBIDEN: 'Ibiden',
  IBM: 'IBM',
  ICE: 'Intercontinental Exchange',
  INTC: 'Intel',
  IONQ: 'IonQ',
  // Jio's own mark on the venue's logo for `xyz:JIO`.
  JIO: 'Jio Platforms',
  IREN: 'IREN',
  KIOXIA: 'Kioxia',
  LITE: 'Lumentum',
  LLY: 'Eli Lilly',
  LRCX: 'Lam Research',
  MELI: 'MercadoLibre',
  META: 'Meta',
  MINIMAX: 'MiniMax',
  MRNA: 'Moderna',
  MRVL: 'Marvell',
  MSFT: 'Microsoft',
  MSTR: 'Strategy',
  MU: 'Micron',
  NBIS: 'Nebius',
  NET: 'Cloudflare',
  NFLX: 'Netflix',
  NOK: 'Nokia',
  NOW: 'ServiceNow',
  NU: 'Nu Holdings',
  NVDA: 'NVIDIA',
  ORCL: 'Oracle',
  PANW: 'Palo Alto Networks',
  PLTR: 'Palantir',
  QCOM: 'Qualcomm',
  QNT: 'Quantinuum',
  RDDT: 'Reddit',
  RELIANCE: 'Reliance Industries',
  RIVN: 'Rivian',
  RKLB: 'Rocket Lab',
  RTX: 'RTX',
  SHAZ: 'SharonAI',
  SHEIN: 'Shein',
  SKHX: 'SK hynix',
  // SK hynix's American depositary shares (Nasdaq: SKHY; `lib/calendar/earnings.ts`): its own price, so its own line.
  SKHY: 'SK hynix ADR',
  SMCI: 'Supermicro',
  SMSN: 'Samsung Electronics',
  SNDK: 'SanDisk',
  SOFI: 'SoFi',
  SOFTBANK: 'SoftBank Group',
  // SpaceX's own mark on the venue's logo for `xyz:SPCX`.
  SPCX: 'SpaceX',
  // Strategy's Stretch preferred share (Nasdaq: STRC), in Strategy's orange on the venue's logo.
  STRC: 'Strategy Stretch preferred',
  STX: 'Seagate',
  TCNT: 'Tencent',
  TENCENT: 'Tencent',
  TER: 'Teradyne',
  TSLA: 'Tesla',
  TSM: 'TSMC',
  TTWO: 'Take-Two',
  TWST: 'Twist Bioscience',
  UMC: 'UMC',
  UNITREE: 'Unitree Robotics',
  USAR: 'USA Rare Earth',
  VST: 'Vistra',
  WDC: 'Western Digital',
  XIAOMI: 'Xiaomi',
  ZHIPU: 'Zhipu AI',
  ZM: 'Zoom',
  // Funds that trade like stocks
  DRAM: 'Memory ETF',
  EWJ: 'Japan ETF',
  EWT: 'Taiwan ETF',
  EWY: 'South Korea ETF',
  EWZ: 'Brazil ETF',
  GDX: 'Gold miners ETF',
  IGV: 'Software ETF',
  KORU: 'South Korea 3× ETF',
  KSTR: 'China STAR 50 ETF',
  LYTE: 'Photonics & Optics ETF',
  MAGS: 'Magnificent Seven ETF',
  // Two-times leveraged funds on one stock, as the US directory lists the tickers (`lib/calendar/earnings.ts`).
  MUU: 'Micron 2× ETF',
  NCLD: 'Neocloud ETF',
  SNXX: 'SanDisk 2× ETF',
  SMH: 'Semiconductor ETF',
  SOXL: 'Semiconductor 3× ETF',
  SOXS: 'Semiconductor 3× short ETF',
  TLT: 'US Treasury 20+ yr ETF',
  TQQQ: 'Nasdaq-100 3× ETF',
  URNM: 'Uranium miners ETF',
  XBI: 'Biotech ETF',
  XLE: 'US energy ETF',
  // Companies venues list before their IPO — and Anthropic, listed since, under every symbol a venue gives it.
  ANT: 'Anthropic',
  ANTH: 'Anthropic',
  ANTHROPIC: 'Anthropic',
  // EntropyIO's pre-IPO list as the venue read it on 31.10 (`engine/fixtures/meta-io.json`).
  CRBS: 'Cerebras',
  DBRK: 'Databricks',
  MSTL: 'Mistral AI',
  OAI: 'OpenAI',
  OPENAI: 'OpenAI',
  OURA: 'Oura',
  RVLT: 'Revolut',
  SPACEX: 'SpaceX',
  STRP: 'Stripe',
  // Commodities
  ALUMINIUM: 'Aluminium',
  BRENTOIL: 'Crude oil (Brent)',
  CL: 'Crude oil (WTI)',
  COPPER: 'Copper',
  CORN: 'Corn',
  GAS: 'Natural gas',
  GOLD: 'Gold',
  HO: 'Diesel',
  NATGAS: 'Natural gas',
  OIL: 'Crude oil',
  PALLADIUM: 'Palladium',
  PLATINUM: 'Platinum',
  SILVER: 'Silver',
  SOY: 'Soybeans',
  USOIL: 'Crude oil (WTI)',
  WHEAT: 'Wheat',
  // Indices
  JP225: 'Nikkei 225',
  KR200: 'KOSPI 200',
  NIFTY: 'Nifty 50',
  SMALL2000: 'Russell 2000',
  SP500: 'S&P 500',
  US500: 'S&P 500',
  USA500: 'S&P 500',
  USTECH: 'Nasdaq 100',
  XYZ100: 'Nasdaq 100',
  MAG7: 'Magnificent Seven',
  VIX: 'Volatility (VIX)',
  // FX
  DXY: 'US dollar index',
  EUR: 'EUR/USD',
  GBP: 'GBP/USD',
  JPY: 'USD/JPY',
  KRW: 'USD/KRW',
  // Rates
  '2Y': 'US 2-year yield',
  '10Y': 'US 10-year yield',
  '30Y': 'US 30-year yield',
  // Measures of the crypto market
  BTCD: 'Bitcoin dominance',
  OTHERS: 'Altcoin market cap',
  TOTAL2: 'Crypto market cap ex-BTC',
  BVIV: 'Bitcoin volatility',
};

/** Where one dex's symbol means something else than the same symbol elsewhere. */
const BY_COIN: Readonly<Record<string, string>> = {
  'flx:BTC': 'Bitcoin',
  'flx:XMR': 'Monero',
  'flx:USDE': 'Ethena USDe',
  'mkts:USBOND': 'US Treasury 20+ yr ETF',
  // Ventuals' sector baskets: words too plain to name a symbol on every dex, so each by its coin (logos: a strand of DNA,
  // a shield, a pump, binary, an atom, a robot, a chip).
  'vntl:BIOTECH': 'Biotech index',
  'vntl:DEFENSE': 'Defence index',
  'vntl:ENERGY': 'Energy index',
  'vntl:INFOTECH': 'Tech index',
  'vntl:NUCLEAR': 'Nuclear index',
  'vntl:ROBOT': 'Robotics index',
  'vntl:SEMIS': 'Semiconductor index',
};

/** A market's name, its ticker, and the group of the same thing on other venues. */
export type Title = Readonly<{
  /** What a person reads first: `NVIDIA`; the ticker itself where RXN has no sure name (`BTC`, `PURRDAT`). */
  name: string;
  /** The venue's symbol: `NVDA`. */
  ticker: string;
  /** Whether `name` is a name, not the ticker again. */
  named: boolean;
  /**
   * The same thing on other venues stands under one key: `stocks:NVIDIA`; a HIP-3 symbol RXN has no name for groups by
   * the symbol itself (`stocks:#PURRDAT`); none for Hyperliquid's own perps.
   */
  group: string | null;
}>;

const symbolOf = (coin: string): string => (coin.includes(':') ? coin.slice(coin.indexOf(':') + 1) : coin);

/** The name RXN has for a market, or null: Hyperliquid's own perps keep their tickers (`BTC`, `HYPE`). */
export function nameOf(coin: string): string | null {
  if (!coin.includes(':')) return null;
  return BY_COIN[coin] ?? BY_SYMBOL[symbolOf(coin).toUpperCase()] ?? null;
}

/** The name RXN has for a HIP-3 symbol wherever a venue lists it (`Anthropic` of `ANT`), or null. */
export const nameOfSymbol = (symbol: string): string | null => BY_SYMBOL[symbol.toUpperCase()] ?? null;

/**
 * A market's title. Two markets are one group when RXN names them the same and they stand in one class (`classOf`):
 * `xyz:NVDA` and `io:NVDA`; `xyz:ANT`, `io:ANTH` and `para:ANTH` — EntropyIO's pre-IPO contract among the stocks once
 * Anthropic lists — or, unnamed, when two dexes list one symbol in one class, so the two never stand as two lines no one
 * can tell apart. A group whose prices stand in two units is two lines (`lines.ts` `lineKeysOf`), and the lists say what
 * each twin is beside the name (`twinsOf`: `S&P 500 · Markets by Kinetiq`) — the name itself stays the market's.
 */
export function titleOf(coin: string, cls: MarketClass | null): Title {
  const ticker = symbolOf(coin);
  const name = nameOf(coin);
  if (name) return { name, ticker, named: true, group: `${cls ?? '-'}:${name}` };
  return { name: ticker, ticker, named: false, group: coin.includes(':') ? `${cls ?? '-'}:#${ticker.toUpperCase()}` : null };
}

/** The words a search finds a market by beyond its ticker: its name, whole and word by word. */
export const nameWords = (coin: string): readonly string[] => {
  const name = nameOf(coin);
  return name ? [name, ...name.split(/[\s/()&·-]+/).filter((w) => w.length >= 2)] : [];
};

/**
 * The venue that lists a market, as a person reads it: the dex's own full name (`XYZ`, `Paragon`), with its short name
 * where two dexes share one (`Markets by Kinetiq (km)`); Hyperliquid for its own perps.
 */
export function venueOf(dex: string, dexList: readonly Dex[]): string {
  if (!dex) return 'Hyperliquid';
  const full = dexList.find((d) => d.name === dex)?.fullName?.trim();
  if (!full) return dex;
  const shared = dexList.filter((d) => d.fullName?.trim().toLowerCase() === full.toLowerCase()).length > 1;
  return shared ? `${full} (${dex})` : full;
}

/** The file of a coin's logo under public/coins (`scripts/coin-logos.mjs`). */
const logoFile = (coin: string): string => `/coins/${coin.toLowerCase().replace(':', '-')}.webp`;

/** A logo the venue shows for each name, to lend to the same thing on a venue that shows none (`io:NVDA` — NVIDIA's). */
const LOGO_BY_NAME: ReadonlyMap<string, string> = (() => {
  const out = new Map<string, string>();
  for (const coin of [...LOGOS].sort()) {
    const name = nameOf(coin);
    if (name && !out.has(name)) out.set(name, coin);
  }
  return out;
})();

/** A logo a HIP-3 dex shows for a symbol RXN has no name for, to lend to the same symbol on another dex (`io:DRAM` — `xyz:DRAM`'s). */
const LOGO_BY_SYMBOL: ReadonlyMap<string, string> = (() => {
  const out = new Map<string, string>();
  for (const coin of [...LOGOS].sort()) {
    if (!coin.includes(':') || nameOf(coin)) continue;
    const symbol = symbolOf(coin).toUpperCase();
    if (!out.has(symbol)) out.set(symbol, coin);
  }
  return out;
})();

/**
 * A market's logo: the picture Hyperliquid shows for it, or for the same thing on another venue — the same name, or for
 * a HIP-3 symbol RXN has no name for, the same symbol (the two stand as one line, `titleOf`); null where no venue shows
 * one — a list then draws the market's letters (`monogramOf`), never a picture RXN made up.
 */
export function logoOf(coin: string): string | null {
  if (LOGOS.has(coin)) return logoFile(coin);
  const name = nameOf(coin);
  const lent = name ? LOGO_BY_NAME.get(name) : coin.includes(':') ? LOGO_BY_SYMBOL.get(symbolOf(coin).toUpperCase()) : undefined;
  return lent ? logoFile(lent) : null;
}

/**
 * Whether a market's logo is a dark mark on a clear ground — Ethereum's grey diamond, XRP's — shown on a light disc, so it
 * never reads as an empty circle on RXN's ink (`plates.ts`). A logo lent from another venue counts as its own.
 */
export function plateOf(coin: string): boolean {
  const src = logoOf(coin);
  return src !== null && ON_LIGHT.has(src.slice('/coins/'.length, -'.webp'.length));
}

/**
 * The letters a market stands under where no venue shows its logo: the ticker's first two — `TT` of Take-Two
 * (`para:TTWO`), `10` of the US 10-year yield (`para:10Y`), `BV` of `mkts:BVIV`. Letters, not a mark: nothing that could be
 * taken for the company's own.
 */
export function monogramOf(coin: string): string {
  return symbolOf(coin).replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase() || '?';
}
