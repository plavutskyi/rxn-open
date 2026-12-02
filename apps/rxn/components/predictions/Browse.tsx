'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useT } from '@/i18n/client';
import { SHELF2 } from '@/lib/network';
import { oneEach, onShelf } from '@/lib/predict-browse/feed';
import { usePredictions2 } from '@/lib/predictions/agg-feed';
import { className, type PredictionEvent } from '@/lib/predictions/hip4';
import { sportScene } from '@/lib/predictions/art';
import { usePredictPrefs } from '@/lib/predictions/prefs';
import { classesOf, hasBook, isLive, listPriced, pricedFirst, shownEvents, usePredictions, type Sort, type View } from '@/lib/predictions/store';
import { EventArt } from './Art';
import { CopilotAiDoor } from './ai/ai-door';
import { DayBand } from './Day';
import { useGuide } from './BeginnerStrip';
import { Mine } from './Mine';
import { Pop } from './Pop';
import { PredictFocusStrip } from './PredictFocusStrip';
import { ProbabilityRiver } from './chart/ProbabilityRiver';
import { useRiver } from './EventPage';
import { useMounted, useTopsWhileSeen, useWords } from './parts';
import { BOTS } from './ladder-door';
import { RADAR } from './radar-door';
import { SCREENER } from './screener-door';
import { Tile, TileBody, TileFoot, type Open } from './Tile';
import b from './browse.module.css';
import p from './pop.module.css';
import s from './predictions.module.css';

/** How many cards the grid draws at first, and how many more each «Show more» adds. */
const PAGE = 24;

/** The sports as the venue's contests name them, in RXN's words (`sports.<id>`): a row under «Sports». */
const SPORTS = ['soccer', 'american-football', 'basketball', 'baseball', 'esports', 'sports'] as const;
type Sport = (typeof SPORTS)[number];
export const sportOf = (e: PredictionEvent): string => sportScene(e.subject.sport, e.subject.competition);

/**
 * The events the section lists: Hyperliquid's own unless the second shelf is listed here, each event once,
 * and — once the day is read — only those with a book: nothing to read a chance from is nothing to trade at.
 */
export function useListed(): readonly PredictionEvent[] {
  const all = usePredictions((st) => st.events);
  const dayRead = usePredictions((st) => st.ctxs.size > 0);
  const venueFilter = usePredictions((st) => st.venueFilter);
  return useMemo(() => {
    const shelf = onShelf(all, SHELF2);
    const byVenue =
      venueFilter === 'hl'
        ? shelf.filter((e) => !e.pm && !e.agg)
        : venueFilter === 'pm'
          ? shelf.filter((e) => Boolean(e.pm))
          : shelf;
    const one = oneEach(byVenue);
    return dayRead ? one.filter((e) => Boolean(e.pm) || hasBook(e)) : one;
  }, [all, dayRead, venueFilter]);
}

/**
 * The order of the list: the views that were tabs, now one control — Trending by the day's volume, Movers by
 * the day's move, Live while a contest is in play, Ending soon, New. What the person keeps — Saved, and Mine on the
 * clean face — are lists of their own beside the boards (`Keep`).
 */
type Order = Readonly<{ id: 'trending' | 'movers' | 'live' | 'ending' | 'new'; view: View; sort: Sort }>;
const ORDERS: readonly Order[] = [
  { id: 'trending', view: 'trending', sort: 'volume' },
  { id: 'movers', view: 'trending', sort: 'move' },
  { id: 'live', view: 'live', sort: 'volume' },
  { id: 'ending', view: 'ending', sort: 'ending' },
  { id: 'new', view: 'new', sort: 'new' },
];

/** The order the list stands in now; none while it is the person's own (Saved, Mine). */
function orderOf(view: View, sort: Sort): Order['id'] | null {
  if (view === 'saved' || view === 'mine') return null;
  if (view === 'trending') return sort === 'move' ? 'movers' : 'trending';
  return view;
}

