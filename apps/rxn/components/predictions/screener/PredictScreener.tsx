'use client';

import { memo, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useFormat, useHref, useT } from '@/i18n/client';
import { rich } from '@/i18n/rich';
import { DEFAULT_FILTER, LENS_SORT, LENSES, nextSort, passesFilter, SCREEN_CLASSES, screenClass, sortRows, type Lens, type ScreenClass, type ScreenFilter, type Sort, type SortKey } from '@/engine/outcome-screen';
import type { PredictAiCandidate } from '@/engine/outcome-ai';
import { PREDICT_POLYMARKET } from '@/lib/network';
import { holdScreenBooks, startScreen, useScreen } from '@/lib/predict-screener/feed';
import { heldOrder, lensCounts, screenRows, type ScreenRow } from '@/lib/predict-screener/rows';
import type { WireRow } from '@/lib/predict-screener/wire';
import { HELD_COIN_PARAM } from '@/lib/predictions/held';
import { namedSides, type PredictionEvent } from '@/lib/predictions/hip4';
import { usePolymarket } from '@/lib/predictions/polymarket/feed';
import { formatChanceDisplay, usePredictPrefs } from '@/lib/predictions/prefs';
import { usePredictions } from '@/lib/predictions/store';
import { Info } from '../../Info';
import { useSideName } from '../sideName';
import { BriefAiDoor, CopilotAiDoor } from '../ai/ai-door';
import { BOTS } from '../ladder-door';
import { useMounted } from '../parts';
import { Pop } from '../Pop';
import pp from '../pop.module.css';
import { PredictInspector } from './PredictInspector';
import s from './screener.module.css';

/**
 * The prediction screener: Hyperliquid's outcome markets on one screen — what to look at now. Picks (one press,
 * one selection), a table that sorts by every column, a filter by class, a search and a floor of volume; on a phone, cards.
 * Every figure is the engine's (`engine/outcome-screen.ts`) over one shared read (`lib/predict-screener`); this only
 * shows them. A row opens its event with the ticket on the side it shows. Self-contained: drop it into any page.
 */

type Pick = 'all' | Lens;
const PICKS: readonly Pick[] = ['all', ...LENSES];
const ALL_SORT: Sort = { key: 'volume', dir: 'desc' };
const FLOORS = [0, 1_000, 10_000, 100_000, 1_000_000] as const;
const FIRST = 50;
/** Rows are read again this often; a countdown under an hour ticks each second on its own. */
const ROWS_EVERY_MS = 5_000;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const bold = { b: (words: string) => <b>{words}</b> };

function useClock(every: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(id);
  }, [every]);
  return now;
}

function usePhone(): boolean {
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    const query = window.matchMedia('(max-width: 899px)');
    const take = () => setPhone(query.matches);
    take();
    query.addEventListener('change', take);
    return () => query.removeEventListener('change', take);
  }, []);
  return phone;
}

/** The page's ways of writing the screener's figures. */
function useFigures() {
  const t = useT('predictScreener');
  const f = useFormat();
  return useMemo(() => {
    const chance = (p: number) => (p < 0.005 ? `<${f.percent(0.01, { maximumFractionDigits: 0 })}` : p > 0.995 ? `>${f.percent(0.99, { maximumFractionDigits: 0 })}` : f.percent(p, { maximumFractionDigits: 0 }));
    /* Signed by the figure as written: a move that rounds to 0.0 has no sign. */
    const points = (n: number) => {
      const r = Math.round(n * 10) / 10;
      return t('points', { n: `${r > 0 ? '+' : r < 0 ? '−' : ''}${f.number(Math.abs(r), { minimumFractionDigits: 1, maximumFractionDigits: 1 })}` });
    };
    /* Fractions said outright: a currency's own two would read «$1.0K» on the server and «$1K» in the browser. */
    const usd = (n: number) => f.usd(n, { notation: 'compact', minimumFractionDigits: 0, maximumFractionDigits: n >= 1_000 ? 1 : 0 });
    const cents = (n: number) => t('cents', { n: f.number(n, { minimumFractionDigits: n < 10 ? 1 : 0, maximumFractionDigits: 1 }) });
    const times = (n: number) => t('usual', { n: f.number(n, { maximumFractionDigits: n >= 10 ? 0 : 1 }) });
    const left = (ms: number) => {
      if (ms >= DAY) return t('left.days', { d: String(Math.floor(ms / DAY)), h: String(Math.floor((ms % DAY) / HOUR)) });
      if (ms >= HOUR) return t('left.hours', { h: String(Math.floor(ms / HOUR)), m: String(Math.floor((ms % HOUR) / 60_000)) });
      const sec = Math.max(0, Math.floor(ms / 1000));
      return t('left.minutes', { m: String(Math.floor(sec / 60)), s: String(sec % 60).padStart(2, '0') });
    };
    return { chance, points, usd, cents, times, left };
  }, [t, f]);
}

