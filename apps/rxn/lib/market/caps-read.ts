import type { Supplies, Supply } from './cap.ts';
import { coverUrl, latestReport, matchCoins, parseCoinGecko, parseCover, parsePaprika, SEC_COMPANIES, shareSupply, type CapsAnswer, type CoinQuote } from './caps.ts';
import { classOf, parseNotes, preIpoOf, symbolOf, type Notes } from './classes.ts';

/**
 * The server's half of the market cap (`caps.ts`): it reads Hyperliquid's markets and the public sources, and
 * answers `/api/market/caps?set=crypto|stocks` with the supplies by market. Nothing here needs a key; each source is
 * asked as it asks to be — SEC EDGAR with a named client and under ten requests a second, CoinGecko's free list a page
 * at a time. A source that does not answer leaves its markets without a cap, never with an old guess beyond the cache.
 *
 * Relative imports only: `node --test` imports this module directly with a fetch of its own.
 */

export type CapsSet = 'crypto' | 'stocks';
/** What the reads need: the build's Hyperliquid (`lib/network.ts` `HL.info`, testnet on a testnet build), a fetch, a clock. */
export type Deps = Readonly<{ infoUrl: string; fetch: typeof fetch; now: () => number; sleep: (ms: number) => Promise<void> }>;

const COINGECKO = (page: number) => `https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=250&page=${page}`;
const COINGECKO_PAGES = 4;
const PAPRIKA = 'https://api.coinpaprika.com/v1/tickers?quotes=USD';
const SEC_SUBMISSIONS = (cik: number) => `https://data.sec.gov/submissions/CIK${String(cik).padStart(10, '0')}.json`;
/** SEC asks every automated client to name itself (sec.gov/os/accessing-edgar-data). */
export const SEC_AGENT = 'RXN market data (+https://rxn.gg)';
/** Under SEC's ten requests a second, with room. */
const SEC_GAP_MS = 120;
const TIMEOUT_MS = 10_000;

