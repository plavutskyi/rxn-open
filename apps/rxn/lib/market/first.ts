import { parseSpotMarkets } from '../../engine/spot.ts';
import type { Resolution } from '../chart/contract.ts';
import { historyWindow, intervalOf, periodMs } from '../chart/hyperliquid.ts';
import { listOf, pairNamed } from '../spot/list.ts';

export { FIRST_FRESH_MS, FIRST_PATH } from './early.ts';

/**
 * A trading page's first screen, read once on RXN's server and kept a moment on the CDN (`/api/market/first`): the
 * venue's own answers — the markets with their day, the spot list, a page of the chart's candles — exactly as
 * Hyperliquid wrote them, with the body each answers and when. The page asks for it from its first inline script, while
 * its code is still on the way, and hands the answers to its reader of `/info` (`info.ts` `seed`): the market list, the
 * chart and the spot read them there in the first moment instead of asking Hyperliquid one after another once the code
 * has woken.
 *
 * Every visitor of a moment shares one read: the CDN keeps an answer two seconds, each server instance keeps every read a
 * moment and shares one in flight, and an instance spends at most `FIRST_BUDGET` of Hyperliquid's weight a minute — past
 * it, it answers with what it kept, or with nothing, and the page reads as it did before.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

/** What the CDN keeps: two seconds fresh, a few more while the next is read. The page takes nothing older than it would keep itself. */
export const FIRST_CACHE = 'public, max-age=0, s-maxage=2, stale-while-revalidate=8';

/**
 * How long an instance keeps a read and shares it with every visitor of the moment, ms: the weight a popular market
 * costs a minute is the same however many come — and the page keeps the lists 20 s and the candles 15 s itself.
 */
export const FIRST_KEEP_MS = 5_000;

/**
 * How old a kept read may be when the budget leaves no room for a new one, ms. The CDN may hold an answer a few seconds
 * more (`FIRST_CACHE`), so a page judges each read by its own `at` (`FIRST_FRESH_MS`) and takes none older.
 */
export const FIRST_STALE_MS = 12_000;


/**
 * Weight the server's instances together spend on first screens a rolling minute (`shared`, in Redis): a quarter of
 * Hyperliquid's 1 200 — they reach the venue from shared addresses, beside the API's own 600 (`V1_LIMITS`), so the two
 * leave room under the venue's minute for everything else the server reads. With no shared count, each instance keeps
 * to half. A desk's whole first screen (its lists and three charts' pages) is some 175, read once for every visitor of
 * the moment.
 */
export const FIRST_BUDGET = 300;

/** The core chart's page of history: the bars its first ask names (`PAGE_SIZE` of the chart's loader). */
export const CHART_PAGE = 1_500;

/**
 * Which first screen: the terminal (`trade`) — its market's lists and chart; the spot market (`spot`) — the spot list and
 * its pair's chart; the desk (`desk`) — the lists its windows open on and the candles of its charts (`charts`); `lists` —
 * the spot list alone, read beside the terminal's own screen so the chart's candles never wait for the longest list;
 * `candles` — one chart's first page alone: what a chart asks for when the venue does not answer the page itself.
 */
export type FirstPage = 'trade' | 'spot' | 'desk' | 'lists' | 'candles';
export const FIRST_PAGES: readonly FirstPage[] = ['trade', 'spot', 'desk', 'lists', 'candles'];

/** A chart the desk opens on: a perp's coin and the chart's interval. */
export type FirstChart = Readonly<{ coin: string; frame: string }>;

/** The most charts one desk's first screen reads. */
export const FIRST_CHARTS = 4;

export type FirstAsk = Readonly<{ page: FirstPage; coin: string | null; frame: string | null; charts?: readonly FirstChart[] }>;

/** One of the venue's answers as the page's reader keeps it: the read's address and body, when it came, its text. */
export type FirstRead = Readonly<{ url: string; body: unknown; at: number; text: string }>;
export type FirstAnswer = Readonly<{ reads: readonly FirstRead[] }>;

/** A market as the venue names it: `BTC`, `kPEPE`, `xyz:TSLA`, a spot pair `@107` or `PURR/USDC`. */
const COIN = /^[A-Za-z0-9@._-]{1,24}(?:[:/][A-Za-z0-9._-]{1,24})?$/;
/** A chart interval as the person's choice keeps it (`15m`, `1h`, `1D`). */
const FRAME = /^(\d{1,2})(m|h|D)$/;

