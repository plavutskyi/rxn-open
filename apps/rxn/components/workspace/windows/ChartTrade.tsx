'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import type { ChartPriceClick } from '@ryntra/core/chart';
import { isRepeat, pressKey, type DomPress } from '@/engine/dom';
import { asksNow, firstSeen, markFirstSeen } from '@/lib/prodom/first';
import type { DeskRiskWhy } from '@/engine/desk-risk';
import { bookRefusal, clickPlan, closePlan, reversePlan, sizeAt, tickAt, type ProBook, type ProPlan, type ProRefusal } from '@/engine/prodom';
import { useFormat, useT } from '@/i18n/client';
import type { ChartLevel, Instrument as ChartInstrument } from '@/lib/chart/contract';
import { decimal } from '@/lib/chart/perps-layers';
import { keptOn, yesStandsOn } from '@/lib/prodom/confirm';
import { proFeeds } from '@/lib/prodom/feed';
import { useProDomGlobal } from '@/lib/prodom/global';
import { hasPosition, targetKey, useProHand, useProHolding, type ProAnswer, type ProTarget } from '@/lib/prodom/hand';
import { useProMarket } from '@/lib/prodom/market';
import { bookKeys, pressable, typing } from '@/lib/prodom/keys';
import { CHART_OPENS, modeAcross, onCandles, type ChartTradeMode } from '@/lib/prodom/chart';
import { noteExit, riskWhy, riskWords, useDeskRisk } from '@/lib/prodom/risk';
import { effectiveSettings } from '@/lib/prodom/settings';
import { usePractice } from '@/lib/practice/store';
import type { WindowProps } from '@/lib/workspace/contract';
import { usePaperHand } from '../../prodom/hands';
import s from './windows.module.css';

/**
 * Trading from a desk chart: two modes of a click on the candles, the switch always in the chart's bar — «Click =
 * limit» (under the price a buy, over it a sale, a post-only limit at that price; Shift for the market) and «Click =
 * market» (the same sides, at the market at once) — and «View», where a click only looks. A chart opens in «View» every
 * time, after a reload too, and goes back to it when Demo turns to Live: the mode is never kept with the window. Close
 * and Reverse stand at its foot with the quick size; a right click by the person's own order cancels it; their orders
 * stand on the candles as levels. A click trades on the candles alone: a click on the price scale (to reset its zoom)
 * never does.
 *
 * The question before an order is of its mode and its market: a switch between Demo and Live, or the window's colour
 * moving it to another market, drops it, and a yes that still comes sends nothing. Its keys — Enter places, Esc takes it
 * back — are the chart's only while the pointer is over it, or, with the pointer over no book or chart, while the focus
 * is in it (`lib/prodom/keys.ts`); a key typed into a field is never the chart's.
 *
 * Every order goes the way the desk's order books send theirs: the same rules (`engine/prodom.ts` — one click, one
 * order; nothing from a book that is not fresh; never a limit that would take), the same risk limits
 * (`lib/prodom/risk.ts`), the same question before it goes while the books ask first, and the same hand — Demo's paper
 * accounts or the live trading code, with the builder's code on every live order. The book's freshness is the desk's own
 * feed of the market, held only while the chart trades.
 *
 * The core chart says the price under a right click (`onPriceClick`); a left click that did not move is handed to it the
 * same way, so the chart's own price scale says where the click was — never a guess from the page's pixels.
 */

export type { ChartTradeMode } from '@/lib/prodom/chart';
const MODES: readonly ChartTradeMode[] = ['off', 'limit', 'market'];

/** A pointer that moved this far between its press and its release dragged the chart, px. */
const CLICK_PX = 4;
/** A press held longer than this is no click, ms. */
const CLICK_MS = 600;
/** How long the foot's line keeps a message, ms. */
const SAID_MS = 3_000;
/** A press not answered this long stops counting as on its way. */
const FLYING_MS = 15_000;

type Said = Readonly<{ text: string; tone: 'good' | 'bad' | 'info'; at: number }>;
type Plan = Exclude<ProPlan, { kind: 'refuse' }>;
type Pending = Readonly<{ act: 'place' | 'close' | 'reverse'; plan: Plan; text: string; demo: boolean; target: string; pressed: string }>;