type Figures = ReturnType<typeof useFigures>;

/** A heat class for a move in points: strong past `strong`, soft past `soft`. */
function heat(raw: number | null, strong: number, soft: number): string {
  if (raw === null) return s.nil;
  /* Toned by the figure as written: 0.0 is flat, whichever side of it the move was. */
  const n = Math.round(raw * 10) / 10;
  if (n >= strong) return `${s.heat} ${s.upStrong}`;
  if (n >= soft) return `${s.heat} ${s.upSoft}`;
  if (n <= -strong) return `${s.heat} ${s.downStrong}`;
  if (n <= -soft) return `${s.heat} ${s.downSoft}`;
  return n > 0 ? s.up : n < 0 ? s.down : s.flat;
}

/** The row's small chart of its chance over the day, the line closed at the chance now. */
const Spark = memo(function Spark({ points, wide = false }: { points: readonly number[]; wide?: boolean }) {
  const id = `ps${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  if (points.length < 2) return <span className={s.sparkEmpty} aria-hidden="true" />;
  const w = wide ? 132 : 96;
  const h = wide ? 40 : 30;
  let min = Math.min(...points);
  let max = Math.max(...points);
  /* A day that hardly moved draws flat, never a cliff of a tenth of a point. */
  if (max - min < 0.02) {
    const mid = (max + min) / 2;
    min = mid - 0.01;
    max = mid + 0.01;
  }
  const xy = points.map((p, i) => [(i / (points.length - 1)) * w, h - 3 - ((p - min) / (max - min)) * (h - 6)] as const);
  const d = xy.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const up = points.at(-1)! >= points[0]!;
  const tone = up ? 'var(--long)' : 'var(--short)';
  const [lx, ly] = xy.at(-1)!;
  return (
    <svg className={s.spark} viewBox={`0 0 ${w} ${h}`} width={w} height={h} aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={tone} stopOpacity="0.22" />
          <stop offset="1" stopColor={tone} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${d} L${w},${h} L0,${h} Z`} fill={`url(#${id})`} />
      <path d={d} fill="none" stroke={tone} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={lx} cy={ly} r="2.4" fill={tone} />
    </svg>
  );
});

/** Until the contest starts (for sports) or until settlement (for price/rate events), ticking cleanly. */
function Countdown({ at, startsAt, skew, fig }: { at: number | null; startsAt?: number | null; skew: number; fig: Figures }) {
  const t = useT('predictScreener');
  const tp = useT('predictPro');
  const [now, setNow] = useState(() => Date.now());
  const clock = now + skew;
  const isSportLive = startsAt != null && startsAt <= clock && (at === null || at > clock);
  const target = startsAt != null && startsAt > clock ? startsAt : at;
  const left = target === null ? null : target - clock;
  const fast = left !== null && left < HOUR;
  useEffect(() => {
    if (target === null && !isSportLive) return;
    const id = setInterval(() => setNow(Date.now()), fast ? 1_000 : 30_000);
    return () => clearInterval(id);
  }, [target, isSportLive, fast]);
  if (isSportLive) return <span className={`${s.until} ${s.untilHot}`}>{tp('inspector.liveNow')}</span>;
  if (left === null) return <span className={s.nil} aria-label={t('waiting')} />;
  if (left <= 0) return <span className={s.dim}>{t('ended')}</span>;
  const label = fig.left(left);
  return (
    <span className={`${s.until} ${left < HOUR ? s.untilHot : left < DAY ? s.untilSoon : ''}`}>
      {startsAt != null && startsAt > clock ? tp('inspector.startsIn', { when: label }) : label}
    </span>
  );
}

