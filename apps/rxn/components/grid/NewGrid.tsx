'use client';

import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import { Suspense, useDeferredValue, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useFormat, useHref, useT } from '@/i18n/client';
import { FRAME_MS, type Bar, type FundingRow } from '@/engine/backtest';
import { parseStrategyBotParams } from '@/engine/strategy-bot-bridge';
import type { ServerGridTerms } from '@/engine/server-bots';
import { shareOfFree } from '@/engine/bot-board';
import { GRID_PRESET_IDS, GRID_PRESETS, gridPresets, type GridPresetId } from '@/engine/grid-presets';
import { coinTaken, marketName } from '@/lib/bots/board';
import { liveCoinTaken } from '@/lib/bots/live-board';
import { useBotsLive } from '@/lib/bots/live-state';
import { barsEvery, bestPreset, CUSTOM_DAYS, customTest, leveragesOn, NEW_GRID, newGridOf, ownStopOf, presetCards, probeOf, typed, type GridTested, type NewGrid as NewGridValue, type NewGridFields, type NewGridSide } from '@/lib/bots/grid-new';
import { BOTS_PAGE_PATH, SUB_ACCOUNTS_URL } from '@/lib/bots/paths';
import { SERVER_AGENT_DAYS, SERVER_LIMITS, serverEditOf, serverGridOf, serverLeverageOk, serverLive, serverOffered, type ServerBotView, type ServerMode } from '@/lib/bots/server';
import { useServerBots } from '@/lib/bots/server-state';
import { useMarket } from '@/lib/market/store';
import { GRID, GRID_FOLLOW, TRADING } from '@/lib/network';
import { usePracticeBots } from '@/lib/practice/bot-store';
import { usePracticeGrid } from '@/lib/practice/grid-store';
import { history } from '@/lib/practice/history';
import { practiceFees, practiceOpens } from '@/lib/practice/rules';
import { usePractice } from '@/lib/practice/store';
import { defaultFloor, gridLossLimit, type GridSpacing } from '@/lib/trading/algo/grid';
import { BotsRuntime, enterPractice, usePhoneWidth } from '../bots/runtime';
import { useServerMode, useServerRead } from '../bots/ServerParts';
import { Info } from '../Info';
import { BotsLiveDoor } from '../trading/door';
import { GridChart } from './GridChart';
import type { LiveStartGrid } from '@/lib/bots/live-start';
import { RunChoice, ServerPanel, StartDialog } from './Run247';
import s from './new-grid.module.css';

const MarketSearch = dynamic(() => import('../desk/MarketSearch').then((m) => m.MarketSearch), { ssr: false });
const DAY = 86_400_000;
/** The longest period a ready grid reads: three months of hourly candles and funding, read once a market. */
const HISTORY_DAYS = GRID_PRESETS.quarter.days;
/** The chart's candles: hours put together so that each period shows about a hundred. */
const CANDLE_HOURS: Readonly<Record<number, number>> = { 7: 2, 30: 6, 90: 18 };
/** The price the grid is counted at moves only past this share: a tick of the mark recounts nothing. */
const STEADY = 0.002;

type History = Readonly<{ coin: string; bars: readonly Bar[]; funding: readonly FundingRow[] }> | 'failed' | null;

/** No bot of the server read yet. */
const NO_SERVERS: readonly ServerBotView[] = [];

/** How long a read of the history that failed waits before it asks again. */
const RETRY_MS = 4_000;

/**
 * The last three months of a market's hourly candles and funding: what the ready grids, the chart and the tests read.
 * Refused (the venue busy), it asks once more after a pause, then for the last 30 days alone — the week's and the month's
 * ready grids then stand, the three months' does not — and only then says there is none.
 */
function useHistory(coin: string): History {
  const [h, setH] = useState<History>(null);
  useEffect(() => {
    let live = true;
    setH(null);
    const read = async () => {
      const tries = [HISTORY_DAYS, HISTORY_DAYS, CUSTOM_DAYS];
      for (let at = 0; ; at += 1) {
        try {
          return await history(coin, tries[at]!);
        } catch (error) {
          if (!live || at === tries.length - 1) throw error;
          await new Promise((done) => setTimeout(done, RETRY_MS));
        }
      }
    };
    read().then(
      (got) => live && setH({ coin, bars: got.bars, funding: got.funding }),
      () => live && setH('failed'),
    );
    return () => {
      live = false;
    };
  }, [coin]);
  return h && h !== 'failed' && h.coin !== coin ? null : h;
}

/** The price as the grid is counted at: the mark, held until it moves past `STEADY` — the chart's line follows the mark itself. */
function useSteady(price: number | null): number | null {
  const kept = useRef<number | null>(null);
  if (price === null) kept.current = null;
  else if (kept.current === null || Math.abs(price / kept.current - 1) > STEADY) kept.current = price;
  return kept.current;
}

/**
 * The fields an «Edit» of a running grid opens with: its own side, range and lines — typed, no ready grid — its leverage,
 * the money in it and whether its range moves. A ready grid picked on the bots page (`preset`, with its side and
 * leverage) opens on that ready grid, laid around the price now.
 */
