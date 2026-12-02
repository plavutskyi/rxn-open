'use client';

import { bookRows, stepBook, type RowsView, type TradeFlow } from '@ryntra/core/chart/scalp';
import { newerBook } from '@ryntra/core/chart';
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent, type WheelEvent } from 'react';
import {
  DOM_LIMIT_MS,
  DOM_MOUSE_DEFAULT,
  domBestPrice,
  domFocusBy,
  domFreshness,
  domKeyAct,
  domOrderRow,
  domPressAct,
  domRelease,
  domReverse,
  domCancel,
  domDensity,
  domDensityAuto,
  domDrop,
  domExit,
  domExitDrop,
  domFigures,
  domIntent,
  domMarks,
  domMine,
  domOrder,
  domPnl,
  domRecheck,
  domRuler,
  isRepeat,
  pressKey,
  rowKey,
  type DomBook,
  type DomButton,
  type DomHow,
  type DomFreshness,
  type DomIntent,
  type DomMark,
  type DomMine,
  type DomOwn,
  type DomPlace,
  type DomPress,
  type DomRefusal,
  type DomSide,
} from '@/engine/dom';
import { useFormat, useT } from '@/i18n/client';
import type { ChartSource, Instrument } from '@/lib/chart/contract';
import { freshTimesOf, type FreshBook } from '@/lib/chart/source';
import { marketName } from '@/lib/market/hyperliquid';
import { useMarket } from '@/lib/market/store';
import { useWindows } from '@/lib/window/store';
import { startLatency, totalOf, useLatency, type Sample } from '@/lib/speed/meter';
import { registerLadder } from './dom-bus';
import { domAnswered, domFlight, domSaid, domSampled, domSampleFits, type DomFlight, type DomRowMark, type DomSaidWords } from './dom-said';
import { activeVolume, DOM_TAPE_FILTERS, useDomHand, useDomPrefs, useDomVolumes, useHolding, type DomAnswer, type DomExit } from './dom-hand';
import { useDomHeld } from './dom-keys';
import { DomTape } from './DomTape';
import type { BookAge } from './ScalpDesk';
import d from './dom.module.css';

/** A book as the chart's source sends it. */
type SourceBook = Parameters<Parameters<NonNullable<ChartSource['subscribeBook']>>[2]>[0];
/** A decimal of the core's scalp arithmetic: a whole number of 10^−s. */
type Dec = Readonly<{ n: bigint; s: number }>;

/** A row's height, px (the stylesheet's `.row`): forty rows and more on a 1080 screen, as a scalper's ladder stands. */
const ROW_PX = 16;
/** The rows at least, and at most. */
const ROWS_MIN = 9;
const ROWS_MAX = 121;
/** The rows follow the price once it is this share of the rows away from their middle — never under the pointer. */
const FOLLOW_SHARE = 0.3;
/** How often the rows are drawn again at most, ms: the book's top comes about every block. */
const DRAW_MS = 50;
/** A pinned market's ladder, off the chart, draws less often. */
const DRAW_QUIET_MS = 120;
/** How long a row says what its order did, ms. */
const ANSWER_MS = 2_500;
/** How long the ladder's line says a refusal, ms. */
const SAID_MS = 4_000;
/** What a press did stays at least this long, whatever the pointer does: a drop's own cell is entered as it ends. */
const SAID_KEEP_MS = 800;
/** A pointer that moved this far from where it pressed is a drag, px. */
const DRAG_PX = 4;
/** A press whose order Hyperliquid has not answered this long stops waiting on the row: the account's own list says. */
const FLYING_MS = 15_000;
/** The tape's strip beside the rows, px: wider where the ladder is wide, narrow beside a compact one. */
const TAPE_PX = 64;
const TAPE_COMPACT_PX = 44;
const TAPE_MOST_PX = 120;

/** Steps a market's ladder was set to on this page, by market: a ladder shown again keeps its own. */
const stepsKept = new Map<string, string>();
/** The steps the venue offered a market's book, by market: the choice stays while a step's book is still coming. */
const stepsSeen = new Map<string, readonly string[]>();

const numberOf = (value: Dec | null | undefined): number => (value ? Number(value.n) / 10 ** value.s : 0);
/** A decimal's text, exactly: «0.1», «5», «0.00001» — never a float's «1e-5». */
function decText(value: Dec): string {
  const negative = value.n < 0n;
  const digits = (negative ? -value.n : value.n).toString();
  if (value.s <= 0) return `${negative ? '-' : ''}${digits}${'0'.repeat(-value.s)}`;
  const padded = digits.padStart(value.s + 1, '0');
  const cut = padded.length - value.s;
  const text = `${padded.slice(0, cut)}.${padded.slice(cut)}`.replace(/0+$/, '').replace(/\.$/, '');
  return `${negative ? '-' : ''}${text}`;
}
const decimalsOf = (value: string): number => (value.includes('.') ? value.split('.')[1]!.length : 0);
const buttonOf = (button: number): DomButton | null => (button === 0 ? 'left' : button === 1 ? 'middle' : button === 2 ? 'right' : null);

/** What a press on a row drags: the person's limits on a side, or the position's take-profit or stop. */
type Dragged = Readonly<{ kind: 'order'; side: DomSide; fromPrice: number; oids: readonly number[] }> | Readonly<{ kind: 'exit'; exit: DomExit }>;
/** A press held on something of the person's: a drag once it moves, the press it was once it is let go where it began. */
type Drag = { what: Dragged | null; own: DomOwn; fromKey: number; x: number; y: number; moved: boolean; pointer: number };
type Flash = { side: DomSide; ms: number | null; mark: DomRowMark; until: number };
/** A press on its way: its row and side, what it is in the line's words, and its flight — the meter's time, its answer. */
type Flying = { key: string; row: number; side: DomSide; what: string; flight: DomFlight };

/**
 * The trading ladder of the Scalp desk (`RXN_DOM`): the book of one market at a price step the person picks among
 * Hyperliquid's, in rows that stand still under the pointer, forty and more on a 1080 screen — the trades at each price,
 * the tape's circles beside them, the person's resting orders with a cross to cancel each, the position's entry,
 * liquidation and exits, what closing at each row makes, the densities by two thresholds in dollars and how far the
 * row under the pointer is from the best price. The mouse trades as the person chose (`DomMouse`, `engine/dom.ts`):
 * - **button = side**: the left button buys, the right one sells — a limit on its side of the spread, at the market past
 *   it; the wheel cancels the row;
 * - **column = side**: a click in a column is a post-only limit, Shift and a click at the market, the right button cancels.
 * In both, V held makes a click a stop order, C held a take-profit or a stop-loss on the position, and the person's own
 * limit, take-profit and stop are dragged to move them — a press on them is never an order, and a drag ends on a row of
 * this ladder only. Every press is decided by the engine's rules: nothing opens or moves while the socket is down or the
 * best prices are older than a second (the head says their age, and the depth's apart), a limit that would take is refused, one gesture sends one
 * order, a click is never over its ceiling; a confirmation asks the book again (`domRecheck`). What it would cost and risk
 * is said under the rows before the click, as the ticket says it. The press is then the hand's (`dom-hand.ts`): the trading
 * code asks for a confirmation unless one-click is on, and sends it; Practice places it on paper.
 *
 * Its foot is the position: its size, its entry, what closing it now makes in dollars, percent and ticks, and Close,
 * Reverse, Cancel all and the Guard. The desk's keys read this book's age (`ageOut`) and reach it through `dom-bus.ts`.
 */
