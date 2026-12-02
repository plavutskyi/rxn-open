'use client';

import { useEffect, useMemo, useState } from 'react';
import { useFormat, useT } from '@/i18n/client';
import { ladderOf, parseBook, priceStep, stepDecimals, type Book, type Ladder, type LadderRow } from '@/lib/book/book';
import { DESK, SCREEN, TAB_ROWS, TABS, TICKER_LABEL, labelOf, marketCounts, tabLines, type Tab } from '@/lib/landing';
import { deskTicket } from '@/lib/landing-desk';
import type { MarketClass } from '@/lib/market/classes';
import { startFeed } from '@/lib/market/feed';
import { formatFunding, formatPct, formatPrice, formatSize, formatUsdCompact, INFO_URL, priceDecimals } from '@/lib/market/hyperliquid';
import { answeredAt, hlFetch } from '@/lib/market/info';
import { afterTry, heroLive, LIVE_MS, momentOf, NOT_READ, tryRead, volumeTick, type ChartFormat, type ChartLang, type HeroAnswer, type HeroHeld } from '@/lib/landing-screen';
import { countsWhole, groupRows, type MarketRow } from '@/lib/market/markets';
import { useMarket } from '@/lib/market/store';
import { useMarketRows } from '../markets/useRows';
import { BoardFrame, CountsFrame, RiskFrame, TickerFrame, type BoardCounts, type BoardRow, type RiskQuote, type TickerItem } from './frames';
import { HeroScreen, useScreenWords, type Candle, type ScreenBook, type ScreenData, type ScreenRow } from './Screen';

/**
 * The front page's live parts (the landing 3), one chunk loaded once the browser is idle (`slots.tsx`): the hero desk,
 * the ticker, the screener with its counts, and the risk card — every figure from the terminal's own feed (one socket,
 * `startFeed`, shared and alive while a reader is), the hero's candles and book from Hyperliquid's info API, and the
 * ticket's figures from the engine's arithmetic (`lib/landing-desk.ts`, held to the engine by its test).
 */

/** The feed for as long as the part is drawn, and the rows once every dex is read. */
function useRows(): readonly MarketRow[] | null {
  useEffect(() => startFeed(), []);
  const rows = useMarketRows();
  const whole = useMarket((m) => countsWhole(m.assets !== null, m.dexList, m.dexes));
  return whole && rows.length > 0 ? rows : null;
}

const pct = (change: number | null) => (change === null ? null : formatPct(change));
const fundingOf = (funding: number | null) => (funding === null ? '—' : formatPct(funding * 100, 4));

/** A read of the venue's info API: its answer and the venue's moment of it (`answeredAt`: a list the reader kept through a pause is as old as it is). */
async function info<T>(body: unknown, signal: AbortSignal): Promise<HeroAnswer<T> | null> {
  try {
    const r = await hlFetch(INFO_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal });
    return r.ok ? { value: (await r.json()) as T, at: answeredAt(r) } : null;
  } catch {
    return null;
  }
}

/**
 * A read of the venue, now, every `every` ms while the page is in sight, and at once when it comes back into sight (a
 * hidden page reads nothing). What the screen holds of it (`afterTry`): the last value the venue answered with —
 * kept through reads that fail, so the screen never goes blank — and, apart from it, when that answer was given and when
 * the last read finished: the screen calls itself live by those (`heroLive`), never by holding a value. No try waits
 * longer than `patience` — as long as its answer may stay live (`LIVE_MS`): one still waiting then, through a 429's
 * pauses or for room in the budget, is a failed try (`tryRead`).
 */
