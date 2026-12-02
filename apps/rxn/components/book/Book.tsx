'use client';

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { create } from 'zustand';
import { useFormat, useT } from '@/i18n/client';
import { bidShare, groupingsAt, groupStep, ladderInUsd, priceStep, stepDecimals, usdSize, type GroupingId, type Ladder, type LadderRow } from '@/lib/book/book';
import { drawnLadder, showBook, type BookView } from '@/lib/book/feed';
import { clockOf, keepFills, tapeRows, TAPE_FILLS } from '@/lib/book/tape';
import { chartFeed } from '@/lib/chart/feed';
import type { Trade } from '@/lib/chart/hyperliquid';
import { symbolOf } from '@/lib/market/classes';
import { formatPrice, formatSize } from '@/lib/market/hyperliquid';
import { useDay, useMarket } from '@/lib/market/store';
import { useSpotPair } from '@/lib/spot/store';
import { useTicket } from '@/lib/ticket';
import { bigTradeUsd } from '@/lib/perps-chart/market';
import { useAway } from '../away';
import s from './book.module.css';

/**
 * The book and the tape of the chosen market, live from the page's one socket (`chartFeed`): the ladder with its
 * grouping, spread and depth, and the newest trades with the big ones lit. On a build that trades, a row of the desk's
 * book hands its price to the ticket — a limit there; with one-click on, the order goes at once.
 *
 * Given a `market`, the same book and tape show another market than the chosen perp — its spot beside it: at
 * the venue's own step, with its own lot for sizes and its own price rule, and rows that hand nothing to the perp's
 * ticket.
 */

/**
 * A market a book or a tape shows in place of the chosen perp: its coin, its price rule counted as a perp's size
 * decimals (`pxSz` — a spot pair's is its lot less two), its lot for sizes, and its price and day for the spread row
 * and the big trades.
 */
export type BookMarket = Readonly<{ coin: string; pxSz: number; sz: number; price: number | null; volume: number | null }>;

/** How often a busy book or tape is drawn at most: the top moves every block, the eye needs far less. */
const DRAW_EVERY_MS = 100;

/** The grouping each market's book was last read at, for this visit: a market comes back at its own. */
export const useGrouping = create<{ byCoin: Readonly<Record<string, GroupingId>>; set: (coin: string, id: GroupingId) => void }>((set, get) => ({
  byCoin: {},
  set: (coin, id) => set({ byCoin: { ...get().byCoin, [coin]: id } }),
}));

/** What the book's and the tape's sizes are written in on a desk: the market's coin, or dollars. */
export type SizeUnit = 'coin' | 'usd';

/** Kept on this device with the rest of the desk's settings (`rxn.settings.*`, the Cookie Policy's «Settings and layout»). */
const UNIT_KEY = 'rxn.settings.bookUnit.v1';

/**
 * The sizes' unit of the desk's book and tape, as Hyperliquid's «BTC ▾ / USD» and Binance's «BTC / USDT»: one press
 * switches both, kept on this device. The phone's book stays in coins — its simple version has no switch.
 */
export const useSizeUnit = create<{ unit: SizeUnit; load: () => void; set: (unit: SizeUnit) => void }>((set) => ({
  unit: 'coin',
  load: () => {
    try {
      if (localStorage.getItem(UNIT_KEY) === 'usd') set({ unit: 'usd' });
    } catch {
      /* A device that keeps nothing writes in coins. */
    }
  },
  set: (unit) => {
    set({ unit });
    try {
      localStorage.setItem(UNIT_KEY, unit);
    } catch {
      /* Kept for this visit only. */
    }
  },
}));

/**
 * The unit a book's or a tape's sizes are written in, for its heads: USD where the switch says so, else the coin — the
 * perp's ticker, or for its spot the spot's own token, always in coins: the switch is the perp's.
 */
function useUnitName(market: BookMarket | undefined, usd: boolean): string {
  const coin = useMarket((st) => st.coin);
  const pair = useSpotPair();
  if (market) return pair?.pair.split('/')[0] ?? '';
  return usd ? 'USD' : symbolOf(coin);
}

/** A size column's head with its unit beside it, quieter: «Size BTC», «Total USD». */
function UnitHead({ word, unit, className }: { word: string; unit: string; className?: string }) {
  return (
    <span className={className}>
      {word}
      {unit ? <small className={s.unit}>{unit}</small> : null}
    </span>
  );
}

