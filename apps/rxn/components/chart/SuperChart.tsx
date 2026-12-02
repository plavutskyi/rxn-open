'use client';

import '@ryntra/core/chart.css';
import { chartWords, loadChartEngine, parseResolution, RyntraChart, resolutionKey, type ChartPriceClick, type RyntraChartApi, type RyntraChartProps } from '@ryntra/core/chart';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useT } from '@/i18n/client';
import type { ChartLevel, ChartMark, ChartSource, Resolution, TimeResolution } from '@/lib/chart/contract';
import { chartFeed } from '@/lib/chart/feed';
import { ghostMarks } from '@/lib/chart/ghosts';
import { LAST_BASIS, RESOLUTIONS, type Trade } from '@/lib/chart/hyperliquid';
import { shownLayer, shownLevels } from '@/lib/chart/layers';
import { decimal, hasPerpPanels, perpsLayersFor } from '@/lib/chart/perps-layers';
import { DEFAULT_FRAME, frameAt, modeAt, pinnedAt, tickCount, togglePin, useChartPrefs, type ChartPlace } from '@/lib/chart/prefs';
import { formatPrice, marketName } from '@/lib/market/hyperliquid';
import { useDelisted, useMarket } from '@/lib/market/store';
import { CHART_LEVELS } from '@/lib/network';
import { bigTradeUsd } from '@/lib/perps-chart/market';
import { openingMode } from '@/lib/perps-chart/thin';
import { alertPrice } from '@/lib/pwa/notes';
import { useAlerts } from '@/lib/pwa/notify';
import { EMPTY_LEVELS, useSignalLevels } from '@/lib/desklink/levels';
import { deskLadder, useDeskChart, useDeskFeed, useLadderShown } from '../scalp/desk';
import { useSpotLevel } from '../spot/Spot';
import { BigTrades } from './BigTrades';
import { ChartLayers, ChartSettings, IntervalPicker, PriceMenu, type PriceMenuRow } from './ChartControls';
import { markHush, markTags, type Root } from './draft-dom';
import { levelTagKey, type DraftTag } from './draft-lines';
import { useChartLang } from './lang';
import { LevelsButton, LevelsKeeper, useLevelLines } from './Levels';
import { TickChart, useTickFeed, type PerpPosition } from './TickChart';
import { attachTouchDrag } from './touch-drag';
import s from './chart.module.css';

// The chart's drawing engine is asked for as this code arrives, not once the chart is drawn: the candles wait for nothing.
if (typeof window !== 'undefined') void loadChartEngine().catch(() => undefined);

/** Drawings stay in this browser, a guest's or a wallet's alike, until there is a profile on a server to keep them. */
const DRAWINGS = { profile: null };

/** The core chart's indicators, counted in a worker from this site's own file: the page allows no worker from a blob. */
const indicatorWorker = () => new Worker(new URL('./indicator-worker.ts', import.meta.url), { type: 'module' });

/** An interval as the person's choice keeps it: a time (`1m`), or on Scalp a bar of a count of trades (`100T`). */
function frameOf(key: string): Resolution | null {
  const trades = tickCount(key);
  return trades !== null ? { kind: 'tick', trades } : parseResolution(key);
}

/** How often the ghosts on the candles are drawn again, at most. */
const GHOSTS_EVERY_MS = 500;

/** The market's big taker orders as the core chart's trade marks, drawn again at most twice a second. */
function useGhosts(coin: string, dayVolume: number | null): ChartMark[] {
  const trades = useRef<Trade[]>([]);
  const [heard, setHeard] = useState(0);
  // Until the market's day is read there is no threshold, and no ghost.
  const threshold = dayVolume === null ? Infinity : bigTradeUsd(dayVolume);
  useEffect(() => {
    trades.current = [];
    setHeard((n) => n + 1);
    let timer: ReturnType<typeof setTimeout> | null = null;
    const release = chartFeed().holdTrades(coin, (incoming) => {
      trades.current = [...trades.current, ...incoming].slice(-4_000);
      timer ??= setTimeout(() => {
        timer = null;
        setHeard((n) => n + 1);
      }, GHOSTS_EVERY_MS);
    });
    return () => {
      release();
      if (timer) clearTimeout(timer);
    };
  }, [coin]);
  // The same ghosts keep the same list, so the chart is not handed its marks again for nothing.
  const shown = useRef<ChartMark[]>([]);
  return useMemo(() => {
    void heard;
    const next = ghostMarks(trades.current, threshold);
    const prev = shown.current;
    const same = (a: ChartMark, b: ChartMark) => a.id === b.id && a.price === b.price && a.label === b.label;
    if (prev.length !== next.length || prev.some((m, i) => !same(m, next[i]!))) shown.current = next;
    return shown.current;
  }, [heard, threshold]);
}