/**
 * The candles' pane of the core chart a press landed in, in the page's pixels: the chart's first pane holds the candles
 * beside their price scale, the widest of its two parts; null before the chart is laid out. The core says a price under
 * the scale as well (its right click cancels there); a left click there must not trade.
 */
function candlesRect(target: HTMLElement): DOMRect | null {
  const pane = target.closest?.('.ryntra-chart__canvas')?.firstElementChild?.firstElementChild;
  if (!pane) return null;
  let widest: DOMRect | null = null;
  for (const part of pane.children) {
    const rect = part.getBoundingClientRect();
    if (!widest || rect.width > widest.width) widest = rect;
  }
  return widest;
}

export type ChartTrade = Readonly<{
  mode: ChartTradeMode;
  /** The chart's right click, and the left click handed to it; none while the chart only shows. */
  onPriceClick: ((click: ChartPriceClick) => void) | undefined;
  /**
   * The chart frame's pointer: a left click that did not move becomes a price click; coming onto the frame and leaving it
   * say whose the question's keys are. `ref` — the frame, for whether the focus is in it.
   */
  capture: Readonly<{
    ref: (el: HTMLElement | null) => void;
    onPointerDownCapture: (event: ReactPointerEvent<HTMLElement>) => void;
    onPointerUpCapture: (event: ReactPointerEvent<HTMLElement>) => void;
    onPointerEnter: () => void;
    onPointerMove: () => void;
    onPointerLeave: () => void;
  }>;
  /** The switch, for the chart's own bar. */
  switcher: ReactNode;
  /** The foot over the candles: the size, Close, Reverse, the line, the question. */
  foot: ReactNode;
  /** The person's resting orders and stops on this market, as the chart's levels. */
  levels: readonly ChartLevel[];
}>;