/** A figure not read yet: a quiet shimmer where it will stand, never a dash. */
const Waiting = () => {
  const t = useT('predictScreener');
  return <span className={s.waiting} role="img" aria-label={t('waiting')} />;
};

function useRowWords() {
  const named = useSideName();
  return useCallback((r: ScreenRow) => (r.wire.leg ? named(r.wire.leg) : named(r.sideLabel)), [named]);
}

function pmEventsToWireRows(events: readonly PredictionEvent[], at: number): WireRow[] {
  const out: WireRow[] = [];
  for (const ev of events) {
    const cls = screenClass(ev.cls);
    const sub = ev.subtitle ? `Polymarket · ${ev.subtitle}` : 'Polymarket';
    for (const m of ev.markets) {
      if (!m.pm) continue;
      const bid = m.pm.bestBid;
      const ask = m.pm.bestAsk;
      const mid = m.mid ?? (bid !== null && ask !== null ? (bid + ask) / 2 : null);
      if (mid === null && bid === null && ask === null) continue;
      const depth = m.pm.liquidityUsd !== null && m.pm.liquidityUsd > 0 ? Math.min(m.pm.liquidityUsd * 0.15, 250_000) : null;
      out.push({
        key: m.yes.coin,
        event: ev.id,
        title: ev.title,
        sub,
        leg: ev.kind === 'multi' ? m.label : null,
        sides: [m.yes.label, m.no.label],
        coins: [m.yes.coin, m.no.coin],
        named: namedSides(m),
        cls,
        underlying: null,
        startsAt: ev.startsAt,
        closesAt: ev.closesAt,
        dayMid: mid,
        prevDay: m.prevDay,
        volume: m.volume,
        hourAgo: null,
        usual: null,
        spark: [],
        bid,
        ask,
        passes: [depth, depth],
        bookAt: at,
        price: null,
      });
    }
  }
  return out;
}

/**
 * `embedded` — drawn inside another page (the Predictions tab's row of boards): its title a heading of that page's section
 * (`h2`), and the page's own fields left to the page around it. `onOpenRow` opens an event in-place when embedded.
 */
