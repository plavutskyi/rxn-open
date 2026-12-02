import { dexOf, isCoin } from './hyperliquid.ts';
import { companyWords } from './lines.ts';
import { SEC_COMPANIES } from './listed.ts';
import { nameOf, nameOfSymbol } from './names.ts';

/**
 * A market's class — Crypto, Stocks, Indices, Pre-IPO, Commodities, FX, Rates — as the venue itself files it. Hyperliquid
 * answers `perpConciseAnnotations` with a category (and a display name and keywords) for every HIP-3 market its deployer
 * annotated; RXN keeps no list of dexes or coins of its own. Where the venue says nothing, one rule decides (`classOf`),
 * in this one place. Pure: tested by `classes.test.mjs`.
 */

export const MARKET_CLASSES = ['crypto', 'stocks', 'indices', 'preipo', 'commodities', 'fx', 'rates'] as const;
export type MarketClass = (typeof MARKET_CLASSES)[number];

export const CLASS_NAMES: Readonly<Record<MarketClass, string>> = {
  crypto: 'Crypto',
  stocks: 'Stocks',
  indices: 'Indices',
  preipo: 'Pre-IPO',
  commodities: 'Commodities',
  fx: 'FX',
  rates: 'Rates',
};

/** One market's class, as a row names it. */
export const CLASS_ONE: Readonly<Record<MarketClass, string>> = {
  crypto: 'Crypto',
  stocks: 'Stock',
  indices: 'Index',
  preipo: 'Pre-IPO',
  commodities: 'Commodity',
  fx: 'FX',
  rates: 'Rate',
};

export const isMarketClass = (value: unknown): value is MarketClass => typeof value === 'string' && (MARKET_CLASSES as readonly string[]).includes(value);

/** What the venue tells about a market beyond its numbers. */
export type Note = Readonly<{ category: string | null; displayName: string | null; keywords: readonly string[] }>;
export type Notes = Readonly<Record<string, Note>>;