/**
 * «Live» while the socket is up and the market has traded; «Stale» when it dropped — and on a market its venue delisted,
 * whose last trades are no live market; nothing before the first trade.
 */
function TickState({ coin }: { coin: string }) {
  const lang = useChartLang();
  const WORDS = chartWords(lang ?? 'en');
  const state = useTickFeed(coin)?.state ?? 'cold';
  const gone = useDelisted(coin);
  if (state === 'cold' || !lang) return null;
  const live = state === 'live' && !gone;
  return (
    <span className={`ryntra-chart__state ryntra-chart__state--${live ? 'live' : 'warn'}`} title={live ? WORDS.stateHints.live : WORDS.stateHints.stale}>
      <span className="ryntra-chart__dot" aria-hidden="true" />
      {live ? WORDS.states.live : WORDS.states.stale}
    </span>
  );
}

/**
 * Whether a market is too thin for the tick line, decided once per market from its day — when the day is first read —
 * so a market near the bound never flips between the line and the candles while it is on screen.
 */
function useThin(coin: string, dayVolume: number | null): boolean | null {
  const decided = useRef<{ coin: string; thin: boolean } | null>(null);
  // Decided while drawing, so the first frame of a thin market is already candles.
  if (decided.current?.coin !== coin && dayVolume !== null) decided.current = { coin, thin: openingMode(dayVolume) === 'candles' };
  return decided.current?.coin === coin ? decided.current.thin : null;
}

/** Every interval the chart's source serves on a market, by time and by a count of trades. */
function useFrames(source: ChartSource, coin: string): readonly Resolution[] {
  const [frames, setFrames] = useState<readonly Resolution[]>(RESOLUTIONS);
  useEffect(() => {
    let on = true;
    source
      .instrument(coin)
      .then((found) => on && setFrames(found.resolutions.filter((r) => r.kind === 'time' || r.kind === 'tick')))
      .catch(() => undefined);
    return () => {
      on = false;
    };
  }, [source, coin]);
  return frames;
}

/** The person's price alerts on a market, as levels across the candles; a replay of another day draws none. */
function useAlertLevels(coin: string, on: boolean): readonly ChartLevel[] {
  const t = useT('chart');
  const prices = useAlerts((st) => st.prices);
  return useMemo(() => (on ? prices.filter((p) => p.coin === coin).map((p) => ({ id: `alert:${p.id}`, kind: 'alert' as const, price: decimal(p.level), basis: LAST_BASIS, label: p.op === 'above' ? t('alertAbove') : t('alertBelow') })) : []), [prices, coin, on, t]);
}

/**
 * What a right click on the candles offers at its price: an order — the chart's own order menu there, through the same
 * Review as the «+» — an alert, the price itself, and the view back as it opens.
 */