export function useChartTrade({ instrument, settings, onSettings, basis }: Pick<WindowProps, 'instrument' | 'settings' | 'onSettings'> & { basis: ChartInstrument['trading_basis'] | null }): ChartTrade {
  const t = useT('prodom');
  const w = useT('workspace');
  const f = useFormat();
  const { market } = useProMarket(instrument);
  const demo = usePractice((st) => st.on);
  /* The mode is this visit's alone: «View» as the chart opens — whatever a window kept before — and again on the way to Live. */
  const [mode, setModeNow] = useState<ChartTradeMode>(CHART_OPENS);
  const wasDemo = useRef(demo);
  useEffect(() => {
    /* The mode it was in, read now: the updater runs later, when the ref already says the new mode. */
    const was = wasDemo.current;
    wasDemo.current = demo;
    setModeNow((now) => modeAcross(now, was, demo));
  }, [demo]);
  /** The market a question is asked on: the window's colour may move the chart to another while it waits. */
  const marketKey = market ? targetKey(market.kind, market.coin) : '';
  usePaperHand(demo && mode !== 'off');
  const hands = useProHand();
  const hand = demo ? hands.paper : hands.live;
  const holding = useProHolding(demo ? 'paper' : 'live', marketKey);
  const holdingRef = useRef(holding);
  holdingRef.current = holding;
  const global = useProDomGlobal((st) => st.raw);
  useEffect(() => useProDomGlobal.getState().load(), []);
  useEffect(() => useDeskRisk.getState().load(), []);
  /* The books' quick sizes and their question before each order: the desk's global settings, the same for every book. */
  const books = useMemo(() => effectiveSettings(global, {}), [global]);
  const quickIndex = typeof settings.quickIndex === 'number' && Number.isInteger(settings.quickIndex) ? Math.min(books.quick.length - 1, Math.max(0, settings.quickIndex)) : books.quickIndex;
  const quick = books.quick[quickIndex] ?? books.quick[0]!;
  const feeds = proFeeds();

  /* The market's book, held while the chart trades: what a click is checked against, and its freshness. */
  useEffect(() => {
    if (mode === 'off' || !market) return;
    return feeds.hold(market.coin, market.decimals);
  }, [mode, market, feeds]);
  useEffect(() => {
    if (mode === 'off' || !market) return;
    hand?.prepare?.({ kind: market.kind, coin: market.coin, szDecimals: market.szDecimals, asset: market.asset, perp: market.perp, base: market.base, quote: market.quote, bid: null, ask: null });
  }, [mode, market, hand]);

  const [said, setSaid] = useState<Said | null>(null);
  const say = useCallback((text: string, tone: Said['tone'] = 'bad') => setSaid({ text, tone, at: Date.now() }), []);
  useEffect(() => {
    if (!said) return;
    const timer = setTimeout(() => setSaid((now) => (now === said ? null : now)), SAID_MS);
    return () => clearTimeout(timer);
  }, [said]);
  const [pending, setPending] = useState<Pending | null>(null);
  /* Demo ⇄ Live, another market, or the chart stopped trading: a question asked before is gone. */
  useEffect(() => setPending((was) => keptOn(was, demo, marketKey)), [demo, marketKey]);
  useEffect(() => {
    if (mode === 'off') setPending(null);
  }, [mode]);
  const flying = useRef(new Set<string>());
  const lastPress = useRef<DomPress | null>(null);

  const top = (): { bid: number | null; ask: number | null } => {
    const view = market ? feeds.read(market.coin) : null;
    return { bid: view?.bids[0]?.price ?? null, ask: view?.asks[0]?.price ?? null };
  };
  const book = (): ProBook | null => (market ? { ...top(), fresh: feeds.fresh(market.coin) } : null);
  const target = (): ProTarget | null => (market ? { kind: market.kind, coin: market.coin, szDecimals: market.szDecimals, asset: market.asset, perp: market.perp, base: market.base, quote: market.quote, ...top() } : null);
  const decimals = (price: number) => (market ? Math.min(8, Math.max(0, -Math.floor(Math.log10(tickAt(price, market.kind, market.szDecimals)) + 1e-9))) : 2);
  const fmtPrice = (price: number) => f.number(price, { minimumFractionDigits: decimals(price), maximumFractionDigits: 8 });
  const fmtUsd = (usd: number) => f.usd(usd, { maximumFractionDigits: usd >= 100 ? 0 : 2 });
  const coins = (n: number) => f.number(n, { maximumFractionDigits: 8 });

  const refusal = (reason: ProRefusal | 'REPEAT'): string => {
    if ((reason === 'STALE' || reason === 'DOWN') && market) {
      const age = feeds.fresh(market.coin).ageMs;
      return t(`refused.${reason}`, { age: age === null ? '—' : f.number(age / 1_000, { maximumFractionDigits: 1 }) });
    }
    return t(`refused.${reason}`);
  };
  const riskSaid = (why: DeskRiskWhy): string => riskWords(t, fmtUsd, why, useDeskRisk.getState().limits);
  const words = (plan: Plan): string => {
    const base = { side: plan.side, size: plan.size, coin: market?.base ?? '', usd: fmtUsd(plan.usd) };
    if (plan.kind === 'limit') return t('plan.limit', { ...base, price: fmtPrice(Number(plan.price)) });
    if (plan.kind === 'market') return t(plan.reduceOnly ? 'plan.close' : 'plan.market', base);
    return t(plan.reduceOnly ? 'plan.stopLoss' : 'plan.stop', { ...base, price: fmtPrice(Number(plan.trigger)) });
  };
  const whyOf = (text: string | null): string => {
    const said = (text ?? '').trim();
    if (!said) return t('why.UNKNOWN');
    if (said.startsWith('why:')) return t(`why.${said.slice(4)}` as 'why.UNKNOWN', { market: market?.label ?? '', coin: market?.base ?? '' });
    if (said.startsWith('paper:')) return t(`paper.${said.slice(6)}` as 'paper.THIN');
    if (said.startsWith('refused:')) return refusal(said.slice(8) as ProRefusal);
    if (said.startsWith('lost:')) return t('lost', { why: whyOf(said.slice(5)) });
    return said;
  };
  const answered = (answer: ProAnswer | null, done: string) => {
    if (!answer) return;
    if (answer.ok) return say(done, 'good');
    say(t('notSent', { why: whyOf(answer.said) }), 'bad');
  };
  const blockedWhy = (): string | null => {
    if (!hand) return demo ? t('loadingDemo') : t('noLive');
    const now = target();
    if (!now) return t('loading');
    const why = hand.blocked(now);
    return why === 'elsewhere' ? t('paper.elsewhere') : why;
  };
  const riskOf = (plan: Plan): DeskRiskWhy | null => (market ? riskWhy(demo ? 'paper' : 'live', plan, market.kind, holdingRef.current) : null);

  /** A plan sent through the hand: the risk limits asked again as it goes. */
  const send = (plan: Plan, pressed: string) => {
    const now = target();
    if (!hand || !now) return say(blockedWhy() ?? t('loadingDemo'), 'info');
    const risky = riskOf(plan);
    if (risky) return say(riskSaid(risky));
    flying.current.add(pressed);
    setTimeout(() => flying.current.delete(pressed), FLYING_MS);
    const done = words(plan);
    /* On its way from now, for the trades limit: a way out here, an order that adds risk where the page's gate lets it go. */
    noteExit(demo ? 'paper' : 'live', plan, now.kind);
    void hand.place(now, plan).then((answer) => {
      flying.current.delete(pressed);
      answered(answer, done);
    });
  };
  const runClose = (reverse: boolean, plan: Plan) => {
    const now = target();
    if (!hand || !now) return say(blockedWhy() ?? t('loadingDemo'), 'info');
    if (reverse) {
      const risky = riskOf(plan);
      if (risky) return say(riskSaid(risky));
    }
    noteExit(demo ? 'paper' : 'live', plan, now.kind);
    void (reverse ? hand.reverse : hand.close)(now).then((answer) => answered(answer, reverse ? t('done.reversed') : t('done.closed')));
  };
  const go = (now: Pending) => {
    setPending(null);
    /* Asked in the other mode, or on the market the chart showed before: nothing goes. */
    if (!yesStandsOn(now, demo, marketKey)) return say(now.demo !== demo ? t('confirm.modeChanged') : w('chartTrade.marketChanged'), 'info');
    /* The device's first order was asked about (`lib/prodom/first.ts`): answered, it is not asked again. */
    markFirstSeen();
    if (now.act === 'place') return send(now.plan, now.pressed);
    runClose(now.act === 'reverse', now.plan);
  };

  /** A left click on the candles at a price: the engine's plan, as the book's click with Shift in «Click = market». */
  const trade = (price: number, shift: boolean) => {
    if (!market) return;
    const b = book();
    const side = b && b.bid !== null && price <= b.bid ? 'buy' : 'sell';
    const atMarket = mode === 'market' || shift;
    const pressed = pressKey(side, price, atMarket ? 'market' : 'limit');
    const at = performance.now();
    if (isRepeat(lastPress.current, pressed, at, flying.current)) return say(refusal('REPEAT'), 'info');
    lastPress.current = { key: pressed, at };
    const plan = clickPlan({ price, column: 'price', shift: atMarket, book: b, quick, market: { kind: market.kind, szDecimals: market.szDecimals } });
    if (plan.kind === 'refuse') return say(refusal(plan.reason));
    const why = blockedWhy();
    if (why) return say(why, 'info');
    const risky = riskOf(plan);
    if (risky) return say(riskSaid(risky));
    if (asksNow(books.askFirst, firstSeen())) return setPending({ act: 'place', plan, text: words(plan), demo, target: marketKey, pressed: `confirm:${pressed}:${Date.now()}` });
    send(plan, pressed);
  };

  /** A right click: the person's orders and stops within a few pixels of the price cancelled, in one go. */
  const cancelNear = (click: ChartPriceClick) => {
    const now = target();
    if (!market || !now) return;
    const price = Number(click.price);
    const near = Math.max(click.near, tickAt(price, market.kind, market.szDecimals));
    const h = holdingRef.current;
    const oids = [...h.orders.filter((o) => Math.abs(o.price - price) <= near).map((o) => o.oid), ...h.stops.filter((st) => Math.abs(st.trigger - price) <= near).map((st) => st.oid)];
    if (oids.length === 0) return say(t('refused.NOTHING'), 'info');
    if (!hand) return say(blockedWhy() ?? t('loadingDemo'), 'info');
    void hand.cancel(now, oids).then((answer) => answered(answer, t('done.cancelled', { n: oids.length })));
  };

  const closeNow = (reverse: boolean) => {
    if (!market) return;
    const m = { kind: market.kind, szDecimals: market.szDecimals };
    const plan = reverse ? reversePlan(holdingRef.current.position, book(), m) : closePlan(holdingRef.current.position, book(), m);
    if (plan.kind === 'refuse') return say(refusal(plan.reason), 'info');
    const why = blockedWhy();
    if (why) return say(why, 'info');
    if (reverse) {
      const risky = riskOf(plan);
      if (risky) return say(riskSaid(risky));
    }
    const text = reverse ? t('plan.reverse', { side: plan.side, size: plan.size, coin: market.base, usd: fmtUsd(plan.usd) }) : words(plan);
    if (asksNow(books.askFirst, firstSeen())) return setPending({ act: reverse ? 'reverse' : 'close', plan, text, demo, target: marketKey, pressed: '' });
    runClose(reverse, plan);
  };

  /* The question's keys: Enter places, Esc takes it back — this chart's only while the page's keys are its own: the pointer
     over it (a book's question beside it keeps its Enter), or over no book or chart with the focus in it. A key typed into
     a field (the ticket's amount, a limit in a gear) is the field's; Enter on a button the focus is on is the button's —
     another chart's «Place» places that chart's order, this one's «Back» goes back. */
  const pendingRef = useRef(pending);
  pendingRef.current = pending;
  const goRef = useRef(go);
  goRef.current = go;
  const keys = bookKeys();
  const me = useRef<object>({});
  const frame = useRef<HTMLElement | null>(null);
  const over = useRef(false);
  /* While a question waits, the pointer over this chart makes the page's keys its own; without one, the books keep theirs. */
  const claim = () => {
    if (over.current && pendingRef.current) keys.enter(me.current);
  };
  useEffect(() => {
    const chart = me.current;
    if (pending && over.current) keys.enter(chart);
    if (!pending) keys.leave(chart);
  }, [pending, keys]);
  useEffect(() => {
    const chart = me.current;
    return () => keys.leave(chart);
  }, [keys]);
  useEffect(() => {
    if (!pending) return;
    const onKey = (event: KeyboardEvent) => {
      const now = pendingRef.current;
      if (!now || typing(event.target)) return;
      if (event.key === 'Enter' && pressable(event.target)) return;
      if (!keys.owns(me.current, frame.current?.contains(document.activeElement) ?? false)) return;
      if (event.key === 'Enter') {
        event.preventDefault();
        goRef.current(now);
      } else if (event.key === 'Escape') {
        event.preventDefault();
        setPending(null);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [pending, keys]);

  /* The left click handed to the chart as its price click: only a press that did not move (a drag pans the chart), on the
     candles themselves — never their price scale beside them — with the left button. */
  const down = useRef<{ x: number; y: number; at: number } | null>(null);
  const left = useRef<{ shift: boolean } | null>(null);
  const onPointerDownCapture = (event: ReactPointerEvent<HTMLElement>) => {
    down.current = null;
    if (mode === 'off' || event.button !== 0 || event.pointerType === 'touch') return;
    if (!(event.target as HTMLElement).closest?.('.ryntra-chart__canvas')) return;
    if (!onCandles(event.clientX, event.clientY, candlesRect(event.target as HTMLElement))) return;
    down.current = { x: event.clientX, y: event.clientY, at: performance.now() };
  };
  const onPointerUpCapture = (event: ReactPointerEvent<HTMLElement>) => {
    const was = down.current;
    down.current = null;
    if (!was || mode === 'off' || event.button !== 0) return;
    if (Math.hypot(event.clientX - was.x, event.clientY - was.y) > CLICK_PX || performance.now() - was.at > CLICK_MS) return;
    left.current = { shift: event.shiftKey };
    try {
      event.target.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: event.clientX, clientY: event.clientY, shiftKey: event.shiftKey }));
    } finally {
      left.current = null;
    }
  };
  const onPriceClick = (click: ChartPriceClick) => {
    const price = Number(click.price);
    if (!(price > 0)) return;
    const l = left.current;
    left.current = null;
    if (l) return trade(price, l.shift);
    cancelNear(click);
  };

  const levels = useMemo<readonly ChartLevel[]>(() => {
    if (!basis || !market) return [];
    const out: ChartLevel[] = [];
    for (const o of holding.orders) out.push({ id: `order:${o.oid}`, kind: 'level', price: decimal(o.price), basis, label: w('chartTrade.order', { side: o.side, size: coins(o.size) }) });
    for (const st of holding.stops) out.push({ id: `stop:${st.oid}`, kind: 'level', price: decimal(st.trigger), basis, label: w('chartTrade.stop', { kind: st.kind, size: coins(st.size) }) });
    return out;
    // The words follow the language; the figures, the holding.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [basis, market, holding.orders, holding.stops, w, f]);

  const setMode = (next: ChartTradeMode) => setModeNow(next);
  const switcher = (
    <span className={s.tradeModes} role="radiogroup" aria-label={w('chartTrade.label')} data-testid="chart-trade-modes">
      {MODES.map((m) => (
        <button key={m} type="button" role="radio" aria-checked={mode === m} className={`${s.tradeMode} ${mode === m ? s.tradeModeOn : ''} ${m !== 'off' && mode === m ? s.tradeModeLive : ''}`} title={w(`chartTrade.${m}About`)} onClick={() => setMode(m)} data-testid={`chart-trade-${m}`}>
          {w(`chartTrade.${m}`)}
        </button>
      ))}
    </span>
  );

  const held = hasPosition(holding);
  const sized = market && top().ask ? sizeAt(quick, top().ask!, market.szDecimals) : null;
  const quickText = (q: (typeof books.quick)[number]) => (q.unit === 'usd' ? f.usd(q.value, { minimumFractionDigits: 0, maximumFractionDigits: Number.isInteger(q.value) ? 0 : 2 }) : `${f.number(q.value, { maximumFractionDigits: 8 })} ${market?.base ?? ''}`);
  const stale = mode !== 'off' && market ? bookRefusal(book()) : null;
  const foot =
    mode === 'off' && !held ? null : (
      <div className={s.tradeFoot} data-testid="chart-trade-foot" data-mode={mode}>
        {mode !== 'off' ? (
          <span className={s.tradeSizes} role="group" aria-label={w('chartTrade.size')} title={sized && market ? `${sized.size} ${market.base}` : undefined}>
            {books.quick.map((q, i) => (
              <button key={i} type="button" className={i === quickIndex ? s.tradeModeOn : ''} aria-pressed={i === quickIndex} onClick={() => onSettings({ ...settings, quickIndex: i })} data-testid={`chart-trade-size-${i}`}>
                {quickText(q)}
              </button>
            ))}
          </span>
        ) : null}
        <button type="button" className={s.tradeClose} disabled={!held} onClick={() => closeNow(false)} data-testid="chart-trade-close">
          {t('close')}
        </button>
        <button type="button" className={s.tradeClose} disabled={!held || market?.kind === 'spot'} title={market?.kind === 'spot' ? t('refused.SPOT_REVERSE') : undefined} onClick={() => closeNow(true)} data-testid="chart-trade-reverse">
          {t('reverse')}
        </button>
        <span className={`${s.tradeSaid} ${said ? (s[`tone_${said.tone}`] ?? '') : ''}`} role="status" aria-live="polite" data-testid="chart-trade-status">
          {said?.text ?? (stale && stale !== 'NO_BOOK' ? refusal(stale) : mode === 'off' ? '' : w(`chartTrade.${mode}Help`))}
        </span>
        {pending ? (
          <span className={s.tradeAsk} role="dialog" aria-label={t('confirm.title')} data-testid="chart-trade-confirm">
            <span>{pending.text}</span>
            <button type="button" className={s.tradeGo} autoFocus onClick={() => go(pending)} data-testid="chart-trade-go">
              {t('confirm.place')}
            </button>
            <button type="button" onClick={() => setPending(null)}>
              {t('confirm.back')}
            </button>
          </span>
        ) : null}
      </div>
    );

  const capture = {
    ref: (el: HTMLElement | null) => {
      frame.current = el;
    },
    onPointerDownCapture,
    onPointerUpCapture,
    onPointerEnter: () => {
      over.current = true;
      claim();
    },
    onPointerMove: claim,
    onPointerLeave: () => {
      over.current = false;
      keys.leave(me.current);
    },
  };
  return { mode, onPriceClick: mode === 'off' ? undefined : onPriceClick, capture, switcher, foot, levels };
}
