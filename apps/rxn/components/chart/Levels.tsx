'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { create } from 'zustand';
import { useFormat, useT } from '@/i18n/client';
import { BIG_ORDER, DAY_MS, dayRangeOf, levelsReading, NO_BIG_TRACK, trackBigOrders, type BigTrack, type LevelFrame, type ShownBigOrder } from '../../engine/levels.ts';
import { FRESH_LIMIT_MS } from '../../engine/prodom.ts';
import type { ChartLevel } from '@/lib/chart/contract';
import { chartFeed, socketBook } from '@/lib/chart/feed';
import { LAST_BASIS } from '@/lib/chart/hyperliquid';
import { decimal } from '@/lib/chart/perps-layers';
import { bigOrderBook } from '@/lib/levels/hold';
import { chartGroups, levelRows, LINE_EVERY_MS, NAME_SHARE, nearPctFor, seenToday, spanParts, type LevelRow, type Seen } from '@/lib/levels/lines';
import { LEVEL_KINDS, useLevelPrefs, type LevelKind } from '@/lib/levels/prefs';
import { createLevelsReader, LOOK_AGAIN_MS, type LevelCandles } from '@/lib/levels/read';
import { formatPrice, INFO_URL } from '@/lib/market/hyperliquid';
import { hlFetch, hlLoad } from '@/lib/market/info';
import { useMarket } from '@/lib/market/store';
import { alertPrice } from '@/lib/pwa/notes';
import { Toggle, useDismiss, useFitsBlock } from './ChartControls';
import s from './chart.module.css';

/**
 * Levels on the terminal's chart, behind `RXN_LEVELS` and the person's own switch on the chart's bar (off until
 * they turn it on, kept on the device): the engine's levels of the market on screen (`engine/levels.ts`) as lines across
 * the candles, and a card that names each with its distance from the price. A build without the switch mounts none of
 * this (`SuperChart`): no look at the price, no device's choice read, nothing drawn again.
 *
 * What it reads, and what it costs: the candles of three frames, asked exactly as the trend's lights ask them — the
 * page's reader shares the one read — and again only once a candle of a frame closed, only while the minute has room for
 * trading first (`lib/levels/read.ts`); the book only of the market on screen: the fine book the ticket already holds,
 * looked at and not asked for, or a wider grouping of the same market beside a dense one, through the socket alone
 * (`lib/levels/hold.ts`, `socketBook`) — never a read over the info API. A map of big orders across every market would need a collector of
 * books on a server; there is none.
 */

/** The page's one reader of the levels' candles: Hyperliquid's public lists through the page's reader, shared and paced. */
const reader = createLevelsReader({
  info: async (body) => {
    const res = await hlFetch(INFO_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!res.ok) throw new Error(`info ${res.status}`);
    return res.json();
  },
  load: hlLoad,
});

/** The candles are looked at again this often: a frame is read only once one of its candles closed. */
const READ_EVERY_MS = 60_000;
/** The card, the day and the big orders move this often at most. */
const TICK_MS = 2_000;

export type LevelsStatus = 'off' | 'reading' | 'waiting' | 'failed' | 'thin' | 'few' | 'ok';

/**
 * What the chart of the market on screen holds now: its lines for the candles, and the rows for the bar's card; `book` —
 * whether a book of the market was on the page to read its big orders from.
 */
type LevelsNow = Readonly<{ coin: string | null; rows: readonly LevelRow[]; lines: readonly ChartLevel[]; status: LevelsStatus; szDecimals: number | null; price: number | null; book: boolean }>;
export const useLevelsNow = create<LevelsNow>(() => ({ coin: null, rows: [], lines: [], status: 'off', szDecimals: null, price: null, book: false }));

const NO_LINES: readonly ChartLevel[] = [];

/** The levels' lines of a market for the chart: they change only when a line comes, goes, moves or says other words. */
export function useLevelLines(coin: string, active: boolean): readonly ChartLevel[] {
  return useLevelsNow((st) => (active && st.coin === coin ? st.lines : NO_LINES));
}

