'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useHref, useLocale, useT } from '@/i18n/client';
import { rich } from '@/i18n/rich';
import {
  ALL_CLASSES,
  CANDLE_VIEWS,
  DEFAULT_FLOORS,
  FLOOR_STEPS,
  frameOfView,
  FRAMES,
  HOUR_MS,
  LEVEL_VIEW,
  pickRows,
  readProgress,
  samePick,
  viewsOf,
  type Floors,
  type Frame,
  type KeptPick,
  type MoverPick,
  type MoverRow,
} from '@/engine/movers';
import { NEAR_LEVEL_PCT, nearLevelOf } from '@/engine/near-level';
import type { AiBriefCandidateInput, AiBriefRequest, AiCoinBreakdown, AiCoinRequest, AiDayBrief } from '@/engine/ai-analyst';
import {
  btcCorrelationOf,
  candleSummaryOf,
  DEFAULT_PRO_FILTER,
  detectLiveSetups,
  filterProRows,
  inPlayScoreOf,
  marketPulseOf,
  nextProSort,
  PRESET_SORT,
  PRO_PRESETS,
  refMoveOf,
  sortProRows,
  squeezeSideOf,
  type AssetScope,
  type BookAnalysis,
  type ProFilter,
  type ProPreset,
  type ProRow,
  type ProSort,
  type ProSortKey,
} from '@/engine/screener-pro';
import {
  DEFAULT_STRATEGIES,
  evaluateScreenerAlerts,
  evaluateStrategy,
  type StrategyEvaluation,
} from '@/engine/strategies';
import {
  buildDayBrief,
  coinRegimeOf,
  detectFormations,
  AUTO_SCAN_OPTIONS,
  TRADING_LENSES,
  type AutoScanMinutes,
  type BriefHeadline,
  type CoinRegime,
  type FormationHit,
  type TradingLens,
} from '@/engine/workspace-day';
import { MARKET_CLASSES, type MarketClass } from '@/lib/market/classes';
import { useFavourites } from '@/lib/market/favourites';
import { startFeed } from '@/lib/market/feed';
import { formatPct, formatPrice, formatUsdCompact } from '@/lib/market/hyperliquid';
import { groupRows } from '@/lib/market/markets';
import { useMarket } from '@/lib/market/store';
import { HOURS_WEIGHT } from '@/lib/movers/day';
import { boostCoin, candlesFor, holdMovers, isRead, useMovers, type MoversHold } from '@/lib/movers/feed';
import { useFocusPlan } from '@/lib/movers/focus-plan';
import { readLocalJournalFocus, type EnrichedJournalFocus } from '@/lib/movers/journal-focus';
import { COLUMNS, useKept } from '@/lib/movers/kept';
import { FOR_SCREEN, SHARE } from '@/lib/movers/pace';
import { useScreenerAlerts, useStrategies } from '@/lib/movers/strategies';
import { sendTelegramBridgeAlert } from '@/lib/movers/telegram-bridge-client';
import { broadcastScreenerCoin, openSecondMonitorChart, subscribeDeskCoin } from '@/lib/movers/sync';
import { useWorkspacePrefs } from '@/lib/movers/workspace-prefs';
import { startAlerts as startPwaAlerts, permissionNow } from '@/lib/pwa/notify';
import { CHART_LEVELS, PRO_DESK, SCREENER_AI, TRADING } from '@/lib/network';
import type { ScreenRow } from '@/lib/screener/screen';
import { Info } from '../Info';
import { useScreenerReads, useScreenRows } from '../markets/useRows';
import { CupSignerDoor } from '../trading/door';
import { AlertsDrawer } from './AlertsDrawer';
import { CustomizeDrawer } from './CustomizeDrawer';
import { DayBriefPanel } from './DayBriefPanel';
import { FocusPlanStrip } from './FocusPlanStrip';
import { ScreenerHeatmap } from './ScreenerHeatmap';
import { ScreenerInspect } from './ScreenerInspect';
import { MenuGroup, ScreenerMenu } from './ScreenerMenu';
import { ScreenerSetups } from './ScreenerSetups';
import { ScreenerTable } from './ScreenerTable';
import { Tile, type TileRow } from './Tile';
import s from './movers.module.css';
import v from './screener-v2.module.css';

const ProChartModal = dynamic(() => import('./ProChartModal'), { ssr: false });
const TrainerStudio = dynamic(() => import('./TrainerStudio').then((m) => ({ default: m.TrainerStudio })), { ssr: false });
// The strategy drawer carries the backtest engine: it loads when the person opens it, not with the page.
const StrategyDrawer = dynamic(() => import('./StrategyDrawer').then((m) => ({ default: m.StrategyDrawer })), { ssr: false });
const CloudSyncPill = dynamic(() => import('../workspace/CloudSyncPill').then((m) => ({ default: m.CloudSyncPill })), { ssr: false });

type WorkspaceMode = 'review' | 'setups' | 'charts' | 'heatmap' | 'trainer';
type RefAnchorMode = 'off' | '1h' | '4h' | 'now';

const FIRST_TILES = 24;
const PHONE_TILES = 12;
const READS_A_MINUTE = SHARE / 24;
const HOUR_READS_A_MINUTE = (SHARE - FOR_SCREEN) / HOURS_WEIGHT;
/** The views this build offers: Near a level only where it shows levels on the chart. */
const VIEWS_HERE = viewsOf(CHART_LEVELS);
const VOL_STEPS = [0, 250_000, 1_000_000, 10_000_000, 50_000_000] as const;
/** The picks shown as chips; the rest wait in one «More» select beside them. */
const MAIN_PRESETS: readonly ProPreset[] = ['in_play', 'gainers', 'losers', 'burst', 'level'];
const MODES = ['review', 'setups', 'charts', 'heatmap', 'trainer'] as const;
/** Whether the brief stands open, on this device: it starts as one line. */
const BRIEF_OPEN_KEY = 'rxn.screener.briefOpen';

const bold = { b: (words: string) => <b>{words}</b> };
const FRAME_WORD: Readonly<Record<Frame, 'm1' | 'm5' | 'm15' | 'h1'>> = { '1m': 'm1', '5m': 'm5', '15m': 'm15', '1h': 'h1' };

function usePhone(): boolean {
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    const query = window.matchMedia('(max-width: 640px)');
    const take = () => setPhone(query.matches);
    take();
    query.addEventListener('change', take);
    return () => query.removeEventListener('change', take);
  }, []);
  return phone;
}

const roundUsd = (usd: number) => formatUsdCompact(usd).replace(/\.0+(?=[KMB])/, '');
const countWord = (n: number) => (n >= 1e3 ? `${n / 1e3}K` : String(n));

function usePickName(): (pick: MoverPick) => string {
  const t = useT('movers');
  const d = useT('desk');
  return useCallback(
    (pick: MoverPick) => {
      const parts = [t(`views.${pick.view}`)];
      if (pick.cls !== ALL_CLASSES) parts.push(d(`markets.classes.${pick.cls as MarketClass}`));
      if (pick.floors.move > 0) parts.push(t('pickMove', { n: String(pick.floors.move) }));
      if (pick.floors.volume !== DEFAULT_FLOORS.volume) parts.push(t('pickVolume', { usd: roundUsd(pick.floors.volume) }));
      if (pick.floors.trades > 0) parts.push(t('pickTrades', { count: countWord(pick.floors.trades) }));
      return parts.join(' · ');
    },
    [t, d],
  );
}

/**
 * rxn.gg/screener: unified Hyperliquid "What to Trade Today" command center.
 * Combines 4 seamless modes in one full-width Obsidian Glass workspace:
 * 1. Review (Smart Table + linked Quick-Inspect dual 1H/5m chart, on-chart levels & live l2Book walls, Focus Plan)
 * 2. Live Setups (observable real-time setup cards with charts & 6 metrics — zero fake winrates)
 * 3. Live Charts (multi-chart grid with saved picks and candle frames)
 * 4. Heatmap (squarified treemap sized by volume/OI, colored by 24h/1h/funding/NATR)
 */