/** The switch of the sizes' unit: the market's ticker or USD, one press to the other. */
export function UnitSwitch() {
  const t = useT('desk');
  const coin = useMarket((st) => st.coin);
  const unit = useSizeUnit((st) => st.unit);
  useEffect(() => useSizeUnit.getState().load(), []);
  const now = unit === 'usd' ? 'USD' : symbolOf(coin);
  return (
    <button
      type="button"
      className={s.unitButton}
      aria-label={t('book.unitLabel', { unit: now })}
      title={t('book.unitLabel', { unit: now })}
      onClick={() => useSizeUnit.getState().set(unit === 'usd' ? 'coin' : 'usd')}
    >
      {now}
      <svg width="10" height="10" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <path d="M5 2.5L2 5.5l3 3M2 5.5h11M11 7.5l3 3-3 3M14 10.5H3" />
      </svg>
    </button>
  );
}

/** The tools at the tabs' end: the sizes' unit, and on the book its price step. */
export function BookTools({ step = true }: { step?: boolean }) {
  return (
    <span className={s.tools}>
      <UnitSwitch />
      {step && <GroupingMenu />}
    </span>
  );
}

/** Calls `draw` at most once every `DRAW_EVERY_MS` with the newest value; returns the push and the stop. */
function throttle<T>(draw: (value: T) => void): [(value: T) => void, () => void] {
  let latest: T;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let last = 0;
  const flush = () => {
    timer = null;
    last = Date.now();
    draw(latest);
  };
  const push = (value: T) => {
    latest = value;
    if (timer === null) timer = setTimeout(flush, Math.max(0, DRAW_EVERY_MS - (Date.now() - last)));
  };
  return [push, () => void (timer !== null && clearTimeout(timer))];
}

/**
 * A market's book at a grouping, drawn in a ladder; null until its first message. A new grouping keeps the old rows until
 * its own come; a book kept unseen is let go and asked again when seen. While seen, the page reads it as soon as its top
 * moves off the whole book (`showBook`) — the books held only by a ticket or a bot read far less; a tab out of sight
 * reads none (the feed's own). When its kept levels turn old or the socket goes down, nothing new comes to the book's
 * holders: the ladder is drawn again from the book as the page holds it this moment (`peekBook`).
 */
function useBook(coin: string, grouping: GroupingId): BookView | null {
  const [view, setView] = useState<BookView | null>(null);
  const away = useAway();
  useEffect(() => {
    if (away) return;
    const [push, stop] = throttle<BookView>(setView);
    const feed = chartFeed();
    const unshow = showBook(coin, grouping, () => {
      const now = feed.peekBook?.(coin, grouping);
      if (now) push(now);
    });
    const release = feed.holdBook(coin, grouping, push);
    return () => {
      release();
      unshow();
      stop();
    };
  }, [coin, grouping, away]);
  return view?.coin === coin ? view : null;
}

/**
 * A market's newest fills: the venue's last trades first — a quiet market's tape is not empty — then the same trades
 * the chart's ticks and big trades read, as they come.
 */
function useFills(coin: string): readonly Trade[] {
  const [fills, setFills] = useState<{ coin: string; list: readonly Trade[] }>({ coin, list: [] });
  const away = useAway();
  useEffect(() => {
    if (away) return;
    let kept: Trade[] = [];
    let on = true;
    const [push, stop] = throttle<Trade[]>((list) => setFills({ coin, list }));
    const take = (trades: readonly Trade[]) => {
      if (!on) return;
      kept = keepFills(kept, trades.length > TAPE_FILLS ? trades.slice(-TAPE_FILLS) : trades);
      push(kept);
    };
    const feed = chartFeed();
    feed.recentTrades(coin).then(take, () => {});
    const release = feed.holdTrades(coin, take);
    return () => {
      on = false;
      release();
      stop();
    };
  }, [coin, away]);
  return fills.coin === coin ? fills.list : [];
}

