import { parseCandles } from '../chart/hyperliquid.ts';
import { INFO_URL } from '../market/hyperliquid.ts';
import { useMarket } from '../market/store.ts';
import { basisHistory, basisOf, mergeDay, nextSignal, referenceOf, SIGNAL, SIGNAL_OFF } from './basis.ts';
import { keepList, keptHere, keptMarketOf } from './kept.ts';
import { listOf } from './list.ts';
import { pairsOf, parseSpotMarkets, spotPxSz, type SpotRead } from './pairs.ts';
import { useSpot } from './store.ts';
import { hlFetch } from '../market/info.ts';

/**
 * The spot beside the perps, read from Hyperliquid's public API — nothing signed, nothing sent but the asks for data
 *. The spot list (`spotMetaAndAssetCtxs`, 20 of the 1200 weight a minute) once a minute, as the perps' list is
 * read; each perp's pair in it (`pairs.ts`); the pairs' middles from the socket the market already holds (`allMids`
 * brings them); a day of the chosen market's basis from both markets' five-minute candles — read once the market has
 * stood on screen a moment, then only its newest candles every few minutes, and after a failure a little later each
 * time; and the chosen market's basis now with its signal, counted at once on a new market and then at most four times
 * a second. A hidden page reads nothing on the clock.
 */

const LIST_EVERY_MS = 60_000;
/** The basis now is counted at most this often: the middles move every block, the eye needs far less. */
const LIVE_EVERY_MS = 250;
/** The list is kept on the device for the next page at most this often: it is read once a minute, the pairing beside it. */
const KEEP_EVERY_MS = 15_000;
/** A market is read its day once it has stood this long: clicking through markets reads none of those passed. */
const DAY_SETTLE_MS = 1_200;
/** After a failed read of a day, the next waits this long, twice as long after each failure, up to the most. */
const DAY_RETRY_FIRST_MS = 30_000;
const DAY_RETRY_MOST_MS = 5 * 60_000;
/** The first pair of the spot list is Hyperliquid's USDC: the collateral of its own perps until their meta says it. */
const USDC_TOKEN = 0;
const INTERVAL_MS: Readonly<Record<string, number>> = { '1m': 60_000, '5m': 300_000, '15m': 900_000, '1h': 3_600_000 };