async function json(deps: Deps, url: string, init: RequestInit = {}): Promise<unknown> {
  const res = await deps.fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS), cache: 'no-store' });
  if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`);
  return res.json();
}

const info = (deps: Deps, body: unknown) => json(deps, deps.infoUrl, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

/** Every perp Hyperliquid prices now, of its own dex and each HIP-3 dex, by coin, and what the venues say of them. */
export async function readVenue(deps: Deps): Promise<{ marks: Record<string, number>; notes: Notes }> {
  const [dexes, rawNotes] = await Promise.all([info(deps, { type: 'perpDexs' }), info(deps, { type: 'perpConciseAnnotations' }).catch(() => [])]);
  const names = Array.isArray(dexes) ? dexes.map((d) => (d && typeof d === 'object' && typeof (d as { name?: unknown }).name === 'string' ? (d as { name: string }).name : null)).filter((n): n is string => !!n && /^[a-z0-9]{1,12}$/i.test(n)) : [];
  const answers = await Promise.all(['', ...names].map((dex) => info(deps, dex ? { type: 'allMids', dex } : { type: 'allMids' }).catch(() => null)));
  const marks: Record<string, number> = {};
  for (const mids of answers) {
    if (!mids || typeof mids !== 'object' || Array.isArray(mids)) continue;
    for (const [coin, px] of Object.entries(mids as Record<string, unknown>)) {
      const n = Number(px);
      if (Number.isFinite(n) && n > 0 && !coin.startsWith('@') && !coin.includes('/')) marks[coin] = n;
    }
  }
  return { marks, notes: parseNotes(rawNotes) ?? {} };
}

/** CoinGecko's 1000 largest coins, a page at a time; the pages read before a refusal or an empty page still count. */
async function coinGecko(deps: Deps): Promise<CoinQuote[]> {
  const out: CoinQuote[] = [];
  for (let page = 1; page <= COINGECKO_PAGES; page++) {
    if (page > 1) await deps.sleep(1_500);
    try {
      const quotes = parseCoinGecko(await json(deps, COINGECKO(page), { headers: { accept: 'application/json' } }));
      if (!quotes.length) break;
      out.push(...quotes);
    } catch {
      break;
    }
  }
  return out;
}

export async function readCrypto(deps: Deps): Promise<CapsAnswer> {
  const at = deps.now();
  const [venue, gecko, paprika] = await Promise.all([
    readVenue(deps),
    coinGecko(deps),
    json(deps, PAPRIKA, { headers: { accept: 'application/json' } }).then(parsePaprika, () => [] as CoinQuote[]),
  ]);
  return { at, supplies: matchCoins([gecko, paprika], venue.marks, venue.notes, at) };
}

/** Requests to SEC, each begun at least `SEC_GAP_MS` after the one before: a slow answer holds no one else back. */
function secLane(deps: Deps) {
  let last = 0;
  let slots: Promise<void> = Promise.resolve();
  return <T>(url: string, read: (res: Response) => Promise<T>): Promise<T> => {
    const slot = slots.then(async () => {
      const wait = last + SEC_GAP_MS - deps.now();
      if (wait > 0) await deps.sleep(wait);
      last = deps.now();
    });
    slots = slot;
    return slot.then(async () => {
      const res = await deps.fetch(url, { headers: { 'user-agent': SEC_AGENT, accept: '*/*' }, signal: AbortSignal.timeout(TIMEOUT_MS), cache: 'no-store' });
      if (!res.ok) throw new Error(`SEC answered ${res.status}`);
      return read(res);
    });
  };
}

/** A company's shares from the cover of its latest 10-Q or 10-K; null where there is none fresh, or SEC is silent. */
async function sharesOf(sec: ReturnType<typeof secLane>, cik: number, now: number): Promise<{ shares: number; filed: string } | null> {
  try {
    const report = latestReport(await sec(SEC_SUBMISSIONS(cik), (r) => r.json()), now);
    if (!report) return null;
    const shares = parseCover(await sec(coverUrl(report), (r) => r.text()));
    return shares === null ? null : { shares, filed: report.filed };
  } catch {
    return null;
  }
}

export async function readStocks(deps: Deps): Promise<CapsAnswer> {
  const at = deps.now();
  const venue = await readVenue(deps);
  // A pre-IPO contract stands among the stocks once its company lists (`classOf`), but its price counts the venue's own
  // unit: the company's shares times that price is no market cap.
  const listed = Object.keys(venue.marks).filter((coin) => classOf(coin, venue.notes) === 'stocks' && SEC_COMPANIES[symbolOf(coin)] !== undefined && !preIpoOf(coin, venue.notes));
  const symbols = [...new Set(listed.map(symbolOf))].sort();
  const sec = secLane(deps);
  const found = new Map<string, { shares: number; filed: string } | null>(await Promise.all(symbols.map(async (s) => [s, await sharesOf(sec, SEC_COMPANIES[s]!, at)] as const)));
  const supplies: Record<string, Supply> = {};
  for (const coin of listed) {
    const f = found.get(symbolOf(coin));
    if (f) supplies[coin] = shareSupply(symbolOf(coin), f.shares, f.filed, at);
  }
  return { at, supplies };
}

/* ———— kept in this instance's memory ———— */

/** How long an answer serves: a coin's supply moves slowly; a company's shares change with its next report. */
export const KEEP_MS: Readonly<Record<CapsSet, number>> = { crypto: 30 * 60_000, stocks: 12 * 60 * 60_000 };
/** An answer with nothing in it is asked again a minute later. */
const EMPTY_KEEP_MS = 60_000;

const kept = new Map<CapsSet, { answer: CapsAnswer; until: number }>();
const pending = new Map<CapsSet, Promise<CapsAnswer>>();

/** The set's answer: from memory while it serves; one read at a time for everyone who asks meanwhile. */
export function capsOf(set: CapsSet, deps: Deps): Promise<CapsAnswer> {
  const now = deps.now();
  const hit = kept.get(set);
  if (hit && hit.until > now) return Promise.resolve(hit.answer);
  const running = pending.get(set);
  if (running) return running;
  const read = (set === 'crypto' ? readCrypto(deps) : readStocks(deps))
    .then((answer) => {
      const empty = Object.keys(answer.supplies).length === 0;
      // An empty answer never replaces a full one: the last full one serves until the source answers again.
      if (empty && hit) return hit.answer;
      kept.set(set, { answer, until: deps.now() + (empty ? EMPTY_KEEP_MS : KEEP_MS[set]) });
      return answer;
    })
    .catch(() => hit?.answer ?? { at: now, supplies: {} as Supplies })
    .finally(() => pending.delete(set));
  pending.set(set, read);
  return read;
}

/** For the tests: forget what this instance kept. */
export const forgetCaps = (): void => {
  kept.clear();
  pending.clear();
};