/** A word of the venue's notes: plain letters, digits and a few joints, short; anything else is not kept. */
const WORD = /^[\p{L}\p{N}][\p{L}\p{N} &.+'/-]{0,39}$/u;
const word = (value: unknown): string | null => (typeof value === 'string' && WORD.test(value.trim()) ? value.trim() : null);

/** The answer to `{ type: 'perpConciseAnnotations' }`: `[[coin, { category, displayName?, keywords? }], …]`; null when it is not that. */
export function parseNotes(raw: unknown): Notes | null {
  if (!Array.isArray(raw)) return null;
  const out: Record<string, Note> = {};
  for (const entry of raw) {
    if (!Array.isArray(entry) || entry.length < 2 || !isCoin(entry[0])) continue;
    const body = entry[1];
    if (!body || typeof body !== 'object') continue;
    const r = body as Record<string, unknown>;
    const keywords = Array.isArray(r.keywords) ? r.keywords.map(word).filter((k): k is string => k !== null).slice(0, 12) : [];
    out[entry[0]] = { category: word(r.category), displayName: word(r.displayName), keywords };
  }
  return out;
}

/** Each class under the ways deployers write it: one or many, any case, `pre-ipo` or `preipo` (on 31.10: `stock`, `FX`). */
const CATEGORY_WORDS: Readonly<Record<string, MarketClass>> = {
  crypto: 'crypto',
  stocks: 'stocks',
  stock: 'stocks',
  indices: 'indices',
  index: 'indices',
  preipo: 'preipo',
  commodities: 'commodities',
  commodity: 'commodities',
  fx: 'fx',
  forex: 'fx',
  rates: 'rates',
  rate: 'rates',
};

/** The venue's category as one of RXN's classes; a category RXN has no class for gives null. */
export function classOfCategory(category: string | null): MarketClass | null {
  if (!category) return null;
  return CATEGORY_WORDS[category.toLowerCase().replace(/[^a-z]/g, '')] ?? null;
}

/** A coin without its dex: `TSLA` of `xyz:TSLA`. */
export const symbolOf = (coin: string): string => (coin.includes(':') ? coin.slice(coin.indexOf(':') + 1) : coin);

/** Each venue's answer's classes by symbol, worked out once: every market of a list asks for them. */
const symbolSets = new WeakMap<Notes, ReadonlyMap<string, MarketClass>>();

/** The class the venue gives each symbol, where every market of that symbol it filed agrees: `NVDA` — stocks. */
export function symbolClasses(notes: Notes): ReadonlyMap<string, MarketClass> {
  const kept = symbolSets.get(notes);
  if (kept) return kept;
  const seen = new Map<string, MarketClass | null>();
  for (const [coin, note] of Object.entries(notes)) {
    const cls = classOfCategory(note.category);
    if (!cls) continue;
    const symbol = symbolOf(coin);
    const before = seen.get(symbol);
    seen.set(symbol, before === undefined || before === cls ? cls : null);
  }
  const out = new Map<string, MarketClass>();
  for (const [symbol, cls] of seen) if (cls) out.set(symbol, cls);
  symbolSets.set(notes, out);
  return out;
}

/**
 * Markets a venue lists under no class that RXN files itself, by symbol — each one what it follows beyond doubt:
 * `BVIV`, the implied volatility of bitcoin options as an index (as the S&P 500's is the VIX); `SOXS`, the 3× short
 * semiconductor ETF, among the stocks with the ETFs the same venue files there (`SOXL`, `TQQQ`, `SMH`). A filing by the
 * venue always wins.
 */
const UNFILED: Readonly<Record<string, MarketClass>> = {
  BVIV: 'indices',
  SOXS: 'stocks',
};

/**
 * A market's class — the one rule:
 * 1. the category the venue filed it under;
 * 2. none filed, and the market is one of Hyperliquid's own perps (no dex): Crypto — the venue's own list is crypto only
 *    and goes unannotated;
 * 3. none filed on a HIP-3 dex: the class the venue gives the same symbol on its other dexes (`io:NVDA` as `xyz:NVDA`);
 * 4. none there either: the class RXN files the symbol under (`UNFILED`: `mkts:BVIV` — an index);
 * 5. otherwise none: the market stands under All, never under a class it was guessed into.
 *
 * A measure of the whole crypto market filed under crypto (`para:TOTAL2`, `para:OTHERS`, `para:BTCD`, whose deployer's
 * words call it an index or a dominance) stands among the indices, beside the S&P 500 — on every screen alike: the
 * terminal's screener, rxn.gg/markets and the search count the same classes.
 *
 * A pre-IPO contract of a company that trades on an exchange now is a stock: once any venue files the company under
 * stocks — or its ticker is a listed company's (`SEC_COMPANIES`) — every venue's market of it stands in one line among
 * the stocks (`io:ANTH` beside `xyz:ANT` and `para:ANTH`). The contract keeps its own price and unit: `preIpoOf` still
 * says what the venue files it as. Pre-IPO stays for the companies no one lists yet.
 */
export function classOf(coin: string, notes: Notes, bySymbol: ReadonlyMap<string, MarketClass> = symbolClasses(notes)): MarketClass | null {
  const cls = venueClassOf(coin, notes, bySymbol);
  if (cls === 'crypto' && notes[coin]?.keywords.some((k) => /^(index|dominance)$/i.test(k))) return 'indices';
  if (cls === 'preipo' && isListed(coin, notes)) return 'stocks';
  return cls;
}

/**
 * Whether the venue files a market as a pre-IPO contract: a price its venue sets for a company, in a unit of the venue's
 * own — whatever line it stands in (`classOf`: `io:ANTH` among the stocks once Anthropic lists).
 */
export function preIpoOf(coin: string, notes: Notes, bySymbol: ReadonlyMap<string, MarketClass> = symbolClasses(notes)): boolean {
  return venueClassOf(coin, notes, bySymbol) === 'preipo';
}

/** The one key of a company across venues: RXN's name for it (`Anthropic` of `ANT`, `ANTH`), else its symbol. */
const companyKey = (coin: string): string => nameOf(coin) ?? `#${symbolOf(coin).toUpperCase()}`;

/**
 * The companies that trade on an exchange: by `companyKey` — every one a venue files under stocks, every listed ticker's
 * — and by the venues' own words that name a company (`lines.ts` `companyWords`): the next IPO, listed under a ticker RXN
 * has no name for, is known by the keyword its venue shares with the pre-IPO contract (`openai` on both). `words` —
 * each market's company words, by coin.
 */
type Listed = Readonly<{ keys: ReadonlySet<string>; words: ReadonlySet<string>; wordsOf: ReadonlyMap<string, ReadonlySet<string>> }>;
const listedSets = new WeakMap<Notes, Listed>();

function listedOf(notes: Notes): Listed {
  const kept = listedSets.get(notes);
  if (kept) return kept;
  const keys = new Set<string>();
  for (const [coin, note] of Object.entries(notes)) if (dexOf(coin) && classOfCategory(note.category) === 'stocks') keys.add(companyKey(coin));
  for (const ticker of Object.keys(SEC_COMPANIES)) {
    keys.add(`#${ticker}`);
    const name = nameOfSymbol(ticker);
    if (name) keys.add(name);
  }
  // The company words of every annotated HIP-3 market, by the class the venue files it (or its symbol) under.
  const bySymbol = symbolClasses(notes);
  const wordsOf = companyWords(Object.entries(notes).map(([coin, note]) => ({ coin, cls: venueClassOf(coin, notes, bySymbol), displayName: note.displayName, keywords: note.keywords })));
  const words = new Set<string>();
  for (const [coin, own] of wordsOf) if (classOfCategory(notes[coin]?.category ?? null) === 'stocks') for (const w of own) words.add(w);
  const out = { keys, words, wordsOf };
  listedSets.set(notes, out);
  return out;
}

/**
 * Whether the company a market follows trades on an exchange now (`classOf`): a pre-IPO contract of it is «before it
 * lists» no more. Known by RXN's name or the listed ticker, or by a word that names the company on a venue that files it
 * under stocks.
 */
export function isListed(coin: string, notes: Notes): boolean {
  if (!dexOf(coin)) return false;
  const listed = listedOf(notes);
  if (listed.keys.has(companyKey(coin)) || listed.keys.has(`#${symbolOf(coin).toUpperCase()}`)) return true;
  return [...(listed.wordsOf.get(coin) ?? [])].some((w) => listed.words.has(w));
}

function venueClassOf(coin: string, notes: Notes, bySymbol: ReadonlyMap<string, MarketClass>): MarketClass | null {
  const filed = classOfCategory(notes[coin]?.category ?? null);
  if (filed) return filed;
  if (!dexOf(coin)) return 'crypto';
  const symbol = symbolOf(coin);
  return bySymbol.get(symbol) ?? UNFILED[symbol.toUpperCase()] ?? null;
}