/** How many rows of `rowHeight` fit in an element, less `reserved` px; at least `least`. */
function useRowsThatFit(ref: RefObject<HTMLElement | null>, rowHeight: number, reserved: number, least = 3): number {
  const [rows, setRows] = useState(least);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setRows(Math.max(least, Math.floor((el.clientHeight - reserved) / rowHeight)));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref, rowHeight, reserved, least]);
  return rows;
}

/** A step as the grouping menu names it: `1`, `10`, `0.5`, `0.001`. */
const stepText = (step: number) => (step >= 1 ? step.toLocaleString('en-US', { maximumFractionDigits: 0 }) : step.toFixed(stepDecimals(step)));

/** The grouping of the chosen market's book: the venue's own step, or a coarser one for a wider view. */
export function GroupingMenu() {
  const t = useT('desk');
  const coin = useMarket((st) => st.coin);
  const day = useDay();
  const id = useGrouping((st) => st.byCoin[coin] ?? 'full');
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => !box.current?.contains(event.target as Node) && setOpen(false);
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      setOpen(false);
    };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', key);
    };
  }, [open]);
  if (!day) return null;
  const choices = groupingsAt(day.price, day.asset.szDecimals);
  // A grouping that gives the same step as a finer one at this price is shown as that one: the book is the same.
  const stored = groupStep(day.price, id, day.asset.szDecimals);
  const now = choices.find((c) => c.id === id) ?? choices.find((c) => Math.abs(c.step - stored) <= stored * 1e-9) ?? choices[0]!;
  return (
    <div ref={box} className={s.grouping}>
      <button type="button" className={s.groupButton} aria-haspopup="listbox" aria-expanded={open} aria-label={t('book.stepLabel', { step: stepText(now.step) })} onClick={() => setOpen((v) => !v)}>
        {stepText(now.step)}
        <svg width="10" height="10" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path d="M4 6l4 4 4-4" />
        </svg>
      </button>
      {open && (
        <div className={s.groupMenu} role="listbox" aria-label={t('book.step')}>
          {choices.map((c) => (
            <button
              key={c.id}
              type="button"
              role="option"
              aria-selected={c.id === now.id}
              className={s.groupItem}
              onClick={() => {
                useGrouping.getState().set(coin, c.id);
                setOpen(false);
              }}
            >
              {stepText(c.step)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** A price written with the decimals of a step. */
const withStep = (price: number, step: number) => {
  const d = stepDecimals(step);
  return price.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
};

/** A traded or resting price, on the venue's own grid. */
const gridPrice = (price: number, szDecimals: number) => withStep(price, priceStep(price, szDecimals));

/** How the ladder writes a price: with its grouping's decimals. */
function priceTextOf(view: BookView | null): (price: number) => string {
  if (!view) return (price) => String(price);
  return (price) => (view.grouping === 'full' ? gridPrice(price, view.szDecimals) : withStep(price, groupStep(price, view.grouping, view.szDecimals)));
}

/**
 * Whether a row of the desk's book hands its price to the ticket: on a build that trades, written out so a build that
 * does not keeps plain rows. A finger has no hover — the phone's book stays read only.
 */
const BOOK_PICKS = process.env.NEXT_PUBLIC_RXN_TRADING === 'on';

function Row({ row, ladder, price, sz, bar, usd = false, picks = BOOK_PICKS }: { row: LadderRow; ladder: Ladder; price: (p: number) => string; sz: number; bar: 'right' | 'left'; usd?: boolean; picks?: boolean }) {
  const t = useT('desk');
  const width = ladder.maxCum > 0 ? Math.min(100, (row.cum / ladder.maxCum) * 100) : 0;
  const size = (value: number) => (usd ? usdSize(value) : formatSize(value, sz));
  const cells = (
    <>
      <i className={`${s.bar} ${bar === 'left' ? s.barLeft : ''}`} style={{ width: `${width}%` }} />
      <span className={s.px}>{price(row.price)}</span>
      <span>{size(row.size)}</span>
      <span className={s.total}>{size(row.cum)}</span>
    </>
  );
  const old = row.old ? ` ${s.old}` : '';
  if (!picks) return <div className={`${s.row} ${row.kind === 'ask' ? s.ask : s.bid}${old}`} data-old={row.old ? '' : undefined}>{cells}</div>;
  return (
    <button type="button" className={`${s.row} ${s.pick} ${row.kind === 'ask' ? s.ask : s.bid}${old}`} data-old={row.old ? '' : undefined} aria-label={t(row.kind === 'ask' ? 'book.pickSell' : 'book.pickBuy', { price: price(row.price) })} onClick={() => useTicket.getState().pick(row.price, row.kind === 'ask' ? 'ask' : 'bid')}>
      {cells}
    </button>
  );
}

/**
 * Rows of a market's book not known: before its first whole book, and once the levels a ladder keeps past a moved top
 * have stood too long without a newer one (`drawnLadder`, `GONE_AFTER_MS`) — drawn as waiting, never as old levels.
 */
function Waiting({ count, kind, phone = false }: { count: number; kind: 'ask' | 'bid'; phone?: boolean }) {
  if (count <= 0) return null;
  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <div key={`w${kind}${i}`} className={`${phone ? s.phoneRow : s.row} ${s.wait}`} aria-hidden="true">
          <i />
          <i />
          {!phone && <i />}
        </div>
      ))}
    </>
  );
}

type Moved = Readonly<{ coin: string; value: number | null; dir: 'up' | 'down' | null }>;

/** Which way a market's figure last moved, for its tint: up in mint, down in flare; another market starts untinted. */
function useMoved(value: number | null, coin: string): 'up' | 'down' | null {
  const [moved, setMoved] = useState<Moved>({ coin, value, dir: null });
  useEffect(() => {
    setMoved((was) => {
      if (was.coin !== coin) return { coin, value, dir: null };
      if (value === null || value === was.value) return was;
      return { coin, value, dir: was.value === null ? was.dir : value > was.value ? 'up' : 'down' };
    });
  }, [value, coin]);
  return moved.coin === coin ? moved.dir : null;
}

/**
 * The spread row: the middle of the book's real best prices, tinted by its last move, and the spread. Until a grouped
 * book has its real best prices, the market's price as the header shows it — never a bucket's middle.
 */
function SpreadRow({ ladder, sz, market }: { ladder: Ladder | null; sz: number | null; market?: BookMarket }) {
  const t = useT('desk');
  const f = useFormat();
  const chosen = useMarket((st) => st.coin);
  const day = useDay();
  const coin = market?.coin ?? chosen;
  const price = market ? market.price : (day?.price ?? null);
  const mid = ladder?.mid ?? null;
  const dir = useMoved(mid ?? price, coin);
  const shown = mid ?? price;
  // The spread in the market's own price steps: written with the decimals of the step where the book stands.
  const spreadText = (spread: number, at: number) => (sz !== null ? withStep(spread, priceStep(at, sz)) : String(spread));
  const share = ladder?.spreadShare;
  return (
    <div className={s.spread}>
      <span className={`${s.mark} ${dir === 'down' ? s.down : dir === 'up' ? s.up : ''}`}>{shown !== null && sz !== null ? formatPrice(shown, sz) : '—'}</span>
      {ladder?.spread != null && share != null && mid !== null && (
        <span className={s.spreadText}>{t('book.spread', { spread: spreadText(ladder.spread, mid), share: f.number(share * 100, { minimumFractionDigits: share < 0.0001 ? 4 : 3, maximumFractionDigits: share < 0.0001 ? 4 : 3 }) })}</span>
      )}
    </div>
  );
}

const ROW_DESK = 22;
const HEADS_DESK = 28;
/** The spread row with its two hairlines. */
const SPREAD_DESK = 42;
/** The bids' and asks' shares under the book. */
const PRESSURE_DESK = 24;

/**
 * The bids' and the asks' shares of the depth shown, in dollars, as one bar under the book — the «B 45% · 55% S» of
 * Bybit, OKX and Binance: which side holds more of the book near the price, at a glance.
 */
function Pressure({ ladder }: { ladder: Ladder | null }) {
  const t = useT('desk');
  const share = ladder ? bidShare(ladder) : null;
  if (share === null) return <div className={s.pressure} aria-hidden="true" />;
  const buy = Math.round(share * 100);
  const sell = 100 - buy;
  const said = t('book.pressure', { buy: String(buy), sell: String(sell) });
  return (
    <div className={s.pressure} role="img" aria-label={said} title={said}>
      <span className={s.pressBuy}>
        <b>{t('book.buyLetter')}</b> {buy}%
      </span>
      <span className={s.pressBar} style={{ ['--buy' as string]: `${buy}%` }} aria-hidden="true" />
      <span className={s.pressSell}>
        {sell}% <b>{t('book.sellLetter')}</b>
      </span>
    </div>
  );
}

/** The book on a desk: Price · Size · Total, the asks over the spread, the bids under it, as many levels as fit. */
export function DeskBook({ market }: { market?: BookMarket } = {}) {
  const chosen = useMarket((st) => st.coin);
  const coin = market?.coin ?? chosen;
  const stored = useGrouping((st) => st.byCoin[coin] ?? 'full');
  const grouping = market ? 'full' : stored;
  const view = useBook(coin, grouping);
  const box = useRef<HTMLDivElement>(null);
  const fit = useRowsThatFit(box, ROW_DESK * 2, HEADS_DESK + SPREAD_DESK + PRESSURE_DESK);
  return <DeskLadder view={view} rows={Math.min(20, fit)} market={market} box={box} />;
}

/**
 * The desk's ladder of a book as it stands (`drawnLadder`): levels kept a few seconds past a moved top quieter, kept too
 * long waiting; busy while any row is not known now.
 */
export function DeskLadder({ view, rows, market, box }: { view: BookView | null; rows: number; market?: BookMarket; box?: RefObject<HTMLDivElement | null> }) {
  const t = useT('desk');
  const sz = market?.sz ?? view?.szDecimals ?? 0;
  // The spot beside the perp stays in coins: the unit switch is the perp's book's and tape's alone.
  const usd = useSizeUnit((st) => st.unit === 'usd') && !market;
  const unit = useUnitName(market, usd);
  const drawn = view ? drawnLadder(view, rows) : null;
  const coinLadder = drawn?.ladder ?? null;
  const ladder = coinLadder && usd ? ladderInUsd(coinLadder) : coinLadder;
  const price = priceTextOf(view);
  return (
    <div ref={box} className={s.ladder} role="group" aria-label={t('book.label')} aria-busy={!drawn || drawn.busy}>
      <div className={`${s.row} ${s.heads}`} aria-hidden="true">
        <span>{t('book.price')}</span>
        <UnitHead word={t('book.size')} unit={unit} />
        <UnitHead word={t('book.total')} unit={unit} className={s.total} />
      </div>
      <div className={s.asks}>
        <Waiting count={drawn ? drawn.waitAsks : rows} kind="ask" />
        {ladder && view && ladder.asks.map((row) => <Row key={`a${row.price}`} row={row} ladder={ladder} price={price} sz={sz} bar="right" usd={usd} picks={!market && BOOK_PICKS} />)}
      </div>
      <SpreadRow ladder={ladder} sz={view?.szDecimals ?? market?.pxSz ?? null} market={market} />
      <div className={s.bids}>
        {ladder && view && ladder.bids.map((row) => <Row key={`b${row.price}`} row={row} ladder={ladder} price={price} sz={sz} bar="right" usd={usd} picks={!market && BOOK_PICKS} />)}
        <Waiting count={drawn ? drawn.waitBids : rows} kind="bid" />
      </div>
      <Pressure ladder={coinLadder} />
    </div>
  );
}

const ROW_PHONE = 26;

/** The book on a phone, as A-phone draws it: the bids on the left, the asks on the right, the best of each in the middle. */
export function PhoneBook({ market }: { market?: BookMarket } = {}) {
  const chosen = useMarket((st) => st.coin);
  const coin = market?.coin ?? chosen;
  const stored = useGrouping((st) => st.byCoin[coin] ?? 'full');
  const grouping = market ? 'full' : stored;
  const view = useBook(coin, grouping);
  const box = useRef<HTMLDivElement>(null);
  // Whole rows only, down to one: a phone's panel may be two rows tall, and half a row is never drawn.
  const fit = useRowsThatFit(box, ROW_PHONE, 12, 1);
  return <PhoneLadder view={view} rows={Math.min(20, fit)} market={market} box={box} />;
}

/** The phone's ladder of a book as it stands (`drawnLadder`), as the desk's: old rows quieter, rows not known waiting. */
export function PhoneLadder({ view, rows, market, box }: { view: BookView | null; rows: number; market?: BookMarket; box?: RefObject<HTMLDivElement | null> }) {
  const t = useT('desk');
  const drawn = view ? drawnLadder(view, rows) : null;
  const ladder = drawn?.ladder ?? null;
  const price = priceTextOf(view);
  if (!drawn || !ladder || !view)
    return (
      <div ref={box} className={s.phoneBook} role="group" aria-label={t('book.label')} aria-busy="true">
        <div className={s.side}>
          <Waiting count={rows} kind="bid" phone />
        </div>
        <div className={s.side}>
          <Waiting count={rows} kind="ask" phone />
        </div>
      </div>
    );
  const asks = [...ladder.asks].reverse();
  const sz = market?.sz ?? view.szDecimals;
  const old = (row: LadderRow) => (row.old ? ` ${s.old}` : '');
  return (
    <div ref={box} className={s.phoneBook} role="group" aria-label={t('book.label')} aria-busy={drawn.busy}>
      <div className={s.side}>
        {ladder.bids.map((row) => (
          <div key={`b${row.price}`} className={`${s.phoneRow} ${s.bid}${old(row)}`} data-old={row.old ? '' : undefined}>
            <i className={s.bar} style={{ width: `${ladder.maxCum > 0 ? Math.min(100, (row.cum / ladder.maxCum) * 100) : 0}%` }} />
            <span className={s.size}>{formatSize(row.size, sz)}</span>
            <span className={s.px}>{price(row.price)}</span>
          </div>
        ))}
        <Waiting count={drawn.waitBids} kind="bid" phone />
      </div>
      <div className={s.side}>
        {asks.map((row) => (
          <div key={`a${row.price}`} className={`${s.phoneRow} ${s.ask}${old(row)}`} data-old={row.old ? '' : undefined}>
            <i className={`${s.bar} ${s.barLeft}`} style={{ width: `${ladder.maxCum > 0 ? Math.min(100, (row.cum / ladder.maxCum) * 100) : 0}%` }} />
            <span className={s.px}>{price(row.price)}</span>
            <span className={s.size}>{formatSize(row.size, sz)}</span>
          </div>
        ))}
        <Waiting count={drawn.waitAsks} kind="ask" phone />
      </div>
    </div>
  );
}

const ROW_TAPE = 22;
const ROW_TAPE_PHONE = 26;

/** The tape: the newest trades, a buy in mint and a sell in flare; a big one — by the market's own threshold — lit. */
export function Tape({ phone = false, market }: { phone?: boolean; market?: BookMarket }) {
  const t = useT('desk');
  const chosen = useMarket((st) => st.coin);
  const day = useDay();
  const coin = market?.coin ?? chosen;
  const fills = useFills(coin);
  const box = useRef<HTMLDivElement>(null);
  const fit = useRowsThatFit(box, phone ? ROW_TAPE_PHONE : ROW_TAPE, HEADS_DESK, phone ? 1 : 3);
  const sz = market?.sz ?? day?.asset.szDecimals ?? 4;
  const pxSz = market?.pxSz ?? day?.asset.szDecimals ?? null;
  const volume = market ? market.volume : (day?.volume ?? null);
  const rows = tapeRows(fills, volume !== null ? bigTradeUsd(volume) : null, Math.min(80, fit));
  const usd = useSizeUnit((st) => st.unit === 'usd') && !phone && !market;
  const unit = useUnitName(market, usd);
  return (
    <div ref={box} className={`${s.tape} ${phone ? s.tapePhone : ''}`} role="group" aria-label={t('book.trades')}>
      <div className={`${s.row} ${s.heads}`} aria-hidden="true">
        <span>{t('book.price')}</span>
        <UnitHead word={t('book.size')} unit={unit} />
        <span className={s.total}>{t('book.time')}</span>
      </div>
      <ol className={s.tapeRows}>
        {rows.map((fill) => (
          <li key={fill.id} className={`${s.row} ${fill.side === 'buy' ? s.bid : s.ask} ${fill.big ? s.big : ''}`}>
            <span className={s.px}>{pxSz !== null ? gridPrice(fill.price, pxSz) : fill.px}</span>
            <span>{usd ? usdSize(fill.size * fill.price) : formatSize(fill.size, sz)}</span>
            <span className={`${s.total} ${s.time}`}>{clockOf(fill.t)}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