function OrderPick({ events, now }: { events: readonly PredictionEvent[]; now: number }) {
  const view = usePredictions((st) => st.view);
  const sort = usePredictions((st) => st.sort);
  const live = useMemo(() => events.filter((e) => isLive(e, now)).length, [events, now]);
  const t = useT('predictions');
  const on = orderOf(view, sort);
  const orders = ORDERS.filter((o) => o.id !== 'live' || live > 0 || on === 'live');
  const activeLabel = on === null ? t('sorts.label') : on === 'live' ? t('views.liveCount', { n: String(live) }) : t(`views.${on}`);
  return (
    <label className={`${s.order} ${on === null ? s.orderIdle : ''}`}>
      <svg className={s.orderLead} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <path d="M2 4.5h12M4 8h8M6 11.5h4" />
      </svg>
      <span className={s.orderText} aria-hidden="true">
        {activeLabel}
      </span>
      <svg className={s.orderChev} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <path d="M4 6l4 4 4-4" />
      </svg>
      <select aria-label={t('sorts.label')} value={on ?? ''} onChange={(e) => {
        const order = ORDERS.find((o) => o.id === e.target.value);
        if (!order) return;
        usePredictions.getState().setView(order.view);
        if (order.sort !== usePredictions.getState().sort) usePredictions.getState().setSort(order.sort);
      }}>
        {on === null && (
          <option value="" disabled>
            {t('sorts.label')}
          </option>
        )}
        {orders.map((o) => (
          <option key={o.id} value={o.id}>
            {o.id === 'live' ? t('views.liveCount', { n: String(live) }) : t(`views.${o.id}`)}
          </option>
        ))}
      </select>
    </label>
  );
}

/**
 * What the person keeps, as two lists of their own beside the boards: Saved in this browser, and Mine — what they hold —
 * on the clean face. A press opens the list; a second press goes back to the list as it stood.
 */
