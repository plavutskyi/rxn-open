'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Candle } from '@/engine/movers';
import { nearLevelOf } from '@/engine/near-level';
import { marketPulseOf, type ProRow } from '@/engine/screener-pro';
import {
  DAY_LIST_MAX,
  dayListRoom,
  edgeOf,
  eventOfMarket,
  readyToPick,
  todayEventsOf,
  todayMoodOf,
  todayPicksOf,
  todayRowOf,
  whyOf,
  type CatalystLine,
  type TodayEdge,
  type TodayEvent,
  type TodayPick,
  type TodayWhy,
} from '@/engine/today';
import type { FocusSetup } from '@/engine/screener-pro';
import { useHref, useLocale, useT } from '@/i18n/client';
import { MARKET_CLASSES, type MarketClass } from '@/lib/market/classes';
import { startFeed } from '@/lib/market/feed';
import { formatPct, formatPrice, formatUsdCompact, marketName } from '@/lib/market/hyperliquid';
import { groupRows } from '@/lib/market/markets';
import { useMarket } from '@/lib/market/store';
import { candlesFor, holdMovers, useMovers, type MoversHold } from '@/lib/movers/feed';
import { FOCUS_PLAN_KEY, useFocusPlan } from '@/lib/movers/focus-plan';
import { CHART_LEVELS, PRO_DESK, SCREENER } from '@/lib/network';
import { DESK_PATH, SCREENER_PATH, TERMINAL } from '@/lib/places';
import { useScreenerReads, useScreenRows } from '../markets/useRows';
import { RulesDoor } from '../trading/door';
import { MiniChart, type ChartMark } from './MiniChart';
import s from './today.module.css';

/** How long the day's events may take to come before the read goes on without them. */
const EVENTS_WAIT_MS = 4_000;
/** The busiest markets whose candles are read in the background, so «Read again» sees their bursts and levels too. */
const BACKGROUND = 12;
/**
 * The stocks, indices and commodities come from the HIP-3 venues, each read on its own after Hyperliquid's own list: the
 * read waits for every venue the exchange lists, or this long — a venue that does not answer never holds the morning up.
 */
const VENUES_WAIT_MS = 6_000;

type Snapshot = Readonly<{ at: number; picks: readonly TodayPick[] }>;

/** The setup a market goes into the day's list with, from why it was picked: what the terminal's list says beside it. */
const SETUP_OF: Readonly<Record<TodayWhy['key'], FocusSetup>> = {
  event: 'other',
  level: 'retest',
  crowded: 'squeeze',
  move: 'trend',
  own: 'trend',
  burst: 'burst',
  busy: 'other',
};

const localTime = (ms: number, locale: string) => {
  try {
    return new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(new Date(ms));
  } catch {
    return new Date(ms).toTimeString().slice(0, 5);
  }
};

const localDay = (ms: number, locale: string) => {
  try {
    return new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(ms));
  } catch {
    return '';
  }
};

/** Funding an hour as a person reads it: «0.031%». */
const rate = (funding: number) => `${(Math.abs(funding) * 100).toFixed(Math.abs(funding) >= 0.001 ? 3 : 4)}%`;
const pctAbs = (pct: number, digits = 1) => `${Math.abs(pct).toFixed(digits)}%`;

/**
 * Today: the morning read. The market's mood in one line, today's and tomorrow's events in another, three to
 * five markets worth a look — each with one plain reason, where the situation it names is over (or the last four hours'
 * range) and its last day as a line — and the day's list of one to three, kept on this device and pinned with ★ in the
 * terminal and on the desk; the person's own rules beside it.
 *
 * The read is taken once, when every venue's markets have come and the day's events are read (or could not be): the
 * markets it offers stay put while their prices, reasons and charts stay live; «Read again» takes it anew. Every figure
 * is the engine's (`engine/today.ts`, `engine/screener-pro.ts`); the page only lays it out.
 */