export function Dom({ coin, source, flow, ageOut = null, compact = false, quiet = false, shown = true, width = 0, className }: { coin: string; source: ChartSource; flow: TradeFlow; ageOut?: BookAge | null; compact?: boolean; quiet?: boolean; shown?: boolean; width?: number; className?: string }) {
  const t = useT('dom');
  const f = useFormat();
  const hand = useDomHand((st) => st.hand);
  const budget = useDomHand((st) => st.budget);
  // A ladder out on a page of its own (another monitor's browser window) has no hand: the desk's page holds it.
  const alone = useWindows((st) => st.alone);
  const bookOnly = alone ? t('windows.out') : t('readOnly');
  const holding = useHolding(coin);
  const szDecimals = useMarket((st) => st.known[coin]?.szDecimals ?? null);
  const mouse = useDomPrefs((st) => st.mouse) ?? DOM_MOUSE_DEFAULT;
  const clicks = useDomPrefs((st) => st.click);
  const cap = useDomPrefs((st) => st.cap);
  const tapeMin = useDomPrefs((st) => st.tapeMin);
  const keptDensity = useDomPrefs((st) => st.densities[coin] ?? null);
  const volumes = useDomVolumes();
  const held = useDomHeld((st) => st.held);
  useEffect(() => {
    useDomPrefs.getState().load();
    useDomVolumes.getState().load();
  }, []);
  const market = marketName(coin);
  const base = coin.includes(':') ? coin.split(':')[1]! : coin;

  // The market's instrument: its tick, the first step.
  const [instrument, setInstrument] = useState<Instrument | null>(null);
  useEffect(() => {
    let on = true;
    setInstrument(null);
    source
      .instrument(coin)
      .then((found) => on && setInstrument(found))
      .catch(() => on && setInstrument(null));
    return () => {
      on = false;
    };
  }, [source, coin]);
  const [asked, setAsked] = useState<string | null>(() => stepsKept.get(coin) ?? null);
  useEffect(() => setAsked(stepsKept.get(coin) ?? null), [coin]);
  const step = asked ?? instrument?.tick ?? null;

  // The book, kept outside React and drawn at most every DRAW_MS.
  const tap = useRef<{ book: SourceBook | null; at: number }>({ book: null, at: 0 });
  const [, setDrawn] = useState(0);
  useEffect(() => {
    tap.current = { book: null, at: 0 };
    setDrawn((n) => n + 1);
    if (!step || !instrument || !source.subscribeBook) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let last = 0;
    const every = quiet ? DRAW_QUIET_MS : DRAW_MS;
    const draw = () => {
      timer = null;
      last = performance.now();
      setDrawn((n) => n + 1);
    };
    const stop = source.subscribeBook(coin, step, (book) => {
      if (!newerBook(tap.current.book, book)) return;
      tap.current = { book, at: performance.now() };
      if (timer) return;
      const wait = every - (performance.now() - last);
      if (wait <= 0) draw();
      else timer = setTimeout(draw, wait);
    });
    return () => {
      stop();
      if (timer) clearTimeout(timer);
    };
  }, [source, coin, step, instrument, quiet]);
  // The book ages while nothing comes: its age is read again a few times a second.
  useEffect(() => {
    const timer = setInterval(() => setDrawn((n) => n + 1), 250);
    return () => clearInterval(timer);
  }, []);

  /**
   * How fresh the book is now: its best prices as of the venue's last word on them — a quiet top on a live socket is the
   * same prices, not old ones — its depth by the venue's own stamp (`domFreshness`). A source that does not say when its
   * parts came is read by its status, as before.
   */
  const freshNow = useCallback((): DomFreshness | null => {
    const times = freshTimesOf(tap.current.book as FreshBook | null);
    return times ? domFreshness(times, Date.now()) : null;
  }, []);
  /** The book as the engine's rules read it, now: orders go from the best prices' age. */
  const bookNow = useCallback((): DomBook | null => {
    const { book, at } = tap.current;
    if (!book) return null;
    const bid = book.bids[0] ? Number(book.bids[0][0]) : null;
    const ask = book.asks[0] ? Number(book.asks[0][0]) : null;
    const times = freshTimesOf(book as FreshBook);
    if (times) return { bid, ask, ageMs: domFreshness(times, Date.now()).topAgeMs, limitMs: DOM_LIMIT_MS, live: times.up };
    return { bid, ask, ageMs: book.status.age_ms + Math.max(0, performance.now() - at), limitMs: DOM_LIMIT_MS, live: book.status.state === 'live' };
  }, []);

  // The desk's keys read this book's age, as they read the scalper's book's; taken back when the ladder goes.
  useEffect(() => {
    if (!ageOut) return;
    const reading = { read: () => ({ age: bookNow()?.ageMs ?? null, limit: DOM_LIMIT_MS, live: bookNow()?.live === true }) };
    ageOut.current = reading;
    return () => {
      if (ageOut.current === reading) ageOut.current = null;
    };
  }, [ageOut, bookNow]);

  // As many rows as the height holds.
  const [fit, setFit] = useState(41);
  const observer = useRef<ResizeObserver | null>(null);
  const rowsBox = useCallback((el: HTMLDivElement | null) => {
    observer.current?.disconnect();
    observer.current = null;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const o = new ResizeObserver(() => {
      const n = Math.max(ROWS_MIN, Math.min(ROWS_MAX, Math.floor(el.clientHeight / ROW_PX)));
      setFit(n % 2 ? n : n - 1);
    });
    o.observe(el);
    observer.current = o;
  }, []);
  useEffect(() => () => observer.current?.disconnect(), []);

  // The rows stand still under the pointer, while a drag runs, and once scrolled; otherwise they follow the price.
  const [hovered, setHovered] = useState(false);
  const [manual, setManual] = useState(false);
  const anchor = useRef<number | null>(null);
  useEffect(() => {
    anchor.current = null;
    setManual(false);
  }, [coin, step]);
  const drag = useRef<Drag | null>(null);
  const [dropKey, setDropKey] = useState<number | null>(null);

  const book = tap.current.book;
  const stepped = useMemo(() => (book && instrument && step ? stepBook(instrument, book, step) : null), [book, instrument, step]);
  const rowStep = stepped ? decText(stepped.step) : step;
  /* The trades at each row are counted again only when a trade came: not at every book. */
  const flowVersion = flow.snapshot?.version ?? 0;
  const traded = useMemo(() => (rowStep && flow.byRow ? flow.byRow(rowStep) : null), [flow, rowStep, flowVersion]);
  let view: RowsView | null = null;
  let midKey: number | null = null;
  const stepNum = Number(rowStep ?? NaN);
  if (stepped && Number.isFinite(stepNum) && stepNum > 0) {
    const centred = bookRows({ book: stepped, count: fit, offset: 0, traded });
    const middle = centred.rows[Math.floor(centred.rows.length / 2)];
    midKey = middle ? rowKey(Number(middle.price), stepNum) : null;
    if (midKey !== null) {
      if (anchor.current === null) anchor.current = midKey;
      const still = hovered || manual || drag.current !== null;
      if (!still && Math.abs(midKey - anchor.current) > Math.floor(fit * FOLLOW_SHARE)) anchor.current = midKey;
      const offset = anchor.current - midKey;
      view = offset === 0 ? centred : bookRows({ book: stepped, count: fit, offset, traded });
    } else view = centred;
  }

  const mine = useMemo(() => (Number.isFinite(stepNum) && stepNum > 0 ? domMine(holding.orders, stepNum) : new Map<number, DomMine>()), [holding.orders, stepNum]);
  const marks = useMemo(() => (Number.isFinite(stepNum) && stepNum > 0 ? domMarks(holding.position, holding.exits, stepNum) : new Map<number, readonly DomMark[]>()), [holding.position, holding.exits, stepNum]);
  const pending = useMemo(() => new Set(holding.pending), [holding.pending]);
  const holds = holding.position !== null && holding.position.size !== 0;

  // The ladder's one line: the order under the pointer, or what a press did.
  const [said, setSaid] = useState<{ text: string; tone: 'bad' | 'good' | 'info'; at: number } | null>(null);
  const saidTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const say = useCallback((text: string, tone: 'bad' | 'good' | 'info' = 'bad') => {
    setSaid({ text, tone, at: Date.now() });
    if (saidTimer.current) clearTimeout(saidTimer.current);
    saidTimer.current = setTimeout(() => setSaid(null), SAID_MS);
  }, []);
  useEffect(() => () => void (saidTimer.current && clearTimeout(saidTimer.current)), []);
  const [hover, setHover] = useState<{ key: number; column: DomSide | null } | null>(null);
  const [shift, setShift] = useState(false);
  useEffect(() => {
    const keys = (event: globalThis.KeyboardEvent) => setShift(event.shiftKey);
    const off = () => setShift(false);
    window.addEventListener('keydown', keys);
    window.addEventListener('keyup', keys);
    window.addEventListener('blur', off);
    return () => {
      window.removeEventListener('keydown', keys);
      window.removeEventListener('keyup', keys);
      window.removeEventListener('blur', off);
    };
  }, []);

  // What each press did: its row says how long its order took; the head keeps the last one.
  const [flashes, setFlashes] = useState<ReadonlyMap<number, Flash>>(new Map());
  const [lastMs, setLastMs] = useState<number | null>(null);
  const flying = useRef(new Set<string>());
  const [going, setGoing] = useState<ReadonlySet<string>>(new Set());
  const lastPress = useRef<DomPress | null>(null);
  const waiting = useRef<Flying[]>([]);
  const landed = (press: Flying) => {
    flying.current.delete(press.key);
    waiting.current = waiting.current.filter((w) => w !== press);
    setGoing(new Set(flying.current));
  };
  /*
   * How long an order took, the way the desk's line «Click → Hyperliquid» measures it (`lib/speed/meter.ts`): from the
   * press to Hyperliquid's answer, taken where the order leaves — not when the page is done reading the account after it.
   * A new sample whose press is at or after a waiting press of this ladder is that press's: its row says the time, and the
   * head keeps it. The press is no longer on its way then, but it waits for the hand's answer — what its order became
   * (`dom-said.ts`): a part filled is said as a part whatever came first. Moves and cancels are not timed (the meter's
   * rule), nor Demo's paper orders.
   */
  const root = useRef<HTMLElement | null>(null);
  useEffect(() => startLatency(root.current?.ownerDocument.defaultView ?? null), []);
  useEffect(
    () =>
      useLatency.subscribe((now, before) => {
        /* The meter keeps the last twenty: a new sample is one the list before did not hold. */
        const fresh: readonly Sample[] = now.samples === before.samples ? [] : now.samples.filter((x) => !before.samples.includes(x));
        for (const sample of fresh) {
          const press = waiting.current.find((w) => domSampleFits(w.flight, sample.press));
          if (!press) continue;
          const ms = totalOf(sample);
          setLastMs(ms);
          const said = domSampled(press.flight, ms, press.what, saidWords());
          setFlashes((all) => new Map(all).set(press.row, { side: press.side, ms, mark: said.mark, until: Date.now() + ANSWER_MS }));
          say(said.text, said.tone);
          flying.current.delete(press.key);
          setGoing(new Set(flying.current));
        }
      }),
    // The ladder's words and figures are the newest through the closure of each render's subscription.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t, f, rowStep],
  );
  useEffect(() => {
    if (flashes.size === 0) return;
    const timer = setTimeout(() => setFlashes((all) => new Map([...all].filter(([, flash]) => flash.until > Date.now()))), ANSWER_MS);
    return () => clearTimeout(timer);
  }, [flashes]);

  /** A row's price from its key, exactly on the step: no float's tail («3843.0000000000005»). */
  const priceAt = (key: number): number => Number((key * stepNum).toFixed(rowStep ? decimalsOf(rowStep) : 8));
  const fmtPrice = (price: number) => f.number(price, { minimumFractionDigits: rowStep ? decimalsOf(rowStep) : 0, maximumFractionDigits: rowStep ? decimalsOf(rowStep) : 8 });
  const fmtSize = (size: number) => (size >= 10_000 ? f.compact(size) : f.number(size, { maximumSignificantDigits: 4 }));
  const fmtAge = (ms: number) => (ms < 1_000 ? t('ageMs', { ms: f.number(Math.round(ms)) }) : t('ageS', { s: f.number(ms / 1_000, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) }));
  const fmtUsd = (usd: number) => f.usd(usd, { maximumFractionDigits: Math.abs(usd) >= 100 ? 0 : 2 });
  const saidWords = (): DomSaidWords => ({ t: (key, values) => t(key as Parameters<typeof t>[0], values), number: (value) => f.number(value), size: fmtSize, coin: base });
  const signed = (text: string, value: number) => (value > 0 ? `+${text}` : text);

  const refusal = (reason: DomRefusal, side: DomSide, moving = false): string => {
    if (reason === 'STALE') return t('refused.STALE', { age: fmtAge(bookNow()?.ageMs ?? 0) });
    if (reason === 'CROSSES') return moving ? t('refused.CROSSES_MOVE') : mouse === 'column' ? t('refused.CROSSES', { side }) : t('refused.CROSSES_BUTTON');
    if (reason === 'STOP_SIDE') return t('refused.STOP_SIDE', { side });
    if (reason === 'CAP') return t('refused.CAP', { cap: f.usd(cap, { maximumFractionDigits: 0 }) });
    return t(`refused.${reason}`);
  };
  /**
   * What a press did, and — for an order that went to Hyperliquid — how long its answer took. Said as it is: a silence
   * is «may have gone» while the account is read, never «not sent»; a part filled is a part; a close or a reverse is done
   * only once the account read after it says so.
   */
  const answered = (answer: DomAnswer | null, done: string): void => {
    if (!answer) return;
    if (answer.ms !== null) setLastMs(answer.ms);
    const said = domSaid(answer, done, saidWords());
    say(said.text, said.tone);
  };
  const flashOf = (side: DomSide, answer: DomAnswer): Flash => ({ side, ms: answer.ms, mark: domSaid(answer, '', saidWords()).mark, until: Date.now() + ANSWER_MS });

  /** The order a plan is, in the line's words. */
  const planWords = (plan: DomPlace): string =>
    t(`preview.${plan.kind}`, { side: plan.side, size: plan.size, coin: base, price: fmtPrice(plan.price), usd: f.usd(Number(plan.size) * plan.price, { maximumFractionDigits: 0 }) });
  /** The mid of the book now, for a volume in coins and the position's foot. */
  const midNow = (): number | null => {
    const b = bookNow();
    return b && b.bid !== null && b.ask !== null ? (b.bid + b.ask) / 2 : (b?.bid ?? b?.ask ?? null);
  };
  const volumeNow = () => activeVolume(useDomVolumes.getState(), coin, midNow(), szDecimals) ?? { unit: 'usd' as const, amount: 0 };
  /** Whether the hand may trade a click now; else the line says why. */
  /* Trading not on in this browser: the desk's ticket turns it on — said as the desk says it, not as the chart does. */
  const blockedWords = (): string | null => (!hand ? null : hand.off ? t('turnOnFirst') : hand.blocked);
  const mayTrade = (): boolean => {
    const why = !hand ? bookOnly : blockedWords() ? blockedWords() : !useDomPrefs.getState().click ? t('clickOff') : null;
    if (why) say(why, 'info');
    return why === null;
  };

  /** A press asking for an order: the gesture first, then the hand, then the engine's verdict — and only then the hand's place. */
  const press = (side: DomSide, how: DomHow, price: number, stamp: number = performance.now()) => {
    const at = performance.now();
    const key = pressKey(side, price, how);
    if (isRepeat(lastPress.current, key, at, flying.current)) return say(refusal('REPEAT', side));
    lastPress.current = { key, at };
    if (!hand) return say(bookOnly, 'info');
    if (hand.blocked) return say(blockedWords() ?? hand.blocked, 'info');
    if (!useDomPrefs.getState().click) return say(t('clickOff'), 'info');
    const bookAt = bookNow();
    const plan = domOrder({ side, how, price, book: bookAt, volume: volumeNow(), szDecimals, capUsd: useDomPrefs.getState().cap, budget: useDomHand.getState().budget });
    if (plan.kind === 'refuse') return say(refusal(plan.reason, side));
    const row = rowKey(plan.kind === 'market' ? price : plan.price, stepNum);
    const what = planWords(plan);
    const flight: Flying = { key, row, side, what, flight: domFlight(stamp, hand.kind === 'live') };
    flying.current.add(key);
    waiting.current = [...waiting.current, flight];
    setGoing(new Set(flying.current));
    setTimeout(() => waiting.current.includes(flight) && landed(flight), FLYING_MS);
    /* A confirmation pressed later asks the book then, not the book of the click. */
    const recheck = () => {
      const reason = domRecheck(plan, bookNow());
      return reason ? refusal(reason, plan.side) : null;
    };
    /* Within the press: the trading code times the order from it. */
    void hand.place(coin, plan, bookAt as DomBook, recheck).then((answer) => {
      /* What the order became is said whatever came first — with the meter's time where it came before the answer. */
      landed(flight);
      const said = domAnswered(flight.flight, answer, what, saidWords());
      if (!said) return;
      if (said.ms !== null) setLastMs(said.ms);
      setFlashes((all) => new Map(all).set(row, { side, ms: said.ms, mark: said.mark, until: Date.now() + ANSWER_MS }));
      say(said.text, said.tone);
    });
  };

  /** C and a click: the position's take-profit or stop-loss at the row. */
  const exitAt = (price: number) => {
    if (!mayTrade() || !hand) return;
    if (!hand.exit) return say(bookOnly, 'info');
    const plan = domExit({ price, position: holding.position, book: bookNow() });
    if (plan.kind === 'refuse') return say(refusal(plan.reason, 'buy'));
    void hand.exit(coin, plan.exit, plan.price).then((answer) => answered(answer, t(`exitSet.${plan.exit}`, { price: fmtPrice(plan.price) })));
  };

  const cancelOids = (oids: readonly number[]) => {
    if (oids.length === 0) return say(refusal('NOTHING', 'buy'), 'info');
    if (!hand) return say(bookOnly, 'info');
    void hand.cancel(coin, oids).then((answer) => answered(answer, t('cancelled')));
  };
  const cancelAt = (key: number, side: DomSide | null) => cancelOids(domCancel(mine.get(key), side));

  const dropAt = (dragged: Dragged, toKey: number) => {
    const to = priceAt(toKey);
    if (!mayTrade() || !hand) return;
    if (dragged.kind === 'order') {
      const what = dragged;
      const plan = domDrop({ order: { oid: what.oids[0] ?? 0, side: what.side, price: what.fromPrice }, to, book: bookNow(), step: stepNum, budget: useDomHand.getState().budget });
      if (plan.kind === 'refuse') return plan.reason === 'SAME' ? undefined : say(refusal(plan.reason, what.side, true));
      void hand.move(coin, what.oids, plan.price).then((answer) => {
        if (answer) setFlashes((all) => new Map(all).set(toKey, flashOf(what.side, answer)));
        answered(answer, t('moved', { price: fmtPrice(plan.price) }));
      });
      return;
    }
    const exit = dragged.exit;
    const plan = domExitDrop({ exit, to, position: holding.position, book: bookNow(), step: stepNum });
    if (plan.kind === 'refuse') return plan.reason === 'SAME' ? undefined : say(refusal(plan.reason, 'buy', true));
    const done = t(`exitSet.${exit.kind}`, { price: fmtPrice(plan.price) });
    if (exit.oid !== undefined) void hand.move(coin, [exit.oid], plan.price).then((answer) => answered(answer, done));
    else if (hand.exit) void hand.exit(coin, exit.kind, plan.price).then((answer) => answered(answer, done));
  };

  /** What a press asks for, done: a cancel, an exit, an order — or the line says how the column school trades. */
  const run = (intent: DomIntent, key: number, stamp: number) => {
    if (intent.act === 'cancel') return cancelAt(key, intent.side);
    if (intent.act === 'exit') return exitAt(intent.price);
    if (intent.act === 'order') return press(intent.side, intent.how, intent.price, stamp);
    say(t('howColumn'), 'info');
  };
  /** A press on a row, read by the person's school of the mouse and the key held with it. */
  const gesture = (button: DomButton, column: DomSide | null, key: number, withShift: boolean, stamp: number) => {
    const b = bookNow();
    run(domIntent({ mouse, button, column, price: priceAt(key), shift: withShift, held: useDomHeld.getState().held }, { bid: b?.bid ?? null, ask: b?.ask ?? null }), key, stamp);
  };

  // The roving focus: one tab stop on the rows, ↑ ↓ between prices, ← → between the sides.
  const [focus, setFocus] = useState<{ key: number; side: DomSide } | null>(null);
  const cells = useRef(new Map<string, HTMLButtonElement>());
  /*
   * Where the focus on a cell came from: the ladder's arrows and Tab just pressed may press it with Enter; a focus given
   * back by a closed confirmation, the pointer's or the page's never does (`domFocusBy`).
   */
  const focusBy = useRef<'keys' | 'other'>('other');
  const pointerAt = useRef<number | null>(null);
  const tabAt = useRef<number | null>(null);
  const arrowTo = useRef<string | null>(null);
  useEffect(() => {
    const view = root.current?.ownerDocument.defaultView ?? window;
    const tab = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Tab') tabAt.current = performance.now();
    };
    view.addEventListener('keydown', tab, true);
    return () => view.removeEventListener('keydown', tab, true);
  }, []);
  const keyOn = (event: KeyboardEvent<HTMLButtonElement>, key: number, side: DomSide) => {
    const go = (next: { key: number; side: DomSide }) => {
      event.preventDefault();
      focusBy.current = 'keys';
      arrowTo.current = `${next.key}:${next.side}`;
      if (view && !view.rows.some((r) => rowKey(Number(r.price), stepNum) === next.key)) {
        setManual(true);
        anchor.current = (anchor.current ?? next.key) + (next.key > key ? 1 : -1);
      }
      setFocus(next);
      requestAnimationFrame(() => cells.current.get(`${next.key}:${next.side}`)?.focus());
    };
    if (event.key === 'ArrowUp') return go({ key: key + 1, side });
    if (event.key === 'ArrowDown') return go({ key: key - 1, side });
    if (event.key === 'ArrowLeft') return go({ key, side: 'buy' });
    if (event.key === 'ArrowRight') return go({ key, side: 'sell' });
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      return cancelAt(key, side);
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      /* A held key repeats: one press is one order. A focus that did not come by the keys — the pointer's, or given back
         by a confirmation just closed — places nothing on Enter. The column school places on the cell's own column. */
      if (event.repeat || focusBy.current !== 'keys') return;
      /* The mouse's rule for the key too: Enter on the person's own limit or stop is never an order (`domKeyAct`). */
      const b = bookNow();
      const act = domKeyAct({ mouse, side, price: priceAt(key), shift: event.shiftKey, held: useDomHeld.getState().held, own: ownAt(key, side).own, book: { bid: b?.bid ?? null, ask: b?.ask ?? null } });
      if (act.act === 'own') return say(t(act.own === 'stop' ? 'ownStop' : 'ownPress'), 'info');
      run(act, key, event.timeStamp);
    }
  };

  /*
   * A press on the person's own — their limit or stop on the cell's side, the position's take-profit or stop on the price
   * — is never an order: it waits to be dragged (`domPressAct`), and let go where it began it does nothing. A drag ends on
   * a row of this ladder only: let go over another market's ladder or off the rows, it is undone (`domRelease`).
   */
  const rowUnder = (x: number, y: number): { ownLadder: boolean; key: number | null } => {
    const hit = (root.current?.ownerDocument ?? document).elementFromPoint(x, y);
    const ownLadder = Boolean(hit && root.current?.contains(hit));
    const el = ownLadder ? (hit?.closest<HTMLElement>('[data-row]') ?? null) : null;
    const key = el ? Number(el.dataset.row) : NaN;
    return { ownLadder, key: Number.isFinite(key) ? key : null };
  };
  const ownAt = (key: number, column: DomSide | null): { own: DomOwn; what: Dragged | null } => {
    if (column) {
      const row = mine.get(key);
      const oids = column === 'buy' ? (row?.buyOids ?? []) : (row?.sellOids ?? []);
      if (oids.length > 0) {
        const order = holding.orders.find((o) => o.oid === oids[0]);
        return { own: 'limit', what: { kind: 'order', side: column, fromPrice: order?.price ?? priceAt(key), oids } };
      }
      const stops = column === 'buy' ? (row?.stops?.buyOids ?? []) : (row?.stops?.sellOids ?? []);
      return stops.length > 0 ? { own: 'stop', what: null } : { own: null, what: null };
    }
    const exit = holding.exits.find((x) => rowKey(x.price, stepNum) === key);
    return exit ? { own: 'exit', what: { kind: 'exit', exit } } : { own: null, what: null };
  };
  const onCellDown = (event: PointerEvent<HTMLElement>, key: number, column: DomSide | null) => {
    const button = buttonOf(event.button);
    if (!button) return;
    focusBy.current = 'other';
    pointerAt.current = performance.now();
    /* The wheel's press scrolls the page by itself: here it cancels. */
    if (button === 'middle') event.preventDefault();
    const b = bookNow();
    const intent = domIntent({ mouse, button, column, price: priceAt(key), shift: event.shiftKey, held: useDomHeld.getState().held }, { bid: b?.bid ?? null, ask: b?.ask ?? null });
    const { own, what } = ownAt(key, column);
    const act = domPressAct({ intent, own, button });
    if (act === 'hold') {
      drag.current = { what, own, fromKey: key, x: event.clientX, y: event.clientY, moved: false, pointer: event.pointerId };
      event.currentTarget.setPointerCapture?.(event.pointerId);
      return;
    }
    if (act === 'none') return say(t(own === 'stop' ? 'ownStop' : 'ownPress'), 'info');
    /* Anything else acts on the press itself, as a scalper's ladder does: the time of its order starts here. */
    gesture(button, column, key, event.shiftKey, event.timeStamp);
  };
  const onCellMove = (event: PointerEvent<HTMLElement>) => {
    const now = drag.current;
    if (!now || event.pointerId !== now.pointer) return;
    if (!now.moved && Math.hypot(event.clientX - now.x, event.clientY - now.y) < DRAG_PX) return;
    now.moved = true;
    setDropKey(now.what ? rowUnder(event.clientX, event.clientY).key : null);
  };
  const onCellUp = (event: PointerEvent<HTMLElement>) => {
    const now = drag.current;
    if (!now || event.pointerId !== now.pointer) return;
    drag.current = null;
    setDropKey(null);
    event.currentTarget.releasePointerCapture?.(event.pointerId);
    const end = domRelease({ own: now.own, moved: now.moved, over: rowUnder(event.clientX, event.clientY), from: now.fromKey });
    if (end.act === 'drop') return now.what ? dropAt(now.what, end.key) : undefined;
    if (end.why === 'PRESS') return say(t(now.own === 'stop' ? 'ownStop' : 'ownPress'), 'info');
    if (end.why === 'STOP_FIXED') return say(t('ownStop'), 'info');
    if (end.why === 'OUTSIDE') return say(t('dropOutside'), 'info');
  };
  const onCellCancel = () => {
    drag.current = null;
    setDropKey(null);
  };
  useEffect(() => {
    const esc = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape' && drag.current) {
        drag.current = null;
        setDropKey(null);
      }
    };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, []);
  /* The right button trades or cancels here: the browser's menu never opens on the rows. */
  const noMenu = (event: MouseEvent<HTMLElement>) => event.preventDefault();
  const onWheel = (event: WheelEvent<HTMLDivElement>) => {
    if (event.deltaY === 0 || anchor.current === null) return;
    setManual(true);
    anchor.current += event.deltaY < 0 ? 2 : -2;
    setDrawn((n) => n + 1);
  };
  const centre = () => {
    anchor.current = null;
    setManual(false);
  };

  if (book?.steps?.length) stepsSeen.set(coin, book.steps.slice(0, 6));
  const steps = stepsSeen.get(coin) ?? (step ? [step] : []);
  const stepBy = (by: 1 | -1) => {
    const at = steps.indexOf(step ?? '');
    const next = steps[Math.max(0, Math.min(steps.length - 1, (at < 0 ? 0 : at) + by))];
    if (!next || next === step) return;
    stepsKept.set(coin, next);
    setAsked(next);
  };

  // The position's own ways: close, turn round, cancel the market's orders — and the Guard.
  const closeAll = () => {
    if (!hand?.close) return say(bookOnly, 'info');
    void hand.close(coin).then((answer) => answered(answer, t('closed')));
  };
  /* Turned round inside the ceiling of a click and the address's requests (`domReverse`); its numbers in the confirmation. */
  const flipAll = () => {
    if (!mayTrade() || !hand?.flip) return;
    const plan = domReverse({ position: holding.position, book: bookNow(), szDecimals, capUsd: useDomPrefs.getState().cap, budget: useDomHand.getState().budget });
    const why = (reason: DomRefusal) => (reason === 'CAP' ? t('refused.CAP_REVERSE', { cap: f.usd(useDomPrefs.getState().cap, { maximumFractionDigits: 0 }) }) : refusal(reason, 'buy'));
    if (plan.kind === 'refuse') return say(why(plan.reason));
    /* A confirmation pressed later asks again: the book then, the position then — an old book turns nothing round. */
    const recheck = () => {
      const again = domReverse({ position: useDomHand.getState().holdings[coin]?.position ?? null, book: bookNow(), szDecimals, capUsd: useDomPrefs.getState().cap, budget: useDomHand.getState().budget });
      return again.kind === 'refuse' ? why(again.reason) : null;
    };
    void hand.flip(coin, plan, recheck).then((answer) => answered(answer, t('reversed')));
  };
  const cancelEvery = () => {
    if (!hand?.cancelAll) return say(bookOnly, 'info');
    void hand.cancelAll(coin).then((answer) => answered(answer, t('cancelledAll')));
  };

  // The desk's keys reach this ladder by its market, with the newest of what it holds.
  const live = useRef({ press, closeAll, flipAll, cancelEvery, centre, stepBy, bookNow, mayTrade });
  live.current = { press, closeAll, flipAll, cancelEvery, centre, stepBy, bookNow, mayTrade };
  useEffect(
    () =>
      registerLadder(coin, {
        order: (side, how, stamp) => {
          const now = live.current;
          if (how === 'market') {
            const b = now.bookNow();
            return now.press(side, 'market', (side === 'buy' ? b?.ask : b?.bid) ?? 0, stamp);
          }
          const price = domBestPrice(side, now.bookNow());
          if (price === null) return say(t('refused.NO_PRICE'));
          now.press(side, 'limit', price, stamp);
        },
        close: () => live.current.closeAll(),
        flip: () => live.current.flipAll(),
        cancelAll: () => live.current.cancelEvery(),
        centre: () => live.current.centre(),
        step: (by) => live.current.stepBy(by),
      }),
    // The words come through each render's ladder: the registration is the market's.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [coin],
  );

  // What the press under the pointer would do, and the ticket's line on it.
  const bookAt = bookNow();
  const best = { bid: bookAt?.bid ?? null, ask: bookAt?.ask ?? null };
  const hoverPrice = hover ? priceAt(hover.key) : null;
  const planFor = (button: DomButton): DomPlace | DomRefusal | null => {
    if (!hover || hoverPrice === null) return null;
    const intent = domIntent({ mouse, button, column: hover.column, price: hoverPrice, shift, held }, best);
    if (intent.act !== 'order') return null;
    const plan = domOrder({ side: intent.side, how: intent.how, price: intent.price, book: bookAt, volume: volumeNow(), szDecimals, capUsd: cap, budget });
    return plan.kind === 'refuse' ? plan.reason : plan;
  };
  const hoverKey = hover ? `${hover.key}:${hover.column}:${shift}:${held}:${volumes.active}:${volumes.unit}:${volumes.usd[volumes.active]}:${volumes.coins[coin]?.[volumes.active]}:${best.bid}:${best.ask}:${bookAt?.live}:${(bookAt?.ageMs ?? 0) > DOM_LIMIT_MS}` : '';
  const plans = useMemo(
    () => (hover ? { left: planFor('left'), right: mouse === 'button' ? planFor('right') : null } : null),
    // The book's age changes every draw; the plans only with the press's inputs and the best prices.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [hoverKey, mouse, cap, szDecimals, budget?.tone],
  );
  const primary = plans ? (mouse === 'button' && hoverPrice !== null && best.ask !== null && hoverPrice >= best.ask ? plans.right : plans.left) : null;
  const primaryPlan = primary && typeof primary === 'object' ? primary : null;
  const previewLine = useMemo(() => (primaryPlan && hand ? hand.preview(coin, primaryPlan) : null), [primaryPlan, hand, coin]);
  const ruler = hoverPrice !== null ? domRuler(hoverPrice, best) : null;
  const rulerText = ruler ? `${signed(f.number(ruler.pct, { maximumFractionDigits: 2, minimumFractionDigits: 2 }), ruler.pct)}% · ${signed(fmtPrice(ruler.delta), ruler.delta)}` : null;
  const short = (plan: DomPlace | DomRefusal | null): string | null => (plan === null ? null : typeof plan === 'object' ? t(`act.${plan.kind}`, { side: plan.side }) : '—');
  const hoverLine = (() => {
    if (!hover || hoverPrice === null) return null;
    if (held === 'exit') {
      const plan = domExit({ price: hoverPrice, position: holding.position, book: bookAt });
      return plan.kind === 'refuse' ? refusal(plan.reason, 'buy') : t(`preview.${plan.exit}`, { price: fmtPrice(plan.price) });
    }
    if (mouse === 'button') {
      const sizeOf = primaryPlan ?? (plans?.left && typeof plans.left === 'object' ? plans.left : plans?.right && typeof plans.right === 'object' ? plans.right : null);
      const sizeText = sizeOf ? t('sizeLine', { size: sizeOf.size, coin: base, usd: f.usd(Number(sizeOf.size) * sizeOf.price, { maximumFractionDigits: 0 }) }) : null;
      const both = t('buttons', { left: short(plans?.left ?? null) ?? '—', right: short(plans?.right ?? null) ?? '—' });
      const why = primary && typeof primary !== 'object' ? refusal(primary, 'buy') : null;
      return [both, sizeText, why ?? previewLine].filter(Boolean).join(' · ');
    }
    if (!hover.column) return t('howColumn');
    if (primary && typeof primary !== 'object') return refusal(primary, hover.column);
    return primaryPlan ? [planWords(primaryPlan), previewLine].filter(Boolean).join(' · ') : null;
  })();
  const dragTo = dropKey !== null && drag.current?.moved ? t('preview.move', { price: fmtPrice(priceAt(dropKey)) }) : null;
  const line = dragTo ?? hoverLine;

  const age = bookAt?.ageMs ?? null;
  const fresh = bookAt !== null && bookAt.live && age !== null && age <= DOM_LIMIT_MS;
  /* The depth's own age, said beside the best prices': the levels past the best may be older than the prices. */
  const freshness = freshNow();
  const depthAge = freshness?.depthAgeMs ?? null;
  const depthOld = freshness?.depthOld === true;
  const shownKeys = view ? view.rows.map((r) => rowKey(Number(r.price), stepNum)) : [];
  const priceAway = midKey !== null && shownKeys.length > 0 ? (midKey > shownKeys[0]! ? 'above' : midKey < shownKeys[shownKeys.length - 1]! ? 'below' : null) : null;
  const tradedMax = view ? numberOf(view.tradedMax) : 0;
  const pnlRate = holding.exitRate;
  const focusKey = focus && shownKeys.includes(focus.key) ? focus.key : midKey !== null && shownKeys.includes(midKey) ? midKey : (shownKeys[Math.floor(shownKeys.length / 2)] ?? null);
  const focusSide = focus?.side ?? 'buy';
  /* The densities: the market's own thresholds, or the ones its book gives now. */
  const density = keptDensity ?? (view ? domDensityAuto(view.rows.map((r) => numberOf(r.worth))) : null);
  const tapeW = compact ? TAPE_COMPACT_PX : Math.max(TAPE_PX, Math.min(TAPE_MOST_PX, Math.round(width * 0.16)));
  const mid = bookAt && bookAt.bid !== null && bookAt.ask !== null ? (bookAt.bid + bookAt.ask) / 2 : null;
  const figures = holds && mid !== null ? domFigures(holding.position, mid, pnlRate, Number(instrument?.tick ?? NaN)) : null;
  const ordersHere = holding.orders.length > 0;
  const nextTape = DOM_TAPE_FILTERS[(DOM_TAPE_FILTERS.indexOf(tapeMin) + 1) % DOM_TAPE_FILTERS.length] ?? 0;

  return (
    <section
      ref={root}
      className={`${d.dom}${className ? ` ${className}` : ''}`}
      aria-label={t('label', { market })}
      data-compact={compact || undefined}
      data-testid="dom"
      data-coin={coin}
      data-mouse={mouse}
      data-held={held ?? undefined}
      data-fresh={fresh || undefined}
      data-depth-old={(book && depthOld) || undefined}
      data-mid={midKey ?? undefined}
      data-anchor={anchor.current ?? undefined}
      data-rows={view?.rows.length ?? 0}
    >
      <header className={d.head}>
        <span className={d.state} data-tone={!book ? undefined : fresh ? 'live' : 'off'} title={t('ageAbout')} data-testid="dom-state">
          <span className={d.dot} aria-hidden="true" />
          {!book ? t('waiting') : fresh ? t('liveAge', { age: fmtAge(age ?? 0) }) : age === null ? t('noTop') : t('old', { age: fmtAge(age) })}
          {book && depthAge !== null ? (
            <span className={d.depthAge} data-old={depthOld || undefined} data-testid="dom-depth" title={t('depthAbout')}>
              {t('depthAge', { age: fmtAge(depthAge) })}
            </span>
          ) : null}
        </span>
        <span className={d.speed} title={hand?.kind === 'paper' ? t('speedPaper') : t('speedAbout')} data-testid="dom-speed">
          {going.size > 0 ? t('going') : lastMs !== null ? `⚡ ${t('speed', { ms: f.number(Math.round(lastMs)) })}` : '⚡ —'}
        </span>
        {steps.length > 1 ? (
          <span className={d.step} role="group" aria-label={t('stepLabel')}>
            <button type="button" className={d.stepBtn} onClick={() => stepBy(-1)} disabled={steps.indexOf(step ?? '') <= 0} aria-label={t('finer')} title={t('finer')}>
              −
            </button>
            <select
              aria-label={t('stepLabel')}
              value={step ?? ''}
              onChange={(event) => {
                stepsKept.set(coin, event.target.value);
                setAsked(event.target.value);
              }}
            >
              {steps.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
            <button type="button" className={d.stepBtn} onClick={() => stepBy(1)} disabled={steps.indexOf(step ?? '') >= steps.length - 1} aria-label={t('coarser')} title={t('coarser')}>
              +
            </button>
          </span>
        ) : null}
        <button type="button" className={d.centre} onClick={centre} data-away={priceAway ?? undefined} aria-label={t('centre')} title={priceAway === 'above' ? t('priceAbove') : priceAway === 'below' ? t('priceBelow') : t('centre')} data-testid="dom-away">
          {priceAway === 'above' ? '↑' : priceAway === 'below' ? '↓' : '⌖'}
        </button>
      </header>
      <div className={d.cols} aria-hidden="true" data-pnl={holds || undefined} style={{ ['--tape-w' as string]: `${tapeW}px` }}>
        <button type="button" className={d.tapeFilter} tabIndex={-1} onClick={() => useDomPrefs.getState().set({ tapeMin: nextTape })} title={t('tapeAbout')}>
          {tapeMin > 0 ? `≥${f.compact(tapeMin)}` : t('cols.tape')}
        </button>
        {compact ? null : <span>{t('cols.traded')}</span>}
        <span>{t('cols.buy')}</span>
        <span>{t('cols.price')}</span>
        <span>{t('cols.sell')}</span>
        {holds ? <span title={t('pnlAbout')}>{t('cols.pnl')}</span> : null}
      </div>
      <div
        ref={rowsBox}
        className={d.rows}
        role="group"
        aria-label={mouse === 'button' ? t('howButton') : t('how')}
        data-pnl={holds || undefined}
        data-dragging={dropKey !== null || undefined}
        data-depth-old={(book && depthOld) || undefined}
        style={{ ['--tape-w' as string]: `${tapeW}px` }}
        onWheel={onWheel}
        onContextMenu={noMenu}
        onPointerEnter={() => setHovered(true)}
        onPointerLeave={() => {
          setHovered(false);
          setHover(null);
        }}
      >
        <DomTape coin={coin} keys={shownKeys} step={stepNum} rowPx={ROW_PX} width={tapeW} minUsd={tapeMin} on={shown} />
        {view
          ? view.rows.map((row) => {
              const price = Number(row.price);
              const key = rowKey(price, stepNum);
              const own = mine.get(key);
              const rowMarks = marks.get(key) ?? [];
              const pnl = holds ? domPnl(holding.position, price, pnlRate) : null;
              const flash = flashes.get(key);
              const tradedSum = row.traded ? numberOf(row.traded.buy) + numberOf(row.traded.sell) + numberOf(row.traded.none) : 0;
              const tradedBuy = row.traded ? numberOf(row.traded.buy) : 0;
              const size = row.size ? numberOf(row.size) : null;
              const dense = domDensity(row.worth ? numberOf(row.worth) : null, density);
              const exitsHere = holding.exits.filter((x) => rowKey(x.price, stepNum) === key);
              const cell = (side: DomSide) => {
                const resting = (side === 'buy' && row.side === 'bid') || (side === 'sell' && row.side === 'ask') ? size : null;
                const ownSize = own ? (side === 'buy' ? own.buy : own.sell) : 0;
                const ownOids = own ? (side === 'buy' ? own.buyOids : own.sellOids) : [];
                const stopSize = own?.stops ? (side === 'buy' ? own.stops.buy : own.stops.sell) : 0;
                const stopOids = own?.stops ? (side === 'buy' ? own.stops.buyOids : own.stops.sellOids) : [];
                const busy = [...ownOids, ...stopOids].some((oid) => pending.has(oid)) || (['limit', 'market', 'stop'] as const).some((how) => going.has(pressKey(side, price, how)));
                const label = [t('cell', { side, price: fmtPrice(price) }), resting ? t('cellBook', { size: fmtSize(resting) }) : null, ownSize > 0 ? t('cellMine', { size: fmtSize(ownSize) }) : null, stopSize > 0 ? t('cellStop', { size: fmtSize(stopSize) }) : null].filter(Boolean).join('; ');
                const focused = focusKey === key && focusSide === side;
                const flashed = flash && flash.side === side ? flash : null;
                return (
                  <button
                    ref={(el) => {
                      if (el) cells.current.set(`${key}:${side}`, el);
                      else cells.current.delete(`${key}:${side}`);
                    }}
                    type="button"
                    className={`${d.cell} ${side === 'buy' ? d.buy : d.sell}`}
                    style={{ ['--share' as string]: resting ? row.share : 0 }}
                    tabIndex={focused ? 0 : -1}
                    aria-label={label}
                    data-side={side}
                    data-mine={ownSize > 0 || undefined}
                    data-stop={stopSize > 0 || undefined}
                    data-best={(row.best && resting !== null) || undefined}
                    data-density={resting !== null && dense > 0 ? dense : undefined}
                    data-busy={busy || undefined}
                    data-testid={`dom-${side}`}
                    onFocus={() => {
                      const id = `${key}:${side}`;
                      focusBy.current = arrowTo.current === id ? 'keys' : domFocusBy({ focusAt: performance.now(), tabAt: tabAt.current, pointerAt: pointerAt.current });
                      arrowTo.current = null;
                      setFocus({ key, side });
                      setHover({ key, column: side });
                    }}
                    onPointerEnter={() => {
                      /* What the last press did stays until the pointer goes on to another cell — not the cell a drop
                         or a click just left it on. */
                      if (hover && (hover.key !== key || hover.column !== side) && said && Date.now() - said.at > SAID_KEEP_MS) setSaid(null);
                      setHover({ key, column: side });
                    }}
                    onPointerDown={(e) => onCellDown(e, key, side)}
                    onPointerMove={onCellMove}
                    onPointerUp={onCellUp}
                    onPointerCancel={onCellCancel}
                    onKeyDown={(e) => keyOn(e, key, side)}
                  >
                    {ownSize > 0 ? (
                      <span className={d.own} data-testid={`dom-own-${side}`} translate="no">
                        {fmtSize(ownSize)}
                      </span>
                    ) : null}
                    {stopSize > 0 ? (
                      <span className={d.ownStop} data-testid={`dom-stop-${side}`} translate="no">
                        {t('stopTag')} {fmtSize(stopSize)}
                      </span>
                    ) : null}
                    {flashed ? (
                      <span className={d.flash} data-ok={flashed.mark === 'ok' || undefined} data-mark={flashed.mark} data-testid="dom-flash" translate="no">
                        {flashed.ms !== null && (flashed.mark === 'ok' || flashed.mark === 'part') ? t('speed', { ms: f.number(Math.round(flashed.ms)) }) : flashed.mark === 'ok' ? '✓' : flashed.mark === 'part' ? '◐' : flashed.mark === 'maybe' ? '?' : '×'}
                      </span>
                    ) : null}
                    <span className={d.size} translate="no">
                      {resting !== null ? fmtSize(resting) : ''}
                    </span>
                  </button>
                );
              };
              /* The cross beside the person's own on a side: a sibling over the cell, so a press on it is never the cell's. */
              const cross = (side: DomSide) => {
                const oids = domCancel(own, side);
                if (oids.length === 0) return null;
                return (
                  <button type="button" className={`${d.x} ${side === 'buy' ? d.xBuy : d.xSell}`} tabIndex={-1} aria-label={t('cancelHere', { side, price: fmtPrice(price) })} title={t('cancelHere', { side, price: fmtPrice(price) })} onClick={() => cancelOids(oids)} data-testid={`dom-x-${side}`}>
                    ×
                  </button>
                );
              };
              return (
                <div
                  key={row.price}
                  className={d.row}
                  data-row={key}
                  data-side={row.side ?? undefined}
                  data-best={row.best || undefined}
                  data-beyond={row.beyond || undefined}
                  data-drop={dropKey === key || undefined}
                  data-hover={hover?.key === key || undefined}
                  data-marks={rowMarks.join(' ') || undefined}
                >
                  {compact ? null : (
                    <span className={d.traded} style={{ ['--traded' as string]: tradedMax > 0 ? tradedSum / tradedMax : 0, ['--bought' as string]: tradedSum > 0 ? tradedBuy / tradedSum : 0 }} translate="no">
                      {tradedSum > 0 ? fmtSize(tradedSum) : ''}
                    </span>
                  )}
                  {cell('buy')}
                  {cross('buy')}
                  <span
                    className={d.price}
                    translate="no"
                    title={rowMarks.map((m) => t(`marks.${m}`)).join(' · ') || undefined}
                    data-exit={exitsHere.length > 0 || undefined}
                    onPointerEnter={() => setHover({ key, column: null })}
                    onPointerDown={(e) => onCellDown(e, key, null)}
                    onPointerMove={onCellMove}
                    onPointerUp={onCellUp}
                    onPointerCancel={onCellCancel}
                  >
                    {rowMarks.length ? (
                      <span className={d.marks} aria-hidden="true">
                        {rowMarks.map((m) => (
                          <span key={m} className={d.mark} data-mark={m}>
                            {t(`markTag.${m}`)}
                          </span>
                        ))}
                      </span>
                    ) : null}
                    {fmtPrice(price)}
                  </span>
                  {cell('sell')}
                  {cross('sell')}
                  {holds ? (
                    <span className={d.pnl} data-dir={pnl !== null && pnl < 0 ? 'down' : 'up'} translate="no">
                      {pnl !== null ? fmtUsd(pnl) : ''}
                    </span>
                  ) : null}
                </div>
              );
            })
          : null}
      </div>
      <footer className={d.foot}>
        <p className={d.line} role="status" aria-live="polite" data-tone={dragTo ? 'info' : said ? said.tone : line ? 'info' : undefined} data-testid="dom-line">
          {rulerText && !said && !dragTo ? (
            <span className={d.ruler} translate="no" data-testid="dom-ruler">
              {rulerText}
            </span>
          ) : null}
          {dragTo ?? said?.text ?? line ?? (hand?.kind === 'paper' ? t('paper') : hand ? (mouse === 'button' ? t('howButton') : t('how')) : bookOnly)}
        </p>
        {view?.spread ? <span className={d.spread}>{t('spread', { spread: view.spread })}</span> : null}
      </footer>
      <div className={d.position} data-testid="dom-position" data-side={figures ? (holding.position!.size > 0 ? 'long' : 'short') : undefined}>
        {holds && holding.position ? (
          <span className={d.posFigures} translate="no">
            <span className={d.posSide} data-side={holding.position.size > 0 ? 'long' : 'short'}>
              {t('posSize', { side: holding.position.size > 0 ? 'long' : 'short', size: fmtSize(Math.abs(holding.position.size)) })}
            </span>
            {holding.position.entry !== null ? <span className={d.posEntry}>@ {fmtPrice(holding.position.entry)}</span> : null}
            {figures ? (
              <>
                <span className={d.posPnl} data-dir={figures.pnl < 0 ? 'down' : 'up'} title={t('pnlAbout')} data-testid="dom-pnl">
                  {signed(fmtUsd(figures.pnl), figures.pnl)} {signed(f.number(figures.pct, { minimumFractionDigits: 2, maximumFractionDigits: 2 }), figures.pct)}%
                  <span className={d.posNet}>{t('afterFees')}</span>
                </span>
                {figures.points !== null ? <span className={d.posMore} title={t('pointsAbout')}>{t('pointsFrom', { n: signed(f.number(figures.points), figures.points) })}</span> : null}
              </>
            ) : null}
          </span>
        ) : (
          <span className={d.posNone}>{t('noPosition')}</span>
        )}
        <span className={d.posActs}>
          <button type="button" className={d.act} onClick={closeAll} disabled={!holds || !hand?.close} data-testid="dom-close">
            {t('close')}
          </button>
          <button type="button" className={d.act} onClick={flipAll} disabled={!holds || !hand?.flip} data-testid="dom-reverse">
            {t('reverse')}
          </button>
          <button type="button" className={d.act} onClick={cancelEvery} disabled={!ordersHere || !hand?.cancelAll} data-testid="dom-cancel-all">
            {t('cancelAll')}
          </button>
          {holding.guard !== undefined && holding.guard !== null && hand?.setGuard ? (
            <button type="button" className={d.guard} role="switch" aria-checked={holding.guard} onClick={() => hand.setGuard?.(coin, !holding.guard)} title={t('guardAbout')} data-testid="dom-guard">
              {t('guard')}
            </button>
          ) : null}
        </span>
      </div>
    </section>
  );
}