function fieldsFrom(params: URLSearchParams | null): NewGridFields {
  const side = params?.get('side');
  const lower = params?.get('lower') ?? '';
  const upper = params?.get('upper') ?? '';
  const lines = Number(params?.get('lines'));
  const leverage = Number(params?.get('leverage'));
  const investment = params?.get('investment') ?? '';
  const follow = params?.get('follow');
  const preset = GRID_PRESET_IDS.find((id) => id === params?.get('preset')) ?? NEW_GRID.preset;
  const parsed = parseStrategyBotParams(params);
  const sided: NewGridFields = {
    ...NEW_GRID,
    preset,
    side: side === 'short' ? 'short' : 'long',
    leverage: Number.isInteger(leverage) && leverage >= 1 ? leverage : NEW_GRID.leverage,
    investment: /^\d+(\.\d+)?$/.test(investment) ? investment : '',
    follow: follow !== '0',
    ...(parsed.maxLoss ? { stopLoss: true, maxLoss: parsed.maxLoss } : {}),
  };
  if (!lower || !upper) return sided;
  return { ...sided, preset: null, lower, upper, lines: Number.isInteger(lines) && lines >= 3 ? lines : NEW_GRID.lines };
}

function Toggle({ on, onChange, children }: { on: boolean; onChange: (on: boolean) => void; children: ReactNode }) {
  return (
    <label className={s.tg}>
      <input type="checkbox" role="switch" checked={on} onChange={(e) => onChange(e.target.checked)} />
      <span className={s.sw} aria-hidden="true" />
      <span className={s.tgWords}>{children}</span>
    </label>
  );
}

/** A label with its «i»: the details stay behind it. */
function Label({ children, about, label, end }: { children: ReactNode; about?: ReactNode; label?: string; end?: ReactNode }) {
  return (
    <div className={s.lbl}>
      <span className={s.lblWords}>
        {children}
        {about && (
          <Info label={label ?? ''} wide>
            {about}
          </Info>
        )}
      </span>
      {end}
    </div>
  );
}

