'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  bookSummary,
  centsThatSum,
  dayKeyOf,
  feeShare,
  planMark,
  rOf,
  stopMovedFurther,
  type BookEnd,
  type BookFill,
  type BookLevel,
  type BookSummary,
} from '@/engine/journal-book';
import { assetClassOf, disciplineScore, dualCurves, type AssetClass, type ProTrade } from '@/engine/journal-pro';
import type { TrainerTrade } from '@/engine/trainer-backtest';
import { useFormat, useHref, useT } from '@/i18n/client';
import { changeSetting, useSettings } from '@/lib/bar/use-settings';
import { askConnect } from '@/lib/connect';
import { useTrainerTrades } from '@/lib/movers/trainer-store';
import { JOURNAL_STORE, SAFETY } from '@/lib/network';
import { TERMINAL } from '@/lib/places';
import { keyOf, syncOffer, useJournalBook, type JournalPlace, type JournalTradeRow } from '@/lib/portfolio/journal-client';
import { sampleBundle, useJournalExtra, type DiaryNote, type JournalDepth, type JournalUnit } from '@/lib/portfolio/journal-extra';
import type { UnfundedWhy } from '@/lib/portfolio/journal-funding';
import { EMPTY_NOTE, ENTER_TAGS, EXIT_TAGS, type JournalNote, type KeptWay } from '@/lib/portfolio/journal-kept';
import { coinWord, priceWord, usdWord } from '@/lib/portfolio/view';
import { walletHolds } from '@/lib/replay/mine';
import { Connect } from '../account/Connect';
import s from '../account/page.module.css';
import { useAccount } from '../account/useAccount';
import { useTerminalSigner } from '../cup/signer';
import { CupSignerDoor, RulesDoor } from '../trading/door';
import { CloudSyncAuto } from '../workspace/CloudSyncAuto';
import { JournalCalendar } from './JournalCalendar';
import { JournalEquity } from './JournalEquity';
import j from './journal-page.module.css';
import v from './journal-v2.module.css';
import { deviceOffset, localDate, tookWord } from './journal-words';

/** The card, with the chart and its engine, comes only when a trade is opened. */
const JournalCard = dynamic(() => import('./JournalCard'), { ssr: false, loading: () => <div className={`${s.card} ${j.state}`}>…</div> });
/**
 * Where the money goes — filters, what costs money, the price of breaks, details, weeks, the spreadsheet — only in a
 * build that has it (`RXN_JOURNAL_INSIGHT`).
 */
const JournalInsight = process.env.NEXT_PUBLIC_RXN_JOURNAL_INSIGHT === 'on' ? dynamic(() => import('./JournalInsight'), { ssr: false, loading: () => <div className={`${s.card} ${j.state}`}>…</div> }) : null;

const TRADES = process.env.NEXT_PUBLIC_RXN_TRADING === 'on';
const DAY = 86_400_000;
const PERIODS = { d7: 7, d30: 30, all: null } as const;
type Period = keyof typeof PERIODS;
type ViewMode = JournalPlace | 'trainer' | 'sample';
type SortKey = 'time' | 'net' | 'r' | 'costs';

function trainerTradeToJournalRow(tr: TrainerTrade): JournalTradeRow {
  const end: BookEnd =
    tr.reason === 'sl' ? 'stop' : tr.reason === 'tp' ? 'take-profit' : tr.reason === 'liquidation' ? 'liquidation' : 'close';
  const openFill: BookFill = {
    t: tr.openedAt,
    px: tr.entryPx,
    sz: tr.sizeCoins,
    side: tr.side === 'long' ? 'buy' : 'sell',
    fee: tr.feesUsd / 2,
  };
  const closeFill: BookFill = {
    t: tr.closedAt,
    px: tr.exitPx,
    sz: tr.sizeCoins,
    side: tr.side === 'long' ? 'sell' : 'buy',
    fee: tr.feesUsd / 2,
    pnl: tr.grossUsd,
  };
  const levels: BookLevel[] = [];
  if (tr.stopPx !== null) levels.push({ kind: 'stop', px: tr.stopPx, from: tr.openedAt, to: tr.closedAt });
  if (tr.targetPx !== null) levels.push({ kind: 'take-profit', px: tr.targetPx, from: tr.openedAt, to: tr.closedAt });
  const plan =
    tr.stopPx !== null && tr.riskUsd !== null
      ? {
          why: tr.note || 'trainer',
          note: tr.note || null,
          stop: tr.stopPx,
          target: tr.targetPx,
          size: tr.sizeCoins,
          lot: tr.sizeCoins,
          riskUsd: tr.riskUsd,
          rewardUsd: tr.targetPx !== null ? Math.abs(tr.targetPx - tr.entryPx) * tr.sizeCoins : null,
        }
      : null;
  return {
    id: tr.id,
    place: 'demo',
    coin: tr.coin,
    side: tr.side,
    openedAt: tr.openedAt,
    closedAt: tr.closedAt,
    fills: [openFill, closeFill],
    funding: [],
    feeRxn: null,
    end,
    levels,
    levelsKnown: true,
    plan,
    market: null,
    slippageUsd: tr.slippageUsd,
    price: tr.grossUsd,
    fees: tr.feesUsd,
    funding$: 0,
    net: tr.netUsd,
    peak: tr.sizeCoins,
    entry: tr.entryPx,
    exit: tr.exitPx,
    funded: true,
    unfunded: null,
    fillCount: 2,
    cut: false,
  };
}

/** Rows a list shows at first, and more a press. */
const SHOWN = 40;
/** Below this many trades the figures say little yet, and the page says so. */
const FEW = 20;

const tone = (n: number) => (n > 0.004 ? s.up : n < -0.004 ? s.down : '');
const EMPTY_BROKE: ReadonlyMap<string, readonly string[]> = new Map();

function toProTrades(
  rows: readonly JournalTradeRow[],
  notes: Readonly<Record<string, JournalNote>>,
  meta: Readonly<Record<string, Readonly<{ playbookId: string | null }>>> = {},
): ProTrade[] {
  return rows.map((r) => {
    const n = notes[r.id];
    const tags = n ? [...new Set([...n.enter, ...n.exit])] : [];
    return {
      id: r.id,
      coin: r.coin,
      side: r.side,
      openedAt: r.openedAt,
      closedAt: r.closedAt,
      net: r.net,
      price: r.price,
      fees: r.fees,
      funding: r.funded ? r.funding$ : 0,
      peak: r.peak,
      entry: r.entry,
      exit: r.exit,
      plan: r.plan ? { size: r.plan.size, lot: r.plan.lot, riskUsd: r.plan.riskUsd } : null,
      levels: r.levels,
      fills: r.fills,
      tags,
      playbookId: meta[r.id]?.playbookId ?? null,
      processRating: n?.rating ?? null,
    };
  });
}

/* ---------------------------------------------------------- Optical KPI Ribbon -- */

function WinArc({ share }: { share: number | null }) {
  const pctVal = share === null ? 0 : Math.max(0, Math.min(1, share));
  const r = 18;
  const semi = Math.PI * r;
  const dash = semi * pctVal;
  return (
    <svg width={48} height={30} viewBox="0 0 48 30" aria-hidden="true" style={{ flexShrink: 0 }}>
      <path d="M 6 24 A 18 18 0 0 1 42 24" fill="none" stroke="rgba(238,241,255,0.1)" strokeWidth={4.5} strokeLinecap="round" />
      <path d="M 6 24 A 18 18 0 0 1 42 24" fill="none" stroke={pctVal >= 0.5 ? '#14f195' : '#ff9f43'} strokeWidth={4.5} strokeLinecap="round" strokeDasharray={`${dash.toFixed(1)} ${semi.toFixed(1)}`} />
    </svg>
  );
}

