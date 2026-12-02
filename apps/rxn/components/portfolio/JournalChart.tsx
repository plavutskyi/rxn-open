'use client';

import '@ryntra/core/chart.css';
import { DRAWINGS_SCHEMA, drawingsKey, localKeyOf, readDrawingsFile, RyntraChart, writeDrawingsFile } from '@ryntra/core/chart';
import { ReplayClock, replaySource, type ReplaySpeed, type ReplayState } from '@ryntra/core/chart/replay';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { BookBar, BookFill } from '@/engine/journal-book';
import { CHART_CONTRACT, type Bar, type ChartSource, type HistoryPage, type TimeResolution } from '@/lib/chart/contract';
import { chartFeed } from '@/lib/chart/feed';
import { instrumentOf, LAST_BASIS, statusOf, stepAt } from '@/lib/chart/hyperliquid';
import { barsFor, chartEndOf, drawnDrawings, FRAME_MS, fillLabels, fillMarks, frameOf, fundingMarks, keepApart, lineOfDrawing, pageOf, resolutionOf, tradeDrawings, type CardFrame, type LineWords } from '@/lib/portfolio/journal-chart';
import type { DrawnLine, JournalKept } from '@/lib/portfolio/journal-kept';
import { coinWord } from '@/lib/portfolio/view';
import { useChartLang } from '../chart/lang';
import s from '../chart/chart.module.css';
import j from './journal-page.module.css';

/** The core chart's indicators, counted in a worker from this site's own file: the page allows no worker from a blob. */
const indicatorWorker = () => new Worker(new URL('../chart/indicator-worker.ts', import.meta.url), { type: 'module' });

type Session = Awaited<ReturnType<ChartSource['instrument']>>['session'];

const OFFLINE_SESSION: Session = { timezone: 'UTC', windows: [], holidays: [] };

const barOf = ([t, o, h, l, c, v]: BookBar): Bar => ({ t, o: String(o), h: String(h), l: String(l), c: String(c), v: v === undefined ? null : String(v), turnover: null, trades: null });

/** Synthetic ChartSource for Sample mode or offline trades: serves kept bars directly with zero network calls. */
function localSourceOf(kept: JournalKept, refPx: number): ChartSource {
  const sz = refPx >= 1000 ? 3 : refPx >= 50 ? 2 : 1;
  const inst = instrumentOf({ coin: kept.coin, szDecimals: sz, symbol: `${coinWord(kept.coin)}-PERP` }, refPx);
  const step = stepAt(refPx, sz);
  const st = statusOf('stale', kept.closedAt);
  return {
    contract: CHART_CONTRACT,
    instrument: async () => inst,
    history: async (request) => {
      const f = frameOf(request.resolution) ?? 'm1';
      const bars = barsFor(kept, f) ?? kept.minutes?.bars ?? [];
      const page = pageOf(bars, request.load, request.timestamp, request.limit);
      return {
        bars: page.bars.map(barOf),
        more: { forward: page.older, backward: page.newer },
        gaps: [],
        display_step: step,
        multiplier_version: null,
        status: st,
      };
    },
    subscribe: () => () => undefined,
    series: async () => [],
    seriesHistory: async () => Promise.reject(new Error('offline')),
    marks: async () => ({ marks: [], status: st }),
    book: async () => null,
  };
}

/**
 * A trade's chart in the journal: the terminal's own chart on an interactive ReplayClock — opens at the trade
 * complete, and can step/play bar-by-bar from entry to exit with fills appearing as the clock crosses them. In Sample
 * mode (or offline) it runs directly off the kept bars with zero venue requests.
 */