function Keep({ desk }: { desk: boolean }) {
  const view = usePredictions((st) => st.view);
  /* What this browser saved is the browser's to say: the server's page and its first drawing say nothing of it. */
  const mounted = useMounted();
  const saved = usePredictions((st) => st.saved.size);
  const v2 = usePredictions2();
  const t = useT('predictions');
  const toggle = (to: View) => usePredictions.getState().setView(view === to ? 'trending' : to);
  return (
    <div className={s.keep} role="group" aria-label={t('views.label')}>
      <button type="button" className={`${s.keepButton} ${view === 'saved' ? s.keepOn : ''}`} aria-pressed={view === 'saved'} aria-label={desk ? undefined : t('views.saved')} onClick={() => toggle('saved')} data-view="saved">
        <svg viewBox="0 0 16 16" fill={view === 'saved' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" aria-hidden="true">
          <path d="M8 1.8l1.9 3.9 4.3.6-3.1 3 .7 4.3L8 11.6l-3.8 2 .7-4.3-3.1-3 4.3-.6z" />
        </svg>
        {desk && <span>{t('views.saved')}</span>}
        {mounted && saved > 0 && <small className={s.num}>{saved}</small>}
      </button>
      {v2 && (
        <button type="button" className={`${s.keepButton} ${view === 'mine' ? s.keepOn : ''}`} aria-pressed={view === 'mine'} onClick={() => toggle('mine')} data-view="mine">
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" aria-hidden="true">
            <path d="M2.5 5.5h11v7.5h-11zM4.5 5.5V4a1 1 0 011-1h5a1 1 0 011 1v1.5M10.5 9.25h1" />
          </svg>
          <span>{t('views.mine')}</span>
        </button>
      )}
    </div>
  );
}

/** Venue switcher shown in the filter row when direct Polymarket V2 markets are loaded beside Hyperliquid. */
function VenuePills() {
  const pmCount = usePredictions((st) => st.pm.length);
  const venueFilter = usePredictions((st) => st.venueFilter);
  const tp = useT('predictPro');
  if (pmCount === 0) return null;
  const set = (v: 'all' | 'hl' | 'pm') => usePredictions.getState().setVenueFilter(v);
  return (
    <div className={s.venuePills} role="group" aria-label={tp('pm.venueFilter')}>
      <button type="button" className={`${s.venuePill} ${venueFilter === 'all' ? s.venuePillOn : ''}`} aria-pressed={venueFilter === 'all'} onClick={() => set('all')}>
        {tp('pm.venueAll')}
      </button>
      <button type="button" className={`${s.venuePill} ${venueFilter === 'hl' ? s.venuePillOn : ''}`} aria-pressed={venueFilter === 'hl'} onClick={() => set('hl')}>
        Hyperliquid
      </button>
      <button type="button" className={`${s.venuePill} ${venueFilter === 'pm' ? s.venuePillOn : ''}`} aria-pressed={venueFilter === 'pm'} onClick={() => set('pm')}>
        Polymarket <small>{pmCount}</small>
      </button>
    </div>
  );
}

/** The classes with a live market, in one order; under Sports, each sport the venue has a contest in. */
function Classes({ events, desk }: { events: readonly PredictionEvent[]; desk: boolean }) {
  const pick = usePredictions((st) => st.pick);
  const sub = usePredictions((st) => st.sub);
  const classes = useMemo(() => classesOf(events), [events]);
  const words = useWords();
  const { t } = words;
  const sports = useMemo(() => {
    const seen = new Map<string, number>();
    for (const e of events) if (e.cls === 'sports') seen.set(sportOf(e), (seen.get(sportOf(e)) ?? 0) + 1);
    return SPORTS.filter((id: Sport) => seen.has(id));
  }, [events]);
  const chip = (on: boolean, name: string, act: () => void, key: string) => (
    <button key={key} type="button" className={`${s.chip} ${on ? s.chipOn : ''}`} aria-pressed={on} onClick={act}>
      {name}
    </button>
  );
  return (
    <div className={s.chips} role="group" aria-label={t('classes.label')}>
      {desk && chip(pick === 'all', t('classes.all'), () => usePredictions.getState().setPick('all'), 'all')}
      {/* A class picked, tapped again, is all classes again: on a phone the row has no «All» to go back to. */}
      {classes.map((c) => chip(pick === c.id, className(c.id, words), () => usePredictions.getState().setPick(pick === c.id ? 'all' : c.id), c.id))}
      {pick === 'sports' && sports.length > 1 && (
        <>
          <i className={s.chipsRule} aria-hidden="true" />
          {sports.map((id) => chip(sub === id, t(`sports.${id}`), () => usePredictions.getState().setSub(sub === id ? 'all' : id), `s-${id}`))}
        </>
      )}
    </div>
  );
}

/**
 * The boards of the section: Events, Fast and the screener as tabs — what most people come for; the
 * tools — the ladder bot, the odds radar, the journal — and how prices are shown in one «More» menu at the row's end, so
 * the first row is short in every language and on a phone.
 */
const TABS = (['markets', 'fast', 'screener'] as const).filter((b) => b !== 'screener' || SCREENER);
const TOOLS = (['bot', 'radar', 'journal'] as const).filter((b) => (b !== 'bot' || BOTS) && (b !== 'radar' || RADAR));

const ICON: Readonly<Record<(typeof TOOLS)[number] | 'flow' | 'guide', ReactNode>> = {
  bot: <path d="M3 13h3v-3h3V7h3V4h1" />,
  radar: (
    <>
      <circle cx="8" cy="8" r="5.5" />
      <path d="M8 8l3.5-3.5M8 2.5V8" />
    </>
  ),
  journal: <path d="M4 2.5h8v11H4zM6.5 5.5h3M6.5 8h3" />,
  flow: <path d="M1.5 8h3l1.5-4 3 8 1.5-4h4" />,
  guide: (
    <>
      <circle cx="8" cy="8" r="6" />
      <path d="M6.3 6.3a1.8 1.8 0 113 1.4c-.7.4-1.3.8-1.3 1.6M8 11.3v.2" />
    </>
  ),
};

const Icon = ({ of }: { of: keyof typeof ICON }) => (
  <span className={p.itemIcon} aria-hidden="true">
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      {ICON[of]}
    </svg>
  </span>
);

/** The board's name, as the tabs and the menu both say it. */
function useBoardName() {
  const t = useT('predictions');
  const r = useT('radar');
  const pro = useT('predictPro');
  return (b: (typeof TABS)[number] | (typeof TOOLS)[number]) => (b === 'radar' ? r('board') : b === 'bot' ? t('boards.ladder') : b === 'screener' ? pro('boardScreener') : b === 'journal' ? pro('boardJournal') : t(`boards.${b}`));
}

/**
 * «More»: the tools as boards, how a price is shown (55¢ or 1.82x), the live trades beside the page, and the short guide
 * again once it was closed. The button carries the tool's name while one is open.
 */
function More() {
  const board = usePredictions((st) => st.board);
  const pro = useT('predictPro');
  const name = useBoardName();
  const mounted = useMounted();
  const odds = usePredictPrefs((st) => st.oddsFormat);
  const flow = usePredictPrefs((st) => st.liveFlowOpen);
  const guideHidden = useGuide((st) => st.hidden);
  const format = mounted ? odds : 'cents';
  const flowOn = mounted && flow;
  const tool = TOOLS.find((b) => b === board) ?? null;
  return (
    <Pop label={pro('menu.more')} active={tool !== null} data="more" button={
      <>
        {/* On a phone «More» is its three dots — the tabs keep the row; a tool open says its own name. */}
        {tool ? <span>{name(tool)}</span> : <span className={s.moreWord}>{pro('menu.more')}</span>}
        <svg className={tool ? undefined : s.moreChev} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
          <path d="M4 6l4 4 4-4" />
        </svg>
        {!tool && (
          <svg className={s.moreDots} viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
            <circle cx="3" cy="8" r="1.5" />
            <circle cx="8" cy="8" r="1.5" />
            <circle cx="13" cy="8" r="1.5" />
          </svg>
        )}
      </>
    }>
      {(close) => (
        <>
          {TOOLS.length > 0 && (
            <div className={p.group} role="group" aria-label={pro('menu.tools')}>
              <span className={p.heading}>{pro('menu.tools')}</span>
              {TOOLS.map((b) => (
                <button key={b} type="button" className={p.item} aria-current={board === b} data-board={b} onClick={() => {
                  usePredictions.getState().setBoard(b);
                  close();
                }}>
                  <Icon of={b} />
                  <span className={p.itemWords}>
                    <b>{name(b)}</b>
                    <small>{pro(`menu.${b}Hint`)}</small>
                  </span>
                </button>
              ))}
            </div>
          )}
          <div className={p.group} role="group" aria-label={pro('menu.prices')}>
            <span className={p.heading}>{pro('menu.prices')}</span>
            <div className={p.seg}>
              <button type="button" aria-pressed={format === 'cents'} data-odds="cents" onClick={() => format !== 'cents' && usePredictPrefs.getState().toggleOddsFormat()}>
                <b>55¢</b>
                <small>{pro('menu.cents')}</small>
              </button>
              <button type="button" aria-pressed={format === 'decimal'} data-odds="decimal" onClick={() => format !== 'decimal' && usePredictPrefs.getState().toggleOddsFormat()}>
                <b>1.82x</b>
                <small>{pro('menu.decimal')}</small>
              </button>
            </div>
          </div>
          <div className={p.group}>
            <button type="button" role="switch" className={p.item} aria-checked={flowOn} data-flow-toggle="" onClick={() => usePredictPrefs.getState().toggleLiveFlow()}>
              <Icon of="flow" />
              <span className={p.itemWords}>
                <b>{pro('menu.liveTrades')}</b>
                <small>{pro('menu.liveTradesHint')}</small>
              </span>
              <span className={p.switch} aria-hidden="true" />
            </button>
            {mounted && guideHidden && board === 'markets' && (
              <button type="button" className={p.item} data-guide-toggle="" onClick={() => {
                useGuide.getState().show();
                close();
              }}>
                <Icon of="guide" />
                <span className={p.itemWords}>
                  <b>{pro('menu.guide')}</b>
                </span>
              </button>
            )}
          </div>
        </>
      )}
    </Pop>
  );
}

/**
 * The boards: every market as cards, Fast — the short price questions by market — and the live
 * screener as tabs; the tools behind «More».
 */
export function Boards() {
  const board = usePredictions((st) => st.board);
  const t = useT('predictions');
  const name = useBoardName();
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const active = listRef.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    active?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  }, [board]);
  return (
    <div className={s.boardRow}>
      <div ref={listRef} className={s.boards} role="tablist" aria-label={t('tab.name')}>
        {TABS.map((b) => (
          <button key={b} type="button" role="tab" aria-selected={board === b} className={s.board} data-board={b} onClick={() => usePredictions.getState().setBoard(b)}>
            {name(b)}
            {b === 'fast' && (
              <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                <path d="M9.2 1L3 9h4.2L6.6 15 13 6.8H8.8z" />
              </svg>
            )}
          </button>
        ))}
      </div>
      <More />
    </div>
  );
}

