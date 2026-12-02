import { SAME_COIN, type CapSource, type Supplies, type Supply } from './cap.ts';
import { classOf, symbolOf, type Notes } from './classes.ts';
import { SEC_COMPANIES } from './listed.ts';

/**
 * The market cap beyond Hyperliquid's own tokens: public sources read on RXN's server
 * (`app/api/market/caps`), never from the page — the page's policy names no new site, and no key is needed.
 *
 * - **Crypto** — the coins in circulation from CoinGecko's public list (the 1000 largest), and CoinPaprika's where
 *   CoinGecko has none. A perp is matched to a coin by its ticker **and** its price: the source's price must stand within
 *   `SAME_COIN` of the perp's at the same moment, or the market has no cap here; of several coins of one ticker the
 *   largest wins. `kPEPE` is a thousand PEPE: its supply counts in thousands.
 * - **Stocks** — the shares outstanding a US company states on the cover of its latest 10-Q or 10-K at SEC EDGAR: every
 *   class of common stock together, as the cover lists them (Alphabet's A, B and C). Only the companies `SEC_COMPANIES`
 *   names, each checked by hand: a ticker alone could be another company's, a preferred share or an ADR — a foreign
 *   company's 20-F counts ordinary shares while the market trades receipts of several. A report older than
 *   `REPORT_DAYS` is not used.
 * - **Indices, commodities, FX, rates, ETFs, pre-IPO** — no supply exists; the page writes «—».
 *
 * The page multiplies the supply by the market's own live price (`cap.ts` `capAt`), so the cap moves with the price.
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

/** A coin as a list quotes it: its ticker, its price in dollars and the coins in circulation. */
export type CoinQuote = Readonly<{ symbol: string; price: number; circulating: number; cap: number; source: 'coingecko' | 'coinpaprika' }>;

const num = (value: unknown): number | null => {
  const n = typeof value === 'string' ? Number(value) : typeof value === 'number' ? value : Number.NaN;
  return Number.isFinite(n) ? n : null;
};
const record = (value: unknown): Record<string, unknown> | null => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null);

/** CoinGecko's `/coins/markets?vs_currency=usd` page: each coin with a price and a circulating supply. */
export function parseCoinGecko(body: unknown): CoinQuote[] {
  if (!Array.isArray(body)) return [];
  const out: CoinQuote[] = [];
  for (const item of body) {
    const r = record(item);
    const symbol = typeof r?.symbol === 'string' ? r.symbol.trim().toUpperCase() : '';
    const price = num(r?.current_price);
    const circulating = num(r?.circulating_supply);
    if (!symbol || price === null || !(price > 0) || circulating === null || !(circulating > 0)) continue;
    out.push({ symbol, price, circulating, cap: num(r?.market_cap) ?? price * circulating, source: 'coingecko' });
  }
  return out;
}

/** CoinPaprika's `/tickers?quotes=USD`: its market cap over its price is the supply it counts as circulating. */
export function parsePaprika(body: unknown): CoinQuote[] {
  if (!Array.isArray(body)) return [];
  const out: CoinQuote[] = [];
  for (const item of body) {
    const r = record(item);
    const usd = record(record(r?.quotes)?.USD);
    const symbol = typeof r?.symbol === 'string' ? r.symbol.trim().toUpperCase() : '';
    const price = num(usd?.price);
    const cap = num(usd?.market_cap);
    if (!symbol || price === null || !(price > 0) || cap === null || !(cap > 0)) continue;
    out.push({ symbol, price, circulating: cap / price, cap, source: 'coinpaprika' });
  }
  return out;
}

/** The coins a perp's ticker may stand for, with how many of the coin one unit of the perp is: `kPEPE` — PEPE × 1000. */
export function unitsOf(symbol: string): readonly (readonly [string, number])[] {
  const plain = symbol.toUpperCase();
  return /^k[A-Z0-9]/.test(symbol) ? [[plain, 1], [symbol.slice(1).toUpperCase(), 1000]] : [[plain, 1]];
}

/**
 * The supplies of the crypto perps: each market Hyperliquid prices (`marks`, coin → price) that is crypto or has no
 * class, matched to a coin of the lists in order (CoinGecko first). A market no list prices within `SAME_COIN` is left out.
 */
export function matchCoins(lists: readonly (readonly CoinQuote[])[], marks: Readonly<Record<string, number>>, notes: Notes, at: number): Supplies {
  const indexed = lists.map((list) => {
    const by = new Map<string, CoinQuote[]>();
    for (const q of list) by.set(q.symbol, [...(by.get(q.symbol) ?? []), q]);
    return by;
  });
  const out: Record<string, Supply> = {};
  for (const [coin, mark] of Object.entries(marks)) {
    if (!(mark > 0) || coin.startsWith('@') || coin.includes('/')) continue;
    const cls = classOf(coin, notes);
    if (cls !== 'crypto' && cls !== null) continue;
    for (const by of indexed) {
      let best: { q: CoinQuote; unit: number; token: string } | null = null;
      for (const [token, unit] of unitsOf(symbolOf(coin))) {
        for (const q of by.get(token) ?? []) {
          if (Math.abs(q.price * unit - mark) / mark > SAME_COIN) continue;
          if (!best || q.cap > best.q.cap) best = { q, unit, token };
        }
      }
      if (best) {
        out[coin] = { token: best.token, circulating: best.q.circulating / best.unit, total: null, spotPrice: null, at, source: best.q.source, asOf: null };
        break;
      }
    }
  }
  return out;
}