export function PredictScreener({ embedded = false, onOpenRow }: { embedded?: boolean; onOpenRow?: (eventId: string, coin: string) => void } = {}) {
  const t = useT('predictScreener');
  const href = useHref();
  const phone = usePhone();
  const mounted = useMounted();
  const oddsFormat = usePredictPrefs((st) => st.oddsFormat);
  const fig = useFigures();
  const sideOf = useRowWords();

  useEffect(() => startScreen(), []);
  useEffect(() => {
    if (PREDICT_POLYMARKET !== 'off') void usePolymarket.getState().load();
  }, []);
  useEffect(() => () => holdScreenBooks([]), []);
  const wire = useScreen((st) => st.wire);
  const status = useScreen((st) => st.status);
  const skew = useScreen((st) => st.skew);
  const live = useScreen((st) => st.live);
  const pmEvents = usePredictions((st) => st.pm);
  const clock = useClock(ROWS_EVERY_MS);
  const now = Math.floor((clock + skew) / ROWS_EVERY_MS) * ROWS_EVERY_MS;

  const [pick, setPick] = useState<Pick>('all');
  const [sort, setSort] = useState<Sort | null>(null);
  const [filter, setFilter] = useState<ScreenFilter>(DEFAULT_FILTER);
  const [limit, setLimit] = useState(FIRST);
  const [hover, setHover] = useState(false);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [ai, setAi] = useState(false);
  const pro = useT('predictPro');
  const frozen = useRef<readonly string[] | null>(null);

  const pmRows = useMemo(() => (pmEvents.length > 0 ? pmEventsToWireRows(pmEvents, wire?.at ?? now) : []), [pmEvents, wire?.at, now]);
  const rows = useMemo(() => {
    if (!wire && pmRows.length === 0) return [];
    const combined = wire ? { at: wire.at, rows: pmRows.length > 0 ? [...wire.rows, ...pmRows] : wire.rows } : { at: now, rows: pmRows };
    return screenRows(combined, live, now);
  }, [wire, pmRows, live, now]);
  const filtered = useMemo(() => rows.filter((r) => passesFilter(r, filter)), [rows, filter]);
  const counts = useMemo(() => lensCounts(filtered), [filtered]);
  const order = sort ?? (pick === 'all' ? ALL_SORT : LENS_SORT[pick]);
  const sorted = useMemo(() => {
    const inPick = pick === 'all' ? filtered : filtered.filter((r) => r.lenses.has(pick));
    return sortRows(
      inPick.map((r) => ({ ...r, title: r.wire.title })),
      order,
    );
  }, [filtered, pick, order]);
  const keys = sorted.map((r) => r.key);
  if (!hover) frozen.current = null;
  else if (frozen.current === null) frozen.current = keys;
  const byKey = useMemo(() => new Map(sorted.map((r) => [r.key, r])), [sorted]);
  const ordered = heldOrder(frozen.current, keys)
    .map((k) => byKey.get(k))
    .filter((r): r is (typeof sorted)[number] => r !== undefined);
  const shown = ordered.slice(0, limit);
  const selectedRow = useMemo(() => (selectedKey ? rows.find((r) => r.key === selectedKey) ?? null : null), [rows, selectedKey]);
  const copilotCandidates = useMemo<readonly PredictAiCandidate[]>(
    () =>
      sorted.slice(0, 10).map((r) => ({
        id: r.wire.event,
        coin: r.sideCoin,
        title: r.wire.title,
        cls: r.cls,
        sideLabel: sideOf(r),
        chance: r.figures.chance,
        move1h: r.figures.move1h,
        move24h: r.figures.move24h,
        volume24h: r.figures.volume,
        surge: r.figures.surge,
        spreadCents: r.figures.spread,
        passesUsd: r.figures.passes,
        hoursLeft: r.figures.leftMs !== null ? Math.max(0, r.figures.leftMs / HOUR) : null,
        perpGapPts: r.figures.perpGap,
        ladderEligible: BOTS && !r.sideCoin.startsWith('pm:') && r.cls === 'crypto' && r.figures.leftMs !== null && r.figures.leftMs > 5 * 60_000 && r.figures.leftMs <= 26 * HOUR,
      })),
    [sorted, sideOf],
  );

  const classes = useMemo(() => SCREEN_CLASSES.filter((c) => rows.some((r) => r.cls === c && !r.figures.thin && !r.figures.quiet)), [rows]);
  const summary = useMemo(() => {
    const open = rows.filter((r) => !r.figures.thin && !r.figures.quiet);
    const volume = open.reduce((sum, r) => sum + (r.figures.volume ?? 0), 0);
    const soon = open.filter((r) => r.figures.leftMs !== null && r.figures.leftMs > 0 && r.figures.leftMs <= DAY).length;
    return { markets: open.length, volume, soon };
  }, [rows]);

  /* The books of the rows in sight, held live on the page's socket; never more than the feed's own ceiling. */
  const seen = useRef(new Set<string>());
  const [seenKey, setSeenKey] = useState('');
  const observer = useRef<IntersectionObserver | null>(null);
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const key = (e.target as HTMLElement).dataset.key;
          if (!key) continue;
          if (e.isIntersecting) seen.current.add(key);
          else seen.current.delete(key);
        }
        setSeenKey([...seen.current].sort().join(','));
      },
      { rootMargin: '120px 0px' },
    );
    observer.current = io;
    return () => io.disconnect();
  }, []);
  const watch = useCallback((el: HTMLElement | null) => {
    if (el) observer.current?.observe(el);
  }, []);
  useEffect(() => {
    const timer = setTimeout(() => holdScreenBooks(seenKey ? seenKey.split(',').filter((k) => !k.startsWith('pm:')) : []), 300);
    return () => clearTimeout(timer);
  }, [seenKey]);

  const choose = (next: Pick) => {
    setPick(next);
    setSort(null);
    setLimit(FIRST);
  };
  const press = (key: SortKey) => setSort((cur) => nextSort(cur ?? order, key));
  const toggleClass = (c: ScreenClass | 'all') =>
    setFilter((cur) => ({ ...cur, classes: c === 'all' ? [] : cur.classes.includes(c) ? cur.classes.filter((x) => x !== c) : [...cur.classes, c] }));
  const filtersOn = filter.classes.length > 0 || filter.query.trim() !== '' || filter.minVolume > 0 || filter.thin;
  /* How many of the menu's filters are on: the search stands in the row itself. */
  const filterCount = (filter.classes.length > 0 ? 1 : 0) + (filter.minVolume > 0 ? 1 : 0) + (filter.thin ? 1 : 0);
  const linkOf = (r: ScreenRow) => href(`/predictions?event=${encodeURIComponent(r.wire.event)}&${HELD_COIN_PARAM}=${encodeURIComponent(r.sideCoin)}`);
  const openRow = (r: ScreenRow, e?: { preventDefault?: () => void }) => {
    if (onOpenRow) {
      e?.preventDefault?.();
      onOpenRow(r.wire.event, r.sideCoin);
      return;
    }
    window.location.assign(linkOf(r));
  };
  const perpCol = pick === 'perp';

  /* A header that sorts by its column: a plain call, so its button keeps the focus across the table's redraws. */
  const head = (k: SortKey, label: string, { left = false }: { left?: boolean } = {}) => {
    const active = order.key === k || (k === 'move1h' && order.key === 'moved');
    return (
      <th key={k} className={left ? s.left : undefined} aria-sort={order.key === k ? (order.dir === 'asc' ? 'ascending' : 'descending') : undefined}>
        <button type="button" className={`${s.sort} ${active ? s.sortOn : ''}`} onClick={() => press(k)}>
          <span>{label}</span>
          {order.key === k && <span className={s.sortMark} aria-hidden="true">{order.dir === 'asc' ? '↑' : '↓'}</span>}
        </button>
      </th>
    );
  };

  const activeOdds = mounted ? oddsFormat : 'cents';
  const chanceCell = (r: ScreenRow) =>
    r.figures.chance !== null ? (
      <b className={s.chance}>
        {activeOdds === 'decimal' ? formatChanceDisplay(r.figures.chance, 'decimal') : fig.chance(r.figures.chance)}
      </b>
    ) : (
      <span className={s.thinTag}>{t('thinChance')}</span>
    );
  const dash = <span className={s.nil}>—</span>;
  const moveCell = (n: number | null, strong: number, soft: number) => (n === null ? (wire ? dash : <Waiting />) : <span className={heat(n, strong, soft)}>{fig.points(n)}</span>);
  const spreadCell = (r: ScreenRow) => (r.figures.spread === null ? (wire ? dash : <Waiting />) : <span className={r.figures.spread <= 1 ? s.tight : undefined}>{fig.cents(r.figures.spread)}</span>);
  const passesCell = (r: ScreenRow) => (r.figures.passes === null ? (wire ? dash : <Waiting />) : <span className={r.figures.passes >= 1_000 ? s.deep : undefined}>{fig.usd(r.figures.passes)}</span>);
  const volumeCell = (r: ScreenRow) => (
    <>
      <span className={s.num}>{r.figures.volume !== null ? fig.usd(r.figures.volume) : fig.usd(0)}</span>
      {r.figures.surge !== null && <span className={`${s.sub} ${r.figures.surge >= 2 ? s.surge : ''}`}>{fig.times(r.figures.surge)}</span>}
    </>
  );
  const perpCell = (r: ScreenRow) =>
    r.figures.perpGap === null ? (
      wire ? dash : <Waiting />
    ) : (
      <>
        <span className={heat(r.figures.perpGap, 8, 3)}>{fig.points(r.figures.perpGap)}</span>
        {r.wire.price?.model != null && <span className={s.sub}>{t('perpSays', { p: fig.chance(r.figures.side === 0 ? r.wire.price.model : 1 - r.wire.price.model) })}</span>}
      </>
    );

  const reading = !wire && status !== 'down';
  const total = sorted.length;

  return (
    <div className={`${s.shell} ${embedded ? s.embedded : ''}`}>
      <header className={s.head}>
        <div className={s.headTop}>
          <div className={s.titleRow}>
            {embedded ? <h2 className={s.h1}>{t('title')}</h2> : <h1 className={s.h1}>{t('title')}</h1>}
            <span className={`${s.status} ${status === 'down' ? s.statusOff : s.statusOn}`} role="status">
              {status === 'down' ? t('paused') : reading ? t('reading') : t('live')}
            </span>
          </div>
          <div className={s.headTools}>
            {!embedded && (
              <a className={s.back} href={href('/predictions')} aria-label={t('all')}>
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                  <path d="M10 3L5 8l5 5" />
                </svg>
                <span className={s.toolWord}>{t('all')}</span>
              </a>
            )}
            <Info label={t('info.label')} wide align="end">
              <span className={s.terms}>
                {(['chance', 'move', 'volume', 'spread', 'passes', 'left', 'perp', 'source'] as const).map((k) => (
                  <span key={k}>{rich(t(`info.${k}`), bold)}</span>
                ))}
              </span>
            </Info>
          </div>
        </div>

        {/* The markets now: three figures in one quiet row — the busiest move is the «Moving now» pick. */}
        <dl className={s.summary} aria-label={t('summary.label')}>
          <div className={s.stat}>
            <dt className={s.statLabel}>{t('summary.markets')}</dt>
            <dd className={s.statValue}>{wire ? summary.markets : <Waiting />}</dd>
          </div>
          <div className={s.stat}>
            <dt className={s.statLabel}>{t('summary.volume')}</dt>
            <dd className={s.statValue}>{wire ? fig.usd(summary.volume) : <Waiting />}</dd>
          </div>
          <div className={s.stat}>
            <dt className={s.statLabel}>{t('summary.soon')}</dt>
            <dd className={s.statValue}>{wire ? summary.soon : <Waiting />}</dd>
          </div>
        </dl>
      </header>

      <div className={s.bar}>
        <div className={s.picks} role="group" aria-label={t('lens.label')}>
          {PICKS.map((p) => (
            <button key={p} type="button" className={s.pick} data-pick={p} aria-pressed={pick === p} onClick={() => choose(p)}>
              <span>{t(`lens.${p}`)}</span>
              <span className={s.count}>{p === 'all' ? filtered.length : counts[p]}</span>
            </button>
          ))}
        </div>

        <div className={s.tools}>
          <label className={s.search}>
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <circle cx="9" cy="9" r="6" />
              <path d="M13.5 13.5L17.5 17.5" strokeLinecap="round" />
            </svg>
            <input type="search" value={filter.query} placeholder={t('search')} aria-label={t('search')} onChange={(e) => setFilter((cur) => ({ ...cur, query: e.target.value }))} />
            {filter.query && (
              <button type="button" className={s.clear} aria-label={t('clear')} onClick={() => setFilter((cur) => ({ ...cur, query: '' }))}>
                ×
              </button>
            )}
          </label>
          {/* Class, a floor of volume and the thin markets: one «Filters» button, its count when any is on. */}
          <Pop label={t('filters')} active={filterCount > 0} data="filters" button={
            <>
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                <path d="M2 4.5h12M4 8h8M6 11.5h4" />
              </svg>
              <span className={s.toolWord}>{t('filters')}</span>
              {filterCount > 0 && <span className={pp.dot}>{filterCount}</span>}
            </>
          }>
            {() => (
              <div className={s.filterPanel}>
                <span className={pp.heading}>{t('classes.label')}</span>
                <div className={s.seg} role="group" aria-label={t('classes.label')}>
                  <button type="button" aria-pressed={filter.classes.length === 0} onClick={() => toggleClass('all')}>
                    {t('classes.all')}
                  </button>
                  {classes.map((c) => (
                    <button key={c} type="button" aria-pressed={filter.classes.includes(c)} onClick={() => toggleClass(c)}>
                      {t(`classes.${c}`)}
                    </button>
                  ))}
                </div>
                <label className={s.select}>
                  <span>{t('floor')}</span>
                  <select value={filter.minVolume} onChange={(e) => setFilter((cur) => ({ ...cur, minVolume: Number(e.target.value) }))}>
                    {FLOORS.map((v) => (
                      <option key={v} value={v}>
                        {v === 0 ? t('floorAny') : `≥ ${fig.usd(v)}`}
                      </option>
                    ))}
                  </select>
                </label>
                <button type="button" className={s.toggle} aria-pressed={filter.thin} onClick={() => setFilter((cur) => ({ ...cur, thin: !cur.thin }))}>
                  <span className={s.toggleDot} aria-hidden="true" />
                  {t('thin')}
                </button>
                {filterCount > 0 && (
                  <button type="button" className={s.more} onClick={() => setFilter((cur) => ({ ...DEFAULT_FILTER, query: cur.query }))}>
                    {t('reset')}
                  </button>
                )}
              </div>
            )}
          </Pop>
          {(CopilotAiDoor || BriefAiDoor) && !reading && sorted.length > 0 && (
            <button type="button" className={`${pp.trigger} ${ai ? pp.on : ''}`} aria-expanded={ai} aria-label={pro('menu.askAi')} onClick={() => setAi((v) => !v)} data-ask-ai="">
              <span className={s.aiMark} aria-hidden="true">
                ✦
              </span>
              <span className={s.toolWord}>{pro('menu.askAi')}</span>
            </button>
          )}
        </div>
      </div>

      {/* The assistant and the market scan, open while asked for: the table stays the page's first thing. */}
      {ai && !reading && sorted.length > 0 && (
        <div className={s.aiPanel}>
          {CopilotAiDoor && (
            <CopilotAiDoor
              candidates={copilotCandidates}
              totalMarkets={summary.markets}
              compact
              onClose={() => setAi(false)}
              onOpenEvent={(eventId, coin) => {
                if (onOpenRow) onOpenRow(eventId, coin);
                else window.location.assign(href(`/predictions?event=${encodeURIComponent(eventId)}&${HELD_COIN_PARAM}=${encodeURIComponent(coin)}`));
              }}
            />
          )}
          {BriefAiDoor && (
            <BriefAiDoor
              rows={sorted}
              lens={pick}
              totalMarkets={summary.markets}
              totalVolume={summary.volume}
              onOpenEvent={(eventId, coin) => {
                if (onOpenRow) onOpenRow(eventId, coin);
                else window.location.assign(href(`/predictions?event=${encodeURIComponent(eventId)}&${HELD_COIN_PARAM}=${encodeURIComponent(coin)}`));
              }}
            />
          )}
        </div>
      )}

      {status === 'down' && (
        <p className={s.notice} role="status">
          {t('down')}
        </p>
      )}

      {reading ? (
        <div className={s.card} aria-busy="true">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className={s.skeleton} style={{ animationDelay: `${i * 80}ms` }} />
          ))}
        </div>
      ) : total === 0 ? (
        <div className={`${s.card} ${s.empty}`}>
          <p>{filtersOn && filtered.length === 0 ? t('emptyFilter') : t('emptyLens')}</p>
          {filtersOn && (
            <button type="button" className={s.more} onClick={() => setFilter(DEFAULT_FILTER)}>
              {t('reset')}
            </button>
          )}
        </div>
      ) : phone ? (
        <div className={s.cards}>
          {shown.map((r) => (
            <a key={r.key} ref={watch} data-key={r.key} className={s.mcard} href={linkOf(r)} aria-label={t('open', { name: r.wire.title })} onClick={(e) => onOpenRow && openRow(r, e)}>
              <div className={s.mTop}>
                <span className={s.mTitle}>{r.wire.title}</span>
                <span className={s.chip}>{t(`classes.${r.cls}`)}</span>
              </div>
              <div className={s.mMid}>
                <div className={s.mChance}>
                  <span className={s.side}>{sideOf(r)}</span>
                  {chanceCell(r)}
                </div>
                <Spark points={r.spark} wide />
              </div>
              <dl className={s.mFigs}>
                {/* The move the list is ordered by: the hour's under «Moving now» or a sort by it, else the day's. */}
                {order.key === 'move1h' || order.key === 'moved' ? (
                  <div>
                    <dt>{t('cols.h1')}</dt>
                    <dd>{moveCell(r.figures.move1h, 6, 2)}</dd>
                  </div>
                ) : (
                  <div>
                    <dt>{t('cols.h24')}</dt>
                    <dd>{moveCell(r.figures.move24h, 10, 3)}</dd>
                  </div>
                )}
                <div>
                  <dt>{t('cols.volume')}</dt>
                  <dd>{volumeCell(r)}</dd>
                </div>
                <div>
                  <dt>{perpCol ? t('cols.perp') : t('cols.left')}</dt>
                  <dd>{perpCol ? perpCell(r) : <Countdown at={r.wire.closesAt} startsAt={r.wire.startsAt} skew={skew} fig={fig} />}</dd>
                </div>
              </dl>
            </a>
          ))}
        </div>
      ) : (
        <div className={`${s.workSplit} ${selectedRow ? s.workSplitOpen : ''}`}>
          <div className={s.card}>
            <div className={s.meta}>
              <span>{t('shown', { shown: String(shown.length), total: String(total) })}</span>
              {hover && <span className={s.held}>{t('held')}</span>}
            </div>
            <div className={s.scroll}>
              <table className={s.table}>
                <thead>
                  <tr>
                    {head('title', t('cols.event'), { left: true })}
                    <th className={s.chartCol}>{t('cols.chart')}</th>
                    {head('chance', t('cols.chance'))}
                    {head('move1h', t('cols.h1'))}
                    {head('move24h', t('cols.h24'))}
                    {head('volume', t('cols.volume'))}
                    {head('spread', t('cols.spread'))}
                    {head('passes', t('cols.passes'))}
                    {head('left', t('cols.left'))}
                    {perpCol && head('perp', t('cols.perp'))}
                    <th className={s.goCol} aria-hidden="true" />
                  </tr>
                </thead>
                <tbody onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
                  {shown.map((r) => {
                    const to = linkOf(r);
                    const isPicked = selectedKey === r.key;
                    return (
                      <tr
                        key={r.key}
                        ref={watch}
                        data-key={r.key}
                        className={`${s.row} ${isPicked ? s.rowSelected : ''}`}
                        onClick={(e) => {
                          if ((e.target as HTMLElement).closest('a')) return;
                          setSelectedKey((cur) => (cur === r.key ? null : r.key));
                        }}
                      >
                        <td className={s.left}>
                          <div className={s.event}>
                            <a className={s.title} href={to} onClick={(e) => onOpenRow && openRow(r, e)}>
                              {r.wire.title}
                            </a>
                            <span className={s.line}>
                              <span className={s.side}>{sideOf(r)}</span>
                              {r.wire.sub && <span className={s.subTitle}>{r.wire.sub}</span>}
                            </span>
                          </div>
                        </td>
                        <td className={s.chartCol}>
                          <Spark points={r.spark} />
                        </td>
                        <td>{chanceCell(r)}</td>
                        <td>{moveCell(r.figures.move1h, 6, 2)}</td>
                        <td>{moveCell(r.figures.move24h, 10, 3)}</td>
                        <td>{volumeCell(r)}</td>
                        <td>{spreadCell(r)}</td>
                        <td>{passesCell(r)}</td>
                        <td>
                          <Countdown at={r.wire.closesAt} startsAt={r.wire.startsAt} skew={skew} fig={fig} />
                        </td>
                        {perpCol && <td>{perpCell(r)}</td>}
                        <td className={s.goCol}>
                          <a className={s.go} href={to} aria-label={t('open', { name: r.wire.title })} onClick={(e) => onOpenRow && openRow(r, e)}>
                            ↗
                          </a>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {selectedRow && (
            <PredictInspector
              row={selectedRow}
              onClose={() => setSelectedKey(null)}
              onOpenFull={(r) => openRow(r)}
            />
          )}
        </div>
      )}

      {!reading && total > limit && (
        <div className={s.moreRow}>
          <button type="button" className={s.more} onClick={() => setLimit((n) => n + FIRST)}>
            {t('more', { n: String(Math.min(FIRST, total - limit)) })}
          </button>
        </div>
      )}
    </div>
  );
}