function NewGrid() {
  const t = useT('grid');
  // Demo's own sign, in the words the bots' page says it with.
  const tb = useT('bots');
  const f = useFormat();
  const href = useHref();
  const params = useSearchParams();
  const fromStrategy = parseStrategyBotParams(params).fromStrategy;
  const [fields, setFields] = useState<NewGridFields>(() => fieldsFrom(params));
  const set = (patch: Partial<NewGridFields>) => setFields((was) => ({ ...was, ...patch }));
  /* The ready grid «Auto» puts back, and whether the fields of one's own range are open. */
  const [lastPreset, setLastPreset] = useState<GridPresetId>(fields.preset ?? NEW_GRID.preset ?? 'month');
  const [custom, setCustom] = useState(fields.preset === null);
  /* Until the person picks a side, each ready grid takes its own by its test, and the screen opens on the best of them —
     once a market; an «Edit» comes with its own side and range. */
  const edit = Boolean(params?.get('side'));
  const [sideAuto, setSideAuto] = useState(!edit);
  const [autoPick, setAutoPick] = useState(!edit && fields.preset !== null);
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);

  /* The market: the one an «Edit» names, else the one the terminal is on. */
  useEffect(() => {
    const asked = params?.get('coin');
    if (asked && useMarket.getState().coin !== asked) useMarket.getState().select(asked);
  }, [params]);
  const coin = useMarket((st) => st.coin);
  const known = useMarket((st) => st.known[coin]);
  const price = useMarket((st) => st.ctx[coin]?.markPx ?? null);
  const dayAgo = useMarket((st) => st.ctx[coin]?.prevDayPx ?? null);
  const steady = useSteady(price);
  const demo = usePractice((st) => st.on && !st.elsewhere);
  const elsewhere = usePractice((st) => st.on && st.elsewhere);
  const demoFree = usePractice((st) => (st.on && !st.elsewhere ? st.account.free : null));
  const liveFree = useBotsLive((st) => st.free);
  /* What is free: Demo's paper account, or with real money the account's on Hyperliquid's perps. */
  const free = demo ? demoFree : liveFree;
  /* A live grid moves its range only in a build with its switch on (`RXN_GRID_FOLLOW`); Demo's always can. */
  const canFollow = demo || GRID_FOLLOW;
  const grids = usePracticeGrid((st) => st.grids);
  const bots = usePracticeBots((st) => st.bots);
  const liveGrids = useBotsLive((st) => st.grids);
  const liveRuns = useBotsLive((st) => st.runs);
  const liveCopies = useBotsLive((st) => st.copies);
  /* RXN's server: its mode here, the account's bots there — and the one an «Edit» of a server bot names. */
  const serverMode = useServerBots((st) => st.mode);
  const serverRead = useServerBots((st) => st.read);
  useServerRead();
  const editBot = serverEditOf(params?.get('server'));
  const servers = serverRead?.bots ?? NO_SERVERS;
  const otherServers = useMemo(() => (editBot ? servers.filter((b) => b.id !== editBot) : servers), [servers, editBot]);
  /* A bot already on this coin — Demo's in Demo, the account's own with real money: one position per coin. */
  const taken = demo ? coinTaken(coin, grids, bots) : !elsewhere && liveCoinTaken(coin, { grids: liveGrids, runs: liveRuns, copies: liveCopies, servers: otherServers });
  /* «24/7 on RXN»: offered where the server takes starts and the account is in its beta, with real money; an «Edit» of a
     server bot opens on it and keeps it. */
  const offered = serverOffered(serverMode, serverRead, demo);
  const [where247, setWhere247] = useState(editBot !== null);
  const run247 = offered && (editBot !== null || where247);
  const editWait = editBot !== null && serverMode !== 'off' && !offered && !demo;
  const [keyDays, setKeyDays] = useState<number>(SERVER_AGENT_DAYS);
  /* The grid the start's window was opened on: it stays that grid while the window is open, whatever the read says next. */
  const [asking, setAsking] = useState<ServerGridTerms | null>(null);
  const h = useHistory(coin);
  const hist = h && h !== 'failed' ? h : null;

  /* A market changed: a typed range belongs to the market it was typed on. The market an «Edit» names is its own range's
     market — until the terminal's market turns to it, the range waits for it. */
  const asked = params?.get('coin') ?? null;
  const [rangeOf, setRangeOf] = useState(asked ?? coin);
  const landed = useRef(asked === null || asked === coin);
  useEffect(() => {
    if (!landed.current) {
      if (coin !== asked) return;
      landed.current = true;
    }
    if (rangeOf === coin) return;
    setRangeOf(coin);
    setFields((was) => (was.preset ? was : { ...was, preset: lastPreset, lower: '', upper: '' }));
    if (sideAuto) setAutoPick(true);
  }, [coin, rangeOf, asked, lastPreset, sideAuto]);

  /* The amount starts at a quarter of what is free, until the person types one. */
  useEffect(() => {
    if (free !== null && fields.investment === '') set({ investment: String(shareOfFree(free, 0.25)) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [free]);

  /* One fill's fee: Demo's, or the account's own maker rate with RXN's algorithm rate — what a live grid's fills pay. */
  const liveMaker = useBotsLive((st) => st.makerRate);
  const makerRate = demo || liveMaker === null ? practiceFees().grid : liveMaker;
  const maxLeverage = known?.maxLeverage ?? 1;
  const presets = useMemo(() => (h === 'failed' ? { week: null, month: null, quarter: null } : hist && steady ? gridPresets({ bars: hist.bars, step: FRAME_MS['1h'], price: steady, makerRate }) : null), [h, hist, steady, makerRate]);
  const terms = useMemo(() => ({ price: steady, szDecimals: known?.szDecimals ?? 0, maxLeverage, makerRate, presets }), [steady, known, maxLeverage, makerRate, presets]);
  const grid = useMemo(() => newGridOf(fields, terms), [fields, terms]);
  /* Counted on a nominal amount while none is typed: where it is liquidated and what it made as a share hold at any. */
  const probe = useMemo(() => probeOf(fields, terms, grid), [fields, terms, grid]);
  const levs = leveragesOn(maxLeverage);
  const spacing: GridSpacing = fields.preset ? 'arithmetic' : fields.spacing;
  const follows = fields.follow && canFollow && !run247;
  /* The grid as RXN's server would take it for 24/7: stage 1's limits, each said with why (`lib/bots/server.ts`) — with the
     person's own stop as typed, under a dollar too (`ownStopOf`), never counted as if there were none. */
  const ownStop = useMemo(() => ownStopOf({ stopLoss: fields.stopLoss, maxLoss: fields.maxLoss }), [fields.stopLoss, fields.maxLoss]);
  const check = useMemo(
    () =>
      serverGridOf({
        coin,
        side: fields.side,
        spacing,
        plan: ownStop.stop === 'untyped' ? null : grid.plan,
        perOrderUsd: grid.perOrderUsd,
        leverage: grid.leverage,
        worstUsd: grid.preview?.worst ?? null,
        notionalUsd: grid.preview?.maxValue ?? null,
        ownLossUsd: ownStop.stop === 'own' ? ownStop.usd : null,
        accountBots: otherServers.filter(serverLive).length,
        totalCapUsd: serverRead?.totalCapUsd ?? SERVER_LIMITS.totalNotionalUsd,
      }),
    [coin, fields.side, ownStop, spacing, grid, otherServers, serverRead],
  );
  /** 24/7 chosen or left: on it, a leverage over its 2× comes down to 2×. */
  const choose247 = (on: boolean) => {
    setWhere247(on);
    if (on && !serverLeverageOk(fields.leverage)) set({ leverage: SERVER_LIMITS.maxLeverage });
  };

  /* A ready grid the history does not cover (a young market, no history): the next one it does, else a range of one's own
     around the price, its fields open. */
  useEffect(() => {
    if (!presets || !fields.preset || presets[fields.preset]) return;
    const next = GRID_PRESET_IDS.find((id) => presets[id]);
    if (next) {
      setLastPreset(next);
      set({ preset: next });
    } else if (grid.lower !== null && grid.upper !== null) {
      set({ preset: null, lower: String(grid.lower), upper: String(grid.upper), lines: grid.lines, spacing: 'arithmetic' });
      setCustom(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presets, fields.preset, grid.lower, grid.upper]);

  /* The tests on history, played once the form rests: each ready grid over its own period, one's own range over 30 days. */
  const run = useMemo(() => ({ follows, makerRate, takerRate: practiceFees().taker, maxLeverage }), [follows, makerRate, maxLeverage]);
  const testInput = useMemo(() => ({ fields, terms, run, hist, probe, sideAuto }), [fields, terms, run, hist, probe, sideAuto]);
  const rested = useDeferredValue(testInput);
  const cards = useMemo(() => presetCards(rested.fields, rested.terms, rested.hist, rested.run, rested.sideAuto ? 'auto' : rested.fields.side), [rested]);
  const ownTest = useMemo(() => (rested.fields.preset === null && rested.hist ? customTest(rested.probe, { ...rested.run, spacing: rested.fields.preset ? 'arithmetic' : rested.fields.spacing }, rested.hist) : null), [rested]);

  const pct = (v: number, digits = 2) => f.percent(v, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const signed = (v: number, digits = 2) => (Math.abs(v) < 0.00005 ? pct(0, digits) : `${v > 0 ? '+' : '−'}${pct(Math.abs(v), digits)}`);
  const px = (v: number) => f.number(v, { maximumFractionDigits: v >= 10_000 ? 0 : v >= 1_000 ? 1 : v >= 1 ? 4 : 6 });
  const usd = (v: number, cents = false) => f.usd(v, { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });
  const tone = (v: number) => (Math.abs(v) < 0.00005 ? s.flat : v > 0 ? s.up : s.down);
  const about = (what: string) => t('new.about', { what });

  const openDemo = practiceOpens(coin);
  const liveStarts = TRADING && GRID;
  /* A phone's terminal starts no grid with real money (its ticket has no «Algo»): there the one action is Demo,
     and one line says where real money starts. */
  const phone = usePhoneWidth();

  /** Starts the grid on Demo's paper book: Demo on in this tab, the market's book standing, then the runner's own start. */
  const startDemo = async () => {
    if (!grid.plan || grid.maxLoss === null) return;
    setBusy(true);
    setSaid(null);
    const refuse = (code: string) => {
      setBusy(false);
      setSaid(t('new.refused', { code, coin: marketName(coin) }));
    };
    if (!usePractice.getState().on || usePractice.getState().elsewhere) enterPractice();
    const [eng, g] = await Promise.all([import('@/lib/practice/engine'), import('@/lib/practice/grid')]);
    g.runGrids();
    const began = Date.now();
    for (;;) {
      const p = usePractice.getState();
      if (p.on && !p.elsewhere) {
        void eng.ensureBook(coin);
        if (eng.liveBook(coin) && !eng.bookSettling(coin)) break;
      }
      if (Date.now() - began > 25_000) return refuse(p.on && p.elsewhere ? 'ELSEWHERE' : 'TIMEOUT');
      await new Promise((done) => setTimeout(done, 300));
    }
    const account = usePractice.getState().account;
    const problem = g.startPracticeGrid({
      coin,
      plan: grid.plan,
      leverage: grid.leverage,
      maxLoss: grid.maxLoss,
      floor: defaultFloor(account.free),
      spacing,
      perOrderUsd: grid.perOrderUsd,
      maxLeverage,
      follow: follows,
    });
    if (problem) return refuse(problem);
    location.assign(href(BOTS_PAGE_PATH));
  };

  /**
   * With real money: the grid started right here — its window shows it in a few rows, takes the one step it
   * still needs (a wallet, money, trading on, the market cleared) and starts it as the terminal's panel would. What this
   * screen counted is what it starts: its side, range, lines and spacing, dollars an order, leverage, loss limit to the
   * cent and whether its range moves.
   */
  const [liveAsk, setLiveAsk] = useState<LiveStartGrid | null>(null);
  const startLive = () => {
    /* The loss limit by the grid's one rule (`gridLossLimit`). */
    const maxLoss = gridLossLimit(grid.maxLoss);
    if (!grid.plan || maxLoss === null || !BotsLiveDoor) return;
    setSaid(null);
    setLiveAsk({
      coin,
      name: marketName(coin),
      plan: grid.plan,
      leverage: grid.leverage,
      maxLeverage,
      maxLoss,
      spacing,
      perOrderUsd: grid.perOrderUsd,
      investment: grid.investment,
      liquidation: grid.preview?.liquidation ?? null,
      follow: follows,
    });
  };

  /** One's own range from here on: the grid as it stands, typed — and the change asked for. */
  const own = (patch: Partial<NewGridFields>) =>
    set({ preset: null, lower: grid.lower !== null ? String(grid.lower) : fields.lower, upper: grid.upper !== null ? String(grid.upper) : fields.upper, lines: grid.lines, spacing, ...patch });
  /** A ready grid picked: its range — and, while the side is the cards', its side too. */
  const pick = (id: GridPresetId) => {
    setLastPreset(id);
    setAutoPick(false);
    const side = sideAuto ? cards[id]?.side : undefined;
    set(side ? { preset: id, side } : { preset: id });
  };

  /* The chart's period: the ready grid's own, or 30 days for one's own range. */
  const days = fields.preset ? GRID_PRESETS[fields.preset].days : CUSTOM_DAYS;
  const chartBars = useMemo(() => {
    if (!hist || hist.bars.length === 0) return [];
    const to = hist.bars[hist.bars.length - 1]!.t + FRAME_MS['1h'];
    return barsEvery(
      hist.bars.filter((b) => b.t >= to - days * DAY),
      CANDLE_HOURS[days] ?? 6,
    );
  }, [hist, days]);

  const problem = grid.problem ? t(`new.problem.${grid.problem}`) : null;
  const preview = probe.preview;
  const amountKnown = grid.plan !== null;
  const share = free !== null && free > 0 ? Math.min(100, Math.round((grid.investment / free) * 100)) : 0;
  const change = price !== null && dayAgo ? price / dayAgo - 1 : null;

  const testWords = (test: GridTested | null, waiting: boolean) =>
    test ? (
      <>
        <b className={tone(test.result)}>{signed(test.result)}</b>
        <small>{t('new.worst', { share: signed(test.drop, 1) })}</small>
        <small>
          {t('new.days', { count: test.days })}
          {test.ended && <> · {t('new.stopped')}</>}
        </small>
      </>
    ) : (
      <small className={s.cardWait}>{waiting ? t('new.testing') : t('new.noTest')}</small>
    );
  /* A test is on its way while the history is read or the form has not rested yet. */
  const testing = h === null || rested.hist !== hist || rested.fields !== fields || rested.terms !== terms || rested.run !== run || rested.sideAuto !== sideAuto;
  /* The screen's side is not decided yet: the ready grids pick it once their market's tests are in. */
  const undecided = sideAuto && autoPick && testing;
  /* A grid starts once its plan stands and its side is picked: never on the side the form holds before the tests pick one. */
  const ready = grid.problem === null && grid.plan !== null && !taken && !undecided;

  /* The screen opens on the ready grid that did best against its worst drop, on its side — once its market's tests are in. */
  useEffect(() => {
    if (!autoPick || testing || !hist || hist.coin !== coin) return;
    const best = bestPreset(cards);
    if (!best) return;
    setAutoPick(false);
    setLastPreset(best);
    set({ preset: best, side: cards[best]!.side });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoPick, testing, hist, coin, cards]);

  /* While the side is the cards', the picked ready grid's side is the screen's: the toggle above says it. */
  useEffect(() => {
    if (!sideAuto || testing || !fields.preset) return;
    const card = cards[fields.preset];
    if (card?.test && card.side !== fields.side) set({ side: card.side });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sideAuto, testing, cards, fields.preset, fields.side]);

  return (
    <main className={s.main} data-new-grid="">
      <BotsRuntime />
      {/* With real money: the live grids' code through the terminal's one door, as on the bots page — loaded, it says what
          is free, the maker rate and the bots the account runs (`lib/bots/live-state.ts`); its own cards are not shown. */}
      {BotsLiveDoor && !demo && (
        <div hidden aria-hidden="true">
          <BotsLiveDoor part="mine" />
        </div>
      )}
      <nav className={s.crumbs}>
        <a href={href(BOTS_PAGE_PATH)}>
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M10 3.5L5.5 8l4.5 4.5" />
          </svg>
          {t('new.back')}
        </a>
        {/* In Demo the screen says so at its top, not only under its button. */}
        {demo && (
          <span className={s.demoTag} data-grid-demo="">
            <b>{tb('page.demo')}</b>
            {tb('page.demoLine')}
          </span>
        )}
      </nav>
      {fromStrategy && (
        <div
          data-testid="bot-from-strategy"
          style={{
            marginBottom: 12,
            padding: '8px 12px',
            borderRadius: 10,
            border: '1px solid rgba(153, 69, 255, 0.42)',
            background: 'rgba(153, 69, 255, 0.12)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 8,
            fontSize: 12.5,
            color: '#e5dcff',
          }}
        >
          <strong style={{ color: '#fff' }}>⚑ {fromStrategy}</strong>
          <span style={{ opacity: 0.85 }}>{tb('page.fromStrategyNote')}</span>
        </div>
      )}
      <div className={s.screen}>
        <section className={s.left} aria-label={t('new.chart.label')}>
          <div className={s.mkt}>
            <button type="button" className={s.pair} onClick={() => setSearching(true)} aria-label={`${t('new.market')}: ${marketName(coin)}. ${t('new.change')}`}>
              <b>{marketName(coin)}-USD</b>
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <path d="M4 6l4 4 4-4" />
              </svg>
            </button>
            <span className={s.px}>{price ? px(price) : '—'}</span>
            {change !== null && <span className={`${s.chg} ${tone(change)}`}>{signed(change)}</span>}
            <span className={s.stats}>
              <span className={s.st}>
                <small>{t('new.head.range')}</small>
                <b>{grid.lower !== null && grid.upper !== null ? `${px(grid.lower)} – ${px(grid.upper)}` : '—'}</b>
              </span>
              <span className={s.st}>
                <small>{t('new.head.grids')}</small>
                <b>{grid.prices.length > 1 ? grid.prices.length - 1 : '—'}</b>
              </span>
              <span className={s.st}>
                <small>{t('new.head.perGrid')}</small>
                <b>{grid.stepRange ? signed(grid.stepRange.min) : '—'}</b>
              </span>
            </span>
          </div>
          <GridChart bars={chartBars} prices={grid.prices} price={price} liquidation={preview?.liquidation ?? null} period={t('new.days', { count: days })} />
          <div className={s.legend} aria-hidden="true">
            <span>
              <i className={s.lgBuy} />
              {t('new.chart.buys')}
            </span>
            <span>
              <i className={s.lgSell} />
              {t('new.chart.sells')}
            </span>
            <span>
              <i className={s.lgRange} />
              {t('new.chart.range')}
            </span>
            {preview?.liquidation != null && (
              <span>
                <i className={s.lgLiq} />
                {t('new.chart.liquidation')}
              </span>
            )}
          </div>
        </section>

        <section className={s.form} aria-labelledby="new-grid-title">
          <div className={s.titleRow}>
            <h1 id="new-grid-title" className={s.title}>
              {t('new.title')}
            </h1>
            <Info label={about(t('new.side'))} wide>
              {t('new.sideAbout')}
            </Info>
            <div className={s.seg} role="radiogroup" aria-label={t('new.side')}>
              {/* Until the ready grids have picked the side, neither stands picked: the screen never shows Long only to
                  jump to Short once the tests are in. */}
              {(['long', 'short'] as NewGridSide[]).map((side) => (
                <button key={side} type="button" role="radio" aria-checked={!undecided && fields.side === side} data-side={side} onClick={() => {
                    setSideAuto(false);
                    setAutoPick(false);
                    set({ side });
                  }}>
                  {t(`new.${side}`)}
                </button>
              ))}
            </div>
          </div>

          <Label
            about={t('new.readyAbout')}
            label={about(t('new.ready'))}
            end={
              <button type="button" className={s.link} aria-expanded={custom} onClick={() => setCustom((v) => !v)}>
                {t('new.customize')}
                <svg viewBox="0 0 16 16" aria-hidden="true" data-open={custom ? '' : undefined}>
                  <path d="M4 6l4 4 4-4" />
                </svg>
              </button>
            }
          >
            {t('new.ready')}
          </Label>
          <div className={s.cards} role="radiogroup" aria-label={t('new.ready')}>
            {GRID_PRESET_IDS.map((id) => {
              const card = cards[id];
              const g: NewGridValue | null = card?.grid ?? null;
              const missing = presets !== null && presets[id] === null;
              if (missing) return null;
              return (
                <button key={id} type="button" role="radio" aria-checked={fields.preset === id} className={s.card} onClick={() => pick(id)}>
                  <span className={s.cardL}>
                    <span className={s.cardName}>
                      {t(`new.preset.${id}`)}
                      {card && (
                        <span className={s.pill} data-side={card.side}>
                          {t(`new.${card.side}`)} · {card.grid.leverage}×
                        </span>
                      )}
                    </span>
                    <span className={s.cardSub}>{g && g.lower !== null && g.upper !== null ? `${px(g.lower)} – ${px(g.upper)}` : '…'}</span>
                    <span className={s.cardSub}>
                      {g && g.prices.length > 1 ? t('new.grids', { count: g.prices.length - 1 }) : '…'}
                      {g?.stepRange && <> · {t('new.perGridShort', { share: signed(g.stepRange.min) })}</>}
                    </span>
                  </span>
                  <span className={s.cardR}>{testWords(card?.test ?? null, testing)}</span>
                </button>
              );
            })}
            {fields.preset === null && (
              <div role="radio" aria-checked="true" className={s.card} tabIndex={-1}>
                <span className={s.cardL}>
                  <span className={s.cardName}>
                    {t('new.preset.custom')}
                    <span className={s.pill} data-side={fields.side}>
                      {t(`new.${fields.side}`)} · {grid.leverage}×
                    </span>
                  </span>
                  <span className={s.cardSub}>{grid.lower !== null && grid.upper !== null ? `${px(grid.lower)} – ${px(grid.upper)}` : '—'}</span>
                  <span className={s.cardSub}>
                    {grid.prices.length > 1 ? t('new.grids', { count: grid.prices.length - 1 }) : '—'}
                    {grid.stepRange && <> · {t('new.perGridShort', { share: signed(grid.stepRange.min) })}</>}
                  </span>
                </span>
                <span className={s.cardR}>{testWords(ownTest, testing)}</span>
              </div>
            )}
          </div>

          {custom && (
            <div className={s.own}>
              <Label
                end={
                  <button type="button" className={s.auto} aria-pressed={fields.preset !== null} onClick={() => pick(lastPreset)}>
                    {t('new.auto')}
                  </button>
                }
                about={t('new.autoAbout')}
                label={about(t('new.auto'))}
              >
                {t('new.range')}
              </Label>
              <div className={s.row2}>
                <label className={s.inp}>
                  <span className={s.inpLbl}>{t('new.low')}</span>
                  <input inputMode="decimal" value={fields.preset ? (grid.lower !== null ? String(grid.lower) : '') : fields.lower} onChange={(e) => own({ lower: e.target.value })} />
                </label>
                <label className={s.inp}>
                  <span className={s.inpLbl}>{t('new.high')}</span>
                  <input inputMode="decimal" value={fields.preset ? (grid.upper !== null ? String(grid.upper) : '') : fields.upper} onChange={(e) => own({ upper: e.target.value })} />
                </label>
              </div>
              <Label about={t('new.spacingAbout')} label={about(t('new.spacing'))}>
                {t('new.gridCount')} · {t('new.spacing')}
              </Label>
              <div className={s.row2}>
                <div className={s.stepper}>
                  <button type="button" aria-label={t('new.fewer')} disabled={grid.lines <= 3} onClick={() => own({ lines: Math.max(3, grid.lines - 1) })}>
                    −
                  </button>
                  <label>
                    <span className={s.hidden}>{t('new.gridCount')}</span>
                    <input
                      inputMode="numeric"
                      value={String(Math.max(0, grid.lines - 1))}
                      onChange={(e) => {
                        const n = Math.floor(typed(e.target.value) ?? 0);
                        own({ lines: n + 1 });
                      }}
                    />
                    <small aria-hidden="true">{t('new.gridCount')}</small>
                  </label>
                  <button type="button" aria-label={t('new.more')} disabled={grid.lines >= 41} onClick={() => own({ lines: Math.min(41, grid.lines + 1) })}>
                    +
                  </button>
                </div>
                <div className={s.seg2} role="radiogroup" aria-label={t('new.spacing')}>
                  {(['arithmetic', 'geometric'] as GridSpacing[]).map((sp) => (
                    <button key={sp} type="button" role="radio" aria-checked={spacing === sp} onClick={() => (sp === spacing ? undefined : own({ spacing: sp }))}>
                      {t(`new.${sp}`)}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          <Label end={free !== null && <span className={s.avail}>{t('new.available', { amount: usd(free) })}</span>}>{t('new.amount')}</Label>
          <label className={s.inp}>
            <span className={s.hidden}>{t('new.amount')}</span>
            <input inputMode="decimal" placeholder={grid.minimum !== null ? `≥ ${usd(Math.ceil(grid.minimum))}` : ''} value={fields.investment} onChange={(e) => set({ investment: e.target.value })} />
            <span className={s.unit}>USDC</span>
          </label>
          {free !== null && free > 0 && (
            <div className={s.slider}>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={share}
                aria-label={t('new.shareOfFree')}
                aria-valuetext={f.percent(share / 100, { maximumFractionDigits: 0 })}
                style={{ '--fill': `${share}%` } as CSSProperties}
                onChange={(e) => set({ investment: String(shareOfFree(free, Number(e.target.value) / 100)) })}
              />
              <span className={s.sliderPct}>{f.percent(share / 100, { maximumFractionDigits: 0 })}</span>
            </div>
          )}

          <Label about={t('new.leverageAbout')} label={about(t('new.leverage'))}>
            {t('new.leverage')}
          </Label>
          <div className={s.chips} role="radiogroup" aria-label={t('new.leverage')}>
            {levs.map((lev) => (
              <button key={lev} type="button" role="radio" aria-checked={grid.leverage === lev} disabled={run247 && !serverLeverageOk(lev)} title={run247 && !serverLeverageOk(lev) ? t('new.server.problem.LEVERAGE') : undefined} onClick={() => set({ leverage: lev })}>
                {lev}×
              </button>
            ))}
          </div>

          <div className={s.numbers} aria-live="polite">
            <div className={s.numHead}>{t('new.numbers')}</div>
            <div className={s.hero}>
              <small>
                {t('new.perGrid')}
                <Info label={about(t('new.perGrid'))} wide>
                  {t('new.perGridAbout', { fee: pct(makerRate, 3) })}
                </Info>
              </small>
              <span className={s.heroRow}>
                <b className={grid.stepRange && grid.stepRange.min <= 0 ? s.down : undefined}>
                  {grid.stepRange ? (Math.abs(grid.stepRange.max - grid.stepRange.min) < 0.00005 ? signed(grid.stepRange.min) : `${signed(grid.stepRange.min)} – ${pct(grid.stepRange.max)}`) : '—'}
                </b>
                <span>{t('new.afterFees')}</span>
              </span>
              {grid.thin && <p className={s.warn}>{t('new.thin')}</p>}
            </div>
            <dl className={s.pairs}>
              <div>
                <dt>{t('new.perOrder')}</dt>
                <dd>{amountKnown && grid.plan ? `${f.number(grid.plan.size, { maximumFractionDigits: grid.plan.szDecimals })} ${marketName(coin)}` : '—'}</dd>
                {amountKnown && <dd className={s.ddSub}>≈ {usd(grid.perOrderUsd, true)}</dd>}
              </div>
              <div>
                <dt>
                  {t('new.inPositions')}
                  <Info label={about(t('new.inPositions'))} wide align="end">
                    {t('new.inPositionsAbout')}
                  </Info>
                </dt>
                <dd>{amountKnown && grid.preview ? usd(grid.preview.maxValue) : '—'}</dd>
                {amountKnown && <dd className={s.ddSub}>{t('new.atLeverage', { leverage: `${grid.leverage}×` })}</dd>}
              </div>
              <div>
                <dt>
                  {t('new.liquidation')}
                  <Info label={about(t('new.liquidation'))} wide>
                    {t('new.liquidationAbout')}
                  </Info>
                </dt>
                {preview ? (
                  preview.liquidation !== null && steady ? (
                    <>
                      <dd className={s.liq}>≈ {px(preview.liquidation)}</dd>
                      <dd className={s.ddSub}>{signed(preview.liquidation / steady - 1, 1)}</dd>
                    </>
                  ) : (
                    <dd className={s.safe}>{t('new.noLiquidation')}</dd>
                  )
                ) : (
                  <dd>—</dd>
                )}
              </div>
              <div>
                <dt>
                  {t('new.minimum')}
                  <Info label={about(t('new.minimum'))} wide align="end">
                    {t('new.minimumAbout')}
                  </Info>
                </dt>
                <dd>{grid.minimum !== null ? usd(grid.minimum, true) : '—'}</dd>
              </div>
            </dl>
          </div>

          <details className={s.adv}>
            <summary>
              {t('new.advanced')}
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <path d="M4 6l4 4 4-4" />
              </svg>
            </summary>
            <div className={s.advBody}>
              {run247 && <p className={s.warn}>{t('new.server.noFollow')}</p>}
              {canFollow && !run247 && (
                <div className={s.tgRow}>
                  <Toggle on={follows} onChange={(on) => set({ follow: on })}>
                    {t('new.follow')}
                  </Toggle>
                  <Info label={about(t('new.follow'))} wide align="end">
                    {t('new.followAbout')}
                  </Info>
                </div>
              )}
              <div className={s.tgRow}>
                <Toggle on={fields.stopLoss} onChange={(on) => set({ stopLoss: on, maxLoss: on && fields.maxLoss === '' && gridLossLimit(probe.maxLoss) !== null ? String(gridLossLimit(probe.maxLoss)) : fields.maxLoss })}>
                  {t('new.stopLoss')}
                </Toggle>
                <Info label={about(t('new.stopLoss'))} wide align="end">
                  {t('new.stopLossAbout', { amount: probe.preview ? `−${usd(probe.preview.maxLoss)}` : '—' })}
                </Info>
              </div>
              {fields.stopLoss && (
                <label className={`${s.inp} ${s.inpSub}`}>
                  <span className={s.inpLbl}>{t('new.stopAt')}</span>
                  <input inputMode="decimal" value={fields.maxLoss} onChange={(e) => set({ maxLoss: e.target.value })} />
                  <span className={s.unit}>USDC</span>
                </label>
              )}
            </div>
          </details>

          {taken && (
            <p className={s.taken} role="note">
              {t('new.taken', { coin: marketName(coin) })}{' '}
              <a href={SUB_ACCOUNTS_URL} target="_blank" rel="noopener noreferrer">
                {t('new.takenLink')}
              </a>
            </p>
          )}
          {!taken && problem && <p className={s.problem}>{problem}</p>}
          {!openDemo && <p className={s.problem}>{t('new.refused', { code: 'OTHER_DEX', coin: marketName(coin) })}</p>}
          {said && (
            <p className={s.problem} role="status">
              {said}
            </p>
          )}

          {offered && <RunChoice on={run247} onChange={choose247} locked={editBot !== null} />}
          {run247 && <ServerPanel check={check} days={keyDays} onDays={setKeyDays} edit={editBot !== null} coin={coin} />}

          <div className={s.go}>
            {run247 || editWait ? (
              <button type="button" className={s.start} data-run-247-start="" disabled={editWait || !ready || busy || check.terms === null} onClick={() => setAsking(check.terms)}>
                {editBot ? t('new.server.save') : t('new.server.start')}
              </button>
            ) : demo ? (
              <button type="button" className={s.start} data-side={undecided ? undefined : fields.side} disabled={!ready || busy || !openDemo} onClick={() => void startDemo()}>
                {busy ? t('new.starting') : t('new.start')}
              </button>
            ) : liveStarts && !phone ? (
              <>
                <button type="button" className={s.start} disabled={!ready || elsewhere} onClick={startLive}>
                  {t('new.start')}
                </button>
                <button type="button" className={s.quiet} disabled={!ready || busy || !openDemo || elsewhere} onClick={() => void startDemo()}>
                  {busy ? t('new.starting') : t('new.tryDemo')}
                </button>
              </>
            ) : (
              <button type="button" className={s.start} disabled={!ready || busy || !openDemo || elsewhere} onClick={() => void startDemo()}>
                {busy ? t('new.starting') : t('new.tryDemo')}
              </button>
            )}
          </div>
          <p className={s.foot} data-grid-foot="">{run247 ? (editBot ? t('new.server.editFoot') : t('new.server.foot')) : demo ? t('new.inDemo') : liveStarts ? (phone ? t('new.livePhone') : t('new.liveHow')) : t('new.liveOff')}</p>
        </section>
      </div>
      {searching && <MarketSearch onClose={() => setSearching(false)} />}
      {asking && <StartDialog grid={asking} days={keyDays} bot={editBot} read={serverRead} onClose={() => setAsking(null)} />}
      {/* With real money: the start window, through the same door — the grid's chunk behind `RXN_GRID`. */}
      {liveAsk && BotsLiveDoor && <BotsLiveDoor part="start" grid={liveAsk} onClose={() => setLiveAsk(null)} />}
    </main>
  );
}

/** The screen in the browser: its address names the grid an «Edit» opens; `server` — how the page stands toward RXN's server. */
export function NewGridBody({ server = 'off' }: { server?: ServerMode }) {
  useServerMode(server);
  return (
    <Suspense fallback={<main className={s.main} />}>
      <NewGrid />
    </Suspense>
  );
}