function DisciplineRing({ score, grade }: { score: number; grade: 'A' | 'B' | 'C' | 'D' }) {
  const r = 18;
  const circ = 2 * Math.PI * r;
  const dash = circ * (Math.max(0, Math.min(100, score)) / 100);
  const stroke = score >= 82 ? '#14f195' : score >= 65 ? '#c9a2ff' : score >= 48 ? '#ffb23f' : '#ff4b3a';
  return (
    <div className={v.ringWrap}>
      <svg width={44} height={44} viewBox="0 0 44 44" aria-hidden="true">
        <circle cx={22} cy={22} r={r} fill="none" stroke="rgba(238,241,255,0.09)" strokeWidth={3.5} />
        <circle
          cx={22}
          cy={22}
          r={r}
          fill="none"
          stroke={stroke}
          strokeWidth={3.5}
          strokeLinecap="round"
          strokeDasharray={`${dash.toFixed(1)} ${circ.toFixed(1)}`}
          transform="rotate(-90 22 22)"
        />
      </svg>
      <span className={v.ringGrade} style={{ color: stroke }}>
        {grade}
      </span>
    </div>
  );
}

function Figures({
  sum,
  proTrades,
  place,
  unit,
  depth,
  broke,
}: {
  sum: BookSummary;
  proTrades: readonly ProTrade[];
  place: JournalPlace;
  unit: JournalUnit;
  depth: JournalDepth;
  broke?: ReadonlyMap<string, readonly string[]>;
}) {
  const t = useT('traderJournal');
  const pct = (n: number | null) => (n === null ? t('figures.none') : `${Math.round(n * 100)}%`);
  const disc = useMemo(() => disciplineScore(proTrades, broke ?? EMPTY_BROKE), [proTrades, broke]);
  const rSum = useMemo(() => {
    let total = 0;
    let count = 0;
    for (const x of proTrades) {
      const rv = rOf(x.net, x.plan?.riskUsd);
      if (rv !== null) {
        total += rv;
        count += 1;
      }
    }
    return count > 0 ? Math.round(total * 10) / 10 : null;
  }, [proTrades]);

  const useR = unit === 'r' && rSum !== null;
  const expectancy = sum.count > 0 ? sum.net / sum.count : null;
  const avgWinAbs = Math.abs(sum.avgWin ?? 0);
  const avgLossAbs = Math.abs(sum.avgLoss ?? 0);
  const avgTotal = avgWinAbs + avgLossAbs || 1;
  const winBarPct = Math.round((avgWinAbs / avgTotal) * 100);
  const costsTotal = sum.fees - sum.funding;

  return (
    <div className={`${v.kpiGrid} ${depth === 'simple' ? v.kpiGridSimple : ''}`} data-testid={`journal-figures-${place}`}>
      {/* 1. Net Result */}
      <div className={`${v.glass} ${v.kpiCard} ${sum.net > 0.004 ? v.kpiCardUp : sum.net < -0.004 ? v.kpiCardDown : ''}`}>
        <div className={v.kpiHead}>
          <span>{t('figures.net')}</span>
          <span className={v.help} tabIndex={0} aria-label={t('v2.help.net')}>
            ?
            <span className={v.helpTip}>{t('v2.help.net')}</span>
          </span>
        </div>
        <p className={`${v.kpiVal} ${tone(sum.net)}`} data-pnl={useR ? undefined : ''}>
          {useR ? `${rSum! > 0 ? '+' : ''}${rSum}R` : usdWord(sum.net, { sign: true })}
        </p>
        <p className={v.kpiSub}>
          {!useR && rSum !== null && (
            <span className={tone(rSum)} style={{ fontWeight: 700 }}>
              {rSum > 0 ? '+' : ''}
              {rSum}R
            </span>
          )}
          <span data-pnl="">
            {t('cols.costs')}: {usdWord(costsTotal)}
          </span>
        </p>
      </div>

      {/* 2. Winrate + Arc Gauge */}
      <div className={`${v.glass} ${v.kpiCard}`}>
        <div className={v.kpiHead}>
          <span>{t('figures.wins')}</span>
          <span className={v.help} tabIndex={0} aria-label={t('v2.help.winrate')}>
            ?
            <span className={v.helpTip}>{t('v2.help.winrate')}</span>
          </span>
        </div>
        <div className={v.kpiBody}>
          <p className={v.kpiVal}>{pct(sum.winShare)}</p>
          <WinArc share={sum.winShare} />
        </div>
        <p className={v.kpiSub}>{t('figures.winsOf', { wins: sum.wins, count: sum.count })}</p>
      </div>

      {/* 3. Avg Win · Avg Loss + Proportion Bar */}
      <div className={`${v.glass} ${v.kpiCard}`}>
        <div className={v.kpiHead}>
          <span>{t('figures.avg')}</span>
          <span className={v.help} tabIndex={0} aria-label={t('v2.help.avg')}>
            ?
            <span className={v.helpTip}>{t('v2.help.avg')}</span>
          </span>
        </div>
        <p className={v.kpiPair} data-pnl="">
          <span className={s.up}>{sum.avgWin === null ? t('figures.none') : usdWord(sum.avgWin, { sign: true, compact: true })}</span>
          <span className={s.dim}>/</span>
          <span className={s.down}>{sum.avgLoss === null ? t('figures.none') : usdWord(sum.avgLoss, { sign: true, compact: true })}</span>
        </p>
        <div className={v.microBar} aria-hidden="true">
          <span className={v.microBarUp} style={{ width: `${winBarPct}%` }} />
          <span className={v.microBarDown} style={{ width: `${100 - winBarPct}%` }} />
        </div>
      </div>

      {/* 4. Profit Factor & Expectancy */}
      <div className={`${v.glass} ${v.kpiCard}`}>
        <div className={v.kpiHead}>
          <span>{t('figures.perLoss')}</span>
          <span className={v.help} tabIndex={0} aria-label={t('v2.help.pf')}>
            ?
            <span className={v.helpTip}>{t('v2.help.pf')}</span>
          </span>
        </div>
        <p className={v.kpiVal}>{sum.perLoss === null ? t('figures.none') : usdWord(sum.perLoss)}</p>
        <p className={v.kpiSub} data-pnl="">
          {expectancy !== null ? `${t('v2.kpi.perTrade')}: ${usdWord(expectancy, { sign: true })}` : t('figures.none')}
        </p>
      </div>

      {/* 5. Discipline Score Ring (Pro depth) */}
      {depth === 'pro' && (
        <div className={`${v.glass} ${v.kpiCard}`} data-testid="journal-discipline-card">
          <div className={v.kpiHead}>
            <span>{t('v2.kpi.discipline')}</span>
            <span className={v.help} tabIndex={0} aria-label={t('v2.help.discipline')}>
              ?
              <span className={v.helpTip}>{t('v2.help.discipline')}</span>
            </span>
          </div>
          <div className={v.kpiBody}>
            <p className={v.kpiVal}>
              {disc.score ?? '—'}
              {disc.score !== null && <small style={{ fontSize: 13, opacity: 0.45, fontWeight: 600 }}>/100</small>}
            </p>
            <DisciplineRing score={disc.score ?? 0} grade={disc.grade ?? 'D'} />
          </div>
          <div className={v.discBars}>
            <span className={v.discRow}>
              {t('v2.kpi.planRate')} <b>{Math.round(disc.planRate * 100)}%</b>
            </span>
            <span className={v.discRow}>
              {t('v2.kpi.stopRate')} <b>{Math.round(disc.stopRate * 100)}%</b>
            </span>
          </div>
        </div>
      )}

      {/* 6. Max Drawdown (Pro depth) */}
      {depth === 'pro' && (
        <div className={`${v.glass} ${v.kpiCard}`}>
          <div className={v.kpiHead}>
            <span>{t('figures.drawdown')}</span>
            <span className={v.help} tabIndex={0} aria-label={t('v2.help.drawdown')}>
              ?
              <span className={v.helpTip}>{t('v2.help.drawdown')}</span>
            </span>
          </div>
          <p className={`${v.kpiVal} ${sum.drawdown < 0 ? s.down : ''}`} data-pnl="">
            {usdWord(sum.drawdown, { sign: true })}
          </p>
          <p className={v.kpiSub}>
            {t('v2.kpi.cleanTrades', { clean: Math.max(0, proTrades.length - disc.brokenCount), total: proTrades.length })}
          </p>
        </div>
      )}
    </div>
  );
}