/**
 * «Ask AI»: the assistant as one button; pressed, its field opens under the rows and closes with its own ×.
 * Where the build has no assistant, nothing.
 */
export function AskAi({ open, onToggle, desk }: { open: boolean; onToggle: () => void; desk: boolean }) {
  const pro = useT('predictPro');
  if (!CopilotAiDoor) return null;
  return (
    <button type="button" className={`${p.trigger} ${open ? p.on : ''} ${s.askAi}`} aria-expanded={open} aria-label={desk ? undefined : pro('menu.askAi')} onClick={onToggle} data-ask-ai="">
      <span className={s.askAiMark} aria-hidden="true">✦</span>
      {desk && <span>{pro('menu.askAi')}</span>}
    </button>
  );
}

/** The day's biggest event, large: its picture, its question, its likeliest outcomes and its river of chances. */
function Hero({ event, now, onOpen, desk }: { event: PredictionEvent; now: number; onOpen: Open; desk: boolean }) {
  const box = useRef<HTMLElement>(null);
  const coins = useMemo(() => event.markets.filter((m) => !m.fallback).map((m) => m.yes.coin), [event]);
  const noCoins = useMemo(() => event.markets.filter((m) => !m.fallback).map((m) => m.no.coin), [event]);
  useTopsWhileSeen(box, coins);
  useTopsWhileSeen(box, noCoins, false);
  const river = useRiver(event);
  const historyRead = usePredictions((st) => river.every((o) => st.historyDone[o.id]));
  const words = useWords();
  const { t } = words;
  const v2 = usePredictions2();
  return (
    <article ref={box} className={`${s.hero} ${b.card}`} aria-label={event.title}>
      <div className={s.heroMain}>
        <button type="button" className={s.heroHead} onClick={() => onOpen(event)}>
          <EventArt event={event} size={desk ? 64 : 52} />
          <span className={s.heroWords}>
            <span className={s.kicker}>
              <span>{t('browse.topEvent')}</span>
              <span>{className(event.cls, words)}</span>
            </span>
            <span className={`${s.heroTitle} ${s.display}`}>{event.title}</span>
          </span>
        </button>
        <TileBody event={event} onOpen={onOpen} lines={3} big />
        <button type="button" className={`${s.tileFootButton} ${b.foot}`} onClick={() => onOpen(event)} aria-label={t('browse.openTitle', { title: event.title })}>
          <TileFoot event={event} now={now} shown={3} />
          <span className={s.heroGo}>
            {/* The clean tab: the whole foot opens it — the arrow says so, the mark keeps the room. */}
            {!v2 && t('browse.open')}
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path d="M6 3l5 5-5 5" />
            </svg>
          </span>
        </button>
      </div>
      {desk && (
        <div className={s.heroChart}>
          {!historyRead && river.every((o) => o.points.length < 2) ? (
            <i className={s.skeleton} style={{ display: 'block', width: '100%', height: 250, borderRadius: 12 }} aria-hidden="true" />
          ) : (
            <ProbabilityRiver outcomes={river} height={250} legend={false} ends />
          )}
        </div>
      )}
    </article>
  );
}