const sameCandles = (a: LevelCandles, b: LevelCandles): boolean =>
  (['1h', '4h', '1d'] as const).every((f) => a.candles[f] === b.candles[f]) && a.failed.join() === b.failed.join() && a.waiting.join() === b.waiting.join();

/** The status of a market's levels from its candles as read. */
function statusOf(view: LevelCandles | null, frames: Readonly<Record<LevelFrame, string | null>> | null): LevelsStatus {
  if (!view) return 'reading';
  const read = Object.values(view.candles).length;
  if (!read) return view.failed.length ? 'failed' : view.waiting.length ? 'waiting' : 'reading';
  const states = Object.values(frames ?? {}).filter((x): x is string => x !== null);
  if (states.length && states.every((x) => x === 'thin')) return 'thin';
  if (states.length && states.every((x) => x === 'few' || x === 'thin')) return 'few';
  return 'ok';
}

const sameBig = (a: readonly ShownBigOrder[], b: readonly ShownBigOrder[]) => a.length === b.length && a.every((o, i) => o.side === b[i]!.side && o.price === b[i]!.price && o.since === b[i]!.since && Math.abs(o.usd - b[i]!.usd) <= o.usd * 0.02);

type BigOrders = Readonly<{ coin: string; orders: readonly ShownBigOrder[]; book: boolean }>;
const NO_BOOK = { bids: [], asks: [] };
const NO_ORDERS: readonly ShownBigOrder[] = [];

/**
 * The big orders of the market on screen, read every `TICK_MS` from the book the page holds, chosen again at every look
 * (`bigOrderBook`): the fine book the ticket or the book holds (looked at, never held), or a wide grouping beside a dense
 * one, held through the socket alone. With no book of the market on the page, none: `book` false.
 */
function useBigOrders(coin: string, on: boolean): BigOrders {
  const [shown, setShown] = useState<BigOrders>({ coin, orders: NO_ORDERS, book: false });
  useEffect(() => {
    setShown({ coin, orders: NO_ORDERS, book: false });
    if (!on) return;
    const feed = chartFeed();
    const source = bigOrderBook({ peekBook: (c, g) => feed.peekBook?.(c, g) ?? null, holdBook: (c, g, listener) => feed.holdBook(c, g, listener), socketBook, dropBook: (c, g) => feed.dropBook?.(c, g) }, coin);
    let track: BigTrack = NO_BIG_TRACK;
    const tick = () => {
      const view = source.look();
      const now = Date.now();
      // An old book, or one from before the socket dropped, says nothing of the orders now.
      const fresh = view && !view.down && view.heardAt !== null && now - view.heardAt <= FRESH_LIMIT_MS ? view : null;
      const r = trackBigOrders(track, fresh ? fresh.book : NO_BOOK, useMarket.getState().ctx[coin]?.dayNtlVlm ?? null, now);
      track = r.track;
      const book = view !== null || source.held() !== null;
      setShown((was) => (was.coin === coin && was.book === book && sameBig(was.orders, r.shown) ? was : { coin, orders: r.shown, book }));
    };
    tick();
    const id = setInterval(tick, TICK_MS);
    return () => {
      clearInterval(id);
      source.release();
    };
  }, [coin, on]);
  return shown.coin === coin ? shown : { coin, orders: NO_ORDERS, book: false };
}

/** The levels' candles of the market on screen: what is kept at once, then read where due — every minute, sooner when held back. */
function useLevelCandles(coin: string, on: boolean): LevelCandles | null {
  const [held, setHeld] = useState<{ coin: string; view: LevelCandles } | null>(null);
  useEffect(() => {
    if (!on) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const keep = (view: LevelCandles) => setHeld((was) => (was && was.coin === coin && sameCandles(was.view, view) ? was : { coin, view }));
    const run = async () => {
      const view = await reader.read(coin);
      if (!alive) return;
      keep(view);
      timer = setTimeout(run, view.waiting.length || view.failed.length ? LOOK_AGAIN_MS : READ_EVERY_MS);
    };
    keep(reader.view(coin));
    void run();
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
    };
  }, [coin, on]);
  return held?.coin === coin ? held.view : null;
}