export default function JournalChart({
  kept,
  frame,
  entry,
  exit,
  own,
  onOwn,
  fundingWord,
  fillWord,
  words,
  label,
  range,
  offline = false,
  replayStart = null,
  replaySeq = 0,
  replaySpeed = 2,
  autoPlay = false,
  onClock,
  onReplay,
}: {
  kept: JournalKept;
  frame: CardFrame;
  entry: number | null;
  exit: number | null;
  own: readonly DrawnLine[];
  onOwn: (lines: readonly DrawnLine[]) => void;
  fundingWord: (usdc: number) => string;
  fillWord: (f: BookFill) => string;
  words: LineWords;
  label: string;
  range: Readonly<{ lo: number; hi: number }> | null;
  offline?: boolean;
  replayStart?: number | null;
  replaySeq?: number;
  replaySpeed?: ReplaySpeed;
  autoPlay?: boolean;
  onClock?: (clock: ReplayClock | null) => void;
  onReplay?: (state: ReplayState) => void;
}) {
  const lang = useChartLang();
  const base = chartFeed().source;
  const [session, setSession] = useState<Session | null>(offline ? OFFLINE_SESSION : null);
  useEffect(() => {
    if (offline) {
      setSession(OFFLINE_SESSION);
      return;
    }
    let live = true;
    void base
      .instrument(kept.coin)
      .then((i) => live && setSession(i.session))
      .catch(() => live && setSession(OFFLINE_SESSION));
    return () => {
      live = false;
    };
  }, [base, kept.coin, offline]);

  /* A page's look (its price step, its status) is the venue's: read once, then every kept page wears it. */
  const look = useRef<Promise<Pick<HistoryPage, 'display_step' | 'status'>> | null>(null);
  const ms = FRAME_MS[frame];
  /* The person's levels as they stand when the chart is made: their later changes come from the chart itself. */
  const own0 = useRef(own);
  own0.current = own;
  const onOwnRef = useRef(onOwn);
  onOwnRef.current = onOwn;
  const onClockRef = useRef(onClock);
  onClockRef.current = onClock;
  const onReplayRef = useRef(onReplay);
  onReplayRef.current = onReplay;

  const end = useMemo(() => chartEndOf(kept.openedAt, kept.closedAt, ms, Date.now()), [kept.openedAt, kept.closedAt, ms]);
  const [liveAt, setLiveAt] = useState<number>(end);

  const made = useMemo(() => {
    if (!session) return null;
    const refPx = entry ?? kept.fills[0]?.px ?? kept.minutes?.bars[0]?.[4] ?? 100;
    const source: ChartSource = offline
      ? localSourceOf(kept, refPx)
      : (() => {
          const fallbackStep = stepAt(refPx, refPx >= 1000 ? 3 : refPx >= 50 ? 2 : 1);
          const fallbackLook = { display_step: fallbackStep, status: statusOf('stale', kept.closedAt) };
          const lookOf = () =>
            (look.current ??= base
              .history({ instrument: kept.coin, resolution: { kind: 'time', unit: 'minute', span: 1 }, basis: LAST_BASIS, load: 'init', timestamp: null, limit: 2 })
              .then((p) => ({ display_step: p.display_step, status: p.status }))
              .catch(() => fallbackLook));
          const history: ChartSource['history'] = async (request, options) => {
            const f = frameOf(request.resolution);
            const bars = f ? barsFor(kept, f) : null;
            if (bars?.length) {
              const page = pageOf(bars, request.load, request.timestamp, request.limit);
              /* Older than what was kept: the venue's own, while it still serves them — the chart scrolls on into the past. */
              if (page.bars.length || FRAME_MS[f!] < 60_000) {
                const tpl = await lookOf();
                return { bars: page.bars.map(barOf), more: { forward: page.older || FRAME_MS[f!] >= 60_000, backward: page.newer }, gaps: [], display_step: tpl.display_step, multiplier_version: null, status: tpl.status };
              }
            }
            return base.history(request, options);
          };
          return new Proxy(base, {
            get(target, prop) {
              if (prop === 'history') return history;
              const v = Reflect.get(target, prop, target) as unknown;
              return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(target) : v;
            },
          }) as ChartSource;
        })();

    const step: TimeResolution = ms < 60_000 ? { kind: 'time', unit: 'second', span: 1 } : { kind: 'time', unit: 'minute', span: 1 };
    const startAt = replayStart !== null ? Math.min(end, replayStart) : end;
    try {
      const clock = new ReplayClock({ at: startAt, step, end, session, speed: replaySpeed });
      return { clock, source: replaySource(source, clock), startAt };
    } catch {
      /* A build without the chart's core has no replay: the card stands without its chart. */
      return null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- replaySpeed changes are applied via clock.setSpeed without remounting
  }, [base, kept, ms, session, offline, end, replayStart, replaySeq]);

  useEffect(() => {
    if (!made) {
      onClockRef.current?.(null);
      return;
    }
    const { clock } = made;
    onClockRef.current?.(clock);
    setLiveAt(clock.state.at);
    onReplayRef.current?.(clock.state);
    const unsub = clock.subscribe((st) => {
      setLiveAt(st.at);
      onReplayRef.current?.(st);
    });
    if (autoPlay && !clock.state.ended) clock.play();
    return () => {
      unsub();
      onClockRef.current?.(null);
      clock.dispose();
    };
  }, [made, autoPlay]);

  const fillWordRef = useRef(fillWord);
  fillWordRef.current = fillWord;
  const fundingWordRef = useRef(fundingWord);
  fundingWordRef.current = fundingWord;
  /* The volume under the candles where the bars carry it, as the terminal shows it; bars kept without one — none. */
  const kept1 = barsFor(kept, frame);
  const volume = !kept1 || kept1.some((b) => b[5] !== undefined);
  /* During active replay, reveal fills and funding payments exactly as the replay clock crosses their timestamp. */
  const visibleFills = useMemo(() => (liveAt < end ? kept.fills.filter((f) => f.t <= liveAt + ms) : kept.fills), [kept.fills, liveAt, end, ms]);
  const visibleFunding = useMemo(() => (liveAt < end ? kept.funding.filter((p) => p.t <= liveAt + ms) : kept.funding), [kept.funding, liveAt, end, ms]);
  const marks = useMemo(
    () => ({ marks: [...fillMarks(visibleFills, (f) => fillWordRef.current(f)), ...fundingMarks(visibleFunding, (u) => fundingWordRef.current(u))] }),
    [visibleFills, visibleFunding],
  );
  const wordsRef = useRef(words);
  wordsRef.current = words;

  /* The chart's drawings for this card: the trade's own lines, the ones drawn by the close, and the person's levels here. */
  const drawings = useMemo(() => {
    const series = drawingsKey(kept.coin, LAST_BASIS);
    const key = localKeyOf(null, series);
    const bars = barsFor(kept, frame) ?? kept.minutes?.bars ?? [];
    const drawn = kept.drawn ?? [];
    const snapshot = new Set(drawn.map((l) => l.id));
    const near = bars.filter(([t]) => t > kept.closedAt - 150 * ms);
    const span = range ? range.hi - range.lo : near.length ? (Math.max(...near.map((b) => b[2])) - Math.min(...near.map((b) => b[3]))) * 1.3 : null;
    const lines = tradeDrawings({ openedAt: kept.openedAt, closedAt: kept.closedAt, entry, exit, levels: kept.levels, bars, words: wordsRef.current, frameMs: ms, narrow: typeof window !== 'undefined' && window.innerWidth < 900, range });
    const file = { schema: DRAWINGS_SCHEMA, key: series, drawings: [...lines.filter((d) => d.tool !== 'text'), ...keepApart([...fillLabels(kept.fills, ms, typeof window !== 'undefined' && window.innerWidth < 900 ? 4 : 1, span), ...lines.filter((d) => d.tool === 'text')], span, ms, kept.fills.map((f) => ({ t: f.t, px: f.px }))), ...drawnDrawings(drawn, true), ...drawnDrawings(own0.current, false)], removed: {}, imported: [], foreign: [] };
    let text = writeDrawingsFile(readDrawingsFile(series, JSON.stringify(file)));
    return {
      profile: null,
      local: {
        getItem: (k: string) => (k === key ? text : null),
        setItem: (k: string, value: string) => {
          if (k !== key) return;
          text = value;
          const lines = readDrawingsFile(series, value)
            .drawings.filter((d) => !snapshot.has(d.id))
            .map(lineOfDrawing)
            .filter((l): l is DrawnLine => l !== null);
          onOwnRef.current(lines);
        },
      },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the range by its prices: a new object of the same ones draws nothing new
  }, [kept, entry, exit, frame, ms, range?.lo, range?.hi]);

  return (
    /* No mark of the last price: on a trade past, its line would read as a level or a stop. The core paints that mark in
       the up and down text colours, which nothing else of this chart uses. */
    <div className={`${s.root} ${j.chartRoot}`} data-place="journal" data-replay="" style={{ height: '100%', ['--ryntra-up-text' as string]: 'transparent', ['--ryntra-down-text' as string]: 'transparent' }}>
      <span className={s.watermark} aria-hidden="true">
        {kept.coin.includes(':') ? kept.coin.slice(kept.coin.indexOf(':') + 1) : kept.coin}
      </span>
      {lang && made && (
        <RyntraChart
          key={`${kept.id}:${frame}:${replaySeq}`}
          className={s.core}
          source={made.source}
          instrument={kept.coin}
          resolution={resolutionOf(frame)}
          lang={lang}
          label={label}
          marks={marks}
          indicatorWorker={indicatorWorker}
          drawings={drawings}
          replay={{ clock: made.clock }}
          volume={volume}
          candleType={ms < 60_000 ? 'line' : 'candles'}
          grid
        />
      )}
    </div>
  );
}