/**
 * Each day's net and costs as the list says them: in cents that add up to the period's net and costs, as the figures
 * above say them.
 */
function daysShown(sum: BookSummary): ReadonlyMap<string, Readonly<{ net: number; costs: number }>> {
  const nets = centsThatSum(sum.days.map((d) => d.net), sum.net);
  const costs = centsThatSum(sum.days.map((d) => d.costs), sum.fees - sum.funding);
  return new Map(sum.days.map((d, i) => [d.day, { net: nets[i]!, costs: costs[i]! }] as const));
}

/** Marks the list leaves to the stop and the plan's size: the rest of what a trade broke wears one mark of its own. */
const OWN_MARKS = new Set(['STOP_FURTHER', 'PLAN_ADDED']);

/* ---------------------------------------------------------- Power Trade Table -- */

function MfeMaeBar({ best, worst, maxScale }: { best: number | null; worst: number | null; maxScale: number }) {
  if (best === null && worst === null) return <span className={s.dim}>—</span>;
  const pos = Math.max(0, best ?? 0);
  const neg = Math.abs(Math.min(0, worst ?? 0));
  const posPct = Math.min(100, Math.round((pos / maxScale) * 100));
  const negPct = Math.min(100, Math.round((neg / maxScale) * 100));
  return (
    <span className={v.mfeBarWrap}>
      <span className={v.mfeNums} data-pnl="">
        <span className={s.down}>{worst !== null ? usdWord(worst, { sign: true, compact: true }) : '—'}</span>
        <span className={s.up}>{best !== null ? usdWord(best, { sign: true, compact: true }) : '—'}</span>
      </span>
      <span className={v.mfeTrack} aria-hidden="true">
        <span className={v.mfeNegHalf}>
          <span className={v.mfeNegFill} style={{ width: `${negPct}%` }} />
        </span>
        <span className={v.mfePosHalf}>
          <span className={v.mfePosFill} style={{ width: `${posPct}%` }} />
        </span>
      </span>
    </span>
  );
}

