'use client';

import '@ryntra/core/chart/scalp.css';
import { ScalpBook, ScalpTape } from '@ryntra/core/chart/scalp';
import type { ChartLang } from '@ryntra/core/chart';
import { useCallback, useEffect, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode } from 'react';
import { useT } from '@/i18n/client';
import type { T } from '@/i18n/t';
import { quietBook } from '@/lib/chart/feed';
import { changePct, formatPct, formatPrice, marketName } from '@/lib/market/hyperliquid';
import { useMarket } from '@/lib/market/store';
import { deskInView } from '@/lib/window/out';
import { Info } from '../Info';
import { useDeskChart, useDeskFeed, type DeskFeed } from './desk';
import { keyHeld, keyKindOf, MAX_PINNED, marketStateOf, pressOf, SETTLE_MS, TERMINAL_KEYS_STORE, terminalKeysOf, tilesOf, usePinned, type MarketState, type Tile } from './pinned';
import type { BookAge } from './ScalpDesk';
import { silentSource } from './silent';
import s from './scalp.module.css';

/** What a press on a pinned market's own controls leaves alone: its step, its units, its fields, its own buttons. */
const CONTROL = 'button, select, input, textarea, label, summary, a';
/** A field the keys never act in. */
const FIELD = "input, textarea, select, [contenteditable]:not([contenteditable='false'])";
/** How long a line the block says stays. */
const SAID_MS = 4_000;

/** An event's element, whichever window it is of (a block in Picture-in-Picture has its own `Element`). */
const elementOf = (target: EventTarget | null): Element | null => (target && typeof (target as Element).closest === 'function' ? (target as Element) : null);

/**
 * Several markets on the Scalp desk (flag `RXN_MULTI`), as Metascalp, MoonBot and Insilico's multi mode keep
 * them: the desk's market and the ones the person pinned, two to four, side by side — each its own book (the core's
 * scalper book on the venue's steps, with the trades at each price) over its own tape, from its own store of trades
 * (`useDeskFeed`). As many stand in a row as the block is wide; the rest go under them, and the block scrolls when even
 * one column is too low for them. With two and more, the books take the height: each tape keeps its rows, and its
 * filters stay with the one market alone.
 *
 * One of them is the desk's market — «On chart»: the chart, its ladder (`RXN_LADDER`), the ticket and the desk's keys
 * trade it, and its book tells the keys its age. A press on another one's book or tape, or on its name, makes it the
 * desk's market (`useMarket.select`), and an order goes the way it goes now: the chart's trading layer, its card, Review
 * unless one-click. Nothing here places an order. The guards around that:
 * - with one-click on, a single press on a book or a tape changes nothing — only the market's name or a double click
 *   bring it onto the chart; the block says so;
 * - for a second after the chart's market changes, keys that open, close or clear wait (`SETTLE_MS`), and the new
 *   market's book tells the keys no age yet — the core's keys say «no book», as they did while a market's book was coming;
 * - a key pressed in a market that is not on the chart reaches no key of the desk's but Esc and the terminal's cancel
 *   (exits kept) and stop chase — never Shift X, which would take the chart position's stop and take-profit too
 *   (`keyHeld`); the block says which market the keys act on.
 * A market the venue does not list stands with its name and «Unpin» only: no book, no tape, never the desk's. While the
 * page is hidden, the pinned markets let their books and tapes go; their books follow the socket only, never the info
 * API's reads (`quietBook`), which stay the desk market's.
 *
 * With the desk's trading ladder (`RXN_DOM`) the desk is `DomDesk.tsx`: its own row of ladders, the same pins and the
 * same guard of the keys (`guardKey`).
 */