async function info(body: unknown): Promise<unknown> {
  const res = await hlFetch(INFO_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' });
  if (!res.ok) throw new Error(`Hyperliquid answered ${res.status}`);
  return res.json();
}

let listing: Promise<SpotRead> | null = null;

/** Pairs every perp of Hyperliquid's own list whose price is known with its spot in the last list read; the pairs shown stay where they may. */
export function repair(): void {
  const spot = useSpot.getState();
  if (!spot.read) return;
  const market = useMarket.getState();
  const perps = (market.lists[''] ?? []).map((a) => ({ coin: a.coin, price: market.ctx[a.coin]?.markPx ?? market.mids[a.coin] ?? null }));
  spot.setPairs(pairsOf({ perps, spot: spot.read, quoteToken: market.collateral ?? USDC_TOKEN, prev: spot.pairs }));
}

/** The spot list, read once for every asker of the moment; throws on a busy or failing venue, or an answer that is not the list. */
export function readSpotList(): Promise<SpotRead> {
  listing ??= info({ type: 'spotMetaAndAssetCtxs' })
    .then((body) => {
      const read = parseSpotMarkets(body);
      if (!read) throw new Error("Hyperliquid's spot list is not the answer it documents");
      useSpot.getState().setRead(read);
      repair();
      return read;
    })
    .finally(() => {
      listing = null;
    });
  return listing;
}

/**
 * A spot pair as the page's market data reads its book and trades (`../chart/feed.ts`): its price rule counted as a
 * perp's size decimals (`pxSz`, in the place of `szDecimals` — the book and the prices read it so; nothing charts or
 * trades a spot coin through it), its name and price; null when the venue's list does not hold it. Throws when the list
 * cannot be read, so the asker tries again.
 */
export async function spotMarketOf(coin: string): Promise<Readonly<{ coin: string; szDecimals: number; symbol: string; price: number | null }> | null> {
  /* Before the venue's list has come, a pair this device listed last time is read from that list (`kept.ts`): its book
     and its candles are asked for at once, not after the page's longest read. */
  const known = useSpot.getState().read ? null : keptMarketOf(keptHere(), coin);
  if (known) return { ...known, price: useSpot.getState().listMids[coin] ?? known.price };
  const read = useSpot.getState().read ?? (await readSpotList());
  const market = read.markets.find((m) => m.coin === coin);
  if (!market) return null;
  return { coin, szDecimals: spotPxSz(market.szDecimals), symbol: market.pair, price: useSpot.getState().mids[coin] ?? market.mid };
}

const periodOf = () => INTERVAL_MS[SIGNAL.interval] ?? 300_000;

/** The closes of a market's candles from `start`. */
async function closesOf(coin: string, start: number, now: number): Promise<{ t: number; c: number }[]> {
  const body = await info({ type: 'candleSnapshot', req: { coin, interval: SIGNAL.interval, startTime: start, endTime: now } });
  return parseCandles(body).map((bar) => ({ t: bar.t, c: Number(bar.c) }));
}

const dayReads = new Map<string, Promise<void>>();
/** Each pair's wait after a failed read: until when, and how long the last wait was. */
const backoff = new Map<string, { until: number; wait: number }>();

/**
 * A day of a perp's basis against its pair, from both markets' candles: the whole day the first time, then only from
 * the newest candle kept. Skipped while the last read is fresh (unless `force`) and while a failure's wait runs.
 */
export function readDay(perp: string, spot: string, force = false): Promise<void> {
  const key = `${perp}|${spot}`;
  const now = Date.now();
  const held = backoff.get(key);
  if (held && now < held.until) return Promise.resolve();
  const kept = useSpot.getState().days[perp];
  const same = kept && kept.spot === spot && kept.points.length > 0 ? kept : null;
  if (!force && same && now - same.at < SIGNAL.refreshMs) return Promise.resolve();
  let read = dayReads.get(key);
  if (!read) {
    const start = same ? same.points.at(-1)!.t : now - SIGNAL.bars * periodOf();
    read = Promise.all([closesOf(perp, start, now), closesOf(spot, start, now)])
      .then(([perpBars, spotBars]) => {
        backoff.delete(key);
        const fresh = basisHistory(perpBars, spotBars);
        const base = useSpot.getState().days[perp];
        const points = base && base.spot === spot ? mergeDay(base.points, fresh) : fresh;
        useSpot.getState().setDay(perp, { spot, at: Date.now(), points });
      })
      .catch((error: unknown) => {
        const wait = Math.min(DAY_RETRY_MOST_MS, (backoff.get(key)?.wait ?? DAY_RETRY_FIRST_MS / 2) * 2);
        backoff.set(key, { until: Date.now() + wait, wait });
        throw error;
      })
      .finally(() => dayReads.delete(key));
    dayReads.set(key, read);
  }
  return read;
}

/** The chosen market's basis now, with the signal carried on from its last state. */
function countLive(): void {
  const market = useMarket.getState();
  const spot = useSpot.getState();
  const coin = market.coin;
  const pair = spot.pairs.get(coin);
  if (!pair) return spot.setLive(null);
  const spotPx = spot.mids[pair.coin] ?? pair.mid;
  const ctx = market.ctx[coin];
  const perpPx = market.mids[coin] ?? ctx?.midPx ?? ctx?.markPx ?? null;
  const basis = basisOf(perpPx, spotPx);
  if (!basis || perpPx === null || spotPx === null) return spot.setLive(null);
  const day = spot.days[coin];
  const reference = day && day.spot === pair.coin ? referenceOf(day.points) : null;
  const delta = reference === null ? null : basis.bps - reference;
  const before = spot.live?.coin === coin && spot.live.spotCoin === pair.coin ? spot.live.signal : SIGNAL_OFF;
  spot.setLive({ coin, spotCoin: pair.coin, perp: perpPx, spot: spotPx, basis, reference, delta, signal: nextSignal(before, delta, Date.now()) });
}

/** Starts the spot beside the perps; returns the stop. Safe to call once per page. */
export function startSpot(): () => void {
  if (typeof window === 'undefined') return () => {};
  let stopped = false;
  let liveTimer: ReturnType<typeof setTimeout> | null = null;
  let settleTimer: ReturnType<typeof setTimeout> | null = null;

  const live = () => {
    if (liveTimer !== null || stopped) return;
    liveTimer = setTimeout(() => {
      liveTimer = null;
      countLive();
    }, LIVE_EVERY_MS);
  };

  const day = (force = false) => {
    if (stopped || document.hidden) return;
    const coin = useMarket.getState().coin;
    const pair = useSpot.getState().pairs.get(coin);
    if (!pair) return;
    // A failure waits for its turn (`backoff`); the next round of the list or of the day asks again.
    readDay(coin, pair.coin, force).then(live, () => {});
  };

  /** A new market: its day once it has stood a moment. */
  const settle = () => {
    if (settleTimer !== null) clearTimeout(settleTimer);
    settleTimer = setTimeout(() => {
      settleTimer = null;
      day();
    }, DAY_SETTLE_MS);
  };

  const list = () => {
    readSpotList().then(() => day(), () => {});
  };

  list();
  let lastList = Date.now();
  const listTimer = setInterval(() => {
    if (document.hidden) return;
    lastList = Date.now();
    list();
  }, LIST_EVERY_MS);
  const dayTimer = setInterval(() => day(true), SIGNAL.refreshMs);
  const onVisible = () => {
    if (document.hidden) return;
    if (Date.now() - lastList >= LIST_EVERY_MS) {
      lastList = Date.now();
      list();
    } else day();
  };
  document.addEventListener('visibilitychange', onVisible);

  const offMarket = useMarket.subscribe((now, before) => {
    // A new list of Hyperliquid's own perps (their prices, once a minute) pairs again.
    if (now.lists[''] !== before.lists[''] || now.collateral !== before.collateral) repair();
    if (now.coin !== before.coin) {
      // A new market: its basis at once (no dash for a quarter second), its day once it has stood a moment.
      countLive();
      settle();
      return;
    }
    if (now.mids !== before.mids || now.ctx !== before.ctx) live();
  });
  /* The list as the spot page draws it, kept on this device for the next page (`kept.ts`): from the terminal too, so the
     first switch to rxn.gg/spot already opens on it. Written at most once in `KEEP_EVERY_MS`. */
  let keptAt = 0;
  const keepNow = () => {
    const { read, pairs } = useSpot.getState();
    if (!read || pairs.size === 0 || Date.now() - keptAt < KEEP_EVERY_MS) return;
    keptAt = Date.now();
    keepList(listOf(read, pairs));
  };
  keepNow();
  const offSpot = useSpot.subscribe((now, before) => {
    if (now.read !== before.read || now.pairs !== before.pairs) keepNow();
    if (now.pairs !== before.pairs) {
      const coin = useMarket.getState().coin;
      if (now.pairs.get(coin)?.coin !== before.pairs.get(coin)?.coin) settle();
    }
    if (now.mids !== before.mids || now.pairs !== before.pairs || now.days !== before.days) live();
  });

  return () => {
    stopped = true;
    offMarket();
    offSpot();
    clearInterval(listTimer);
    clearInterval(dayTimer);
    if (liveTimer !== null) clearTimeout(liveTimer);
    if (settleTimer !== null) clearTimeout(settleTimer);
    document.removeEventListener('visibilitychange', onVisible);
  };
}