/** The page's ask from its address; null for anything that is not one. */
export function firstAskOf(params: URLSearchParams): FirstAsk | null {
  const page = params.get('p');
  if (!FIRST_PAGES.includes(page as FirstPage)) return null;
  const coin = params.get('c');
  const frame = params.get('i');
  if (coin !== null && !COIN.test(coin)) return null;
  if (frame !== null && !FRAME.test(frame)) return null;
  if (page === 'candles' && (coin === null || frame === null)) return null;
  // The desk's charts: `k=BTC@5m,xyz:TSLA@1h` — each a perp and an interval, a few at most.
  const list = params.get('k');
  const charts: FirstChart[] = [];
  for (const item of list ? list.split(',') : []) {
    const at = item.lastIndexOf('@');
    const chart = { coin: item.slice(0, at), frame: item.slice(at + 1) };
    if (at <= 0 || !COIN.test(chart.coin) || chart.coin.includes('/') || !FRAME.test(chart.frame)) return null;
    if (!charts.some((c) => c.coin === chart.coin && c.frame === chart.frame)) charts.push(chart);
  }
  if (charts.length > FIRST_CHARTS) return null;
  return { page: page as FirstPage, coin, frame, ...(charts.length ? { charts } : {}) };
}

/** The chart's resolution a kept interval names; null for seconds, trades and anything the venue does not serve. */
export function frameResolution(frame: string | null): Resolution | null {
  const m = frame ? FRAME.exec(frame) : null;
  if (!m) return null;
  const unit = ({ m: 'minute', h: 'hour', D: 'day' } as const)[m[2] as 'm' | 'h' | 'D'];
  const r: Resolution = { kind: 'time', unit, span: Number(m[1]) };
  return intervalOf(r) ? r : null;
}

/** The chart's first page of candles, as the chart itself asks for it at `now` (`source.ts` `candlePage`); null — none to read. */
export function candleBody(coin: string, frame: string | null, now: number): unknown {
  const r = frameResolution(frame);
  const period = r ? periodMs(r) : null;
  const interval = r ? intervalOf(r) : null;
  if (!r || !period || !interval) return null;
  const span = historyWindow({ load: 'init', timestamp: null, limit: CHART_PAGE }, period, now);
  return span ? { type: 'candleSnapshot', req: { coin, interval, startTime: span.start, endTime: span.end } } : null;
}

const META = { type: 'metaAndAssetCtxs' };
const SPOT = { type: 'spotMetaAndAssetCtxs' };
const DEXES = { type: 'perpDexs' };

/** The names a list of the venue names — a perp's `universe` (`[meta, ctxs]`), spot's pairs, the dexes — or none. */
function namesIn(got: FirstRead | null, kind: 'perps' | 'spot' | 'dexes'): ReadonlySet<string> | null {
  if (!got) return null;
  try {
    const raw = JSON.parse(got.text) as unknown;
    if (kind === 'dexes') return Array.isArray(raw) ? new Set(raw.map((d) => (d as { name?: unknown } | null)?.name).filter((n): n is string => typeof n === 'string')) : null;
    const meta = Array.isArray(raw) ? (raw[0] as { universe?: readonly { name?: unknown }[] } | undefined) : undefined;
    return meta?.universe ? new Set(meta.universe.map((u) => u?.name).filter((n): n is string => typeof n === 'string')) : null;
  } catch {
    return null;
  }
}

/** Hyperliquid's weight of these reads (docs, «Rate limits»): a list 20, candles one more per 60 bars asked. */
function weightOf(body: unknown): number {
  const req = (body as { req?: { startTime?: number; endTime?: number; interval?: string } } | null)?.req;
  if (!req) return 20;
  const r = frameResolution(req.interval === '1d' ? '1D' : (req.interval ?? null));
  const period = r ? periodMs(r) : null;
  return 20 + (period ? Math.floor(Math.min((Number(req.endTime) - Number(req.startTime)) / period, 5_000) / 60) : 0);
}