/** A clock that ticks every `ms` while `on`. */
function useTick(on: boolean, ms: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!on) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [on, ms]);
  return now;
}

/** «<1 min», «7 min», «2 h 5 min» in the reader's words. */
function useAge(): (ms: number) => string {
  const t = useT('levels');
  return useMemo(
    () => (ms: number) => {
      const { h, m } = spanParts(ms);
      return h ? t('age.hm', { h, m }) : m ? t('age.m', { m }) : t('age.under');
    },
    [t],
  );
}

/** A row's words on its line across the candles: short, the number that matters in it. */
function useLineLabel(now: number): (row: LevelRow) => string {
  const t = useT('levels');
  const f = useFormat();
  const age = useAge();
  const pctText = (pct: number) => f.percent(pct / 100, { signDisplay: 'exceptZero', minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return useMemo(
    () =>
      (row: LevelRow): string => {
        switch (row.kind) {
          case 'level':
            return t('line.level', { n: row.touches });
          case 'dayHigh':
            return t('line.dayHigh');
          case 'dayLow':
            return t('line.dayLow');
          case 'line':
            return t(row.line === 'support' ? 'line.support' : 'line.resistance', { arrow: row.way === 'up' ? '↗' : '↘' });
          case 'big':
            return t(row.side === 'bid' ? 'line.bid' : 'line.ask', { usd: f.usd(row.usd, { notation: 'compact', maximumFractionDigits: 1 }), pct: row.pct === null ? '' : pctText(row.pct), age: age(now - row.since) });
        }
      },
    [t, f, age, now],
  );
}

/** How many charts count each market's levels now: the last of them to go takes the market's lines off the candles. */
const counting = new Map<string, number>();

const sameLines = (a: readonly ChartLevel[], b: readonly ChartLevel[]) => a.length === b.length && a.every((l, i) => l.id === b[i]!.id && l.price === b[i]!.price && l.label === b[i]!.label);

/**
 * The levels of the market on screen, counted apart from the chart (it draws nothing): its clock ticks here, so the chart
 * is drawn again only when its lines change (`useLevelLines`). Mounted only where the build has them (`RXN_LEVELS`);
 * counts nothing — not a look at the price — while the person has them off or `active` is false (a replay of another
 * day, the tick line). Fills the bar's card too (`useLevelsNow`).
 */
export function LevelsKeeper({ coin, active, phone }: { coin: string; active: boolean; phone: boolean }) {
  const on = useLevelPrefs((st) => st.prefs.on);
  useEffect(() => useLevelPrefs.getState().load(), []);
  return on && active ? <LevelsCounter coin={coin} phone={phone} /> : null;
}

function LevelsCounter({ coin, phone }: { coin: string; phone: boolean }): null {
  useChartLevels(coin, phone);
  return null;
}

function useChartLevels(coin: string, phone: boolean): void {
  const show = useLevelPrefs((st) => st.prefs.show);
  const price = useMarket((st) => alertPrice(st, coin));
  const sz = useMarket((st) => st.known[coin]?.szDecimals ?? null);
  const candles = useLevelCandles(coin, true);
  const big = useBigOrders(coin, show.big);
  const now = useTick(true, TICK_MS);
  // The candles' reading moves only when a candle closes, and a trend line's price once a minute: counted again so often.
  const minute = Math.floor(now / LINE_EVERY_MS);
  const reading = useMemo(() => (candles ? levelsReading(candles.candles, Date.now()) : null), [candles, minute]);
  /* The prices seen today since the page opened: the day's high and low between two reads of the hourly candles. */
  const seen = useRef<Seen | null>(null);
  useEffect(() => {
    if (price === null) return;
    const day = Math.floor(Date.now() / DAY_MS);
    const was = seen.current;
    seen.current = was && was.coin === coin && was.day === day ? { ...was, high: Math.max(was.high, price), low: Math.min(was.low, price) } : { coin, day, high: price, low: price };
  }, [price, coin]);
  const day = dayRangeOf(candles?.candles['1h'] ?? [], now, seenToday(seen.current, coin, now));
  // A phone's chart is short: the nearest level each side, and names further apart before they stand as one.
  const rows = useMemo(() => levelRows({ reading, day, big: big.orders, show, price, now: minute * LINE_EVERY_MS, each: phone ? 1 : 2 }), [reading, day?.high, day?.low, big.orders, show, price, minute, phone]);
  const nearPct = nearPctFor(candles?.candles['1h'] ?? [], price, phone ? NAME_SHARE.phone : NAME_SHARE.desk);
  const status = statusOf(candles, reading?.frames ?? null);
  const lineLabel = useLineLabel(now);
  useEffect(() => {
    // The lines the chart draws: the same list while their words and prices are the same, so the core is not handed new marks for nothing.
    const next: ChartLevel[] = chartGroups(rows, price, nearPct).map((group) => ({ id: `rxn-levels:${group.map((r) => r.id).join('+')}`, kind: 'level', price: decimal(group[0]!.price), basis: LAST_BASIS, label: group.map(lineLabel).join(' · ') }));
    const was = useLevelsNow.getState();
    const mine = was.coin === coin;
    const lines = mine && sameLines(was.lines, next) ? was.lines : next;
    // Nothing new — the clock ticked, the words stand — nothing is said to the card either.
    if (mine && lines === was.lines && was.rows === rows && was.status === status && was.szDecimals === sz && was.price === price && was.book === big.book) return;
    useLevelsNow.setState({ coin, rows, status, szDecimals: sz, price, lines, book: big.book });
  }, [coin, rows, status, sz, price, lineLabel, nearPct, big.book]);
  // Off, or gone from the page: the last chart counting a market's levels takes them off the candles; another chart of
  // the same market keeps its lines standing.
  useEffect(() => {
    counting.set(coin, (counting.get(coin) ?? 0) + 1);
    return () => {
      const left = (counting.get(coin) ?? 1) - 1;
      if (left > 0) {
        counting.set(coin, left);
        return;
      }
      counting.delete(coin);
      if (useLevelsNow.getState().coin === coin) useLevelsNow.setState({ lines: NO_LINES, rows: [], status: 'off', book: false });
    };
  }, [coin]);
}

const LevelsIcon = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" aria-hidden="true">
    <path d="M1.5 4h13M1.5 8h13M1.5 12h13" strokeDasharray="2.2 1.6" />
    <path d="M3 13.5 6 9l3 2 4-6" />
  </svg>
);

/** One row of the card: what it is, its price, how far from the price. */
function CardRow({ row, sz }: { row: LevelRow; sz: number | null }) {
  const t = useT('levels');
  const f = useFormat();
  const age = useAge();
  const frames = (list: readonly LevelFrame[]) => list.map((x) => t(`frames.${x === '1h' ? 'h1' : x === '4h' ? 'h4' : 'd1'}`)).join(' · ');
  const label = useLineLabel(Date.now());
  const name = row.kind === 'level' ? `${label(row)} · ${frames(row.frames)}` : row.kind === 'line' ? `${label(row)} · ${t('touches', { n: row.touches })} · ${frames([row.frame])}` : row.kind === 'big' ? t(row.side === 'bid' ? 'line.bidCard' : 'line.askCard', { usd: f.usd(row.usd, { notation: 'compact', maximumFractionDigits: 1 }) }) : label(row);
  const more = row.kind === 'big' ? [t('stands', { age: age(Date.now() - row.since) }), row.eatMs !== null ? t('eats', { age: age(row.eatMs) }) : null].filter(Boolean).join(' · ') : null;
  return (
    <li className={s.levelRow} data-kind={row.kind} data-side={row.kind === 'big' ? row.side : undefined}>
      <span className={s.levelName}>
        {name}
        {more && <span className={s.levelMore}>{more}</span>}
      </span>
      <span className={s.levelPrice}>{sz !== null ? formatPrice(row.price, sz) : f.number(row.price)}</span>
      <span className={s.levelPct}>{row.pct === null ? '' : f.percent(row.pct / 100, { signDisplay: 'exceptZero', minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
    </li>
  );
}

/**
 * «Levels» on the chart's bar: one press turns them on and opens the card — the switch, the four kinds each on or off
 * with a line on what it is, and what stands on the chart now with its price and distance. Mounted only where the build
 * has them (`RXN_LEVELS`); the button itself hears only the device's choice, the card what stands on the chart.
 */
export function LevelsButton() {
  const t = useT('levels');
  const prefs = useLevelPrefs((st) => st.prefs);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  useEffect(() => useLevelPrefs.getState().load(), []);
  useDismiss(open, box, (byKey) => {
    setOpen(false);
    if (byKey) toggle.current?.focus();
  });
  useFitsBlock(open, pop);
  const set = useLevelPrefs.getState().set;
  const press = () => {
    // The press is the wish to see them: off, it turns them on as the card opens.
    if (!open && !prefs.on) set({ on: true });
    setOpen((v) => !v);
  };
  return (
    <div ref={box} className={s.levelsBox}>
      <button ref={toggle} type="button" className={s.levelsChip} aria-label={t('label')} title={t('label')} aria-expanded={open} aria-pressed={prefs.on} data-levels="" onClick={press}>
        <LevelsIcon />
        <span className={s.levelsWord}>{t('label')}</span>
      </button>
      {open && (
        <div ref={pop} className={`${s.pop} ${s.popSettings} ${s.popLevels}`} role="dialog" aria-label={t('label')}>
          <Toggle label={t('show')} on={prefs.on} onChange={(on) => set({ on })} />
          <p className={s.popNote}>{t('head')}</p>
          {prefs.on && <LevelsCard show={prefs.show} />}
          {!prefs.on && <p className={s.levelState}>{t('states.off')}</p>}
        </div>
      )}
    </div>
  );
}

/** The open card's rows: what stands on the chart now, and the kinds to show. */
function LevelsCard({ show }: { show: Readonly<Record<LevelKind, boolean>> }) {
  const t = useT('levels');
  const status = useLevelsNow((st) => st.status);
  const rows = useLevelsNow((st) => st.rows);
  const sz = useLevelsNow((st) => st.szDecimals);
  const book = useLevelsNow((st) => st.book);
  const set = useLevelPrefs.getState().set;
  return (
    <>
      <p className={s.popHead}>{t('now')}</p>
      {status !== 'ok' && status !== 'off' && <p className={s.levelState}>{t(`states.${status}`)}</p>}
      {status === 'ok' && rows.length === 0 && <p className={s.levelState}>{t('states.none')}</p>}
      {rows.length > 0 && (
        <ul className={s.levelList}>
          {rows.map((row) => (
            <CardRow key={row.id} row={row} sz={sz} />
          ))}
        </ul>
      )}
      {show.big && status === 'ok' && !rows.some((r) => r.kind === 'big') && <p className={s.levelState}>{t(book ? 'states.noBig' : 'states.noBook')}</p>}
      <p className={s.popHead}>{t('pick')}</p>
      {LEVEL_KINDS.map((kind) => (
        <div key={kind} className={s.levelKind}>
          <Toggle label={t(`kinds.${kind}`)} on={show[kind]} onChange={(on) => set({ show: { [kind]: on } })} />
          <p className={s.levelHint}>{t(`hints.${kind}`, { pct: `${BIG_ORDER.withinPct}%` })}</p>
        </div>
      ))}
    </>
  );
}