function ChartMenu({ click, coin, chart, layer, live, page, orderAt, onClose }: { click: ChartPriceClick; coin: string; chart: RyntraChartApi | null; layer: ChartTrading['trading'] | null; live: boolean; page: Document; orderAt?: (price: string, entries: boolean) => boolean; onClose: () => void }) {
  const t = useT('chart');
  const asset = useMarket((st) => st.known[coin]);
  const now = useMarket((st) => alertPrice(st, coin));
  const alerts = useAlerts((st) => st.prices);
  const permission = useAlerts((st) => st.permission);
  const value = Number(click.price);
  const word = asset ? formatPrice(value, asset.szDecimals) : click.price;
  const near = live ? alerts.find((a) => a.coin === coin && Math.abs(a.level - value) <= click.near) : undefined;
  const rows: PriceMenuRow[] = [];
  if (layer) {
    rows.push({
      id: 'order',
      label: t('menu.order', { price: word }),
      why: !layer.tradable ? layer.not_tradable_reason : chart?.trade.state().lock ? t('menu.notLive') : null,
      onPick: () => {
        // With a size in the ticket the chart's order menu stands open at the price; without one, the ticket takes the price.
        if (!orderAt?.(click.price, layer.new_orders?.kinds.includes('limit') ?? false)) chart?.trade.offerAt(click.price);
      },
    });
  }
  // An alert is the market of now: a replay of another day offers none.
  if (near) rows.push({ id: 'alert', label: t('menu.removeAlert', { price: asset ? formatPrice(near.level, asset.szDecimals) : String(near.level) }), onPick: () => useAlerts.getState().removePrice(near.id) });
  else if (live && permission !== 'unsupported')
    rows.push({
      id: 'alert',
      label: t('menu.alert', { price: word }),
      why: permission === 'denied' ? t('menu.blocked') : now === null ? t('menu.reading') : null,
      onPick: () => {
        if (now !== null) void useAlerts.getState().addPrice(coin, value, now);
      },
    });
  rows.push({
    id: 'copy',
    label: t('menu.copy', { price: word }),
    done: t('menu.copied'),
    // The clipboard of the window the chart stands in: a block on another monitor has its own focus.
    onPick: async () => {
      try {
        await (page.defaultView ?? window).navigator.clipboard.writeText(click.price);
        return true;
      } catch {
        return false;
      }
    },
  });
  if (chart) rows.push({ id: 'fit', label: t('menu.reset'), sep: true, onPick: () => chart.fit() });
  return <PriceMenu x={click.clientX} y={click.clientY} rows={rows} page={page} onClose={onClose} />;
}

/** What a build that trades lays over the chart: the trading layer and what to do with its drafts (`components/trading`). */
export type ChartTrading = Partial<Pick<RyntraChartProps, 'trading' | 'onIntent' | 'onDraftMove'>>;

/**
 * Practice over the chart (`components/practice`): the paper account behind the trading layer and, on a replay,
 * the replay's clock and source — the page's, so its controls and its account are the page's too.
 */
export type ChartPractice = Readonly<{
  practice: NonNullable<RyntraChartProps['practice']>;
  replay?: Readonly<{ clock: Extract<NonNullable<RyntraChartProps['replay']>, { clock: unknown }>['clock']; source: ChartSource; generation: number }> | null;
}>;

const noPaperState = () => null;

/**
 * The position on the tick line: its entry, liquidation, TP and SL as the candles' trading layer has them —
 * the paper account's in practice, the venue's live — so a switch to Tick keeps the position's lines.
 */
function useTickPosition(trading: ChartTrading | undefined, practice: ChartPractice | undefined): PerpPosition | null {
  const executor = practice?.practice.executor ?? null;
  const subscribe = useCallback((on: () => void) => (executor ? executor.subscribe(() => on()) : () => {}), [executor]);
  const snapshot = useCallback(() => (executor ? executor.state() : null), [executor]);
  const paper = useSyncExternalStore(subscribe, snapshot, noPaperState);
  const position = executor ? (paper?.position ?? null) : (trading?.trading?.position ?? null);
  const lines = executor ? (paper?.lines ?? []) : (trading?.trading?.lines ?? []);
  return useMemo(() => {
    const size = Number(position?.size ?? 0);
    if (!position || !size) return null;
    const exit = (role: string) => {
      // An exit that stands on the position — not a bracket's leg still waiting for its entry.
      const line = lines.find((l) => l.reduce_only && l.role === role && !lines.some((x) => x.intent_id === l.intent_id && x.leg === 0));
      const at = Number(line?.trigger ?? line?.price ?? NaN);
      return Number.isFinite(at) && at > 0 ? at : null;
    };
    const num = (v: string | null | undefined) => (v != null && Number(v) > 0 ? Number(v) : null);
    return { side: size > 0 ? 'long' : 'short', entry: num(position.entry), liquidation: num(position.liquidation), tp: exit('take_profit'), sl: exit('stop_loss') };
  }, [position, lines]);
}