export function Screener() {
  const t = useT('movers');
  const d = useT('desk');
  const locale = useLocale();
  const href = useHref();
  const phone = usePhone();
  const pickName = usePickName();

  // Synchronized 2nd-monitor popout mode (`/screener?popout=1&coin=BTC`) & deep links (`?mode=trainer&coin=BTC&strategy=...`).
  const [popoutCoin, setPopoutCoin] = useState<string | null>(null);
  const [trainerCoin, setTrainerCoin] = useState<string>('BTC');
  const [trainerStrategyId, setTrainerStrategyId] = useState<string | null>(null);
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const coinParam = sp.get('coin');
    const modeParam = sp.get('mode');
    const stratParam = sp.get('strategy');
    if (sp.get('popout') === '1') {
      setPopoutCoin(coinParam || 'BTC');
    } else {
      if (coinParam) {
        setSelectedCoin(coinParam);
        setTrainerCoin(coinParam);
      }
      if (modeParam === 'trainer' || modeParam === 'setups' || modeParam === 'charts' || modeParam === 'heatmap' || modeParam === 'review') {
        setMode(modeParam);
      }
      if (stratParam) setTrainerStrategyId(stratParam);
    }
  }, []);

  useEffect(() => startFeed(), []);
  useEffect(() => startPwaAlerts(), []);
  useEffect(() => {
    useFavourites.getState().load();
    useKept.getState().load(VIEWS_HERE);
    useFocusPlan.getState().load();
    useWorkspacePrefs.getState().load();
    useStrategies.getState().load();
    useScreenerAlerts.getState().load();
    try {
      setBriefOpenNow(window.localStorage.getItem(BRIEF_OPEN_KEY) === '1');
    } catch {
      /* Private mode: the brief starts as one line. */
    }
  }, []);
  const setBriefOpen = useCallback((open: boolean) => {
    setBriefOpenNow(open);
    try {
      window.localStorage.setItem(BRIEF_OPEN_KEY, open ? '1' : '0');
    } catch {
      /* Private mode keeps the choice for this visit only. */
    }
  }, []);

  const prefs = useWorkspacePrefs((st) => st.prefs);
  const setLens = useWorkspacePrefs((st) => st.setLens);
  const setAutoScan = useWorkspacePrefs((st) => st.setAutoScan);
  const toggleBlock = useWorkspacePrefs((st) => st.toggleBlock);
  const toggleCol = useWorkspacePrefs((st) => st.toggleCol);
  const resetLens = useWorkspacePrefs((st) => st.resetLens);

  const [mode, setMode] = useState<WorkspaceMode>('review');
  const [filter, setFilter] = useState<ProFilter>(DEFAULT_PRO_FILTER);
  const [sort, setSort] = useState<ProSort>(PRESET_SORT.in_play);
  const [refMode, setRefMode] = useState<RefAnchorMode>('off');
  const [refPinnedAt, setRefPinnedAt] = useState<number | null>(null);
  const [selectedCoin, setSelectedCoin] = useState<string | null>(null);
  const [mobileInspectOpen, setMobileInspectOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [briefOpen, setBriefOpenNow] = useState(false);
  const [setupsInspectOpen, setSetupsInspectOpen] = useState(false);
  const [customOpen, setCustomOpen] = useState(false);
  const [strategyOpen, setStrategyOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [alertSuggestedPx, setAlertSuggestedPx] = useState<number | null>(null);
  const [proChartCoin, setProChartCoin] = useState<string | null>(null);

  const strategies = useStrategies((st) => st.strategies);
  const activeStrategyId = useStrategies((st) => st.activeId);
  const onlyMatching = useStrategies((st) => st.onlyMatching);
  const setActiveStrategy = useStrategies((st) => st.setActive);
  const setOnlyMatching = useStrategies((st) => st.setOnlyMatching);

  const alertRules = useScreenerAlerts((st) => st.rules);
  const alertUnseen = useScreenerAlerts((st) => st.unseen);
  const alertToast = useScreenerAlerts((st) => st.toast);
  const alertBrowserNotify = useScreenerAlerts((st) => st.browserNotify);
  const alertTelegramNotify = useScreenerAlerts((st) => st.telegramNotify);
  const applyAlertEval = useScreenerAlerts((st) => st.applyEval);
  const dismissAlertToast = useScreenerAlerts((st) => st.dismissToast);
  const [headlines, setHeadlines] = useState<readonly BriefHeadline[]>([]);
  const [scannedAt, setScannedAt] = useState<number>(0);
  const [scanning, setScanning] = useState(false);
  const [journalFocus, setJournalFocus] = useState<EnrichedJournalFocus | null>(null);
  const [aiBriefByKey, setAiBriefByKey] = useState<Readonly<Record<string, AiDayBrief>>>({});
  const [aiBriefLoading, setAiBriefLoading] = useState(false);
  const [aiBriefError, setAiBriefError] = useState<string | null>(null);
  const [aiCoinByKey, setAiCoinByKey] = useState<Readonly<Record<string, AiCoinBreakdown>>>({});
  const [aiCoinLoading, setAiCoinLoading] = useState<string | null>(null);
  const [aiCoinError, setAiCoinError] = useState<Readonly<{ coin: string; msg: string }> | null>(null);

  // Local personal Journal Focus from closed Demo trades in this browser (100% client-side).
  useEffect(() => {
    if (popoutCoin) return;
    const refresh = () => setJournalFocus(readLocalJournalFocus());
    refresh();
    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key === 'rxn.practice.v1') refresh();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [popoutCoin]);

  // Bidirectional Scalp Desk sync: switching coin in `/desk` updates Screener's Quick-Inspect with zero echo loop.
  useEffect(() => {
    if (popoutCoin) return;
    return subscribeDeskCoin((coin) => {
      setSelectedCoin(coin);
    });
  }, [popoutCoin]);

  // Fetch localized RXN News headlines for the Day Brief & Auto-Scan.
  const scanNow = useCallback(async () => {
    setScanning(true);
    try {
      const res = await fetch(`/api/movers/news?lang=${encodeURIComponent(locale)}`);
      if (res.ok) {
        const data = (await res.json()) as { headlines?: BriefHeadline[] };
        if (Array.isArray(data.headlines)) setHeadlines(data.headlines);
      }
    } catch {
      /* News archive unavailable offline: market scan still runs cleanly. */
    } finally {
      setScannedAt(Date.now());
      setScanning(false);
    }
  }, [locale]);

  useEffect(() => {
    if (popoutCoin) return;
    void scanNow();
  }, [popoutCoin, scanNow]);

  useEffect(() => {
    if (popoutCoin || prefs.autoScanMin <= 0) return;
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') void scanNow();
    }, prefs.autoScanMin * 60_000);
    return () => clearInterval(id);
  }, [popoutCoin, prefs.autoScanMin, scanNow]);

  // Charts-grid persisted state (kept picks, columns, frame).
  const loaded = useKept((k) => k.loaded);
  const last = useKept((k) => k.last);
  const kept = useKept((k) => k.picks);
  const columns = useKept((k) => k.columns);
  const [pick, setPickNow] = useState<MoverPick>(last);
  const [frameChosen, setFrameChosen] = useState<Frame | null>(null);
  const [pages, setPages] = useState(1);
  const [filtersOpen, setFiltersOpen] = useState(false);
  useEffect(() => {
    if (loaded) setPickNow(useKept.getState().last);
  }, [loaded]);

  const setPick = (next: MoverPick) => {
    if (next.view !== pick.view) setFrameChosen(null);
    setPickNow(next);
    setPages(1);
    useKept.getState().setLast(next);
  };
  const frame = frameChosen ?? frameOfView(pick.view, phone);

  // Live stores
  const { rows } = useScreenRows();
  const favourites = useFavourites((f) => f.coins);
  const toggleStar = useFavourites((f) => f.toggle);
  const focusItems = useFocusPlan((st) => st.items);
  const toggleFocus = useFocusPlan((st) => st.toggleQuick);
  const upsertFocus = useFocusPlan((st) => st.upsert);
  const removeFocus = useFocusPlan((st) => st.remove);

  const version = useMovers((st) => st.version);
  const figures = useMovers((st) => st.figures);
  const readCount = useMovers((st) => st.readCount);
  const waiting = useMovers((st) => st.waiting);
  const socket = useMovers((st) => st.socket);
  const levels = useMovers((st) => st.levels);
  const feed = useMarket((st) => st.status);
  // Instant updates when new coins finish loading (`readCount`); throttle background live-tick full-table recomputes.
  const tableTick = Math.floor(version / 2);
  const regimeTick = Math.floor(version / 5);

  // One representative market per asset across HIP-3 venues (`groupRows`).
  const leads = useMemo(() => groupRows(rows).map((g) => g.lead), [rows]);
  const byScreenCoin = useMemo(() => new Map(leads.map((r) => [r.coin, r])), [leads]);
  const focusSet = useMemo(() => new Set(focusItems.map((i) => i.coin)), [focusItems]);
  const focusByCoin = useMemo(() => new Map(focusItems.map((i) => [i.coin, i])), [focusItems]);

  // Keep 1h move & OI Δ fresh for the top rows (uses existing screener reader).
  useScreenerReads(leads, mode === 'charts' && pick.view === 'new');

  // Market Pulse Ribbon
  const pulse = useMemo(() => marketPulseOf(leads), [leads]);
  const btcChange = pulse.btcChange;
  const now = Date.now();
  const refTimeMs =
    refMode === 'off'
      ? null
      : refMode === '1h'
        ? now - HOUR_MS
        : refMode === '4h'
          ? now - 4 * HOUR_MS
          : refPinnedAt;

  // Enriched Pro Rows (pure engine analytics)
  const proRows = useMemo((): ProRow[] => {
    const btcCandles = candlesFor('BTC', '5m');
    return leads.map((r) => {
      const f = figures[r.coin];
      const c5 = candlesFor(r.coin, '5m');
      const sum = candleSummaryOf(c5, r.price);
      const corrBtc = r.coin === 'BTC' ? 1 : btcCorrelationOf(c5, btcCandles);
      const rsVsBtc = r.change !== null && btcChange !== null ? (r.coin === 'BTC' ? 0 : r.change - btcChange) : null;
      const nearLevel = CHART_LEVELS ? nearLevelOf(levels[r.coin], r.price) : null;
      const squeeze = squeezeSideOf(r.funding);
      const refMove = refTimeMs !== null ? refMoveOf(c5, r.price, refTimeMs, 'low') : null;
      const change1h = r.change1h ?? sum.move1h;
      const inPlay = inPlayScoreOf({
        volume: r.volume,
        openInterest: r.openInterest,
        change24h: r.change,
        change1h,
        oiChange: r.oiChange,
        funding1h: r.funding,
        natr: f?.natr ?? null,
        burst: f?.burst ?? null,
        rsVsBtc,
        corrBtc,
        nearLevelPct: nearLevel?.pct ?? null,
      });
      return {
        coin: r.coin,
        symbol: r.symbol,
        name: r.name,
        cls: r.cls,
        price: r.price,
        szDecimals: r.szDecimals,
        maxLeverage: r.maxLeverage,
        change5m: sum.move5m,
        change1h,
        change24h: r.change,
        refMove,
        volume: r.volume,
        openInterest: r.openInterest,
        oiChange: r.oiChange,
        funding: r.funding,
        fundingYear: r.fundingYear,
        squeeze,
        natr: f?.natr ?? null,
        burst: f?.burst ?? null,
        trades: f?.trades ?? null,
        corrBtc,
        rsVsBtc,
        rangePos: sum.rangePos,
        dayHigh: sum.dayHigh,
        dayLow: sum.dayLow,
        avgVol5mUsd: sum.avgVol5mUsd,
        spark: sum.spark,
        nearLevel,
        inPlay,
        listedAt: r.listed?.t ?? null,
        fresh: r.fresh,
        favourite: favourites.has(r.coin),
        pinned: focusSet.has(r.coin),
      };
    });
    // `readCount` updates immediately as new markets load; `tableTick` throttles live WS recomputes across 200+ markets.
  }, [leads, figures, levels, favourites, focusSet, btcChange, refTimeMs, tableTick, readCount]);

  const proByCoin = useMemo(() => new Map(proRows.map((r) => [r.coin, r])), [proRows]);

  const filteredPro = useMemo(() => filterProRows(proRows, filter), [proRows, filter]);
  const sortedPro = useMemo(() => sortProRows(filteredPro, sort, filter.preset === 'in_play'), [filteredPro, sort, filter.preset]);
  const liveSetups = useMemo(
    () =>
      detectLiveSetups(
        proRows.filter((r) => (filter.scope === 'all' ? true : filter.scope === 'crypto' ? r.cls === 'crypto' || r.cls === null : r.cls !== 'crypto' && r.cls !== null)),
        Math.max(250_000, filter.minVolume),
        30,
      ),
    [proRows, filter.scope, filter.minVolume],
  );

  // Auto-select first active market for the desktop right inspect panel once loaded.
  const activeInspectCoin = selectedCoin && proByCoin.has(selectedCoin) ? selectedCoin : (sortedPro[0]?.coin ?? proRows[0]?.coin ?? null);
  const inspectedRow = activeInspectCoin ? (proByCoin.get(activeInspectCoin) ?? null) : null;

  // Deterministic coin regimes (Trend / Clean Grid Range / Chop Skip) & structural formations (Sweep, BOS, FVG, Level, Burst, Grid).
  const { regimes, formations } = useMemo(() => {
    const rMap = new Map<string, CoinRegime>();
    const fMap = new Map<string, readonly FormationHit[]>();
    for (const r of proRows) {
      if (r.volume < 250_000) continue;
      const c5 = candlesFor(r.coin, '5m');
      const reg = coinRegimeOf(c5, r.price, r.natr, r.funding, r.volume, r.burst);
      rMap.set(r.coin, reg);
      const fm = detectFormations(c5, r, reg);
      if (fm.length > 0) fMap.set(r.coin, fm);
    }
    return { regimes: rMap, formations: fMap };
    // Recompute structural formations immediately on new candle loads (`readCount`) or every ~5s on live ticks.
  }, [proRows, regimeTick, readCount]);

  const dayBrief = useMemo(
    () => buildDayBrief({ rows: proRows, regimes, formations, headlines, lens: prefs.lens, scannedAt }),
    [proRows, regimes, formations, headlines, prefs.lens, scannedAt],
  );

  // Active Custom Strategy evaluation across live markets (honest checklist, zero fabricated winrates).
  const activeStrategy = useMemo(
    () => (activeStrategyId ? (strategies.find((s) => s.id === activeStrategyId) ?? null) : null),
    [strategies, activeStrategyId],
  );
  const activeStrategyLabel = useMemo(() => {
    if (!activeStrategy) return null;
    const isBuiltin = activeStrategy.builtin && DEFAULT_STRATEGIES.some((d) => d.name === activeStrategy.name);
    return isBuiltin ? t(`v2.strategy.templates.${activeStrategy.name}` as Parameters<typeof t>[0]) : activeStrategy.name;
  }, [activeStrategy, t]);

  const evalStrategyTarget = activeStrategy ?? (strategyOpen ? strategies[0] ?? null : null);
  const strategyEvals = useMemo(() => {
    const map = new Map<string, StrategyEvaluation>();
    if (!evalStrategyTarget) return map;
    for (const r of proRows) {
      map.set(r.coin, evaluateStrategy(evalStrategyTarget, r, regimes.get(r.coin) ?? null, formations.get(r.coin) ?? []));
    }
    return map;
  }, [evalStrategyTarget, proRows, regimes, formations]);

  const displayPro = useMemo(() => {
    if (!activeStrategy || !onlyMatching) return sortedPro;
    return sortedPro
      .filter((r) => {
        const ev = strategyEvals.get(r.coin);
        return ev ? ev.fullMatch || ev.nearMatch : false;
      })
      .slice()
      .sort((a, b) => {
        const ea = strategyEvals.get(a.coin);
        const eb = strategyEvals.get(b.coin);
        const rankA = ea?.fullMatch ? 2 : ea?.nearMatch ? 1 : 0;
        const rankB = eb?.fullMatch ? 2 : eb?.nearMatch ? 1 : 0;
        if (rankB !== rankA) return rankB - rankA;
        if ((eb?.ratio ?? 0) !== (ea?.ratio ?? 0)) return (eb?.ratio ?? 0) - (ea?.ratio ?? 0);
        return b.inPlay - a.inPlay;
      });
  }, [sortedPro, activeStrategy, onlyMatching, strategyEvals]);

  // Live Screener Alert Evaluator (throttled every ~4s when rules are enabled).
  const lastAlertEvalRef = useRef(0);
  useEffect(() => {
    if (popoutCoin || alertRules.length === 0 || proRows.length === 0) return;
    const hasEnabled = alertRules.some((r) => r.enabled);
    if (!hasEnabled) return;
    const nowMs = Date.now();
    if (nowMs - lastAlertEvalRef.current < 4_000) return;
    lastAlertEvalRef.current = nowMs;
    const res = evaluateScreenerAlerts({
      rules: alertRules,
      rows: proRows,
      regimes,
      formations,
      strategies,
      now: nowMs,
    });
    if (res.fired.length > 0) {
      applyAlertEval(res.fired, res.nextRules);
      if (alertTelegramNotify) {
        for (const f of res.fired.slice(0, 2)) {
          void sendTelegramBridgeAlert(null, {
            kind: 'screener',
            alertKind: f.kind,
            coin: f.coin,
            symbol: f.symbol,
            value: f.value,
            ...(f.total !== undefined ? { total: f.total } : {}),
            ...(f.way !== undefined ? { way: f.way } : {}),
            ...(f.strategyName ? { label: f.strategyName } : {}),
            locale,
          });
        }
      }
      if (alertBrowserNotify && permissionNow() === 'granted' && typeof Notification !== 'undefined') {
        for (const f of res.fired.slice(0, 2)) {
          try {
            const title = `RXN · ${f.symbol}`;
            const body =
              f.kind === 'price_cross'
                ? `${f.symbol} ${f.way === 'below' ? '≤' : '≥'} ${formatPrice(f.value, f.szDecimals)}`
                : f.kind === 'near_level'
                  ? t('v2.alerts.fired.near_level', { pct: f.value.toFixed(2) })
                  : f.kind === 'volume_burst'
                    ? t('v2.alerts.fired.volume_burst', { x: f.value.toFixed(1) })
                    : f.kind === 'funding_extreme'
                      ? t('v2.alerts.fired.funding_extreme', { bps: (f.value / 100).toFixed(3) })
                      : t('v2.alerts.fired.strategy_match', { passed: String(f.value), total: String(f.total ?? f.value) });
            const n = new Notification(title, { body, tag: `rxn-screener:${f.ruleId}:${f.coin}` });
            n.onclick = () => {
              window.focus();
              setSelectedCoin(f.coin);
              n.close();
            };
          } catch {
            /* Browser blocked notification constructor outside SW. */
          }
        }
      }
    }
  }, [popoutCoin, alertRules, proRows, regimes, formations, strategies, applyAlertEval, alertBrowserNotify, alertTelegramNotify, locale, t]);

  const inspectedHeadline = useMemo(() => {
    if (!inspectedRow) return null;
    const hit = dayBrief.candidates.find((c) => c.row.coin === inspectedRow.coin)?.headline ?? null;
    if (hit) return hit;
    const cLow = inspectedRow.coin.toLowerCase();
    const sLow = inspectedRow.symbol.toLowerCase();
    return headlines.find((h) => h.market && (h.market.toLowerCase() === cLow || h.market.toLowerCase() === sLow)) ?? null;
  }, [inspectedRow, dayBrief.candidates, headlines]);

  const mapAiError = useCallback(
    (code: string | undefined, status: number) => {
      if (status === 429 || code === 'limit') return t('v2.ai.errLimit');
      if (status === 404 || status === 451 || status === 503 || code === 'unavailable' || code === 'closedHere') {
        return t('v2.ai.errUnavailable');
      }
      return t('v2.ai.errFail');
    },
    [t],
  );

  const briefAiKey = `${locale}:${prefs.lens}`;
  const activeAiBrief = aiBriefByKey[briefAiKey] ?? null;

  const askAiBrief = useCallback(async () => {
    if (!SCREENER_AI || aiBriefLoading) return;
    setBriefOpen(true);
    setAiBriefLoading(true);
    setAiBriefError(null);
    try {
      const seen = new Set<string>();
      const candInputs: AiBriefCandidateInput[] = [];
      const pushCand = (
        row: ProRow,
        reg: CoinRegime | undefined,
        fm: FormationHit | null,
        hd: BriefHeadline | null,
      ) => {
        if (candInputs.length >= 12 || seen.has(row.coin) || row.price === null || row.price <= 0) return;
        seen.add(row.coin);
        candInputs.push({
          coin: row.coin,
          symbol: row.symbol,
          price: row.price,
          change1h: row.change1h,
          change24h: row.change24h,
          rsVsBtc: row.rsVsBtc,
          volumeUsd: row.volume,
          burst: row.burst,
          natr: row.natr,
          fundingHourlyPct: row.funding !== null ? row.funding * 100 : null,
          regime: reg?.kind ?? 'chop_skip',
          fit: reg?.fit ?? 'wait_skip',
          channelLow: reg?.channelLow ?? null,
          channelHigh: reg?.channelHigh ?? null,
          channelPct: reg?.channelPct ?? null,
          formation: fm?.kind ?? null,
          formationFrame: fm?.frame ?? null,
          levelPx: fm?.levelPx ?? row.nearLevel?.price ?? null,
          invalidationPx: fm?.invalidationPx ?? null,
          inPlay: row.inPlay,
          catalyst: hd?.title ?? null,
        });
      };

      for (const c of dayBrief.candidates) {
        pushCand(c.row, c.regime, c.formation, c.headline);
      }
      for (const r of sortedPro) {
        if (candInputs.length >= 10) break;
        const cLow = r.coin.toLowerCase();
        const sLow = r.symbol.toLowerCase();
        const hd = headlines.find((h) => h.market && (h.market.toLowerCase() === cLow || h.market.toLowerCase() === sLow)) ?? null;
        pushCand(r, regimes.get(r.coin), formations.get(r.coin)?.[0] ?? null, hd);
      }
      if (candInputs.length === 0) return;

      const body: AiBriefRequest = {
        locale,
        lens: prefs.lens,
        verdict: dayBrief.verdict,
        btcPrice: pulse.btcPrice,
        btcChange24h: pulse.btcChange,
        breadthPct: pulse.breadthPct,
        advancing: pulse.advancing,
        declining: pulse.declining,
        trendingCount: dayBrief.trendingCount,
        rangeGridCount: dayBrief.rangeGridCount,
        chopCount: dayBrief.chopCount,
        candidates: candInputs,
        catalysts: dayBrief.news.slice(0, 6).map((n) => ({
          market: n.market,
          kind: n.kind ?? 'news',
          title: n.title,
        })),
      };

      const res = await fetch('/api/movers/ai-brief', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => null)) as { brief?: AiDayBrief; code?: string } | null;
      if (!res.ok || !data?.brief || typeof data.brief.headline !== 'string') {
        setAiBriefError(mapAiError(data?.code, res.status));
        return;
      }
      setAiBriefByKey((prev) => ({ ...prev, [briefAiKey]: data.brief! }));
    } catch {
      setAiBriefError(t('v2.ai.errFail'));
    } finally {
      setAiBriefLoading(false);
    }
  }, [
    aiBriefLoading,
    setBriefOpen,
    dayBrief,
    sortedPro,
    headlines,
    regimes,
    formations,
    locale,
    prefs.lens,
    pulse,
    briefAiKey,
    mapAiError,
    t,
  ]);

  const askAiCoin = useCallback(
    async (coin: string, book: BookAnalysis | null) => {
      if (!SCREENER_AI || aiCoinLoading === coin) return;
      const row = proByCoin.get(coin);
      if (!row || row.price === null || row.price <= 0) return;
      const key = `${locale}:${prefs.lens}:${coin}`;
      setAiCoinLoading(coin);
      setAiCoinError(null);
      try {
        const reg = regimes.get(coin);
        const fms = formations.get(coin) ?? [];
        const hl = levels[coin];
        const lvls =
          hl?.state === 'ok' && hl.levels.length > 0
            ? hl.levels.slice(0, 4).map((l) => ({ price: l.price, touches: l.touches }))
            : row.nearLevel
              ? [{ price: row.nearLevel.price, touches: row.nearLevel.touches }]
              : [];
        const walls = book
          ? [...book.topAsks.slice(0, 2), ...book.topBids.slice(0, 2)].map((w) => ({
              side: w.side,
              price: w.price,
              usd: w.usd,
              distPct: w.distPct,
              eatMin: w.eatMin,
            }))
          : [];
        const cLow = row.coin.toLowerCase();
        const sLow = row.symbol.toLowerCase();
        const hd =
          dayBrief.candidates.find((c) => c.row.coin === coin)?.headline ??
          headlines.find((h) => h.market && (h.market.toLowerCase() === cLow || h.market.toLowerCase() === sLow)) ??
          null;

        const body: AiCoinRequest = {
          locale,
          lens: prefs.lens,
          coin: row.coin,
          symbol: row.symbol,
          price: row.price,
          change5m: row.change5m,
          change1h: row.change1h,
          change24h: row.change24h,
          rsVsBtc: row.rsVsBtc,
          corrBtc: row.corrBtc,
          volumeUsd: row.volume,
          openInterestUsd: row.openInterest,
          burst: row.burst,
          natr: row.natr,
          fundingHourlyPct: row.funding !== null ? row.funding * 100 : null,
          squeeze: row.squeeze,
          dayLow: row.dayLow,
          dayHigh: row.dayHigh,
          rangePosPct: row.rangePos !== null ? Math.round(row.rangePos * 100) : null,
          regime: reg?.kind ?? 'chop_skip',
          fit: reg?.fit ?? 'wait_skip',
          channelLow: reg?.channelLow ?? null,
          channelHigh: reg?.channelHigh ?? null,
          channelPct: reg?.channelPct ?? null,
          formations: fms.slice(0, 4).map((f) => ({
            kind: f.kind,
            side: f.side,
            frame: f.frame,
            levelPx: f.levelPx,
            zoneLow: f.zoneLow,
            zoneHigh: f.zoneHigh,
            invalidationPx: f.invalidationPx,
          })),
          levels: lvls,
          walls,
          bidSharePct: book?.bidSharePct ?? null,
          spreadBps: book?.spreadBps ?? null,
          catalyst: hd?.title ?? null,
        };

        const res = await fetch('/api/movers/ai-coin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        const data = (await res.json().catch(() => null)) as { breakdown?: AiCoinBreakdown; code?: string } | null;
        if (!res.ok || !data?.breakdown || typeof data.breakdown.now !== 'string') {
          setAiCoinError({ coin, msg: mapAiError(data?.code, res.status) });
          return;
        }
        setAiCoinByKey((prev) => ({ ...prev, [key]: data.breakdown! }));
      } catch {
        setAiCoinError({ coin, msg: t('v2.ai.errFail') });
      } finally {
        setAiCoinLoading((cur) => (cur === coin ? null : cur));
      }
    },
    [aiCoinLoading, proByCoin, locale, prefs.lens, regimes, formations, levels, dayBrief.candidates, headlines, mapAiError, t],
  );

  const inspectedCoinJournal = useMemo(() => {
    if (!inspectedRow || !journalFocus) return null;
    return journalFocus.byCoin[inspectedRow.coin.toUpperCase()] ?? journalFocus.byCoin[inspectedRow.symbol.toUpperCase()] ?? null;
  }, [inspectedRow, journalFocus]);

  const activeCoinAiKey = activeInspectCoin ? `${locale}:${prefs.lens}:${activeInspectCoin}` : null;
  const activeCoinAi = activeCoinAiKey ? (aiCoinByKey[activeCoinAiKey] ?? null) : null;
  const activeCoinAiErr = activeInspectCoin && aiCoinError?.coin === activeInspectCoin ? aiCoinError.msg : null;

  const handleSelectCoin = useCallback((coin: string) => {
    setSelectedCoin(coin);
    setMobileInspectOpen(true);
    boostCoin(coin, CHART_LEVELS);
    broadcastScreenerCoin(coin);
  }, []);

  const handleSecondMonitor = useCallback(
    (coin: string) => {
      openSecondMonitorChart(href, coin);
    },
    [href],
  );

  const chooseLens = useCallback(
    (lens: TradingLens) => {
      setLens(lens);
      if (lens === 'scalper') {
        setFilter((prev) => ({ ...prev, preset: 'in_play' }));
        setSort(PRESET_SORT.in_play);
      } else if (lens === 'smart_money' && CHART_LEVELS) {
        setFilter((prev) => ({ ...prev, preset: 'in_play' }));
        setSort(PRESET_SORT.in_play);
      } else if (lens === 'bots') {
        setFilter((prev) => ({ ...prev, preset: 'in_play' }));
        setSort({ key: 'volume', dir: 'desc' });
      }
    },
    [setLens],
  );

  // ---------- Classic Multi-Chart Grid data ----------
  const movers = useMemo(
    (): MoverRow[] =>
      leads.map((r) => {
        const f = figures[r.coin];
        const row: MoverRow = { coin: r.coin, cls: r.cls, volume: r.volume, change: r.change, listedAt: r.listed?.t ?? null, favourite: favourites.has(r.coin), natr: f?.natr ?? null, burst: f?.burst ?? null, trades: f?.trades ?? null, read: isRead(r.coin) };
        // Near a level: how far the price stands from the market's nearest level, where the build shows levels.
        return CHART_LEVELS ? { ...row, level: nearLevelOf(levels[r.coin], r.price)?.pct ?? null, levelRead: levels[r.coin] !== undefined } : row;
      }),
    [leads, figures, favourites, readCount, levels],
  );
  const shown = useMemo(() => pickRows(movers, pick, now), [movers, pick, Math.floor(now / 5_000)]);
  const progress = readProgress(movers, pick);
  const tiles = shown.slice(0, pages * (phone ? PHONE_TILES : FIRST_TILES));

  // Decide which candles & levels the feed prioritizes across all 4 modes.
  // The list's hours are read wherever levels are on screen: Near-level view or preset, Setups, and Review or Heatmap
  // (the "In play" score counts levels too, so every row needs them, not one). The
  // inspected coin still gets its own express lane (`boostCoin`) so its chart's levels come first.
  // Read whether or not the Level column is on: the «In play» order counts levels for every row either way.
  const levelColumn = CHART_LEVELS && (mode === 'review' || mode === 'heatmap');
  const hours = (mode === 'charts' && pick.view === LEVEL_VIEW) || filter.preset === 'level' || mode === 'setups' || levelColumn;
  useEffect(() => {
    if (activeInspectCoin && !popoutCoin) boostCoin(activeInspectCoin, CHART_LEVELS);
  }, [activeInspectCoin, popoutCoin]);
  const needsCandles = mode !== 'charts' || hours || CANDLE_VIEWS.includes(pick.view) || pick.floors.trades > 0;
  const minPoolVol = mode === 'charts' ? pick.floors.volume : Math.max(250_000, filter.minVolume);
  const members = needsCandles
    ? leads
        .filter((r) => (mode === 'charts' && pick.cls !== ALL_CLASSES ? r.cls === pick.cls : true) && r.volume >= minPoolVol)
        .map((r) => r.coin)
        .sort()
        .join(',')
    : '';
  const pool = useMemo(() => {
    if (!members) return [];
    const volume = new Map(leads.map((r) => [r.coin, r.volume]));
    const sorted = members.split(',').sort((a, b) => (volume.get(b) ?? 0) - (volume.get(a) ?? 0));
    // Always prioritize BTC early so BTC correlation populates immediately across all coins.
    return sorted.includes('BTC') ? ['BTC', ...sorted.filter((c) => c !== 'BTC')] : sorted;
  }, [members]);

  const [seen, setSeen] = useState<ReadonlySet<string>>(new Set());
  const onSeen = useCallback((coin: string, on: boolean) => {
    setSeen((was) => {
      if (was.has(coin) === on) return was;
      const next = new Set(was);
      if (on) next.add(coin);
      else next.delete(coin);
      return next;
    });
  }, []);

  const visible = useMemo(() => {
    const out: string[] = [];
    const push = (c: string | null | undefined) => {
      if (c && !out.includes(c)) out.push(c);
    };
    push(activeInspectCoin);
    push('BTC');
    if (mode === 'charts') {
      const seenTiles = tiles.map((r) => r.coin).filter((c) => seen.has(c));
      const base = seenTiles.length ? seenTiles : tiles.slice(0, (phone ? 2 : columns) * 2).map((r) => r.coin);
      for (const c of base) push(c);
    } else if (mode === 'setups') {
      for (const sItem of liveSetups.slice(0, 24)) push(sItem.coin);
    } else {
      for (const r of sortedPro.slice(0, 14)) push(r.coin);
    }
    return out;
  }, [mode, activeInspectCoin, tiles, seen, phone, columns, liveSetups, sortedPro]);

  const hold = useRef<MoversHold | null>(null);
  useEffect(() => {
    const held = holdMovers();
    hold.current = held;
    return () => {
      held.release();
      hold.current = null;
    };
  }, []);
  const visibleKey = visible.join(',');
  const shownKey = (mode === 'charts' ? tiles.map((r) => r.coin) : sortedPro.slice(0, 36).map((r) => r.coin)).join(',');
  const poolKey = pool.join(',');
  const days = mode === 'charts' && pick.view === LEVEL_VIEW && pick.floors.trades > 0;
  const firstPage = phone ? PHONE_TILES : FIRST_TILES;
  useEffect(() => {
    const list = (key: string) => (key ? key.split(',') : []);
    if (CHART_LEVELS) hold.current?.want(list(visibleKey), list(shownKey), list(poolKey), mode === 'charts' && frame === '1m', { hours, days, firstPage });
    else hold.current?.want(list(visibleKey), list(shownKey), list(poolKey), frame === '1m');
  }, [visibleKey, shownKey, poolKey, frame, mode, hours, days, firstPage]);

  const classes = useMemo(() => MARKET_CLASSES.filter((c) => leads.some((r) => r.cls === c && r.volume >= pick.floors.volume)), [leads, pick.floors.volume]);
  const activeKept = kept.find((k) => samePick(k, pick)) ?? null;
  const offline = feed === 'offline' || socket === 'down';
  const raised = (pick.floors.volume !== DEFAULT_FLOORS.volume ? 1 : 0) + (pick.floors.move > 0 ? 1 : 0) + (pick.floors.trades > 0 ? 1 : 0) + (pick.cls !== ALL_CLASSES ? 1 : 0);

  const choosePreset = (preset: ProPreset) => {
    setFilter((prev) => ({ ...prev, preset }));
    setSort(PRESET_SORT[preset]);
  };

  const chooseRefAnchor = (next: RefAnchorMode) => {
    setRefMode(next);
    setRefPinnedAt(next === 'now' ? Date.now() : null);
    setSort(next === 'off' ? PRESET_SORT[filter.preset] : { key: 'refMove', dir: 'desc' });
  };

  const closeMenu = useCallback(() => setMenuOpen(false), []);
  // What differs from a first visit's settings, counted on the «More» button.
  const menuBadge =
    (mode !== 'review' ? 1 : 0) +
    (filter.scope !== 'all' ? 1 : 0) +
    (filter.minVolume !== DEFAULT_PRO_FILTER.minVolume ? 1 : 0) +
    (prefs.lens !== 'plan' ? 1 : 0) +
    (refMode !== 'off' ? 1 : 0) +
    (activeStrategy ? 1 : 0);

  // Setups mode already renders candlestick cards per setup, so it uses full width and opens Inspect on click.
  const showInspectBeside = prefs.blocks.inspect && (mode === 'review' || mode === 'heatmap');
  const splitClass = showInspectBeside ? v.split : `${v.split} ${v.splitWide}`;

  const handleOpenAlerts = useCallback((suggestedPx: number | null = null) => {
    setAlertSuggestedPx(suggestedPx);
    setAlertsOpen(true);
  }, []);

  const handleInspectFromSetups = useCallback(
    (coin: string) => {
      setSelectedCoin(coin);
      setSetupsInspectOpen(true);
      setMobileInspectOpen(true);
      boostCoin(coin, CHART_LEVELS);
      broadcastScreenerCoin(coin);
    },
    [],
  );

  if (popoutCoin) {
    const hasPopoutCandles = (candlesFor(popoutCoin, '5m')?.length ?? 0) > 0;
    const popoutAi = aiCoinByKey[`${locale}:${prefs.lens}:${popoutCoin}`] ?? null;
    return (
      <ProChartModal
        coin={popoutCoin}
        popout
        regime={hasPopoutCandles ? (regimes.get(popoutCoin) ?? null) : null}
        formation={hasPopoutCandles ? (formations.get(popoutCoin)?.[0] ?? null) : null}
        aiOn={SCREENER_AI}
        aiBreakdown={popoutAi}
        aiLoading={aiCoinLoading === popoutCoin}
        onAskAiCoin={() => void askAiCoin(popoutCoin, null)}
        onSelectCoin={setPopoutCoin}
      />
    );
  }

  const activeInspectEval = activeInspectCoin && activeStrategy ? (strategyEvals.get(activeInspectCoin) ?? null) : null;
  const setupsDrawerVisible = mode === 'setups' && setupsInspectOpen;

  const inspectPanel =
    showInspectBeside || setupsDrawerVisible ? (
      <ScreenerInspect
        row={inspectedRow}
        hourLevels={activeInspectCoin ? levels[activeInspectCoin] : undefined}
        regime={activeInspectCoin ? (regimes.get(activeInspectCoin) ?? null) : null}
        formations={activeInspectCoin ? (formations.get(activeInspectCoin) ?? []) : []}
        headline={inspectedHeadline}
        coinJournal={inspectedCoinJournal}
        strategyEval={activeInspectEval}
        strategyLabel={activeStrategyLabel}
        aiOn={SCREENER_AI}
        aiBreakdown={activeCoinAi}
        aiLoading={activeInspectCoin !== null && aiCoinLoading === activeInspectCoin}
        aiError={activeCoinAiErr}
        onAskAiCoin={activeInspectCoin ? (book) => void askAiCoin(activeInspectCoin, book) : undefined}
        onOpenAlerts={handleOpenAlerts}
        focusItem={activeInspectCoin ? (focusByCoin.get(activeInspectCoin) ?? null) : null}
        focusCount={focusItems.length}
        openMobile={setupsDrawerVisible || mobileInspectOpen}
        floatingOverlay={setupsDrawerVisible}
        onClose={() => {
          setMobileInspectOpen(false);
          setSetupsInspectOpen(false);
        }}
        onOpenProChart={setProChartCoin}
        onSecondMonitor={handleSecondMonitor}
        onSaveFocus={upsertFocus}
        onRemoveFocus={removeFocus}
      />
    ) : null;

  return (
    <div className={v.shell}>
      {TRADING && CupSignerDoor && <CupSignerDoor />}
      {/* 1. One header row: the page's name, the market's pulse, search and one «More» menu for the rest. */}
      <header className={v.cmdBar}>
        <div className={v.cmdLeft}>
          <h1 className={v.headTitle}>{t('h1')}</h1>
          {mode !== 'review' && (
            <button type="button" className={v.backPill} onClick={() => setMode('review')} data-testid="screener-back">
              <span aria-hidden="true">←</span>
              <span>{t('v2.modes.review')}</span>
            </button>
          )}
        </div>

        {prefs.blocks.pulse && (
          <section className={v.headPulse} aria-label={t('v2.pulse.label')}>
            {pulse.btcPrice !== null && (
              <button type="button" className={v.pulseBtn} onClick={() => handleSelectCoin('BTC')}>
                <span>BTC</span>
                <b>{formatPrice(pulse.btcPrice, 5)}</b>
                {pulse.btcChange !== null && <span className={pulse.btcChange >= 0 ? v.up : v.down}>{formatPct(pulse.btcChange)}</span>}
              </button>
            )}
            {pulse.ethPrice !== null && (
              <button type="button" className={`${v.pulseBtn} ${v.hideMobile}`} onClick={() => handleSelectCoin('ETH')}>
                <span>ETH</span>
                <b>{formatPrice(pulse.ethPrice, 4)}</b>
                {pulse.ethChange !== null && <span className={pulse.ethChange >= 0 ? v.up : v.down}>{formatPct(pulse.ethChange)}</span>}
              </button>
            )}
            {pulse.breadthPct !== null && (
              <span className={v.pulseItem} title={t('v2.pulse.breadthTitle')}>
                <span className={v.breadthBar} aria-hidden="true">
                  <i className={v.breadthFill} style={{ width: `${pulse.breadthPct}%` }} />
                </span>
                <b className={v.up}>{pulse.advancing}↑</b>
                <b className={v.down}>{pulse.declining}↓</b>
              </span>
            )}
          </section>
        )}

        <div className={v.cmdTools}>
          {mode !== 'charts' && mode !== 'trainer' && (
            <div className={v.searchWrap}>
              <svg className={v.searchIcon} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <circle cx="9" cy="9" r="6" />
                <path d="M13.5 13.5L17.5 17.5" strokeLinecap="round" />
              </svg>
              <input
                type="search"
                className={v.searchInput}
                value={filter.query}
                onChange={(e) => setFilter((prev) => ({ ...prev, query: e.target.value }))}
                placeholder={t('v2.searchPlaceholder')}
                aria-label={t('v2.searchPlaceholder')}
              />
              {filter.query && (
                <button type="button" className={v.searchClear} onClick={() => setFilter((prev) => ({ ...prev, query: '' }))} aria-label={t('v2.alerts.clearLog')}>
                  ×
                </button>
              )}
            </div>
          )}

          <ScreenerMenu open={menuOpen} onToggle={() => setMenuOpen((x) => !x)} onClose={closeMenu} badge={menuBadge} hot={alertUnseen > 0}>
            <MenuGroup label={t('v2.menu.view')}>
              <div className={v.seg} role="tablist" aria-label={t('v2.modes.label')}>
                {MODES.map((m) => (
                  <button
                    key={m}
                    type="button"
                    role="tab"
                    data-mode={m}
                    className={v.segBtn}
                    aria-selected={mode === m}
                    aria-pressed={mode === m}
                    onClick={() => {
                      if (m === 'trainer' && activeInspectCoin) setTrainerCoin(activeInspectCoin);
                      setMode(m);
                      setMenuOpen(false);
                    }}
                  >
                    {t(`v2.modes.${m}`)}
                  </button>
                ))}
              </div>
            </MenuGroup>

            {mode !== 'charts' && mode !== 'trainer' && (
              <MenuGroup label={t('classesLabel')}>
                <div className={v.seg} role="group" aria-label={t('classesLabel')}>
                  {(['all', 'crypto', 'tradfi'] as const).map((sc: AssetScope) => (
                    <button key={sc} type="button" className={v.segBtn} aria-pressed={filter.scope === sc} onClick={() => setFilter((prev) => ({ ...prev, scope: sc }))}>
                      {t(`v2.scope.${sc}`)}
                    </button>
                  ))}
                </div>
                <label className={v.selectPill}>
                  <span>{t('floors.volume')}</span>
                  <select value={filter.minVolume} onChange={(e) => setFilter((prev) => ({ ...prev, minVolume: Number(e.target.value) }))}>
                    {VOL_STEPS.map((vol) => (
                      <option key={vol} value={vol}>
                        {vol === 0 ? t('floors.any') : roundUsd(vol)}
                      </option>
                    ))}
                  </select>
                </label>
              </MenuGroup>
            )}

            {mode !== 'trainer' && (
              <MenuGroup label={t('v2.lens.label')}>
                <div className={v.lensBar} role="group" aria-label={t('v2.lens.label')}>
                  {TRADING_LENSES.map((ln) => (
                    <button key={ln} type="button" className={v.lensBtn} data-lens={ln} aria-pressed={prefs.lens === ln} onClick={() => chooseLens(ln)}>
                      {t(`v2.lens.${ln}`)}
                    </button>
                  ))}
                </div>
              </MenuGroup>
            )}

            {mode === 'review' && (
              <MenuGroup label={t('v2.ref.label')}>
                <label className={v.selectPill} title={t('v2.ref.title')}>
                  <select value={refMode} onChange={(e) => chooseRefAnchor(e.target.value as RefAnchorMode)} aria-label={t('v2.ref.label')}>
                    <option value="off">{t('v2.ref.none')}</option>
                    <option value="1h">{t('v2.ref.h1')}</option>
                    <option value="4h">{t('v2.ref.h4')}</option>
                    <option value="now">{t('v2.ref.now')}</option>
                  </select>
                </label>
              </MenuGroup>
            )}

            {mode !== 'charts' && mode !== 'trainer' && (
              <MenuGroup label={t('v2.brief.title')}>
                <label className={v.menuCheck}>
                  <input type="checkbox" checked={prefs.blocks.brief} onChange={() => toggleBlock('brief')} />
                  <span>{t('v2.custom.block.brief')}</span>
                </label>
                {prefs.blocks.brief && (
                  <label className={v.selectPill}>
                    <span>{t('v2.brief.autoLabel')}</span>
                    <select value={prefs.autoScanMin} onChange={(e) => setAutoScan(Number(e.target.value) as AutoScanMinutes)}>
                      {AUTO_SCAN_OPTIONS.map((m) => (
                        <option key={m} value={m}>
                          {m === 0 ? t('v2.brief.manual') : t('v2.brief.everyMin', { n: String(m) })}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </MenuGroup>
            )}

            {mode !== 'charts' && (
              <MenuGroup label={t('v2.menu.tools')}>
                <button
                  type="button"
                  className={`${v.menuTool} ${activeStrategy ? v.menuToolOn : ''}`}
                  onClick={() => {
                    setMenuOpen(false);
                    setStrategyOpen(true);
                  }}
                  title={t('v2.strategy.title')}
                  data-testid="screener-strategy-btn"
                >
                  <span aria-hidden="true">⚑</span>
                  <span>{activeStrategy && activeStrategyLabel ? activeStrategyLabel : t('v2.strategy.btnShort')}</span>
                </button>
                <button
                  type="button"
                  className={`${v.menuTool} ${alertUnseen > 0 ? v.menuToolOn : ''}`}
                  onClick={() => {
                    setMenuOpen(false);
                    handleOpenAlerts(null);
                  }}
                  data-testid="screener-alerts-btn"
                >
                  <span aria-hidden="true">🔔</span>
                  <span>{t('v2.alerts.title')}</span>
                  {alertUnseen > 0 && <span className={v.alertBadge}>{alertUnseen}</span>}
                </button>
                {mode !== 'trainer' && (
                  <button
                    type="button"
                    className={v.menuTool}
                    onClick={() => {
                      setMenuOpen(false);
                      setCustomOpen(true);
                    }}
                    title={t('v2.custom.title')}
                  >
                    <span aria-hidden="true">⚙</span>
                    <span>{t('v2.custom.btn')}</span>
                  </button>
                )}
                {PRO_DESK && <CloudSyncPill />}
              </MenuGroup>
            )}
          </ScreenerMenu>

          {mode !== 'trainer' && customOpen && (
            <div className={`${v.customAnchor} ${v.customAt}`}>
              <CustomizeDrawer
                open={customOpen}
                prefs={prefs}
                showLevelsCol={CHART_LEVELS}
                onToggleBlock={toggleBlock}
                onToggleCol={toggleCol}
                onReset={resetLens}
                onClose={() => setCustomOpen(false)}
              />
            </div>
          )}

          <span className={`${v.statusDot} ${offline ? v.statusWarn : v.statusLive}`}>{offline ? t('paused') : t('live')}</span>
          <Info label={t('info.label')} wide align="end">
            <span className={s.terms}>
              {prefs.blocks.pulse && (
                <span className={v.pulseFigures}>
                  <span>{t('v2.pulse.vol24h')}</span>
                  <b>{formatUsdCompact(pulse.totalVolume)}</b>
                  <span>{t('v2.pulse.oi')}</span>
                  <b>{formatUsdCompact(pulse.totalOi)}</b>
                  {pulse.hottestFunding && (
                    <>
                      <span title={t('v2.pulse.squeezeTitle')}>{t('v2.pulse.squeeze')}</span>
                      <b>
                        {pulse.hottestFunding.symbol}{' '}
                        <span className={pulse.hottestFunding.funding < 0 ? v.up : v.down}>{formatPct(pulse.hottestFunding.funding * 100, 3)} {d('funding.perHour')}</span>
                      </b>
                    </>
                  )}
                </span>
              )}
              {(['change', 'burst', 'natr', 'trades'] as const).map((k) => (
                <span key={k}>{rich(t(`info.${k}`), bold)}</span>
              ))}
              {CHART_LEVELS && <span>{rich(t('info.level', { pct: String(NEAR_LEVEL_PCT) }), bold)}</span>}
              <span>{rich(t('info.source'), bold)}</span>
            </span>
          </Info>
        </div>
      </header>

      {/* 2. The brief as one line (its verdict and the markets it names); «Details» opens the cards and catalysts. */}
      {prefs.blocks.brief && mode !== 'charts' && mode !== 'trainer' && (
        <DayBriefPanel
          brief={dayBrief}
          lens={prefs.lens}
          compact={!briefOpen}
          scanning={scanning}
          selectedCoin={activeInspectCoin}
          journalFocus={journalFocus}
          aiOn={SCREENER_AI}
          aiBrief={activeAiBrief}
          aiLoading={aiBriefLoading}
          aiError={aiBriefError}
          onAskAiBrief={() => void askAiBrief()}
          onScanNow={() => void scanNow()}
          onToggleCompact={() => setBriefOpen(!briefOpen)}
          onSelectCoin={handleSelectCoin}
          onToggleFocus={toggleFocus}
          onOpenProChart={setProChartCoin}
          onSecondMonitor={handleSecondMonitor}
          onHide={() => toggleBlock('brief')}
        />
      )}

      {/* 3. Today's Focus Plan Strip (when 1–5 coins pinned) */}
      {prefs.blocks.focus && mode !== 'trainer' && (
        <FocusPlanStrip
          items={focusItems}
          byCoin={proByCoin}
          selectedCoin={activeInspectCoin}
          onSelect={handleSelectCoin}
          onRemove={removeFocus}
        />
      )}

      {offline && (
        <p className={s.offline} role="status" data-offline>
          {t('offline')}
        </p>
      )}

      {/* 4. Mode Body */}
      {mode === 'review' && (
        <>
          <div className={v.presetsRow} role="group" aria-label={t('picksLabel')}>
            {MAIN_PRESETS.filter((p) => p !== 'level' || CHART_LEVELS).map((p) => (
              <button key={p} type="button" data-preset={p} className={v.presetBtn} aria-pressed={filter.preset === p} onClick={() => choosePreset(p)}>
                <span>{t(`v2.presets.${p}`)}</span>
              </button>
            ))}
            <label className={`${v.presetMore} ${MAIN_PRESETS.includes(filter.preset) ? '' : v.presetMoreOn}`}>
              <select
                value={MAIN_PRESETS.includes(filter.preset) ? '' : filter.preset}
                onChange={(e) => e.target.value && choosePreset(e.target.value as ProPreset)}
                aria-label={t('v2.menu.btn')}
                data-testid="screener-preset-more"
              >
                <option value="" disabled>
                  {t('v2.menu.btn')}
                </option>
                {PRO_PRESETS.filter((p) => !MAIN_PRESETS.includes(p)).map((p) => (
                  <option key={p} value={p} data-preset={p}>
                    {t(`v2.presets.${p}`)}
                  </option>
                ))}
              </select>
            </label>

            {activeStrategy && (
              <button
                type="button"
                className={`${v.presetBtn} ${v.presetStrategyBtn}`}
                aria-pressed={onlyMatching}
                onClick={() => setOnlyMatching(!onlyMatching)}
                data-testid="strategy-only-btn"
              >
                <span>⚑ {t('v2.strategy.onlyMine')}</span>
              </button>
            )}

            {refMode !== 'off' && (
              <button type="button" className={v.presetBtn} aria-pressed title={t('v2.ref.title')} onClick={() => chooseRefAnchor('off')}>
                <span>{refMode === '1h' ? t('v2.ref.h1') : refMode === '4h' ? t('v2.ref.h4') : t('v2.ref.now')}</span>
                <span className={v.presetChipX} aria-hidden="true">
                  ×
                </span>
              </button>
            )}
          </div>

          <div className={splitClass}>
            <ScreenerTable
              rows={displayPro}
              sort={sort}
              selectedCoin={activeInspectCoin}
              refActive={refMode !== 'off'}
              showLevelsCol={CHART_LEVELS}
              cols={prefs.cols}
              regimes={regimes}
              formations={formations}
              strategyEvals={activeStrategy ? strategyEvals : undefined}
              onSort={(key: ProSortKey) => setSort((cur) => nextProSort(cur, key))}
              onSelect={handleSelectCoin}
              onToggleFocus={toggleFocus}
              onToggleStar={toggleStar}
            />
            {inspectPanel}
          </div>
        </>
      )}

      {mode === 'setups' && (
        <>
          <ScreenerSetups
            setups={liveSetups}
            pinnedCoins={focusSet}
            onInspect={handleInspectFromSetups}
            onToggleFocus={toggleFocus}
          />
          {inspectPanel}
        </>
      )}

      {mode === 'heatmap' && (
        <div className={splitClass}>
          <ScreenerHeatmap rows={filteredPro} selectedCoin={activeInspectCoin} onSelect={handleSelectCoin} />
          {inspectPanel}
        </div>
      )}

      {mode === 'trainer' && (
        <TrainerStudio
          coins={sortedPro.map((r) => r.coin)}
          initialCoin={trainerCoin || activeInspectCoin || 'BTC'}
          initialStrategyId={trainerStrategyId ?? activeStrategyId}
          onSelectCoin={(c) => {
            setTrainerCoin(c);
            setSelectedCoin(c);
          }}
        />
      )}

      {mode === 'charts' && (
        <div className={s.screener}>
          <div className={s.picks} role="group" aria-label={t('picksLabel')}>
            {VIEWS_HERE.map((view) => (
              <button key={view} type="button" data-view={view} className={s.pickTab} aria-pressed={!activeKept && pick.view === view} onClick={() => setPick({ ...pick, view })}>
                {t(`views.${view}`)}
              </button>
            ))}
            {kept.length > 0 && <span className={s.pickSep} aria-hidden="true" />}
            {kept.map((k: KeptPick) => (
              <span key={k.id} className={s.keptTab}>
                <button type="button" data-kept={k.id} className={`${s.pickTab} ${s.mine}`} aria-pressed={activeKept?.id === k.id} onClick={() => setPick({ view: k.view, cls: k.cls, floors: k.floors })}>
                  ★ {pickName(k)}
                </button>
                <button type="button" className={s.unkeep} aria-label={t('remove', { name: pickName(k) })} onClick={() => useKept.getState().remove(k.id)}>
                  ×
                </button>
              </span>
            ))}
            {!activeKept && (
              <button type="button" data-save className={`${s.pickTab} ${s.save}`} title={kept.length >= 8 ? t('saveFull') : t('saveTitle')} disabled={kept.length >= 8} onClick={() => useKept.getState().save(pick)}>
                + {t('save')}
              </button>
            )}
          </div>

          <div className={s.filters}>
            <button type="button" className={`${s.filtersButton} ${raised > 0 ? s.on : ''}`} aria-expanded={filtersOpen} onClick={() => setFiltersOpen((o) => !o)}>
              {t('filters')}
              {raised > 0 && <b>{raised}</b>}
            </button>
            <div className={s.classes} role="group" aria-label={t('classesLabel')}>
              <button type="button" className={s.chip} aria-pressed={pick.cls === ALL_CLASSES} onClick={() => setPick({ ...pick, cls: ALL_CLASSES })}>
                {d('markets.all')}
              </button>
              {classes.map((c) => (
                <button key={c} type="button" className={s.chip} aria-pressed={pick.cls === c} onClick={() => setPick({ ...pick, cls: c })}>
                  {d(`markets.classes.${c}`)}
                </button>
              ))}
            </div>
            <div className={`${s.floorRow} ${filtersOpen ? s.floorRowOpen : ''}`}>
              <FloorSelect name="volume" floors={pick.floors} onChange={(floors) => setPick({ ...pick, floors })} />
              <FloorSelect name="move" floors={pick.floors} onChange={(floors) => setPick({ ...pick, floors })} />
              <FloorSelect name="trades" floors={pick.floors} onChange={(floors) => setPick({ ...pick, floors })} />
              <span className={s.spacer} />
              <span className={s.seg} role="group" aria-label={t('frameLabel')}>
                {FRAMES.map((f) => (
                  <button key={f} type="button" aria-pressed={frame === f} onClick={() => setFrameChosen(f)}>
                    {t(`frames.${FRAME_WORD[f]}`)}
                  </button>
                ))}
              </span>
              <span className={`${s.seg} ${s.columns}`} role="group" aria-label={t('columnsLabel')}>
                {COLUMNS.map((c) => (
                  <button key={c} type="button" aria-pressed={columns === c} onClick={() => useKept.getState().setColumns(c)}>
                    {c}
                  </button>
                ))}
              </span>
            </div>
          </div>

          <Counting progress={progress} waiting={waiting} unread={tiles.filter((r) => !r.read).length} perMinute={pick.view === LEVEL_VIEW ? HOUR_READS_A_MINUTE : READS_A_MINUTE} />

          {tiles.length > 0 ? (
            <div className={s.grid} style={{ ['--cols' as string]: String(columns) }}>
              {tiles.map((r) => {
                const row = byScreenCoin.get(r.coin);
                return row ? (
                  <Tile
                    key={r.coin}
                    row={tileOf(row)}
                    frame={frame}
                    onSeen={onSeen}
                    level={pick.view === LEVEL_VIEW ? nearLevelOf(levels[r.coin], row.price) : undefined}
                    onExpand={setProChartCoin}
                  />
                ) : null;
              })}
            </div>
          ) : (
            <div className={s.empty} data-empty>
              <p>{!progress.whole ? t('emptyCounting') : pick.view === 'favourites' && favourites.size === 0 ? t('emptyFavourites') : pick.view === LEVEL_VIEW && raised === 0 ? t('emptyLevel', { pct: String(NEAR_LEVEL_PCT) }) : t('emptyTitle')}</p>
              {progress.whole && raised > 0 && (
                <button type="button" className={s.reset} onClick={() => setPick({ ...pick, cls: ALL_CLASSES, floors: DEFAULT_FLOORS })}>
                  {t('floors.reset')}
                </button>
              )}
            </div>
          )}

          {shown.length > tiles.length && (
            <button type="button" className={s.more} onClick={() => setPages((n) => n + 1)}>
              {t('more')}
            </button>
          )}
        </div>
      )}

      {strategyOpen && (
        <StrategyDrawer
          open={strategyOpen}
          evaluations={strategyEvals}
          coins={sortedPro.map((r) => r.coin)}
          selectedCoin={activeInspectCoin}
          volumesByCoin={Object.fromEntries(sortedPro.map((r) => [r.coin, r.volume]))}
          onClose={() => setStrategyOpen(false)}
          onApplyFilter={(id) => {
            setActiveStrategy(id);
            setOnlyMatching(true);
            setMode('review');
            setStrategyOpen(false);
          }}
          onOpenTrainer={(c, sid) => {
            setTrainerCoin(c);
            setTrainerStrategyId(sid);
            setSelectedCoin(c);
            setMode('trainer');
          }}
        />
      )}

      <AlertsDrawer
        open={alertsOpen}
        coinRow={inspectedRow}
        suggestedLevel={alertSuggestedPx}
        onClose={() => setAlertsOpen(false)}
        onSelectCoin={(coin) => {
          handleSelectCoin(coin);
          if (mode === 'charts') setMode('review');
        }}
      />

      {alertToast && (
        <div className={v.alertToast} role="status" data-testid="screener-alert-toast">
          <span>🔔</span>
          <div className={v.alertToastBody}>
            <b>{alertToast.symbol}</b>
            <span>
              {alertToast.kind === 'price_cross'
                ? `${alertToast.way === 'below' ? '≤' : '≥'} ${formatPrice(alertToast.value, alertToast.szDecimals)}`
                : alertToast.kind === 'near_level'
                  ? t('v2.alerts.fired.near_level', { pct: alertToast.value.toFixed(2) })
                  : alertToast.kind === 'volume_burst'
                    ? t('v2.alerts.fired.volume_burst', { x: alertToast.value.toFixed(1) })
                    : alertToast.kind === 'funding_extreme'
                      ? t('v2.alerts.fired.funding_extreme', { bps: (alertToast.value / 100).toFixed(3) })
                      : t('v2.alerts.fired.strategy_match', { passed: String(alertToast.value), total: String(alertToast.total ?? alertToast.value) })}
            </span>
          </div>
          <button
            type="button"
            className={v.headActionBtn}
            onClick={() => {
              handleSelectCoin(alertToast.coin);
              dismissAlertToast();
            }}
          >
            {t('v2.inspect.button')}
          </button>
          <button type="button" className={v.iconBtn} onClick={dismissAlertToast} aria-label="×">
            ×
          </button>
        </div>
      )}

      {proChartCoin && (
        <ProChartModal
          coin={proChartCoin}
          regime={regimes.get(proChartCoin) ?? null}
          formation={formations.get(proChartCoin)?.[0] ?? null}
          aiOn={SCREENER_AI}
          aiBreakdown={aiCoinByKey[`${locale}:${prefs.lens}:${proChartCoin}`] ?? null}
          aiLoading={aiCoinLoading === proChartCoin}
          onAskAiCoin={() => void askAiCoin(proChartCoin, null)}
          onClose={() => setProChartCoin(null)}
        />
      )}
    </div>
  );
}

const tileOf = (r: ScreenRow): TileRow => ({ coin: r.coin, label: r.symbol, cls: r.cls, price: r.price, szDecimals: r.szDecimals, change: r.change, volume: r.volume });

function FloorSelect({ name, floors, onChange }: { name: keyof Floors; floors: Floors; onChange: (f: Floors) => void }) {
  const t = useT('movers');
  const word = (vVal: number) => (vVal === 0 ? t('floors.any') : name === 'volume' ? roundUsd(vVal) : name === 'move' ? `${vVal}%` : countWord(vVal));
  return (
    <label className={`${s.floor} ${floors[name] > 0 ? s.on : ''}`}>
      <span>{t(`floors.${name}`)}</span>
      <select name={name} value={floors[name]} onChange={(e) => onChange({ ...floors, [name]: Number(e.target.value) })}>
        {FLOOR_STEPS[name].map((val) => (
          <option key={val} value={val}>
            {word(val)}
          </option>
        ))}
      </select>
    </label>
  );
}

function Counting({ progress, waiting, unread, perMinute }: { progress: Readonly<{ read: number; of: number; whole: boolean }>; waiting: 'room' | 'pause' | null; unread: number; perMinute: number }) {
  const t = useT('movers');
  const says = !(progress.whole && !(waiting && unread > 0));
  const left = progress.of - progress.read;
  const min = Math.ceil(left / perMinute);
  const counts = { read: String(progress.read), of: String(progress.of) };
  // Waiting for room in the venue's minute, the line still says how long the rest of the pick takes — never «in a moment»
  // for what goes on for minutes; a whole pick waits only on its tiles' pictures.
  const line =
    waiting === 'pause'
      ? t('waitPause')
      : waiting === 'room'
        ? progress.whole
          ? t('waitCharts')
          : min <= 1
            ? t('waitRoomSoon', counts)
            : t('waitRoom', { ...counts, min: String(min) })
        : min <= 1
          ? t('readingSoon', counts)
          : t('reading', { ...counts, min: String(min) });
  const state = waiting ?? 'reading';
  return (
    <p className={s.counting} role="status" data-counting={says ? '' : undefined} data-state={says ? state : undefined}>
      {says && (
        <>
          <span className={s.bar} aria-hidden="true">
            <i style={{ width: `${progress.of ? Math.round((progress.read / progress.of) * 100) : 0}%` }} />
          </span>
          <span className={s.countingLine}>{line}</span>
        </>
      )}
    </p>
  );
}