export function Today() {
  const t = useT('today');
  const td = useT('desk');
  const locale = useLocale();
  const href = useHref();

  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => startFeed(), []);
  useEffect(() => {
    useFocusPlan.getState().load();
    const onStorage = (e: StorageEvent) => {
      if (e.key === FOCUS_PLAN_KEY) {
        useFocusPlan.setState({ loaded: false });
        useFocusPlan.getState().load();
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // The day's events: the screener's catalysts, read once per read of the market. A read that failed says so, with
  // «Try again» — never «nothing scheduled»; a newer read, or the page left, lets an older answer go unsaid.
  const [lines, setLines] = useState<readonly CatalystLine[]>([]);
  const [eventsState, setEventsState] = useState<'reading' | 'read' | 'failed'>('reading');
  const eventsAsk = useRef<AbortController | null>(null);
  const readEvents = useCallback(async () => {
    eventsAsk.current?.abort();
    const ctl = new AbortController();
    eventsAsk.current = ctl;
    setEventsState('reading');
    const timer = setTimeout(() => ctl.abort(), EVENTS_WAIT_MS);
    let got: readonly CatalystLine[] | null = null;
    try {
      const res = await fetch(`/api/movers/news?lang=${encodeURIComponent(locale)}`, { signal: ctl.signal });
      if (res.ok) {
        const data = (await res.json()) as { headlines?: CatalystLine[] };
        if (Array.isArray(data.headlines)) got = data.headlines;
      }
    } catch {
      /* Not read: said below as a read that failed. */
    } finally {
      clearTimeout(timer);
    }
    if (eventsAsk.current !== ctl) return;
    eventsAsk.current = null;
    setLines(got ?? []);
    setEventsState(got ? 'read' : 'failed');
  }, [locale]);
  useEffect(() => {
    void readEvents();
    return () => {
      eventsAsk.current?.abort();
      eventsAsk.current = null;
    };
  }, [readEvents]);

  // Every market, one line per asset across the venues; a pre-IPO contract is priced in a unit of its own and left out.
  const { rows } = useScreenRows();
  const leads = useMemo(() => groupRows(rows).map((g) => g.lead).filter((r) => !r.preipo && r.cls !== 'preipo'), [rows]);
  const byVolume = useMemo(() => [...leads].sort((a, b) => b.volume - a.volume), [leads]);
  // The hour's move and open interest's change for the busiest markets (the screener's own reader).
  useScreenerReads(byVolume, false);

  const feed = useMarket((st) => st.status);
  const venuesRead = useMarket((st) => st.dexes.length);
  const venuesListed = useMarket((st) => st.dexList.length);
  const [venuesLate, setVenuesLate] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setVenuesLate(true), VENUES_WAIT_MS);
    return () => clearTimeout(id);
  }, []);
  const venuesIn = venuesLate || (venuesListed > 0 && venuesRead >= venuesListed);
  const figures = useMovers((st) => st.figures);
  const levels = useMovers((st) => st.levels);
  const version = useMovers((st) => st.version);
  const items = useFocusPlan((st) => st.items);
  const listCoins = useMemo(() => items.map((i) => i.coin), [items]);
  const pinned = useMemo(() => new Set(listCoins), [listCoins]);

  const btcChange = useMemo(() => leads.find((r) => r.coin === 'BTC')?.change ?? null, [leads]);
  const tick = Math.floor(version / 3);
  const proRows = useMemo((): ProRow[] => {
    const btcCandles = candlesFor('BTC', '5m');
    return leads.map((r) =>
      todayRowOf(
        {
          coin: r.coin,
          symbol: r.symbol,
          name: r.name,
          cls: r.cls,
          price: r.price,
          szDecimals: r.szDecimals,
          maxLeverage: r.maxLeverage,
          change: r.change,
          change1h: r.change1h,
          volume: r.volume,
          openInterest: r.openInterest,
          oiChange: r.oiChange,
          funding: r.funding,
          fundingYear: r.fundingYear,
          listedAt: r.listed?.t ?? null,
          fresh: r.fresh,
        },
        {
          candles: candlesFor(r.coin, '5m'),
          btcCandles,
          btcChange,
          figures: figures[r.coin] ?? null,
          nearLevel: CHART_LEVELS ? nearLevelOf(levels[r.coin], r.price) : null,
          pinned: pinned.has(r.coin),
        },
      ),
    );
    // `tick` follows the candles as they come and live; the rows themselves come once a second.
  }, [leads, figures, levels, btcChange, pinned, tick]);
  const byCoin = useMemo(() => new Map(proRows.map((r) => [r.coin, r])), [proRows]);

  const mood = useMemo(() => todayMoodOf(marketPulseOf(leads)), [leads]);
  // In the person's own calendar: their time zone's today and tomorrow.
  const events = useMemo(() => (now === null ? [] : todayEventsOf(lines, now, new Date(now).getTimezoneOffset())), [lines, now]);

  // The read: taken once every venue's markets are in and the events are read, then held till «Read again».
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const ready = now !== null && eventsState !== 'reading' && venuesIn && readyToPick(proRows);
  useEffect(() => {
    if (snap || !ready) return;
    setSnap({ at: Date.now(), picks: todayPicksOf(proRows, events) });
  }, [snap, ready, proRows, events]);
  const readAgain = () => {
    setSnap(null);
    void readEvents();
  };

  // Candles: the picks and the day's list first (their charts), BTC with them; the busiest in the background.
  const shownCoins = useMemo(() => {
    const out: string[] = ['BTC'];
    for (const c of [...(snap?.picks.map((p) => p.coin) ?? []), ...listCoins]) if (!out.includes(c)) out.push(c);
    return out;
  }, [snap, listCoins]);
  const poolCoins = useMemo(() => {
    const out = [...shownCoins];
    for (const r of byVolume.slice(0, BACKGROUND)) if (!out.includes(r.coin)) out.push(r.coin);
    return out;
  }, [shownCoins, byVolume]);
  const hold = useRef<MoversHold | null>(null);
  useEffect(() => {
    const held = holdMovers();
    hold.current = held;
    return () => {
      held.release();
      hold.current = null;
    };
  }, []);
  const shownKey = shownCoins.join(',');
  const poolKey = poolCoins.join(',');
  useEffect(() => {
    const shown = shownKey.split(',');
    const pool = poolKey.split(',');
    if (CHART_LEVELS) hold.current?.want(shown, shown, pool, false, { hours: true, days: false, firstPage: shown.length });
    else hold.current?.want(shown, shown, pool, false);
  }, [shownKey, poolKey]);

  const offline = feed === 'offline';

  const addOrRemove = (coin: string, row: ProRow | undefined, why: TodayWhy | null) => {
    const plan = useFocusPlan.getState();
    const room = dayListRoom(plan.items.map((i) => i.coin), coin);
    if (room === 'in') return plan.remove(coin);
    if (room === 'full') return;
    plan.upsert({ coin, bias: 'watch', setup: why ? SETUP_OF[why.key] : 'other', note: '', refPrice: row?.price ?? null });
  };

  const eventWord = (e: TodayEvent) => (e.kind === 'earnings' ? t('events.earnings', { market: e.market ?? '' }) : t(`events.${e.kind}`));

  /**
   * When an event is, in words: a time only where the calendar has one, else the side of the US session or the day
   * alone. `full` — said in a sentence, today named too; the line of events leaves today's «today» out.
   */
  const whenOf = (e: TodayEvent, full: boolean): string => {
    const time = localTime(e.at, locale);
    if (e.day === 1) return e.timing === 'exact' ? t('when.tomorrowAt', { time }) : e.timing === 'pre' ? t('when.tomorrowPre') : e.timing === 'post' ? t('when.tomorrowPost') : t('when.tomorrow');
    if (e.timing === 'exact') return full ? t('when.todayAt', { time }) : time;
    if (e.timing === 'pre') return full ? t('when.todayPre') : t('when.pre');
    if (e.timing === 'post') return full ? t('when.todayPost') : t('when.post');
    return t('when.today');
  };

  const whyWords = (why: TodayWhy): string => {
    switch (why.key) {
      case 'event':
        return why.event.kind === 'earnings' ? t('picks.why.earnings', { when: whenOf(why.event, true) }) : t('picks.why.eventMarket', { kind: t(`events.${why.event.kind}`), when: whenOf(why.event, true) });
      case 'level':
        return why.side === 'at' ? t('picks.why.levelAt', { n: why.touches }) : t(why.side === 'below' ? 'picks.why.levelBelow' : 'picks.why.levelAbove', { pct: pctAbs(why.pct, 2), n: why.touches });
      case 'crowded':
        return t(why.side === 'short' ? 'picks.why.crowdedShort' : 'picks.why.crowdedLong', { rate: rate(why.funding) });
      case 'move':
        return t(why.change >= 0 ? 'picks.why.moveUp' : 'picks.why.moveDown', { pct: pctAbs(why.change), volume: formatUsdCompact(why.volume) });
      case 'own':
        return t(why.vsBtc >= 0 ? 'picks.why.ownUp' : 'picks.why.ownDown', { pct: pctAbs(why.vsBtc) });
      case 'burst':
        return t('picks.why.burst', { x: why.x.toFixed(1) });
      case 'busy':
        return t('picks.why.busy', { volume: formatUsdCompact(why.volume) });
    }
  };

  /** Where the situation is over, in words, and the marks it puts on the day's chart. */
  const edgeWords = (edge: TodayEdge, sz: number) => {
    if (edge.kind === 'range') return { say: t('picks.edge.range', { low: formatPrice(edge.low, sz), high: formatPrice(edge.high, sz) }), note: null };
    // Where the price comes from: the level's own band, or — its edge inside the market's noise — the four hours' extreme.
    const from = edge.basis === 'level' ? edge.kind : edge.kind === 'support' || edge.kind === 'rise' ? 'rise' : 'fall';
    return { say: t(`picks.edge.${edge.kind}`, { price: formatPrice(edge.px, sz) }), note: `${formatPct(edge.pct)} · ${t(`picks.edgeWhy.${from}`)}` };
  };
  const marksOf = (edge: TodayEdge | null, row: ProRow | undefined): ChartMark[] => {
    const out: ChartMark[] = [];
    if (row?.nearLevel) out.push({ px: row.nearLevel.price, tone: 'level' });
    if (edge?.kind === 'range') out.push({ px: edge.low, tone: 'range' }, { px: edge.high, tone: 'range' });
    else if (edge) out.push({ px: edge.px, tone: 'edge' });
    return out;
  };

  const classWord = (cls: string | null) => td(`markets.classOne.${MARKET_CLASSES.includes(cls as MarketClass) ? (cls as MarketClass) : 'crypto'}`);

  // ---------- The page ----------

  const moodWord = mood.tone === 'up' ? t('mood.up') : mood.tone === 'down' ? t('mood.down') : t('mood.mixed');
  const shownEvents = events.slice(0, 4);
  const moreEvents = events.length - shownEvents.length;

  return (
    <div className={s.today} data-testid="today">
      <header className={s.top}>
        <div className={s.heading}>
          <h1 className={s.h1}>{t('title')}</h1>
          <p className={s.lead}>{t('lead')}</p>
        </div>
        <div className={s.when}>
          {now !== null && <span className={s.day}>{localDay(now, locale)}</span>}
          {snap && (
            <span className={s.readAt}>
              {t('readAt', { time: localTime(snap.at, locale) })}
              <button type="button" className={s.again} onClick={readAgain} data-testid="today-read-again">
                {t('readAgain')}
              </button>
            </span>
          )}
          {SCREENER && (
            <a className={s.full} href={href(SCREENER_PATH)} data-testid="today-full-screener">
              {t('fullScreener')} <span aria-hidden="true">→</span>
            </a>
          )}
        </div>
      </header>

      {offline && (
        <p className={s.offline} role="status">
          {t('offline')}
        </p>
      )}

      <section className={`${s.mood} ${mood.selective ? s.moodMixed : mood.tone === 'up' ? s.moodUp : s.moodDown}`} aria-label={t('mood.label')} data-testid="today-mood">
        {leads.length === 0 ? (
          <span className={s.moodWait}>{t('reading')}</span>
        ) : (
          <>
            <p className={s.moodSay}>
              <i className={s.moodDot} aria-hidden="true" />
              <b>{moodWord}</b>
              {mood.selective && <span className={s.selective}> — {t('mood.selective')}</span>}
            </p>
            <p className={s.moodFacts}>
              {mood.btcPrice !== null && (
                <span>
                  BTC <b>{formatPrice(mood.btcPrice, 5)}</b>{' '}
                  {mood.btcChange !== null && <em className={mood.btcChange >= 0 ? s.up : s.down}>{formatPct(mood.btcChange)}</em>}
                </span>
              )}
              {mood.breadthPct !== null && <span>{t('mood.breadth', { pct: `${mood.breadthPct}%` })}</span>}
              {mood.funding && <span>{t(mood.funding.pays === 'longs' ? 'mood.fundingLongs' : 'mood.fundingShorts', { market: mood.funding.symbol, rate: rate(mood.funding.funding) })}</span>}
            </p>
          </>
        )}
      </section>

      <p className={s.events} data-testid="today-events">
        <b className={s.eventsLabel}>{t('events.label')}</b>
        {eventsState === 'reading' ? (
          <span className={s.dim}>…</span>
        ) : eventsState === 'failed' ? (
          <span className={s.eventsFailed} role="status">
            {t('events.failed')}
            <button type="button" className={s.again} onClick={() => void readEvents()} data-testid="today-events-retry">
              {t('events.retry')}
            </button>
          </span>
        ) : events.length === 0 ? (
          <span className={s.dim}>{t('events.none')}</span>
        ) : (
          <>
            {shownEvents.map((e) => (
              <a key={e.id} className={`${s.event} ${now !== null && e.timing === 'exact' && e.at < now ? s.eventPast : ''}`} href={e.href} target={e.href.startsWith('http') ? '_blank' : undefined} rel={e.href.startsWith('http') ? 'noopener noreferrer' : undefined}>
                {eventWord(e)} <span className={s.eventTime}>{whenOf(e, false)}</span>
              </a>
            ))}
            {moreEvents > 0 && <span className={s.dim}>{t('events.more', { n: moreEvents })}</span>}
          </>
        )}
      </p>

      <div className={`${s.body} ${items.length > 0 ? s.listFirst : ''}`}>
        <section className={s.picks} aria-labelledby="today-picks">
          <div className={s.picksHead}>
            <h2 id="today-picks" className={s.h2}>
              {t('picks.title')}
            </h2>
            <p className={s.note}>{t('picks.note')}</p>
          </div>
          {!snap ? (
            <div className={s.grid} aria-busy="true">
              {Array.from({ length: 5 }, (_, i) => (
                <div key={i} className={`${s.card} ${s.cardWait}`}>
                  <span className={s.waitLine} />
                  <span className={s.waitChart} />
                  <span className={s.waitLine} />
                </div>
              ))}
            </div>
          ) : snap.picks.length === 0 ? (
            <p className={s.empty}>{t('picks.empty')}</p>
          ) : (
            <ol className={s.grid} data-testid="today-picks">
              {snap.picks.map((pick) => {
                const row = byCoin.get(pick.coin);
                const event = now === null ? pick.event : (eventOfMarket(events, pick.coin, pick.symbol) ?? pick.event);
                const why = row ? whyOf(row, event) : null;
                const candles: readonly Candle[] | null = candlesFor(pick.coin, '5m');
                const edge = row && why ? edgeOf(row, why, candles) : null;
                const edgeSaid = edge && row ? edgeWords(edge, row.szDecimals) : null;
                const room = dayListRoom(listCoins, pick.coin);
                const change = row?.change24h ?? null;
                const up = (change ?? 0) >= 0;
                const symbol = pick.symbol;
                return (
                  <li key={pick.coin} className={`${s.card} ${room === 'in' ? s.cardIn : ''}`} data-testid={`today-pick-${pick.coin}`}>
                    <div className={s.cardTop}>
                      <div className={s.name}>
                        <b className={s.sym}>{symbol}</b>
                        <span className={s.cls}>{classWord(pick.cls)}</span>
                      </div>
                      <div className={s.price}>
                        {row?.price != null && <b>{formatPrice(row.price, row.szDecimals)}</b>}
                        {change !== null && <em className={up ? s.up : s.down}>{formatPct(change)}</em>}
                      </div>
                    </div>
                    <MiniChart candles={candles} marks={marksOf(edge, row)} up={up} label={t('picks.chart', { market: symbol })} />
                    {why && <p className={s.why}>{whyWords(why)}</p>}
                    <p className={s.wrong} data-testid={`today-edge-${pick.coin}`}>
                      {edgeSaid ? (
                        <>
                          <i className={edge?.kind === 'range' ? s.rangeMark : s.wrongMark} aria-hidden="true" />
                          {edgeSaid.say}
                          {edgeSaid.note && <span className={s.dim}> ({edgeSaid.note})</span>}
                        </>
                      ) : (
                        // Candles not read yet, or read and no boundary stands clear of the market's noise.
                        <span className={s.dim}>{candles && candles.length > 0 ? t('picks.edgeNone') : t('picks.edgeWait')}</span>
                      )}
                    </p>
                    <div className={s.cardFoot}>
                      <button
                        type="button"
                        className={room === 'in' ? s.addIn : s.add}
                        aria-pressed={room === 'in'}
                        disabled={room === 'full'}
                        onClick={() => addOrRemove(pick.coin, row, why)}
                        data-testid={`today-add-${pick.coin}`}
                      >
                        {room === 'in' ? `✓ ${t('picks.added')}` : room === 'full' ? t('picks.full', { max: DAY_LIST_MAX }) : `+ ${t('picks.add')}`}
                      </button>
                      <a className={s.open} href={href(`${TERMINAL}?market=${encodeURIComponent(pick.coin)}`)}>
                        {t('picks.open')}
                      </a>
                    </div>
                    {row && (
                      <details className={s.details}>
                        <summary>{t('picks.details')}</summary>
                        <dl>
                          <div>
                            <dt>{t('picks.figures.volume')}</dt>
                            <dd>{formatUsdCompact(row.volume)}</dd>
                          </div>
                          <div>
                            <dt>{t('picks.figures.funding')}</dt>
                            <dd>{row.funding === null ? '—' : `${row.funding < 0 ? '−' : ''}${rate(row.funding)}`}</dd>
                          </div>
                          <div>
                            <dt>{t('picks.figures.oi')}</dt>
                            <dd>{formatUsdCompact(row.openInterest)}</dd>
                          </div>
                          {row.dayLow !== null && row.dayHigh !== null && (
                            <div>
                              <dt>{t('picks.figures.range')}</dt>
                              <dd>
                                {formatPrice(row.dayLow, row.szDecimals)} – {formatPrice(row.dayHigh, row.szDecimals)}
                              </dd>
                            </div>
                          )}
                          <div>
                            <dt>{t('picks.figures.activity')}</dt>
                            <dd>{row.inPlay} / 100</dd>
                          </div>
                        </dl>
                      </details>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        <aside className={s.side}>
          <section className={`${s.list} ${s.dayList}`} aria-labelledby="today-list" data-testid="today-list">
            <div className={s.listHead}>
              <h2 id="today-list" className={s.h2}>
                {t('list.title')}
              </h2>
              {/* A longer list kept from the screener's own plan is said as it is, never «5 of 3». */}
              <span className={s.count}>{items.length > DAY_LIST_MAX ? items.length : t('list.count', { n: items.length, max: DAY_LIST_MAX })}</span>
            </div>
            {items.length === 0 ? (
              <p className={s.listEmpty}>{t('list.empty')}</p>
            ) : (
              <>
                <ul className={s.listRows}>
                  {items.map((item) => {
                    const row = byCoin.get(item.coin);
                    const symbol = row?.symbol ?? marketName(item.coin).replace(/-USD$/, '');
                    const change = row?.change24h ?? null;
                    return (
                      <li key={item.coin} className={s.listRow}>
                        <a className={s.listPick} href={href(`${TERMINAL}?market=${encodeURIComponent(item.coin)}`)}>
                          <b>★ {symbol}</b>
                          {row?.price != null && <span>{formatPrice(row.price, row.szDecimals)}</span>}
                          {change !== null && <em className={change >= 0 ? s.up : s.down}>{formatPct(change)}</em>}
                        </a>
                        <button type="button" className={s.remove} aria-label={t('list.remove', { market: symbol })} onClick={() => useFocusPlan.getState().remove(item.coin)}>
                          ×
                        </button>
                      </li>
                    );
                  })}
                </ul>
                <p className={s.listNote}>{items.length > DAY_LIST_MAX ? t('list.many', { n: items.length }) : t('list.pinned')}</p>
                <div className={s.listGo}>
                  <a className={s.go} href={href(`${TERMINAL}?market=${encodeURIComponent(items[0]!.coin)}`)} data-testid="today-start">
                    {t('list.start')} <span aria-hidden="true">→</span>
                  </a>
                  {PRO_DESK && (
                    <a className={s.quiet} href={href(`${DESK_PATH}?market=${encodeURIComponent(items[0]!.coin)}`)}>
                      {t('list.desk')}
                    </a>
                  )}
                </div>
              </>
            )}
          </section>
          {RulesDoor && <RulesDoor at="today" />}
        </aside>
      </div>

      <p className={s.disclaimer}>{t('disclaimer')}</p>
    </div>
  );
}