/**
 * The ticket's draft in this site's words: the core names a draft line «Draft · Limit sell 0.01» and a
 * level «Level: Grid stops»; a grid's end is «Grid · Upper 2,092.0» and its stop «Grid stops». The core's rows stay the
 * core's — its drag, its keys, its places — and carry the name as `data-rxn-tag` (and a line's tag its `aria-label`), which
 * `chart.module.css` shows in place of the core's words. Kept as the core draws rows again, a price moved, a row added.
 */
function useDraftTags(box: { current: HTMLDivElement | null }, tags: readonly DraftTag[] | undefined, hushNote: string | null) {
  useEffect(() => {
    const root = box.current;
    if (!root) return;
    const apply = () => {
      markTags(root as unknown as Root, tags ?? []);
      markHush(root as unknown as Root, hushNote);
    };
    apply();
    /* Kept as the core draws again: a row added, a price moved, a tag's label, a badge's words. */
    const watch = new MutationObserver(apply);
    watch.observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['data-price', 'aria-label'] });
    return () => watch.disconnect();
  }, [box, tags, hushNote]);
}

/** A replay opens on five-minute candles over its one-minute steps. */
const REPLAY_FRAME: TimeResolution = { kind: 'time', unit: 'minute', span: 5 };

/**
 * The super-chart: the core chart (`@ryntra/core/chart` 0.14.0) on Hyperliquid's candles, with the market's big trades as
 * ghosts on the candles, and the tick line one chip away — «Tick», the finest interval, before 1s. Every
 * place opens on candles and remembers what the person chose. On Scalp the chart is the scalper's (`../scalp/desk`):
 * the desk's store of trades gives it bars of a count of trades beside the intervals and the buying and selling under
 * each bar, and its keys reach it (`onReady`). The perps layers — funding, OI, last · mark · oracle — come
 * from the core through one seam (`lib/chart/perps-layers.ts`); on a build that trades, the trading layer — orders,
 * the position with its PnL and liquidation, the ticket's draft — comes in `trading` from the door to trading code. A
 * perp with a spot on Hyperliquid has the spot's price across its candles as a level labelled with the basis (through the same seam).
 *
 * One choice of interval on the bar (`IntervalPicker`), one quiet menu for the rest (`ChartSettings`: volume, funding,
 * open interest, the grid, the candles, the scale, the colours, the time zone), the drawing tools down the left, and a
 * right click on the candles for an order, an alert or the price (`ChartMenu`). All kept on this device.
 */