function SkeletonTile() {
  return (
    <div className={s.tile} aria-hidden="true">
      <div style={{ display: 'flex', gap: 12 }}>
        <i className={s.skeleton} style={{ width: 44, height: 44, borderRadius: 10 }} />
        <i className={s.skeleton} style={{ flex: 1, height: 36 }} />
      </div>
      <i className={s.skeleton} style={{ height: 40 }} />
      <i className={s.skeleton} style={{ height: 40 }} />
      <i className={s.skeleton} style={{ height: 12, width: '40%' }} />
    </div>
  );
}

/**
 * The Predictions page: two rows over the cards — the boards and the search; then the views and the
 * classes in one row that scrolls sideways — the busiest event of what is shown large on top, then every other event
 * as a card in a grid that adds columns as the window widens; one on a phone. `lead` — what stands above them all on
 * Trending, every class, nothing searched.
 */
export function Browse({ now, onOpen, desk, lead = null }: { now: number; onOpen: Open; desk: boolean; lead?: ReactNode }) {
  const status = usePredictions((st) => st.status);
  const events = useListed();
  const reading = events.length === 0 && status === 'loading';
  const pick = usePredictions((st) => st.pick);
  const sub = usePredictions((st) => st.sub);
  const view = usePredictions((st) => st.view);
  const saved = usePredictions((st) => st.saved);
  const query = usePredictions((st) => st.query);
  const sort = usePredictions((st) => st.sort);
  /* Whatever the order, a card the list prices nothing for comes after every card with a price. */
  const shown = useMemo(() => pricedFirst(shownEvents(events, pick, query, sort, now, { view, sub, saved, sportOf })), [events, pick, query, sort, now, view, sub, saved]);
  /* The busiest event of what is shown, large, on Trending by volume while nothing is searched. */
  /* Hyperliquid's own, on its day's volume: an AGG event's volume is its whole life across its venues, another scale. */
  const hero = useMemo(() => (query.trim() || view !== 'trending' || sort !== 'volume' ? null : ([...shown].filter((e) => !e.agg && listPriced(e)).sort((a, b) => (b.volume ?? -1) - (a.volume ?? -1))[0] ?? null)), [shown, query, view, sort]);
  const rest = useMemo(() => (hero ? shown.filter((e) => e !== hero) : shown), [shown, hero]);
  const [count, setCount] = useState(PAGE);
  useEffect(() => setCount(PAGE), [pick, sub, view, query, sort]);
  const t = useT('predictions');
  /* A phone's search opens over the boards from its own button, and stays open while it holds words. */
  const [searching, setSearching] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (searching) field.current?.focus();
  }, [searching]);
  const searchOpen = !desk && (searching || query !== '');
  const closeSearch = () => {
    usePredictions.getState().setQuery('');
    setSearching(false);
  };
  const first = view === 'trending' && sort === 'volume' && pick === 'all' && !query.trim();
  /* The assistant's field, open while asked for: one button in the rows, never a block over the events. */
  const [ai, setAi] = useState(false);
  return (
    <div className={s.browse}>
      {/* The first row: the boards; the search beside them — a field on a desk, a button on a phone that opens over them. */}
      <div className={s.navBoards}>
        {searchOpen ? (
          <>
            <label className={`${s.search} ${s.searchPhone}`}>
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                <circle cx="7" cy="7" r="4.5" />
                <path d="M10.5 10.5L14 14" />
              </svg>
              <input ref={field} type="search" placeholder={t('browse.search')} aria-label={t('browse.search')} value={query} onChange={(e) => usePredictions.getState().setQuery(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && closeSearch()} />
            </label>
            <button type="button" className={s.searchButton} aria-label={t('tab.close')} onClick={closeSearch}>
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <path d="M4 4l8 8M12 4l-8 8" />
              </svg>
            </button>
          </>
        ) : (
          <>
            <Boards />
            {desk && <AskAi open={ai} onToggle={() => setAi((v) => !v)} desk />}
            {desk && <Keep desk />}
            {desk ? (
              <label className={s.search}>
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                  <circle cx="7" cy="7" r="4.5" />
                  <path d="M10.5 10.5L14 14" />
                </svg>
                <input type="search" placeholder={t('browse.search')} aria-label={t('browse.search')} value={query} onChange={(e) => usePredictions.getState().setQuery(e.target.value)} />
              </label>
            ) : (
              <button type="button" className={s.searchButton} aria-label={t('browse.search')} onClick={() => setSearching(true)}>
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                  <circle cx="7" cy="7" r="4.5" />
                  <path d="M10.5 10.5L14 14" />
                </svg>
              </button>
            )}
          </>
        )}
      </div>
      {/*
        * The second row: the classes, and the order at its end. On a phone the row scrolls sideways, the order and the
        * person's own lists first — its first row has room for the boards alone.
        */}
      <div className={s.navFilters}>
        {reading ? (
          [96, 70, 64, 84, 72, 66].map((w) => <i key={w} className={s.skeleton} style={{ flex: 'none', width: w, height: 16, margin: '14px 0' }} aria-hidden="true" />)
        ) : (
          <>
            {!desk && <OrderPick events={events} now={now} />}
            {!desk && <AskAi open={ai} onToggle={() => setAi((v) => !v)} desk={false} />}
            {!desk && <Keep desk={false} />}
            {!desk && view !== 'mine' && <i className={s.chipsRule} aria-hidden="true" />}
            {/* What the person holds is every class at once: no chips to filter it by. */}
            {view !== 'mine' && <VenuePills />}
            {view !== 'mine' && <Classes events={events} desk={desk} />}
            {desk && <OrderPick events={events} now={now} />}
          </>
        )}
      </div>
      {view === 'mine' ? (
        <Mine />
      ) : (
        <>
          <PredictFocusStrip />
          {CopilotAiDoor && ai && <CopilotAiDoor compact onClose={() => setAi(false)} />}
          {lead !== null && first && (reading ? <i className={`${s.skeleton} ${s.leadWait}`} aria-hidden="true" /> : lead)}
          {/* The day's biggest win and loss: Polymarket's — on the second shelf only, where its events are listed. */}
          {SHELF2 && first && <DayBand />}
          {reading && first ? <i className={`${s.skeleton} ${s.heroWait}`} aria-hidden="true" /> : hero && <Hero key={hero.id} event={hero} now={now} onOpen={onOpen} desk={desk} />}
          <div className={s.grid} role="list" aria-label={t('browse.events')} aria-busy={reading || undefined}>
            {reading && Array.from({ length: 8 }, (_, i) => <SkeletonTile key={i} />)}
            {rest.slice(0, count).map((event) => (
              <div key={event.id} role="listitem" className={s.gridItem}>
                <Tile event={event} now={now} onOpen={onOpen} />
              </div>
            ))}
          </div>
          {rest.length > count && (
            <button type="button" className={s.more} onClick={() => setCount((n) => n + PAGE)}>
              {t('browse.showMore')} <span className={s.dim}>{rest.length - count}</span>
            </button>
          )}
          {shown.length === 0 && !reading && (
            <p className={s.empty}>
              {/* Nothing saved: the star it asks for, drawn — a page with a mark, not a lone grey line. */}
              {view === 'saved' && !(status === 'down' && events.length === 0) && (
                <svg className={s.emptyMark} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" aria-hidden="true">
                  <path d="M8 1.8l1.9 3.9 4.3.6-3.1 3 .7 4.3L8 11.6l-3.8 2 .7-4.3-3.1-3 4.3-.6z" />
                </svg>
              )}
              {status === 'down' && events.length === 0 ? t('browse.down') : view === 'saved' ? t('browse.emptySaved') : t('browse.empty')}
            </p>
          )}
        </>
      )}
    </div>
  );
}