export function MultiDesk({ ageOut, lang, zone, head = null }: { ageOut: BookAge | null; lang: ChartLang; zone: string; head?: ReactNode }) {
  const t = useT('scalp');
  const coin = useMarket((st) => st.coin);
  const known = useMarket((st) => st.known);
  const listed = useMarket((st) => st.assets !== null);
  const dexes = useMarket((st) => st.dexes);
  const dexList = useMarket((st) => st.dexList);
  const pinned = usePinned((st) => st.list);
  useEffect(() => usePinned.getState().load(), []);
  const tiles = tilesOf(pinned, coin);
  const alone = tiles.length === 1;
  const shown = useShown();
  const root = useRef<HTMLDivElement>(null);

  // The block's one line: what a press did, or why a key waited.
  const [said, setSaid] = useState<string | null>(null);
  const saidTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const say = useCallback((line: string) => {
    setSaid(line);
    if (saidTimer.current) clearTimeout(saidTimer.current);
    saidTimer.current = setTimeout(() => setSaid(null), SAID_MS);
  }, []);
  useEffect(() => () => void (saidTimer.current && clearTimeout(saidTimer.current)), []);

  // The chart's market changed: its book tells the keys no age for a second, keys that open wait, and the block says it.
  const switchedAt = useRef(-Infinity);
  const [settled, setSettled] = useState<string | null>(coin);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    switchedAt.current = Date.now();
    setSettled(null);
    if (!alone) say(t('onChartNow', { market: marketName(coin) }));
    const timer = setTimeout(() => setSettled(coin), SETTLE_MS);
    return () => clearTimeout(timer);
    // Only the market: the words and the count of markets do not make a change of market.
  }, [coin]);

  // The keys' guard, ahead of every key of the desk's (the core's, the terminal's, the desktop app's bridge).
  const live = useRef({ coin, many: !alone, say, t });
  live.current = { coin, many: !alone, say, t };
  useEffect(() => {
    // The page's window, and the block's own where it stands in Picture-in-Picture on another monitor.
    const own = root.current?.ownerDocument.defaultView ?? null;
    const windows: Window[] = own && own !== window ? [window, own] : [window];
    const press = (event: KeyboardEvent) => void guardKey(event, { root: root.current, ...live.current, sinceSwitch: Date.now() - switchedAt.current });
    for (const w of windows) w.addEventListener('keydown', press, true);
    return () => {
      for (const w of windows) w.removeEventListener('keydown', press, true);
    };
  }, []);

  const venue = { known, listed, dexes, dexList };
  return (
    <div ref={root} className={`${s.desk} ${s.multi}`} role="group" aria-label={t('block')} data-count={tiles.length}>
      {head}
      <p className={s.multiSaid} role="status" aria-live="polite" hidden={!said}>
        {said ?? ''}
      </p>
      <div className={s.tiles} data-many={alone ? undefined : ''}>
        {tiles.map((tile) => (
          <MarketTile
            key={tile.coin}
            tile={tile}
            state={tile.active ? 'known' : marketStateOf(tile.coin, venue)}
            full={pinned.length >= MAX_PINNED}
            alone={alone}
            first={alone && pinned.length === 0}
            shown={tile.active || shown}
            ageOut={tile.active && settled === coin ? ageOut : null}
            lang={lang}
            zone={zone}
            say={say}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * The keys' guard for one press, ahead of every key of the desk's: a key pressed in a market that is not on the chart
 * reaches no key but those that take orders back and leave the position's exits (`keyHeld`), and for a second after the
 * chart's market changed, keys that open, close or clear wait. True — it stopped the press, and the block said why.
 */
export function guardKey(event: KeyboardEvent, now: Readonly<{ root: HTMLElement | null; coin: string; many: boolean; sinceSwitch: number; say: (line: string) => void; t: T<'scalp'> }>): boolean {
  if (!now.many || event.defaultPrevented) return false;
  const target = elementOf(event.target);
  let terminal = terminalKeysOf(null);
  try {
    terminal = terminalKeysOf(localStorage.getItem(TERMINAL_KEYS_STORE));
  } catch {
    /* A device that keeps nothing has no terminal keys on. */
  }
  const kind = keyKindOf({ code: event.code, key: event.key, shift: event.shiftKey, ctrl: event.ctrlKey, alt: event.altKey, meta: event.metaKey, repeat: event.repeat, inField: Boolean(target?.closest(FIELD)) }, terminal);
  const tile = target && now.root?.contains(target) ? target.closest<HTMLElement>('[data-tile]') : null;
  const at = tile?.dataset.tile ?? null;
  const held = keyHeld(kind, { offChart: at !== null && at !== now.coin, sinceSwitch: now.sinceSwitch });
  if (!held) return false;
  event.stopImmediatePropagation();
  event.preventDefault();
  now.say(held === 'elsewhere' ? now.t('notOnChart', { market: marketName(at ?? now.coin), chart: marketName(now.coin) }) : now.t('settling', { market: marketName(now.coin) }));
  return true;
}

/** Whether the desk is on a screen: its tab, or a block of it in Picture-in-Picture while the tab is behind. */
export function useShown(): boolean {
  const [shown, setShown] = useState(true);
  useEffect(() => {
    const read = () => setShown(deskInView());
    read();
    document.addEventListener('visibilitychange', read);
    return () => document.removeEventListener('visibilitychange', read);
  }, []);
  return shown;
}

/** Whether «Quick trading» (one-click) is on, as the chart's own hand has it now. */
export const armedNow = () => useDeskChart.getState().chart?.trade.state().armed ?? false;

/**
 * One market on the desk: its head — the name, the price, the day, «On chart» or the way to it, pin or unpin — its book
 * and its tape; for a market the venue does not list, its name and why, and «Unpin».
 */
function MarketTile({
  tile,
  state,
  full,
  alone,
  first,
  shown,
  ageOut,
  lang,
  zone,
  say,
}: {
  tile: Tile;
  state: MarketState;
  full: boolean;
  alone: boolean;
  /** Nothing pinned yet: «Pin» says what pinning does on its hover, in place of a line over the desk. */
  first: boolean;
  shown: boolean;
  ageOut: BookAge | null;
  lang: ChartLang;
  zone: string;
  say: (line: string) => void;
}) {
  const t = useT('scalp');
  const { coin, active } = tile;
  const known = state === 'known';
  const feed = useDeskFeed(coin, known && shown);
  // While the page is hidden the book and the tape stay drawn on a silent source — their step, units and fields kept —
  // and the venue is asked for nothing; seen again, they hear the market's live source.
  const last = useRef<DeskFeed | null>(null);
  if (feed) last.current = feed;
  const drawn = known ? (feed ?? last.current) : null;
  const source = drawn ? (feed ? feed.source : silentSource(drawn.source)) : null;
  // A pinned market's book follows the socket only: the info API's reads are the desk market's.
  useEffect(() => (known && !active ? quietBook(coin) : undefined), [coin, known, active]);
  const market = marketName(coin);
  const trade = () => {
    if (known && !active) useMarket.getState().select(coin);
  };
  const onControl = (target: EventTarget) => elementOf(target)?.closest(CONTROL) != null;
  // A press on the book or the tape of another market makes it the desk's — with one-click on, only a double click does.
  const act = (what: 'trade' | 'armed' | null) => {
    if (what === 'trade') trade();
    else if (what === 'armed') say(t('armedSwitch', { market }));
  };
  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    if (event.button === 0) act(pressOf({ active, known }, { control: onControl(event.target), armed: armedNow(), double: false }));
  };
  const onDoubleClick = (event: MouseEvent<HTMLElement>) => act(pressOf({ active, known }, { control: onControl(event.target), armed: armedNow(), double: true }));
  return (
    <section
      className={s.tile}
      data-tile={coin}
      data-active={active || undefined}
      data-state={known ? undefined : state}
      aria-label={t('tile', { market })}
      aria-current={active ? 'true' : undefined}
      onPointerDown={onPointerDown}
      onDoubleClick={onDoubleClick}
    >
      <header className={s.tileHead}>
        {active ? (
          <div className={s.tileName} title={t('onChartHint')}>
            <TileFigures coin={coin} />
            <span className={s.onChart}>
              <span className={s.onChartWord}>{t('onChart')}</span>
            </span>
          </div>
        ) : known ? (
          <button type="button" className={s.tileName} onClick={trade} title={t('tradeHint')} aria-label={t('trade', { market })}>
            <TileFigures coin={coin} />
          </button>
        ) : (
          <div className={s.tileName}>
            <span className={s.tileMarket} translate="no">
              {market}
            </span>
            <span className={s.tileGone}>{state === 'gone' ? t('notListed') : t('reading')}</span>
          </div>
        )}
        {tile.pinned ? (
          <button type="button" className={s.tileAct} onClick={() => usePinned.getState().unpin(coin)} aria-label={t('unpin', { market })} title={t('unpin', { market })}>
            ×
          </button>
        ) : (
          <>
            <button type="button" className={s.tileAct} onClick={() => usePinned.getState().pin(coin)} disabled={full} aria-label={t('pinLabel', { market })} title={full ? t('full', { n: MAX_PINNED }) : first ? t('hint', { n: MAX_PINNED }) : t('pinLabel', { market })}>
              {t('pin')}
            </button>
            {/* Nothing pinned yet: what pinning does, a tap away on any device — never a line over the desk. */}
            {first ? (
              <Info label={t('pinAbout')} side="under" align="end">
                {t('hint', { n: MAX_PINNED })}
              </Info>
            ) : null}
          </>
        )}
      </header>
      {drawn && source ? (
        <div className={s.tileDesk}>
          <ScalpBook key={coin} className={s.book} source={source} instrument={coin} flow={drawn.flow} lang={lang} timezone={zone} ageOut={ageOut} densities={alone} />
          <ScalpTape key={`${coin}:tape`} className={s.tape} source={source} instrument={coin} flow={drawn.flow} lang={lang} timezone={zone} />
        </div>
      ) : null}
    </section>
  );
}

/**
 * A market's name, its price now and its day. The price is the venue's live middle (`allMids`, every market on the one
 * socket) — a pinned market's mark is read only once a minute — and the mark until the first middle comes.
 */
export function TileFigures({ coin }: { coin: string }) {
  const asset = useMarket((st) => st.known[coin]);
  const price = useMarket((st) => st.mids[coin] ?? st.ctx[coin]?.markPx ?? null);
  const prev = useMarket((st) => st.ctx[coin]?.prevDayPx ?? null);
  const change = price !== null && prev !== null ? changePct(price, prev) : null;
  return (
    <>
      <span className={s.tileMarket} translate="no">
        {marketName(coin)}
      </span>
      <span className={s.tilePrice} translate="no">
        {price !== null && asset ? formatPrice(price, asset.szDecimals) : '—'}
      </span>
      {change !== null ? (
        <span className={s.tileChange} data-dir={change < 0 ? 'down' : 'up'} translate="no">
          {formatPct(change)}
        </span>
      ) : null}
    </>
  );
}