/* ———— stocks: SEC EDGAR ———— */

/** The US companies Hyperliquid's venues list as stocks, with their SEC number (`listed.ts`). */
export { SEC_COMPANIES };

/** The oldest report whose cover still counts: a quarter and its filing window, with room. */
export const REPORT_DAYS = 200;

export type Report = Readonly<{ cik: number; accession: string; form: '10-Q' | '10-K'; filed: string }>;

/** The company's latest 10-Q or 10-K from EDGAR's `submissions/CIK##########.json`, if filed within `REPORT_DAYS`. */
export function latestReport(body: unknown, now: number): Report | null {
  const r = record(body);
  const recent = record(record(r?.filings)?.recent);
  const cik = num(r?.cik);
  if (!recent || cik === null) return null;
  const { form, accessionNumber, filingDate } = recent;
  if (!Array.isArray(form) || !Array.isArray(accessionNumber) || !Array.isArray(filingDate)) return null;
  for (let i = 0; i < form.length; i++) {
    if (form[i] !== '10-Q' && form[i] !== '10-K') continue;
    const accession = accessionNumber[i];
    const filed = filingDate[i];
    if (typeof accession !== 'string' || !/^\d{10}-\d{2}-\d{6}$/.test(accession) || typeof filed !== 'string') return null;
    const age = (now - Date.parse(`${filed}T00:00:00Z`)) / 86_400_000;
    return age >= 0 && age <= REPORT_DAYS ? { cik, accession, form: form[i] as Report['form'], filed } : null;
  }
  return null;
}

/** Where the cover page of a report stands: the first page SEC's viewer draws of it. */
export const coverUrl = (report: Report): string => `https://www.sec.gov/Archives/edgar/data/${report.cik}/${report.accession.replace(/-/g, '')}/R1.htm`;

const SCALE: Readonly<Record<string, number>> = { thousands: 1e3, millions: 1e6, billions: 1e9 };
const textOf = (html: string): string => html.replace(/<[^>]*>/g, ' ').replace(/&#160;|&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

/**
 * The shares outstanding on a report's cover (`R1.htm`): each line of the element `dei:EntityCommonStockSharesOutstanding`
 * is a class (a company may word its label as it likes — ServiceNow's reads «Shares of common stock, outstanding»); its
 * figure is the line's last, scaled as the page's head says («shares in Millions»). Null when the page is not a cover
 * or states no shares.
 */
export function parseCover(html: string): number | null {
  if (typeof html !== 'string' || html.length > 2_000_000) return null;
  const rows = html.split(/<tr[\s>]/i);
  const head = textOf(rows.slice(0, 3).join(' '));
  if (!/cover|document and entity information|entity information/i.test(head)) return null;
  const scaled = /shares in (thousands|millions|billions)/i.exec(head);
  const scale = scaled ? SCALE[scaled[1]!.toLowerCase()]! : 1;
  let total = 0;
  let lines = 0;
  for (const row of rows) {
    if (!row.includes("'defref_dei_EntityCommonStockSharesOutstanding'")) continue;
    const cells = row.split(/<td/i).slice(1).map((cell) => textOf(`<td${cell}`));
    const figures = cells.slice(1).map((c) => c.replace(/[,\s]/g, '')).filter((c) => /^\d+(\.\d+)?$/.test(c));
    if (!figures.length) continue;
    total += Number(figures.at(-1)) * scale;
    lines++;
  }
  return lines && total > 0 ? Math.round(total) : null;
}

/** A company's supply for the page: its shares, as of the report filed on `filed`. */
export const shareSupply = (symbol: string, shares: number, filed: string, at: number): Supply => ({ token: symbol, circulating: shares, total: null, spotPrice: null, at, source: 'sec', asOf: filed });

/* ———— the answer of /api/market/caps ———— */

export type CapsAnswer = Readonly<{ at: number; supplies: Supplies }>;

const SOURCES: readonly CapSource[] = ['hyperliquid', 'coingecko', 'coinpaprika', 'sec'];

/** The route's answer as the page reads it: every supply checked; anything else left out. */
export function parseCapsAnswer(body: unknown): Supplies {
  const r = record(body);
  const supplies = record(r?.supplies);
  if (!supplies) return {};
  const out: Record<string, Supply> = {};
  for (const [coin, value] of Object.entries(supplies)) {
    const s = record(value);
    const circulating = num(s?.circulating);
    const at = num(s?.at);
    if (!s || !/^[A-Za-z0-9:@/._-]{1,40}$/.test(coin) || typeof s.token !== 'string' || circulating === null || !(circulating > 0) || at === null) continue;
    if (!SOURCES.includes(s.source as CapSource)) continue;
    out[coin] = { token: s.token.slice(0, 24), circulating, total: null, spotPrice: null, at, source: s.source as CapSource, asOf: typeof s.asOf === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s.asOf) ? s.asOf : null };
  }
  return out;
}