export type FirstDeps = Readonly<{
  /** Hyperliquid's `/info` on the build's network. */
  infoUrl: string;
  /**
   * A budget every instance of the server shares (`lib/v1/budget.ts`, in Redis): `take` counts a read's weight there or
   * throws when the minute is spent. Instances share one address to the venue, so one instance's own count is not enough.
   */
  shared?: Readonly<{ take(weight: number): Promise<void> }> | null;
  fetch?: typeof fetch;
  now?: () => number;
  budget?: number;
  timeoutMs?: number;
}>;

export type FirstReader = Readonly<{ answer(ask: FirstAsk): Promise<FirstAnswer>; spent(): number }>;

/**
 * The server's reader of first screens: each read kept `FIRST_KEEP_MS` and shared while in flight; the weight spent kept
 * under `budget` a rolling minute. A read that fails, or finds no room, is left out of the answer — never an error.
 */
export function createFirstReader(deps: FirstDeps): FirstReader {
  const net = deps.fetch ?? ((input: RequestInfo | URL, init?: RequestInit) => fetch(input, init));
  const now = deps.now ?? Date.now;
  const budget = deps.budget ?? FIRST_BUDGET;
  const timeoutMs = deps.timeoutMs ?? 4_000;
  const kept = new Map<string, { at: number; read: Promise<FirstRead | null> }>();
  let log: [number, number][] = [];
  /** The spot pair each ask last resolved to: its candles are read beside the spot list, not after it. */
  const pairs = new Map<string, string>();

  const spent = () => {
    const from = now() - 60_000;
    log = log.filter(([at]) => at > from);
    return log.reduce((sum, [, w]) => sum + w, 0);
  };

  /** A candle read is the same read for every visitor whose window takes in the same bars. */
  const keyOf = (body: unknown): string => {
    const req = (body as { req?: { coin: string; interval: string; startTime: number; endTime: number } }).req;
    if (!req) return JSON.stringify(body);
    const r = frameResolution(req.interval === '1d' ? '1D' : req.interval);
    const period = r ? periodMs(r)! : 1;
    return `candles ${req.coin} ${req.interval} ${Math.ceil(req.startTime / period)} ${Math.floor(req.endTime / period)}`;
  };

  const read = (body: unknown): Promise<FirstRead | null> => {
    const key = keyOf(body);
    const had = kept.get(key);
    if (had && now() - had.at < FIRST_KEEP_MS) return had.read;
    const weight = weightOf(body);
    const last = had && now() - had.at < FIRST_STALE_MS ? had.read : Promise.resolve(null);
    if (spent() + weight > budget) return last;
    const spend: [number, number] = [now(), weight];
    log.push(spend);
    let refused = false;
    const going = (async (): Promise<FirstRead | null> => {
      try {
        await deps.shared?.take(weight);
      } catch {
        // The instances' shared minute is spent: nothing went to the venue, so nothing is counted here either — what
        // was kept, if it is young enough, or nothing.
        refused = true;
        log = log.filter((x) => x !== spend);
        return last;
      }
      const res = await net(deps.infoUrl, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store', signal: AbortSignal.timeout(timeoutMs) });
      const text = await res.text();
      // A busy or failing venue, or `null` (the testnet says it under load), is no answer to hand on.
      if (!res.ok || text.trim() === 'null' || text.length < 2) return null;
      return { url: deps.infoUrl, body, at: now(), text };
    })().catch(() => null);
    const entry = { at: now(), read: going };
    kept.set(key, entry);
    // A read the shared minute refused leaves what was kept before; one the venue refused or failed is kept as nothing
    // for a moment (`FIRST_KEEP_MS`): every visitor of that moment hears «none» without spending the minute again.
    void going.then((got) => {
      if ((!got || refused) && kept.get(key) === entry) {
        if (refused) {
          if (had) kept.set(key, had);
          else kept.delete(key);
        } else kept.set(key, { at: entry.at, read: Promise.resolve(null) });
      }
    });
    if (kept.size > 200) for (const [k, v] of kept) if (now() - v.at > FIRST_STALE_MS) kept.delete(k);
    return going;
  };

  /** The spot pair the spot page opens on: the one its address names, else the most traded — as the page picks it. */
  const spotPairOf = (spot: FirstRead | null, asked: string | null): string | null => {
    if (asked?.startsWith('@')) return asked;
    if (!spot) return null;
    try {
      const parsed = parseSpotMarkets(JSON.parse(spot.text));
      const list = parsed ? listOf(parsed, new Map()) : [];
      return (pairNamed(list, asked) ?? list[0])?.coin ?? null;
    } catch {
      return null;
    }
  };

  /**
   * Whether the venue lists a market now — a perp of its own dex, a HIP-3 perp of a dex it names, a spot pair — read from
   * the lists the first screen reads anyway (kept a moment): candles are read for a listed market alone, so an address
   * naming markets that do not exist spends nothing of the minute on them.
   */
  const listedPerp = async (coin: string): Promise<boolean> => {
    const colon = coin.indexOf(':');
    if (colon < 0) return namesIn(await read(META), 'perps')?.has(coin) ?? false;
    const dex = coin.slice(0, colon).toLowerCase();
    if (!(namesIn(await read(DEXES), 'dexes')?.has(dex) ?? false)) return false;
    return namesIn(await read({ type: 'metaAndAssetCtxs', dex }), 'perps')?.has(coin) ?? false;
  };
  const listedSpot = async (coin: string): Promise<boolean> => namesIn(await read(SPOT), 'spot')?.has(coin) ?? false;
  /** A listed market's first page of candles; nothing for one the venue does not list. */
  const candlesOf = (coin: string, frame: string | null, listed: (coin: string) => Promise<boolean>): Promise<FirstRead | null> => {
    const body = candleBody(coin, frame, now());
    return body ? listed(coin).then((ok) => (ok ? read(body) : null)) : Promise.resolve(null);
  };
  /** A HIP-3 dex's markets, for a dex the venue names. */
  const dexMetaOf = async (dex: string): Promise<FirstRead | null> => ((namesIn(await read(DEXES), 'dexes')?.has(dex) ?? false) ? read({ type: 'metaAndAssetCtxs', dex }) : null);

  async function answer(ask: FirstAsk): Promise<FirstAnswer> {
    const reads: Promise<FirstRead | null>[] = [];
    if (ask.page === 'candles') {
      const coin = ask.coin && !ask.coin.includes('/') ? ask.coin : null;
      const got = coin ? await candlesOf(coin, ask.frame, coin.startsWith('@') ? listedSpot : listedPerp) : null;
      return { reads: got ? [got] : [] };
    }
    if (ask.page === 'lists') reads.push(read(SPOT));
    if (ask.page === 'trade' || ask.page === 'desk' || ask.page === 'spot') reads.push(read(META));
    if (ask.page === 'desk' || ask.page === 'spot') reads.push(read(SPOT));
    if (ask.page === 'desk') {
      const dexes = new Set<string>();
      for (const chart of (ask.charts ?? []).slice(0, FIRST_CHARTS)) {
        const colon = chart.coin.indexOf(':');
        if (colon > 0) dexes.add(chart.coin.slice(0, colon).toLowerCase());
        reads.push(candlesOf(chart.coin, chart.frame, listedPerp));
      }
      for (const dex of dexes) reads.push(dexMetaOf(dex));
    }
    if (ask.page === 'trade') {
      const coin = ask.coin ?? 'BTC';
      const colon = coin.indexOf(':');
      if (colon > 0) reads.push(dexMetaOf(coin.slice(0, colon).toLowerCase()));
      if (!coin.includes('/')) reads.push(candlesOf(coin, ask.frame, listedPerp));
    }
    if (ask.page === 'spot') {
      const asked = ask.coin ?? '';
      // A pair a former ask resolved from the list (a listed one) is read at once; a named `@…` waits for the list.
      const known = pairs.get(asked);
      // The same read asked again once the pair is known is the one already on its way (`read` shares it).
      const early = known ? candleBody(known, ask.frame, now()) : null;
      if (early) void read(early);
      const pair = asked.startsWith('@')
        ? listedSpot(asked).then((ok) => (ok ? asked : null))
        : reads[1]!.then((spot) => {
            const coin = spotPairOf(spot, ask.coin);
            if (coin && pairs.size < 500) pairs.set(asked, coin);
            return coin;
          });
      reads.push(
        pair.then((coin) => {
          const candles = coin ? candleBody(coin, ask.frame, now()) : null;
          return candles ? read(candles) : null;
        }),
      );
    }
    const got = await Promise.all(reads);
    return { reads: got.filter((r): r is FirstRead => r !== null) };
  }

  return { answer, spent };
}