function useVenueRead<T>(key: string, every: number, patience: number, read: (signal: AbortSignal) => Promise<HeroAnswer<T> | null>): HeroHeld<T> {
  const [held, setHeld] = useState<HeroHeld<T>>(NOT_READ);
  useEffect(() => {
    const ctl = new AbortController();
    setHeld(NOT_READ);
    const go = async () => {
      const answer = await tryRead(read, ctl.signal, patience);
      if (ctl.signal.aborted) return;
      const tried = Date.now();
      setHeld((was) => afterTry(was, answer, tried));
    };
    const inSight = () => document.visibilityState === 'visible' && void go();
    void go();
    const timer = window.setInterval(inSight, every);
    document.addEventListener('visibilitychange', inSight);
    return () => {
      ctl.abort();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', inSight);
    };
    // `read` is the coin's own: `key` names it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, every, patience]);
  return held;
}

/** The last three days of hourly candles of a coin — the desk's chart shows 62 of them — refreshed every minute while the page is in sight. */
function useCandles(coin: string): HeroHeld<readonly Candle[]> {
  return useVenueRead(coin, 60_000, LIVE_MS.candles, async (signal) => {
    const end = Date.now();
    const raw = await info<{ t: number; o: string; h: string; l: string; c: string; v: string }[]>({ type: 'candleSnapshot', req: { coin, interval: '1h', startTime: end - 72 * 3_600_000, endTime: end } }, signal);
    if (!raw || !Array.isArray(raw.value)) return null;
    const list = raw.value.map((k) => ({ t: Number(k.t), o: Number(k.o), h: Number(k.h), l: Number(k.l), c: Number(k.c), v: Number(k.v) })).filter((k) => [k.o, k.h, k.l, k.c].every((n) => n > 0));
    return list.length > 0 ? { value: list.slice(-72), at: raw.at } : null;
  });
}

/** A coin's book, read every few seconds while the page is in sight; a try that waits longer than 15 s gives up (`LIVE_MS.book`). */
function useBook(coin: string): HeroHeld<Book> {
  return useVenueRead(coin, 2_500, LIVE_MS.book, async (signal) => {
    const raw = await info<unknown>({ type: 'l2Book', coin }, signal);
    const parsed = raw ? parseBook(raw.value) : null;
    return parsed && raw ? { value: parsed, at: raw.at } : null;
  });
}

/** The levels a side the terminal's book shows at 1440 × 900 (`DeskBook`), and its phone's (`PhoneBook`). */
const DESK_ROWS = 10;
const PHONE_ROWS = 6;

/** A price written with a step's decimals, as the terminal's book writes its levels (`components/book/Book.tsx`). */
const withStep = (price: number, step: number) => {
  const d = stepDecimals(step);
  return price.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
};

/**
 * The chart's figures as the chart core writes them in its language (`components/chart/lang.ts`): English as the
 * terminal's prices are written everywhere, Ukrainian in its own figures — `81 600`, `8 тис.`, `+0,36 %`.
 */
function chartFormatOf(lang: ChartLang, sz: number): ChartFormat {
  const uk = lang === 'uk';
  const num = (v: number, d: number) => v.toLocaleString(uk ? 'uk-UA' : 'en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  const compact = new Intl.NumberFormat('uk-UA', { notation: 'compact', maximumFractionDigits: 1 });
  const signed = new Intl.NumberFormat('uk-UA', { signDisplay: 'always', minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return {
    grid: (price) => num(price, stepDecimals(priceStep(price, sz))),
    price: (price) => num(price, priceDecimals(price, sz)),
    volume: (v) => num(v, v >= 1000 ? 0 : 2),
    volumeTick: (v) => (uk ? compact.format(v) : volumeTick(v)),
    moment: (t) => (uk ? new Date(t).toLocaleString('uk-UA', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }) : momentOf(t)),
    pct: (pct) => (uk ? `${signed.format(pct)} %` : `${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%`),
  };
}

/** Which way the book's middle last moved, for its tint — as the terminal's spread row tints it. */
function useMoved(value: number | null): 'up' | 'down' | null {
  const [moved, setMoved] = useState<{ value: number | null; dir: 'up' | 'down' | null }>({ value, dir: null });
  useEffect(() => {
    setMoved((was) => (value === null || value === was.value ? was : { value, dir: was.value === null ? was.dir : value > was.value ? 'up' : 'down' }));
  }, [value]);
  return moved.dir;
}

/**
 * The hero's screen, live: the header's figures from the terminal's feed, the hour's candles and the book from
 * Hyperliquid's info API — the book laid out by the terminal's own ladder (`ladderOf`) and written by its formatters.
 */
export function HeroDesk() {
  const words = useScreenWords();
  const f = useFormat();
  const rows = useRows();
  const candleRead = useCandles(DESK.coin);
  const bookRead = useBook(DESK.coin);
  const candles = candleRead.value;
  const book = bookRead.value;
  // Live while the venue keeps answering both reads: figures kept through failed reads are not called live.
  const live = heroLive({ candles: candleRead, book: bookRead });
  const market = rows?.find((x) => x.coin === DESK.coin) ?? null;
  const sz = market?.szDecimals ?? null;
  const ladders = useMemo(() => (book && sz !== null ? { desk: ladderOf(book, DESK_ROWS), phone: ladderOf(book, PHONE_ROWS) } : null), [book, sz]);
  const dir = useMoved(ladders?.desk.mid ?? null);
  const data = useMemo((): ScreenData | null => {
    if (!market || market.price === null || sz === null || !words) return null;
    const grid = (price: number) => withStep(price, priceStep(price, sz));
    const sideOf = (ladder: Ladder): ScreenBook => {
      const row = (r: LadderRow): ScreenRow => ({ price: grid(r.price), size: formatSize(r.size, sz), total: formatSize(r.cum, sz), share: ladder.maxCum > 0 ? Math.min(1, r.cum / ladder.maxCum) : 0 });
      return { asks: [...ladder.asks].reverse().map(row), bids: ladder.bids.map(row) };
    };
    const l = ladders?.desk ?? null;
    const share = l?.spreadShare ?? null;
    const spread =
      l && l.spread !== null && l.mid !== null && share !== null
        ? words.spread.replace('{spread}', withStep(l.spread, priceStep(l.mid, sz))).replace('{share}', f.number(share * 100, { minimumFractionDigits: share < 0.0001 ? 4 : 3, maximumFractionDigits: share < 0.0001 ? 4 : 3 }))
        : null;
    return {
      price: formatPrice(market.price, sz),
      change: pct(market.change),
      up: (market.change ?? 0) >= 0,
      volume: formatUsdCompact(market.volume),
      funding: market.funding === null ? '—' : formatFunding(market.funding),
      fundingUp: (market.funding ?? 0) >= 0,
      candles,
      live,
      chart: chartFormatOf(words.lang, sz),
      desk: ladders ? sideOf(ladders.desk) : null,
      phone: ladders ? sideOf(ladders.phone) : null,
      mark: l?.mid != null ? formatPrice(l.mid, sz) : formatPrice(market.price, sz),
      markDir: dir,
      spread,
    };
  }, [market, sz, candles, live, ladders, dir, words, f]);
  return <HeroScreen data={data} />;
}

export function Ticker() {
  const rows = useRows();
  const items = useMemo((): readonly TickerItem[] | null => {
    if (!rows) return null;
    const by = new Map(rows.map((r) => [r.coin, r]));
    return SCREEN.flatMap(([coin]) => {
      const r = by.get(coin);
      if (!r || r.price === null) return [];
      return [{ coin, label: labelOf(coin, TICKER_LABEL[coin]), price: formatPrice(r.price, r.szDecimals), change: pct(r.change), up: (r.change ?? 0) >= 0 }];
    });
  }, [rows]);
  return <TickerFrame items={items} />;
}

/** The kind a tab shows, as the venue's classes name it. */
const TAB_CLASS: Readonly<Record<Exclude<Tab, 'all'>, MarketClass>> = { crypto: 'crypto', stocks: 'stocks', indices: 'indices', commodities: 'commodities', fx: 'fx' };

/** The screener's figures: the four counts — markets, one line per market however many venues list it — and the rows. */
export function useBoard(): Readonly<{ counts: BoardCounts | null; all: readonly BoardRow[] | null; byTab: Readonly<Record<Tab, readonly BoardRow[]>> | null }> {
  const t = useT('landing');
  const rows = useRows();
  return useMemo(() => {
    if (!rows) return { counts: null, all: null, byTab: null };
    const groups = groupRows(rows);
    const counts: BoardCounts = marketCounts(groups);
    const board = (r: MarketRow, name?: string): BoardRow => ({
      coin: r.coin,
      name: name ?? r.name,
      symbol: TICKER_LABEL[r.coin] ?? r.symbol,
      kind: r.cls ? t(`screener.kind.${r.cls}`) : '',
      tab: (TABS.find((k) => k !== 'all' && TAB_CLASS[k] === r.cls) as Tab | undefined) ?? null,
      price: r.price === null ? '—' : formatPrice(r.price, r.szDecimals),
      change: pct(r.change),
      up: (r.change ?? 0) >= 0,
      volume: formatUsdCompact(r.volume),
      funding: fundingOf(r.funding),
    });
    const by = new Map(rows.map((r) => [r.coin, r]));
    const all = SCREEN.flatMap(([coin, , key]) => {
      const r = by.get(coin);
      return r && r.price !== null ? [board(r, t(`screener.names.${key}`))] : [];
    });
    const byTab = Object.fromEntries(
      TABS.map((tab) => [
        tab,
        tab === 'all'
          ? all
          : // Each line by a venue in the line's own unit, never a pre-IPO contract in its venue's (`tabLines`).
            tabLines(groups, TAB_CLASS[tab], TAB_ROWS).map((r) => board(r)),
      ]),
    ) as unknown as Record<Tab, readonly BoardRow[]>;
    return { counts, all, byTab };
  }, [rows, t]);
}

export function Counts() {
  return <CountsFrame counts={useBoard().counts} />;
}

export function Board() {
  const { all, byTab } = useBoard();
  return <BoardFrame rows={all} byTab={byTab} />;
}

export function Risk() {
  const rows = useRows();
  const quote = useMemo(() => {
    const r = rows?.find((x) => x.coin === DESK.coin);
    if (!r || r.price === null) return null;
    const entry = r.price;
    return (risk: number): RiskQuote | null => {
      const tk = deskTicket({ entry, market: { szDecimals: r.szDecimals, maxLeverage: r.maxLeverage }, leverage: DESK.leverage, risk });
      return tk ? { size: tk.coins.toFixed(r.szDecimals), stop: formatPrice(tk.stop, r.szDecimals) } : null;
    };
  }, [rows]);
  return <RiskFrame quote={quote} />;
}