function List({
  rows,
  place,
  days,
  onOpen,
  broke,
  brokeWord,
  waysMap,
  notesMap,
  onQuickTag,
}: {
  rows: readonly JournalTradeRow[];
  place: JournalPlace;
  days: ReadonlyMap<string, Readonly<{ net: number; costs: number }>>;
  onOpen: (row: JournalTradeRow) => void;
  broke?: ReadonlyMap<string, readonly string[]>;
  brokeWord?: string;
  waysMap?: Readonly<Record<string, KeptWay>>;
  notesMap?: Readonly<Record<string, JournalNote>>;
  onQuickTag?: (row: JournalTradeRow, tag: string) => void;
}) {
  const t = useT('traderJournal');
  const f = useFormat();
  const storeWays = useJournalBook((st) => st.ways);
  const orders = useJournalBook((st) => st.orders);
  const storeNotes = useJournalBook((st) => (place === 'demo' ? st.demoNotes : st.notes));
  const ways = waysMap ?? storeWays;
  const notes = notesMap ?? storeNotes;

  const [shown, setShown] = useState(SHOWN);
  const [query, setQuery] = useState('');
  const [clsFilter, setClsFilter] = useState<'all' | AssetClass>('all');
  const [sortBy, setSortBy] = useState<SortKey>('time');
  const [sortAsc, setSortAsc] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);

  const toggleSort = (key: SortKey) => {
    if (sortBy === key) setSortAsc((x) => !x);
    else {
      setSortBy(key);
      setSortAsc(false);
    }
  };

  const reasonsOf = (id: string) => {
    const n = notes[id];
    if (!n) return '—';
    const words = [
      ...n.enter.map((tag) => ((ENTER_TAGS as readonly string[]).includes(tag) ? t(`card.enterTags.${tag}` as Parameters<typeof t>[0]) : tag)),
      ...n.exit.map((tag) => ((EXIT_TAGS as readonly string[]).includes(tag) ? t(`card.exitTags.${tag}` as Parameters<typeof t>[0]) : tag)),
    ];
    return words.length ? words.join(' · ') : '—';
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = rows.filter((r) => {
      if (clsFilter !== 'all' && assetClassOf(r.coin) !== clsFilter) return false;
      if (!q) return true;
      const n = notes[r.id];
      const hay = `${r.coin} ${coinWord(r.coin)} ${n?.why ?? ''} ${n?.memo ?? ''} ${n?.enter.join(' ') ?? ''} ${n?.exit.join(' ') ?? ''}`.toLowerCase();
      return hay.includes(q);
    });
    if (sortBy !== 'time' || sortAsc) {
      const dir = sortAsc ? 1 : -1;
      list = [...list].sort((a, b) => {
        if (sortBy === 'time') return (a.closedAt - b.closedAt) * dir;
        if (sortBy === 'net') return (a.net - b.net) * dir;
        if (sortBy === 'r') return ((rOf(a.net, a.plan?.riskUsd) ?? -999) - (rOf(b.net, b.plan?.riskUsd) ?? -999)) * dir;
        return (a.fees - a.funding$ - (b.fees - b.funding$)) * dir;
      });
    }
    return list;
  }, [rows, query, clsFilter, sortBy, sortAsc, notes]);

  const maxExcursion = useMemo(() => {
    let m = 25;
    for (const r of filtered) {
      const w = ways[r.id];
      if (w?.best) m = Math.max(m, Math.abs(w.best.usd));
      if (w?.worst) m = Math.max(m, Math.abs(w.worst.usd));
    }
    return m;
  }, [filtered, ways]);

  const groups = useMemo(() => {
    const slice = filtered.slice(0, shown);
    if (sortBy !== 'time') return [{ day: '', rows: slice }];
    const out: { day: string; rows: JournalTradeRow[] }[] = [];
    for (const r of slice) {
      const d = dayKeyOf(r.closedAt, deviceOffset);
      const last = out[out.length - 1];
      if (last?.day === d) last.rows.push(r);
      else out.push({ day: d, rows: [r] });
    }
    return out;
  }, [filtered, shown, sortBy]);

  const summary = useMemo(() => bookSummary(filtered.map((r) => ({ coin: r.coin, closedAt: r.closedAt, net: r.net, fees: r.fees, funding: r.funding$ })), deviceOffset), [filtered]);
  const hasHip3 = useMemo(() => rows.some((r) => assetClassOf(r.coin) === 'hip3'), [rows]);
  const endWord = (r: JournalTradeRow) => (r.place === 'live' && !r.levelsKnown && r.end === 'close' ? t(orders === 'reading' ? 'ends.reading' : 'ends.unknown') : t(`ends.${r.end === 'take-profit' ? 'tp' : r.end}`));
  const arrow = (key: SortKey) => (sortBy === key ? (sortAsc ? ' ↑' : ' ↓') : '');

  return (
    <div className={`${v.glass} ${j.list}`} style={{ padding: 0 }} data-testid={`journal-list-${place}`}>
      {/* Table Search & Asset Class Toolbar */}
      <div className={v.tableTools}>
        <input
          type="search"
          className={v.searchInput}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('v2.table.search')}
          aria-label={t('v2.table.search')}
          data-testid="journal-table-search"
        />
        {hasHip3 && (
          <div className={v.pillGroup} role="group">
            {(['all', 'crypto', 'hip3'] as const).map((cl) => (
              <button key={cl} type="button" className={v.pillBtn} aria-pressed={clsFilter === cl} onClick={() => setClsFilter(cl)}>
                {t(`v2.classes.${cl}` as Parameters<typeof t>[0])}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className={j.colHead} aria-hidden="true" style={{ paddingLeft: 42 }}>
        <span>{t('cols.trade')}</span>
        <button type="button" className={`${v.sortBtn} ${sortBy === 'time' ? v.sortActive : ''}`} onClick={() => toggleSort('time')}>
          {t('cols.when')}
          {arrow('time')}
        </button>
        <span>{t('cols.inOut')}</span>
        <button type="button" className={`${v.sortBtn} ${sortBy === 'net' ? v.sortActive : ''}`} onClick={() => toggleSort('net')}>
          {t('cols.result')}
          {arrow('net')}
        </button>
        <button type="button" className={`${v.sortBtn} ${sortBy === 'r' ? v.sortActive : ''}`} onClick={() => toggleSort('r')}>
          {t('cols.r')}
          {arrow('r')}
        </button>
        <span>{t('cols.way')}</span>
        <button type="button" className={`${v.sortBtn} ${j.costsCell} ${sortBy === 'costs' ? v.sortActive : ''}`} onClick={() => toggleSort('costs')}>
          {t('cols.costs')}
          {arrow('costs')}
        </button>
        <span className={j.exitHead}>{t('cols.exit')}</span>
        <span className={j.wideCell}>{t('card.money.hl')}</span>
        <span className={j.wideCell}>{t('card.money.app')}</span>
        <span className={j.wideCell}>{t('card.market.funding')}</span>
        <span className={j.wideCell}>{t('cols.reasons')}</span>
      </div>

      {groups.map((g, gi) => {
        const said = g.day ? days.get(g.day) : undefined;
        const net = said?.net ?? g.rows.reduce((a, r) => a + r.net, 0);
        const costs = said?.costs ?? g.rows.reduce((a, r) => a + r.fees - r.funding$, 0);
        return (
          <div key={g.day || `s-${gi}`}>
            {g.day && g.rows[0] && (
              <p className={j.dayHead}>
                <span data-pnl="">{t('dayLine', { date: localDate(f, g.rows[0]!.closedAt, { month: 'short', day: 'numeric' }), count: g.rows.length, net: usdWord(net, { sign: true }), costs: usdWord(costs) })}</span>
              </p>
            )}
            {g.rows.map((r) => {
              const R = rOf(r.net, r.plan?.riskUsd);
              const way = ways[r.id];
              const facts = planMark({ plan: r.plan, peak: r.peak });
              const further = stopMovedFurther(r.side, r.levels);
              const isOpen = expanded === r.id;
              const isHip3 = assetClassOf(r.coin) === 'hip3';
              const n = notes[r.id] ?? EMPTY_NOTE;
              return (
                <div key={r.id} className={v.rowWrap}>
                  <div className={v.rowFlex}>
                    <button
                      type="button"
                      className={`${v.expandBtn} ${isOpen ? v.expandBtnOpen : ''}`}
                      aria-expanded={isOpen}
                      aria-label={t('v2.table.quickPreview')}
                      onClick={() => setExpanded(isOpen ? null : r.id)}
                    >
                      ▸
                    </button>
                    <button type="button" className={j.row} style={{ flex: 1, borderTop: 0, paddingLeft: 6 }} onClick={() => onOpen(r)} data-testid="journal-row" data-trade={r.id}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                        <b>{coinWord(r.coin)}</b>
                        <span className={`${v.sidePill} ${r.side === 'long' ? v.sideLong : v.sideShort}`}>{t(r.side)}</span>
                        {isHip3 && <span className={v.classTag}>HIP-3</span>}
                      </span>
                      <span>
                        {localDate(f, r.openedAt, { hour: '2-digit', minute: '2-digit' })} · {tookWord(r.closedAt - r.openedAt, t)}
                      </span>
                      <span>
                        {priceWord(r.entry)} → {priceWord(r.exit)}
                      </span>
                      <span className={tone(r.net)} style={{ fontWeight: 700 }} data-pnl="">
                        {usdWord(r.net, { sign: true })}
                      </span>
                      <span title={R === null ? t('noR') : undefined} className={R !== null ? tone(R) : s.dim}>
                        {R === null ? '—' : `${R > 0 ? '+' : ''}${R}R`}
                      </span>
                      <span>
                        <MfeMaeBar best={way?.best?.usd ?? null} worst={way?.worst?.usd ?? null} maxScale={maxExcursion} />
                      </span>
                      <span className={`${s.dim} ${j.costsCell}`} data-pnl="">
                        {usdWord(r.fees - r.funding$)}
                      </span>
                      <span className={j.exitCell}>
                        {endWord(r)}
                        {facts && <span className={`${j.badge} ${facts === 'added' ? j.badgeWarn : ''}`}>{t(`marks.${facts}`)}</span>}
                        {!r.funded && (
                          <span className={j.badge} data-testid="journal-row-unfunded">
                            {t('marks.unfunded')}
                          </span>
                        )}
                        {further && <span className={`${j.badge} ${j.badgeBad}`}>{t('marks.stopFurther')}</span>}
                        {brokeWord && (broke?.get(r.id) ?? []).some((c) => !OWN_MARKS.has(c)) && (
                          <span className={`${j.badge} ${j.badgeBad}`} data-testid="journal-row-broke">
                            {brokeWord}
                          </span>
                        )}
                      </span>
                      <span className={`${s.dim} ${j.wideCell}`} data-pnl="">
                        {usdWord(-(r.fees - (r.feeRxn ?? 0)), { sign: true })}
                      </span>
                      <span className={`${s.dim} ${j.wideCell}`} data-pnl="">
                        {r.feeRxn === null ? '—' : usdWord(-r.feeRxn, { sign: true })}
                      </span>
                      <span className={`${s.dim} ${j.wideCell}`} data-pnl="">
                        {r.funded ? usdWord(r.funding$, { sign: true }) : '—'}
                      </span>
                      <span className={`${s.dim} ${j.wideCell}`}>{reasonsOf(r.id)}</span>
                    </button>
                  </div>

                  {/* Inline Drawer: Quick-Tagging + Note Preview + Jump to Trade Studio */}
                  {isOpen && (
                    <div className={v.inlineDrawer}>
                      <div>
                        <span className={s.dim} style={{ fontSize: 11, display: 'block', marginBottom: 6 }}>
                          {t('v2.table.quickTags')}
                        </span>
                        <div className={v.inlineTags}>
                          {ENTER_TAGS.map((tg) => (
                            <button
                              key={tg}
                              type="button"
                              className={v.quickTag}
                              aria-pressed={n.enter.includes(tg)}
                              disabled={!onQuickTag}
                              onClick={() => onQuickTag?.(r, tg)}
                            >
                              {t(`card.enterTags.${tg}` as Parameters<typeof t>[0])}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div style={{ fontSize: 12.5, color: 'var(--text-dim)' }}>
                        {n.why || n.memo ? (
                          <>
                            {n.why && <div style={{ color: 'var(--text)', fontWeight: 600 }}>{n.why}</div>}
                            {n.memo && <div style={{ marginTop: 3 }}>{n.memo}</div>}
                          </>
                        ) : (
                          <span className={s.dim}>{t('v2.table.noNote')}</span>
                        )}
                      </div>
                      <button type="button" className={v.btnPrimary} style={{ height: 34, padding: '0 14px', fontSize: 12.5 }} onClick={() => onOpen(r)}>
                        {t('v2.table.openStudio')} →
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        );
      })}

      {filtered.length > shown && (
        <button type="button" className={j.more} onClick={() => setShown(shown + SHOWN)}>
          {t('more')}
        </button>
      )}

      {/* Sticky Summary Footer */}
      {filtered.length > 0 && (
        <div className={v.stickySummary}>
          <span>
            {t('v2.table.total')}: <b>{summary.count}</b>
          </span>
          <span>
            {t('figures.wins')}: <b>{summary.winShare !== null ? `${Math.round(summary.winShare * 100)}%` : '—'}</b>
          </span>
          <span>
            {t('figures.net')}:{' '}
            <b className={tone(summary.net)} data-pnl="">
              {usdWord(summary.net, { sign: true })}
            </b>
          </span>
          <span>
            {t('cols.costs')}:{' '}
            <b data-pnl="">{usdWord(summary.fees - summary.funding)}</b>
          </span>
        </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------- Book Layout -- */

function Book({
  rows,
  place,
  day,
  onDay,
  onOpen,
  listKey,
  fewNote = true,
  between = null,
  instead = null,
  broke,
  brokeWord,
  hideOverview = false,
  unit = 'usd',
  depth = 'pro',
  waysMap,
  notesMap,
  diaryMap,
  onQuickTag,
}: {
  rows: readonly JournalTradeRow[];
  place: JournalPlace;
  day: string | null;
  onDay: (day: string | null) => void;
  onOpen: (row: JournalTradeRow) => void;
  listKey: string;
  fewNote?: boolean;
  between?: ReactNode;
  instead?: ReactNode;
  broke?: ReadonlyMap<string, readonly string[]>;
  brokeWord?: string;
  hideOverview?: boolean;
  unit?: JournalUnit;
  depth?: JournalDepth;
  waysMap?: Readonly<Record<string, KeptWay>>;
  notesMap?: Readonly<Record<string, JournalNote>>;
  diaryMap?: Readonly<Record<string, DiaryNote>>;
  onQuickTag?: (row: JournalTradeRow, tag: string) => void;
}) {
  const t = useT('traderJournal');
  const storeNotes = useJournalBook((st) => (place === 'demo' ? st.demoNotes : st.notes));
  const extraDiary = useJournalExtra((st) => st.diary);
  const notes = notesMap ?? storeNotes;
  const diary = diaryMap ? { ...diaryMap, ...extraDiary } : extraDiary;

  const sum = useMemo(() => bookSummary(rows.map((r) => ({ coin: r.coin, closedAt: r.closedAt, net: r.net, fees: r.fees, funding: r.funding$ })), deviceOffset), [rows]);
  const days = useMemo(() => daysShown(sum), [sum]);
  const listed = useMemo(() => (day ? rows.filter((r) => dayKeyOf(r.closedAt, deviceOffset) === day) : rows), [rows, day]);
  const extraMeta = useJournalExtra((st) => st.meta);
  const proTrades = useMemo(() => toProTrades(rows, notes, extraMeta), [rows, notes, extraMeta]);
  const curves = useMemo(() => dualCurves(proTrades, broke ?? EMPTY_BROKE), [proTrades, broke]);
  const byId = useMemo(() => new Map(rows.map((r) => [r.id, r] as const)), [rows]);

  const month = rows[0]!.closedAt;
  const share = feeShare(sum.net, sum.fees);
  const [fees, paid] = centsThatSum([sum.fees, -sum.funding], sum.fees - sum.funding);
  const feesLine =
    share !== null
      ? t('costsLine', { fees: usdWord(fees!), share: `${share}%`, funding: usdWord(-paid!, { sign: true }) })
      : t('costsNoShare', { fees: usdWord(fees!), funding: usdWord(-paid!, { sign: true }) });

  return (
    <>
      {!hideOverview && (
        <>
          {fewNote && sum.count < FEW && <p className={j.few}>{t('states.few', { count: sum.count })}</p>}
          <Figures sum={sum} proTrades={proTrades} place={place} unit={unit} depth={depth} broke={broke} />
          <div className={v.heroSplit}>
            <JournalEquity
              curves={curves}
              unit={unit}
              feesLine={feesLine}
              onSelectTrade={(id) => {
                const hit = byId.get(id);
                if (hit) onOpen(hit);
              }}
            />
            <JournalCalendar
              days={sum.days}
              shown={days}
              trades={proTrades}
              broke={broke}
              diary={diary}
              anchorMs={month}
              unit={unit}
              picked={day}
              onPick={onDay}
            />
          </div>
        </>
      )}
      {between}
      {instead ?? <List key={listKey} rows={listed} place={place} days={days} onOpen={onOpen} broke={broke} brokeWord={brokeWord} waysMap={waysMap} notesMap={notesMap} onQuickTag={onQuickTag} />}
    </>
  );
}

/* ---------------------------------------------------------- Compact Sync & Status Pill -- */

async function signerFor(account: ReturnType<typeof useAccount>, address: string) {
  /* Terminal wallet bridge covers Solana Seeker, WalletConnect, Privy email and browser extensions. */
  const term = useTerminalSigner.getState();
  if (term.provider && term.address?.toLowerCase() === address.toLowerCase()) return term.provider;
  if (account.whose?.wallet) return account.whose.wallet.provider;
  for (const w of account.wallets) if ((await walletHolds(w.provider, address)) === 'yes') return w.provider;
  return null;
}

function CloudChip({ place, address, own }: { place: JournalPlace; address: string | null; own: boolean }) {
  const t = useT('traderJournal');
  const sync = useJournalBook((st) => st.sync);
  const connect = useJournalBook((st) => st.connect);
  const cloudState = useJournalExtra((st) => st.cloudState);
  const account = useAccount();
  if (place !== 'live' || !address || !own || !JOURNAL_STORE) return null;
  const offer = syncOffer(JOURNAL_STORE, sync);
  if (offer === 'device') return null;

  const triggerSync = async () => {
    const signer = await signerFor(account, address);
    if (!signer) {
      if (TRADES) askConnect();
      return;
    }
    await connect(signer);
  };

  if (sync === 'on') {
    return (
      <span className={`${v.cloudChip} ${v.cloudChipOn}`} data-testid="journal-cloud-synced" title={t('sync.on')}>
        <i className={`${v.statusDot} ${v.statusDotLive} ${cloudState === 'syncing' ? v.cloudPulse : ''}`} />
        <span>☁ {t('v2.status.synced')}</span>
      </span>
    );
  }
  if (sync === 'asking') {
    return (
      <span className={v.cloudChip} data-testid="journal-cloud-asking">
        <span>☁ {t('sync.asking')}</span>
      </span>
    );
  }
  if (offer !== 'ask') return null;
  return (
    <button type="button" className={`${v.cloudChip} ${v.cloudChipAsk}`} title={t('sync.what')} onClick={() => void triggerSync()} data-testid="journal-cloud-sync-btn">
      <span>☁ {t('sync.ask')}</span>
    </button>
  );
}

function SyncLine({ place, address, own }: { place: JournalPlace; address: string | null; own: boolean }) {
  const t = useT('traderJournal');
  const sync = useJournalBook((st) => st.sync);
  const connect = useJournalBook((st) => st.connect);
  const account = useAccount();
  const [noWallet, setNoWallet] = useState(false);
  if (place === 'demo')
    return (
      <p>
        <span>{t('demoDevice')}</span> · <span className={j.hint}>{t('localTime')}</span>
      </p>
    );
  if (!address || !own) return null;
  const offer = syncOffer(JOURNAL_STORE, sync);
  if (offer === 'device')
    return (
      <p data-testid="journal-sync" data-sync="device">
        <span>{t('sync.off')}</span> · <span className={j.hint}>{t('localTime')}</span>
      </p>
    );
  const ask = async () => {
    const signer = await signerFor(account, address);
    if (!signer) {
      if (TRADES) askConnect();
      else setNoWallet(true);
      return;
    }
    setNoWallet(false);
    await connect(signer);
  };
  return (
    <p data-testid="journal-sync" data-sync={sync}>
      <span>{noWallet ? t('sync.noWallet') : t(`sync.${sync}`)}</span>
      {offer === 'ask' && (
        <>
          {' '}
          <button type="button" className={v.leakGhost} onClick={() => void ask()}>
            {t('sync.ask')}
          </button>{' '}
          <span className={j.hint}>{t('sync.what')}</span>
        </>
      )}
      {' · '}
      <span className={j.hint}>{t('localTime')}</span>
    </p>
  );
}

function urlState(): Readonly<{ trade: string | null; mode: ViewMode | null }> {
  if (typeof location === 'undefined') return { trade: null, mode: null };
  const q = new URLSearchParams(location.search);
  const place = q.get('place');
  return {
    trade: q.get('trade'),
    mode: place === 'demo' || place === 'live' || place === 'trainer' || place === 'sample' ? place : null,
  };
}

/* ---------------------------------------------------------- Main JournalBody -- */

/**
 * rxn.gg/journal's body:
 * Sticky Obsidian-Glass Command Bar (`Наживо | Демо | Зразок`, `7д | 30д | Увесь`, `$ / R`, `Просто / Про`,
 * native Privacy Eye), quiet collapsible sync/status pill (zero technical text walls), Optical KPI Ribbon,
 * Dual-Curve Equity + 8-Column Monthly Calendar, Power Trade Table with inline quick-tag drawer, and 68/32
 * Split Trade Studio with Live Bar-by-Bar Replay.
 */
export function JournalBody() {
  const t = useT('traderJournal');
  const tp = useT('portfolio');
  const href = useHref();
  const f = useFormat();
  const account = useAccount();
  const address = account.whose?.address ?? null;
  const own = account.whose?.how !== 'lookup';
  const book = useJournalBook();
  const trainerTrades = useTrainerTrades((st) => st.trades);
  const clearTrainerTrades = useTrainerTrades((st) => st.clearTrades);
  const showPnl = useSettings((st) => st.showPnl);

  const unit = useJournalExtra((st) => st.unit);
  const depth = useJournalExtra((st) => st.depth);
  const setUnit = useJournalExtra((st) => st.setUnit);
  const setDepth = useJournalExtra((st) => st.setDepth);

  const [mode, setMode] = useState<ViewMode | null>(null);
  const [period, setPeriod] = useState<Period>('d30');
  const [day, setDay] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [mobileOptsOpen, setMobileOptsOpen] = useState(false);
  const [sampleNoteOverrides, setSampleNoteOverrides] = useState<Record<string, JournalNote>>({});

  useEffect(() => {
    useJournalExtra.getState().hydrate();
    useTrainerTrades.getState().load();
    book.loadDemo();
    const u = urlState();
    if (u.mode) setMode(u.mode);
    if (u.trade) setOpen(u.trade);
    const back = () => {
      const next = urlState();
      setOpen(next.trade);
      if (next.mode) setMode(next.mode);
    };
    window.addEventListener('popstate', back);
    return () => window.removeEventListener('popstate', back);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (address) book.loadLive(address);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [address]);

  const activeMode: ViewMode = mode ?? (account.ready && !address ? 'demo' : 'live');
  const isSample = activeMode === 'sample';
  const isTrainer = activeMode === 'trainer';
  const shown: JournalPlace = activeMode === 'live' ? 'live' : 'demo';

  /* Sync diary, playbooks and review metadata across Desktop, mobile browsers and Solana Seeker once key is open. */
  useEffect(() => {
    if (!isSample && !isTrainer && shown === 'live' && own && address && JOURNAL_STORE && book.sync === 'on') {
      const key = keyOf(address);
      if (key) {
        void useJournalExtra.getState().syncCloud(address, key);
        const onVisible = () => {
          if (document.visibilityState === 'visible') void useJournalExtra.getState().syncCloud(address, key);
        };
        document.addEventListener('visibilitychange', onVisible);
        return () => document.removeEventListener('visibilitychange', onVisible);
      }
    }
    useJournalExtra.getState().bindCloud(null, null);
    return undefined;
  }, [isSample, isTrainer, shown, own, address, book.sync]);

  const sample = useMemo(() => (isSample ? sampleBundle() : null), [isSample]);
  const sampleNotes = useMemo(() => (sample ? { ...sample.notes, ...sampleNoteOverrides } : undefined), [sample, sampleNoteOverrides]);
  const trainerRows = useMemo(
    () => [...trainerTrades].sort((a, b) => b.closedAt - a.closedAt).map(trainerTradeToJournalRow),
    [trainerTrades],
  );

  const all = isSample && sample ? sample.rows : isTrainer ? trainerRows : shown === 'live' ? book.liveRows : book.demoRows;
  const since = PERIODS[period] === null ? -Infinity : Date.now() - PERIODS[period]! * DAY;
  const inPeriod = useMemo(() => (isTrainer ? all : all.filter((r) => r.closedAt >= since)), [all, since, isTrainer]);

  const unfunded = useMemo(() => {
    const by: Record<UnfundedWhy, number> = { venue: 0, settling: 0, unread: 0, old: 0 };
    if (isSample || isTrainer) return by;
    for (const r of inPeriod) if (!r.funded && r.unfunded) by[r.unfunded] += 1;
    return by;
  }, [inPeriod, isSample, isTrainer]);

  const go = useCallback((trade: string | null, targetMode: ViewMode) => {
    const q = new URLSearchParams(location.search);
    if (trade) {
      q.set('trade', trade);
      q.set('place', targetMode);
    } else {
      q.delete('trade');
      q.delete('place');
    }
    history.pushState(null, '', `${location.pathname}${q.size ? `?${q}` : ''}`);
    setOpen(trade);
    if (trade) window.scrollTo({ top: 0 });
  }, []);

  const handleQuickTag = useCallback(
    (row: JournalTradeRow, tag: string) => {
      if (isSample && sample) {
        const cur = sampleNoteOverrides[row.id] ?? sample.notes[row.id] ?? EMPTY_NOTE;
        const enter = cur.enter.includes(tag) ? cur.enter.filter((x) => x !== tag) : [...cur.enter, tag];
        setSampleNoteOverrides((prev) => ({ ...prev, [row.id]: { ...cur, enter } }));
        return;
      }
      if (!own && row.place === 'live') return;
      const cur = (row.place === 'demo' ? book.demoNotes : book.notes)[row.id] ?? EMPTY_NOTE;
      const enter = cur.enter.includes(tag) ? cur.enter.filter((x) => x !== tag) : [...cur.enter, tag];
      void book.writeNote(row, { ...cur, enter });
    },
    [isSample, sample, sampleNoteOverrides, own, book],
  );

  /* Open Trade Studio */
  const openRow = open ? (all.find((r) => r.id === open) ?? null) : null;
  if (open && openRow) {
    const idx = all.indexOf(openRow);
    return (
      <JournalCard
        key={openRow.id}
        row={openRow}
        own={own}
        prev={all[idx + 1] ?? null}
        next={all[idx - 1] ?? null}
        onGo={(r) => go(r?.id ?? null, activeMode)}
        sample={isSample}
        sampleKept={isSample && sample ? (sample.kept[openRow.id] ?? null) : null}
        sampleNote={isSample && sampleNotes ? (sampleNotes[openRow.id] ?? null) : null}
        sampleMeta={isSample && sample ? (sample.meta[openRow.id] ?? null) : null}
      />
    );
  }

  const hasLiveWarn = !isSample && !isTrainer && shown === 'live' && (book.waiting || book.lastVisit?.failed || unfunded.unread > 0 || unfunded.settling > 0 || unfunded.venue > 0);
  const statusLabel = isSample
    ? t('v2.status.sample')
    : isTrainer
      ? t('v2.status.trainer')
      : shown === 'demo'
        ? t('v2.status.demo')
        : book.sync === 'on'
          ? t('v2.status.synced')
          : t('v2.status.local');

  const head = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {TRADES && CupSignerDoor && <CupSignerDoor />}
      <CloudSyncAuto />
      {/* Sticky Obsidian-Glass Command Bar */}
      <header className={v.cmdBar}>
        <div className={v.cmdLeft}>
          <div className={v.cmdBrandRow}>
            <div className={v.cmdBrand}>
              <h1 className={v.cmdTitle}>{t('title')}</h1>
            </div>
            <div className={v.mobileHeadActs}>
              <button
                type="button"
                className={`${v.mobileOptsBtn} ${mobileOptsOpen ? v.mobileOptsBtnOn : ''}`}
                aria-expanded={mobileOptsOpen}
                onClick={() => setMobileOptsOpen((x) => !x)}
                data-testid="journal-mobile-opts"
              >
                <span>
                  {t(`periods.${period}`)} · {unit === 'usd' ? '$' : 'R'} · {t(`v2.depth.${depth}` as Parameters<typeof t>[0])}
                </span>
                <span aria-hidden="true">{mobileOptsOpen ? '▴' : '▾'}</span>
              </button>
              <button
                type="button"
                className={`${v.iconBtn} ${!showPnl ? v.iconBtnOn : ''}`}
                aria-pressed={!showPnl}
                aria-label={t('v2.controls.privacy')}
                title={t('v2.controls.privacy')}
                onClick={() => changeSetting({ showPnl: !showPnl })}
              >
                {showPnl ? '◉' : '◎'}
              </button>
            </div>
          </div>
          <div className={v.pillGroup} role="tablist" aria-label={t('title')}>
            {(['live', 'demo', 'trainer', 'sample'] as const).map((p) => (
              <button
                key={p}
                type="button"
                role="tab"
                className={`${v.pillBtn} ${p === 'demo' ? v.pillDemo : p === 'sample' || p === 'trainer' ? v.pillSample : ''}`}
                aria-selected={activeMode === p}
                onClick={() => (setMode(p), setDay(null))}
                data-testid={`journal-tab-${p}`}
              >
                {p === 'sample'
                  ? t('v2.tabs.sample')
                  : p === 'trainer'
                    ? `${t('v2.tabs.trainer')}${trainerTrades.length > 0 ? ` (${trainerTrades.length})` : ''}`
                    : t(`tabs.${p}`)}
              </button>
            ))}
          </div>
        </div>

        <div className={`${v.cmdRight} ${mobileOptsOpen ? v.cmdRightMobileOpen : ''}`}>
          {/* Period */}
          <div className={v.pillGroup} role="group" aria-label={t('periodLabel')}>
            {(Object.keys(PERIODS) as Period[]).map((p) => (
              <button key={p} type="button" className={v.pillBtn} aria-pressed={period === p} onClick={() => (setPeriod(p), setDay(null))}>
                {t(`periods.${p}`)}
              </button>
            ))}
          </div>

          {/* Unit: $ vs R */}
          <div className={v.pillGroup} role="group" aria-label={t('v2.controls.unit')}>
            {(['usd', 'r'] as const).map((u) => (
              <button key={u} type="button" className={v.pillBtn} aria-pressed={unit === u} onClick={() => setUnit(u)} data-testid={`journal-unit-${u}`}>
                {u === 'usd' ? '$' : 'R'}
              </button>
            ))}
          </div>

          {/* Depth: Simple vs Pro */}
          <div className={v.pillGroup} role="group" aria-label={t('v2.controls.depth')}>
            {(['simple', 'pro'] as const).map((d) => (
              <button key={d} type="button" className={v.pillBtn} aria-pressed={depth === d} onClick={() => setDepth(d)} data-testid={`journal-depth-${d}`}>
                {t(`v2.depth.${d}` as Parameters<typeof t>[0])}
              </button>
            ))}
          </div>

          {/* Native Privacy Eye (uses site-wide html[data-pnl-hidden] setting) */}
          <button
            type="button"
            className={`${v.iconBtn} ${v.desktopOnly} ${!showPnl ? v.iconBtnOn : ''}`}
            aria-pressed={!showPnl}
            aria-label={t('v2.controls.privacy')}
            title={t('v2.controls.privacy')}
            onClick={() => changeSetting({ showPnl: !showPnl })}
            data-testid="journal-privacy-toggle"
          >
            {showPnl ? '◉' : '◎'}
          </button>
        </div>
      </header>

      {/* Quiet Meta Strip (1 sleek pill instead of stacked diagnostic paragraphs) */}
      <div className={v.metaStrip}>
        {isSample ? (
          <div className={v.sampleBanner} data-testid="journal-sample-banner">
            <span>✦ {t('v2.sample.banner')}</span>
            <button type="button" onClick={() => setMode(address ? 'live' : 'demo')}>
              {address ? t('tabs.live') : t('tabs.demo')} →
            </button>
          </div>
        ) : isTrainer ? (
          <div className={v.sampleBanner} data-testid="journal-trainer-banner">
            <span>◷ {t('v2.trainer.banner')}</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <a href={href('/screener?mode=trainer')} style={{ color: 'inherit', fontWeight: 700, textDecoration: 'none' }}>
                {t('v2.trainer.openCta')} →
              </a>
              {trainerTrades.length > 0 && (
                <button type="button" onClick={clearTrainerTrades} data-testid="journal-trainer-clear">
                  {t('v2.trainer.clearBtn')}
                </button>
              )}
            </div>
          </div>
        ) : (
          <details className={v.statusDetails}>
            <summary>
              <i className={`${v.statusDot} ${hasLiveWarn ? v.statusDotWarn : shown === 'live' && address ? v.statusDotLive : ''}`} />
              <span>{statusLabel}</span>
              <span>▾</span>
            </summary>
            <div className={v.statusPop}>
              <SyncLine place={shown} address={address} own={own} />
              {shown === 'live' && address && !own && <p>{t('states.lookup')}</p>}
              {shown === 'live' && book.reach !== null && (
                <p data-testid="journal-reach">{t('states.reach', { date: localDate(f, book.reach, { month: 'short', day: 'numeric' }) })}</p>
              )}
              {shown === 'live' && book.waiting && <p data-testid="journal-waiting">{t('states.waiting')}</p>}
              {shown === 'live' && book.live === 'ready' && book.lastVisit && (
                <p data-testid="journal-last-visit" data-failed={book.lastVisit.failed ? 'yes' : 'no'}>
                  {t(book.lastVisit.failed ? 'states.lastVisitFailed' : 'states.lastVisit')}
                </p>
              )}
              {shown === 'live' && book.live === 'ready' && !book.lastVisit && book.funding === 'reading' && (
                <p data-testid="journal-funding-reading">{t('states.fundingReading')}</p>
              )}
              {shown === 'live' && book.live === 'ready' && book.funding !== 'reading' && unfunded.settling > 0 && (
                <p data-testid="journal-funding-settling">{t('states.fundingSettling', { count: unfunded.settling })}</p>
              )}
              {shown === 'live' && book.live === 'ready' && book.funding !== 'reading' && unfunded.unread > 0 && (
                <p data-testid="journal-funding-part">{t(book.fundingKept ? 'states.fundingPart' : 'states.fundingPartHere', { count: unfunded.unread })}</p>
              )}
              {shown === 'live' && book.live === 'ready' && unfunded.old > 0 && (
                <p data-testid="journal-funding-old">{t('states.fundingOld', { count: unfunded.old })}</p>
              )}
              {shown === 'live' && book.live === 'ready' && unfunded.venue > 0 && (
                <p data-testid="journal-funding-venue">{t('states.fundingVenue', { count: unfunded.venue })}</p>
              )}
            </div>
          </details>
        )}
        {!isSample && !isTrainer && <CloudChip place={shown} address={address} own={own} />}
      </div>
    </div>
  );

  if (!isSample && !isTrainer && shown === 'live' && !address)
    return (
      <div className={v.shell}>
        {head}
        <div className={`${v.glass} ${j.state}`} data-testid="journal-no-wallet">
          <Connect
            account={account}
            onConnect={TRADES ? askConnect : undefined}
            lookup
            words={{ title: t('states.noWalletTitle'), line: t('states.noWalletLine'), with: (name) => tp('connectWith', { name }), terminal: tp('connectTerminal'), or: tp('connectOr'), lookUp: tp('lookUp'), notAddress: tp('notAddress'), fine: tp('readOnly') }}
            aside={
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className={v.btnSample} style={{ height: 38 }} onClick={() => setMode('sample')} data-testid="journal-open-sample">
                  ✦ {t('v2.sample.cta')}
                </button>
                <button type="button" className={s.ghost} onClick={() => setMode('demo')}>
                  {t('tabs.demo')}
                </button>
              </div>
            }
          />
        </div>
      </div>
    );

  const status = isSample || isTrainer ? 'ready' : shown === 'live' ? book.live : book.demo;
  if (status === 'reading' || status === 'idle')
    return (
      <div className={v.shell}>
        {head}
        <div className={`${v.glass} ${v.emptyHero}`}>
          <p style={{ margin: 0 }}>{t('states.reading')}</p>
        </div>
      </div>
    );
  if (status === 'unread')
    return (
      <div className={v.shell}>
        {head}
        <div className={`${v.glass} ${v.emptyHero}`}>
          <p style={{ margin: 0 }}>{t('states.unread')}</p>
        </div>
      </div>
    );
  if (!inPeriod.length)
    return (
      <div className={v.shell}>
        {head}
        <div className={`${v.glass} ${v.emptyHero}`} data-testid={`journal-empty-${isTrainer ? 'trainer' : shown}`}>
          <h2 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>
            {isTrainer ? t('v2.trainer.emptyTitle') : t('states.emptyTitle')}
          </h2>
          <p style={{ margin: 0, color: 'var(--text-dim)', maxWidth: 440, lineHeight: 1.5 }}>
            {isTrainer ? t('v2.trainer.emptyBody') : shown === 'live' ? t('states.emptyLive') : t('states.emptyDemo')}
          </p>
          <div className={v.emptyCtas}>
            <a className={v.btnPrimary} href={href(isTrainer ? '/screener?mode=trainer' : shown === 'live' ? TERMINAL : `${TERMINAL}?practice=1`)}>
              {isTrainer ? t('v2.trainer.openCta') : shown === 'live' ? t('states.toTrade') : t('states.toDemo')}
            </a>
            <button type="button" className={v.btnSample} onClick={() => setMode('sample')} data-testid="journal-open-sample">
              ✦ {t('v2.sample.cta')}
            </button>
          </div>
        </div>
      </div>
    );

  const onOpen = (r: JournalTradeRow) => go(r.id, activeMode);
  return (
    <div className={v.shell}>
      {head}
      {SAFETY && shown === 'live' && own && address && RulesDoor && <RulesDoor at="journal" owner={address} trades={inPeriod} />}
      {JournalInsight ? (
        <JournalInsight
          key={activeMode}
          place={shown}
          rows={inPeriod}
          all={all}
          from={Math.max(since, !isSample && shown === 'live' ? (book.reach ?? -Infinity) : -Infinity)}
          address={address}
          own={own}
          periodAll={period === 'all'}
          day={day}
          onOpen={onOpen}
          onDay={setDay}
          sample={isSample}
          sampleNotes={sampleNotes}
          sampleWays={sample?.ways}
          sampleDiary={sample?.diary}
          sampleMeta={sample?.meta}
          depth={depth}
          book={(b) => <Book rows={b.rows} place={shown} day={day} onDay={setDay} onOpen={onOpen} fewNote={false} listKey={`${shown}:${period}:${day ?? ''}:${b.filterKey}`} between={b.between} instead={b.instead} broke={b.broke} brokeWord={b.brokeWord} hideOverview={b.hideOverview} unit={unit} depth={depth} waysMap={sample?.ways} notesMap={sampleNotes} diaryMap={sample?.diary} onQuickTag={handleQuickTag} />}
        />
      ) : (
        <Book rows={inPeriod} place={shown} day={day} onDay={setDay} onOpen={onOpen} listKey={`${shown}:${period}:${day ?? ''}`} unit={unit} depth={depth} waysMap={sample?.ways} notesMap={sampleNotes} diaryMap={sample?.diary} onQuickTag={handleQuickTag} />
      )}
    </div>
  );
}