export function SuperChart({
  place,
  coinOverride,
  trading,
  practice,
  tools,
  levels,
  orderAt,
  own,
  aside,
  tags,
  hushNote = null,
}: {
  place: ChartPlace;
  /** Optional independent coin for extra multi-chart panes (`chart:2`..`chart:4`); defaults to header's active market. */
  coinOverride?: string;
  trading?: ChartTrading;
  practice?: ChartPractice;
  tools?: ReactNode;
  levels?: readonly ChartLevel[];
  /** The ticket takes a price, for an order the chart's own menu cannot place yet (no size in the ticket). */
  orderAt?: (price: string, entries: boolean) => boolean;
  /** The person's own buys and sells as marks, from the trading code that knows them. */
  own?: readonly ChartMark[];
  /** Over the candles, in a corner: the trading code's own word (the phone's ticket laid aside, its lines on the chart). */
  aside?: ReactNode;
  /** The ticket's draft named in this site's words over the core's rows (`draft-lines.ts`): «Grid · Upper 2,092.0», «Grid stops». */
  tags?: readonly DraftTag[];
  /**
   * The words of the one note of the core kept off a draft's lines — «Turn trading on in the ticket…», which the ticket
   * says on its own button: the badge that says them, by its words, and no other (`draft-dom.ts`).
   */
  hushNote?: string | null;
}) {
  const t = useT('chart');
  const lang = useChartLang();
  const WORDS = chartWords(lang ?? 'en');
  const selectedCoin = useMarket((st) => st.coin);
  const coin = coinOverride ?? selectedCoin;
  const dayVolume = useMarket((st) => st.ctx[coin]?.dayNtlVlm ?? null);
  const choices = useChartPrefs((st) => st.choices);
  const look = useChartPrefs((st) => st.look);
  useEffect(() => useChartPrefs.getState().load(), []);

  const picked = choices[place]?.mode;
  const mode = modeAt(choices, place);
  const thin = useThin(coin, dayVolume);
  const replay = practice?.replay ?? null;
  // A replay is candles: the tick line is the market of now.
  const shown = replay ? 'candles' : mode === 'ticks' && picked === undefined && thin === true ? 'candles' : mode;
  const frameKey = frameAt(choices, place);
  const frame = useMemo(() => frameOf(frameKey) ?? parseResolution(DEFAULT_FRAME[place])!, [frameKey, place]);
  const ghosts = useGhosts(coin, dayVolume);
  // The spot's level is the market of now: a replay of another day does not draw it; off until the person turns it on.
  const spot = useSpotLevel(coin);
  const spotLevel = replay || !look.spot ? null : spot;
  const alertLevels = useAlertLevels(coin, !replay);
  /* Cross-device synced signal levels (Desktop ↔ Web ↔ Phone) rendered live on the candles. */
  useEffect(() => useSignalLevels.getState().load(), []);
  const sigLevels = useSignalLevels((st) => st.byCoin[coin] ?? EMPTY_LEVELS);
  const signalLevelLines = useMemo<readonly ChartLevel[]>(() => {
    if (replay || sigLevels.length === 0) return [];
    return sigLevels.map((lv) => ({
      id: `signal:${lv.id}`,
      kind: 'level' as const,
      price: decimal(lv.price),
      basis: LAST_BASIS,
      label: `${lv.push ? '● ' : '★ '}${lv.label || 'LVL'}`,
    }));
  }, [replay, sigLevels]);
  /* Levels: where the price stopped, the day, the trend lines and the big orders — the market of now, so a replay
     draws none; a build without them mounts nothing of them. */
  const levelsActive = CHART_LEVELS && !replay && shown === 'candles';
  const levelLines = useLevelLines(coin, levelsActive);
  /* The chart's eye: what of the account stands over the candles, as the person left it. */
  const shownOwn = useMemo(() => shownLevels(levels, look.show), [levels, look.show]);
  const layer = trading?.trading ?? null;
  const shownTrading = useMemo(() => (trading && layer ? { ...trading, trading: shownLayer(layer, look.show) } : trading), [trading, layer, look.show]);
  const marks = useMemo(() => ({ marks: own?.length ? [...ghosts, ...own].sort((a, b) => a.t - b.t) : ghosts, levels: [...(shownOwn ?? []), ...(spotLevel ? [spotLevel] : []), ...alertLevels, ...signalLevelLines, ...levelLines] }), [ghosts, own, shownOwn, spotLevel, alertLevels, signalLevelLines, levelLines]);
  const feed = chartFeed();
  const market = marketName(coin);
  // Scalp's chart is the desk's: bars of trades and the buying and selling under the candles from its store.
  const desk = useDeskFeed(coin, place === 'scalp' && shown === 'candles');
  const footprint = useMemo(() => (desk ? { flow: desk.flow } : null), [desk]);
  const source = replay ? replay.source : (desk?.source ?? feed.source);
  const served = useFrames(source, coin);
  // A replay runs on history, and seconds have none.
  const frames = useMemo(() => (replay ? served.filter((r) => !(r.kind === 'time' && r.unit === 'second')) : served), [replay, served]);
  // A replay opens on its own interval and leaves the person's choice for live alone.
  const [replayFrame, setReplayFrame] = useState<Resolution>(REPLAY_FRAME);
  const replaying = replay?.generation ?? null;
  useEffect(() => setReplayFrame(REPLAY_FRAME), [replaying]);
  const rootBox = useRef<HTMLDivElement>(null);
  const chart = useRef<RyntraChartApi | null>(null);
  /* The Scalp view's one chart the keys trade through: the market's own, never an extra pane of another coin beside it
     (`ExtraChartBlock`), which has no trading layer and would leave Shift B / S / C / X with nothing to act on. */
  const keysChart = place === 'scalp' && coinOverride === undefined;
  const onReady = useCallback(
    (api: RyntraChartApi | null) => {
      chart.current = api;
      if (keysChart) useDeskChart.getState().setChart(api);
    },
    [keysChart],
  );
  const [click, setClick] = useState<ChartPriceClick | null>(null);
  const closeClick = useCallback(() => setClick(null), []);
  useEffect(() => setClick(null), [coin]);

  const choose = (next: Parameters<ReturnType<typeof useChartPrefs.getState>['choose']>[1]) => useChartPrefs.getState().choose(place, next);
  const tickPosition = useTickPosition(shownTrading, practice);
  /* The tick line is one market's moment: it is kept with the market it was chosen on — on this page and after a
     reload — and another market opens on the place's candles, not on a blank line. A link that names a market is chosen by
     the page a moment after the chart first stands: the chart waits for that one change (or a few seconds), once. */
  const link = useRef<string | null | undefined>(undefined);
  const [linkWaited, setLinkWaited] = useState(false);
  const linkTimedOut = useRef(false);
  const dexes = useMarket((st) => st.dexes.length);
  useEffect(() => {
    const timer = setTimeout(() => {
      linkTimedOut.current = true;
      setLinkWaited(true);
    }, 5_000);
    return () => clearTimeout(timer);
  }, []);
  // Once the venue's list is read the page settles the link in the same moment: a beat later, nothing more to wait for.
  const listed = useMarket((st) => st.assets !== null);
  useEffect(() => {
    if (!listed) return;
    const timer = setTimeout(() => setLinkWaited(true), 0);
    return () => clearTimeout(timer);
  }, [listed]);
  useEffect(() => {
    if (link.current === undefined) link.current = new URLSearchParams(location.search).get('market')?.toLowerCase() ?? null;
    // A HIP-3 link waits for its dex's markets too, however long the list took.
    const dex = link.current?.includes(':') ? link.current.slice(0, link.current.indexOf(':')) : '';
    const dexWaits = dex !== '' && !useMarket.getState().dexes.includes(dex) && !linkTimedOut.current;
    if (link.current !== null && (!linkWaited || dexWaits) && coin.toLowerCase() !== link.current) return;
    link.current = null;
    const key = `rxn.chart.tick-coin.${place}`;
    // A tick line the person chose; a view that opens on ticks by itself (Scalp) keeps its own way.
    const ticks = useChartPrefs.getState().choices[place]?.mode === 'ticks';
    let kept: string | null = null;
    try {
      kept = localStorage.getItem(key);
      if (ticks && kept === null) localStorage.setItem(key, coin);
    } catch {
      /* A device that keeps nothing keeps the choice for this visit. */
    }
    if (ticks && kept !== null && kept !== coin) useChartPrefs.getState().choose(place, { mode: 'candles', frame: DEFAULT_FRAME[place] });
  }, [coin, place, linkWaited, dexes]);
  useEffect(() => {
    // Before the choices are read, or while the link's market is still to be chosen, the coin of now is not the tick's.
    if (!useChartPrefs.getState().loaded || link.current !== null) return;
    try {
      if (picked === 'ticks') localStorage.setItem(`rxn.chart.tick-coin.${place}`, useMarket.getState().coin);
      else localStorage.removeItem(`rxn.chart.tick-coin.${place}`);
    } catch {
      /* As above. */
    }
  }, [picked, place]);
  /* Enable thumb touch-drag on movable Limit / TP / SL / Draft lines on mobile touchscreens. */
  useEffect(() => (rootBox.current ? attachTouchDrag(rootBox.current) : undefined), []);
  /* The levels' lines say their own words in place of the core's «Level: …», as the draft's do. */
  const customLevels = useMemo(() => (signalLevelLines.length ? [...signalLevelLines, ...levelLines] : levelLines), [signalLevelLines, levelLines]);
  const shownTags = useMemo(() => (customLevels.length ? [...(tags ?? []), ...customLevels.map((l) => ({ key: levelTagKey(l.kind, l.price), text: l.label ?? '' }))] : tags), [tags, customLevels]);
  useDraftTags(rootBox, shownTags, hushNote);
  /* The core draws its ladder only over a trading layer — a build that trades, or Practice — and not on a replay. */
  const ladder = replay ? null : deskLadder(place);
  useLadderShown(keysChart ? ladder !== null && shown === 'candles' && (layer !== null || practice !== undefined) : null);
  const pinned = pinnedAt(choices, place);
  const pin = (key: string) => choose({ pinned: togglePin(pinned, key) });

  return (
    <div ref={rootBox} className={s.root} data-place={place} data-mode={shown} data-practice={practice ? '' : undefined} data-replay={replay ? '' : undefined} data-theme={look.colors} data-tags={look.tags}>
      {CHART_LEVELS && <LevelsKeeper coin={coin} active={levelsActive} phone={place === 'phone'} />}
      <span className={s.watermark} aria-hidden="true">
        {market}
      </span>
      {/* The chart is drawn once it speaks the page's language (`lang.ts`): never in English first. */}
      {!lang ? null : shown === 'candles' ? (
        <RyntraChart
          key={replay ? `${place}:replay:${replay.generation}` : place}
          className={s.core}
          source={source}
          instrument={coin}
          resolution={replay ? replayFrame : frame}
          footprint={replay ? undefined : footprint}
          onReady={onReady}
          onResolutionChange={(r) => !replay && choose({ mode: 'candles', frame: resolutionKey(r) })}
          lang={lang}
          label={t('label', { market })}
          symbol={
            <>
              <IntervalPicker
                frames={frames}
                current={resolutionKey(replay ? replayFrame : frame)}
                pinned={pinned}
                tick={replay ? null : { on: false, onPick: () => choose({ mode: 'ticks' }) }}
                onPick={(r) => (replay ? setReplayFrame(r) : choose({ mode: 'candles', frame: resolutionKey(r) }))}
                onPin={pin}
              />
              {tools}
              {CHART_LEVELS && !replay && <LevelsButton />}
              {trading && <ChartLayers />}
              <ChartSettings panels={hasPerpPanels(place)} />
            </>
          }
          marks={marks}
          indicatorWorker={indicatorWorker}
          drawings={DRAWINGS}
          candleType={look.candle}
          scale={look.scale}
          volume={look.volume}
          onVolumeChange={(volume) => useChartPrefs.getState().setLook({ volume })}
          onLookChange={({ candle, scale }) => useChartPrefs.getState().setLook({ candle, scale })}
          grid={look.grid}
          timezone={look.zone ?? undefined}
          onPriceClick={place === 'phone' ? undefined : setClick}
          ladder={ladder}
          {...perpsLayersFor(coin, place, look)}
          {...shownTrading}
          {...(practice ? { practice: practice.practice, replay: replay ? { clock: replay.clock } : null } : {})}
        />
      ) : (
        <section className={s.ticks} aria-label={t('tickLine', { market })}>
          <div className={`ryntra-chart__bar ${s.bar}`} role="group" aria-label={WORDS.toolbar}>
            <IntervalPicker frames={frames} current={null} pinned={pinned} tick={{ on: true, onPick: () => undefined }} onPick={(r) => choose({ mode: 'candles', frame: resolutionKey(r) })} onPin={pin} />
            {tools}
            {trading && <ChartLayers />}
            <TickState coin={coin} />
          </div>
          <div className={s.tickStage}>
            <TickChart coin={coin} position={tickPosition} />
            <BigTrades coin={coin} />
          </div>
        </section>
      )}
      {aside && <div className={s.aside}>{aside}</div>}
      {click && shown === 'candles' && <ChartMenu click={click} coin={coin} chart={chart.current} layer={shownTrading?.trading ?? null} live={!replay} page={rootBox.current?.ownerDocument ?? document} orderAt={orderAt} onClose={closeClick} />}
    </div>
  );
}
