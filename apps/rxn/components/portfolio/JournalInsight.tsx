'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { dayKeyOf } from '@/engine/journal-book';
import { BREAK_CODES, breakMap, breakSummary, filterSet, filterTrades, insightCuts, insightWeeks, journalCsv, moneyLeaks, NO_FILTER, type BreakCode, type Breaks, type Cut, type InsightCuts, type InsightFilter, type InsightTrade, type Leak, type Leaks } from '@/engine/journal-insight';
import { practiceReadiness, topEdge, type ProTrade, type TopEdge } from '@/engine/journal-pro';
import { buildTraderMemory, carryPendingIntentNote, matchPendingIntent } from '@/engine/trader-memory';
import { useFormat, useHref, useT } from '@/i18n/client';
import { rich } from '@/i18n/rich';
import { useStrategies } from '@/lib/movers/strategies';
import { TERMINAL } from '@/lib/places';
import { useJournalBook, type JournalPlace, type JournalTradeRow } from '@/lib/portfolio/journal-client';
import { useJournalExtra, type DiaryNote, type JournalDepth, type TradeExtra } from '@/lib/portfolio/journal-extra';
import { csvNameOf, insightRulesFor, insightTradeOf, saveCsv } from '@/lib/portfolio/journal-insight';
import { EMPTY_NOTE, ENTER_TAGS, EXIT_TAGS, type JournalNote, type KeptWay } from '@/lib/portfolio/journal-kept';
import { saveDeviceFocusSnapshot, usePendingIntents } from '@/lib/portfolio/journal-memory';
import { coinWord, usdWord } from '@/lib/portfolio/view';
import s from '../account/page.module.css';
import { JournalDiary } from './JournalDiary';
import { JournalEdgeLab } from './JournalEdgeLab';
import { JournalMemory } from './JournalMemory';
import { JournalPlaybooks } from './JournalPlaybooks';
import k from './journal-insight.module.css';
import j from './journal-page.module.css';
import v from './journal-v2.module.css';
import { deviceOffset, localDate } from './journal-words';

/** Top-level workspace tabs of RXN Journal v2. */
export type InsightView = 'overview' | 'trades' | 'details' | 'weeks' | 'playbooks' | 'memory';

/**
 * Callback handed by `JournalBody` (`Book`) to render the figures, equity, calendar and/or power table
 * for the trades picked by the active filter.
 */
export type InsightBook = (
  input: Readonly<{
    rows: readonly JournalTradeRow[];
    between: ReactNode;
    instead: ReactNode | null;
    broke: ReadonlyMap<string, readonly BreakCode[]>;
    brokeWord: string;
    filterKey: string;
    hideOverview?: boolean;
  }>,
) => ReactNode;

const tone = (n: number) => (n > 0.004 ? s.up : n < -0.004 ? s.down : '');
const pct = (share: number) => `${Math.round(share * 100)}%`;
const HOUR = 3_600_000;
const DAY = 86_400_000;
const MONDAY = Date.UTC(2026, 10, 23, 12);

type Ti = ReturnType<typeof useT<'journalInsight'>>;
type Tj = ReturnType<typeof useT<'traderJournal'>>;

const tagWord = (tag: string, tj: Tj) =>
  (ENTER_TAGS as readonly string[]).includes(tag)
    ? tj(`card.enterTags.${tag}` as Parameters<Tj>[0])
    : (EXIT_TAGS as readonly string[]).includes(tag)
      ? tj(`card.exitTags.${tag}` as Parameters<Tj>[0])
      : tag;

const hourWord = (h: number) => `${String(h).padStart(2, '0')}:00–${String((h + 1) % 24).padStart(2, '0')}:00`;

function spanWord(ms: number, t: Ti): string {
  if (ms < HOUR) return t('details.units.m', { n: Math.round(ms / 60_000) });
  if (ms < DAY) return t('details.units.h', { n: Math.round(ms / HOUR) });
  return t('details.units.d', { n: Math.round(ms / DAY) });
}
const dollars = (n: number) => `$${n.toLocaleString('en-US')}`;
function stepWord(c: Cut, word: (n: number) => string, t: Ti): string {
  if (c.to === null || c.to === undefined) return t('details.over', { from: word(c.from ?? 0) });
  if (!c.from) return t('details.under', { to: word(c.to) });
  return t('details.range', { from: word(c.from), to: word(c.to) });
}

function tookOf(ms: number, tj: Tj): string {
  const sec = Math.max(0, Math.round(ms / 1000));
  if (sec < 60) return tj('took.s', { n: sec });
  const min = Math.round(sec / 60);
  if (min < 60) return tj('took.m', { n: min });
  if (min < 1_440) return tj('took.hm', { h: Math.floor(min / 60), m: min % 60 });
  return tj('took.dh', { d: Math.floor(min / 1_440), h: Math.floor((min % 1_440) / 60) });
}

function toProTrade(r: JournalTradeRow, x: InsightTrade, playbookId?: string | null, processRating?: number | null): ProTrade {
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
    tags: x.tags,
    playbookId: playbookId ?? null,
    processRating: processRating ?? null,
  };
}

/* ------------------------------------------------------------ Filter & Export Bar -- */

function Bar({
  trades,
  filter,
  set,
  onExport,
  count,
  day,
}: {
  trades: readonly InsightTrade[];
  filter: InsightFilter;
  set: (f: InsightFilter) => void;
  onExport: () => void;
  count: number;
  day: boolean;
}) {
  const t = useT('journalInsight');
  const tj = useT('traderJournal');
  const coins = useMemo(() => {
    const by = new Map<string, number>();
    for (const x of trades) by.set(x.coin, (by.get(x.coin) ?? 0) + 1);
    return [...by].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([c]) => c);
  }, [trades]);
  const tags = useMemo(() => {
    const by = new Map<string, number>();
    for (const x of trades) for (const tag of x.tags) by.set(tag, (by.get(tag) ?? 0) + 1);
    return [...by].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([c]) => c);
  }, [trades]);
  const pick = <K extends keyof InsightFilter>(key: K, value: string) => set({ ...filter, [key]: value === '' ? null : value });
  const sel = (on: boolean) => `${k.select} ${on ? k.selectOn : ''}`;
  const [open, setOpen] = useState(false);
  const set$ = Object.values(filter).filter((val) => val !== null).length;

  return (
    <div className={k.bar} style={{ margin: 0 }}>
      <button type="button" className={`${k.filterToggle} ${set$ ? k.filterToggleOn : ''}`} aria-expanded={open} aria-controls="journal-filters" onClick={() => setOpen(!open)} data-testid="journal-filter-toggle">
        {set$ ? `${t('filters.label')} · ${set$}` : t('filters.label')}
      </button>
      <div id="journal-filters" className={`${k.filters} ${open ? k.filtersOpen : ''}`} role="group" aria-label={t('filters.label')} data-testid="journal-filters">
        <select className={sel(filter.coin !== null)} value={filter.coin ?? ''} onChange={(e) => pick('coin', e.target.value)} aria-label={t('filters.coin')} data-testid="journal-filter-coin">
          <option value="">{t('filters.coin')}</option>
          {(filter.coin && !coins.includes(filter.coin) ? [filter.coin, ...coins] : coins).map((c) => (
            <option key={c} value={c}>
              {coinWord(c)}
            </option>
          ))}
        </select>
        <select className={sel(filter.side !== null)} value={filter.side ?? ''} onChange={(e) => pick('side', e.target.value)} aria-label={t('filters.side.all')} data-testid="journal-filter-side">
          <option value="">{t('filters.side.all')}</option>
          <option value="long">{t('filters.side.long')}</option>
          <option value="short">{t('filters.side.short')}</option>
        </select>
        <select className={sel(filter.result !== null)} value={filter.result ?? ''} onChange={(e) => pick('result', e.target.value)} aria-label={t('filters.result.all')} data-testid="journal-filter-result">
          <option value="">{t('filters.result.all')}</option>
          <option value="win">{t('filters.result.win')}</option>
          <option value="loss">{t('filters.result.loss')}</option>
        </select>
        <select className={sel(filter.plan !== null)} value={filter.plan ?? ''} onChange={(e) => pick('plan', e.target.value)} aria-label={t('filters.plan.all')}>
          <option value="">{t('filters.plan.all')}</option>
          <option value="with">{t('filters.plan.with')}</option>
          <option value="without">{t('filters.plan.without')}</option>
        </select>
        {(tags.length > 0 || filter.tag !== null) && (
          <select className={sel(filter.tag !== null)} value={filter.tag ?? ''} onChange={(e) => pick('tag', e.target.value)} aria-label={t('filters.tag')}>
            <option value="">{t('filters.tag')}</option>
            {(filter.tag && !tags.includes(filter.tag) ? [filter.tag, ...tags] : tags).map((tag) => (
              <option key={tag} value={tag}>
                {tagWord(tag, tj)}
              </option>
            ))}
          </select>
        )}
        <select className={sel(filter.rules !== null)} value={filter.rules ?? ''} onChange={(e) => pick('rules', e.target.value)} aria-label={t('filters.rules.all')} data-testid="journal-filter-rules">
          <option value="">{t('filters.rules.all')}</option>
          <option value="kept">{t('filters.rules.kept')}</option>
          <option value="broken">{t('filters.rules.broken')}</option>
        </select>
      </div>
      <button type="button" className={k.export} onClick={onExport} title={day ? t('exportHintDay', { count }) : t('exportHint', { count })} disabled={count === 0} data-testid="journal-export" data-count={count}>
        ↓ {t('export')}
      </button>
    </div>
  );
}

/* ------------------------------------------------- Coaching Strip: Leaks + Top Edge -- */

function Examples({ ids, rows, onOpen }: { ids: readonly string[]; rows: ReadonlyMap<string, JournalTradeRow>; onOpen: (row: JournalTradeRow) => void }) {
  const tj = useT('traderJournal');
  const f = useFormat();
  return (
    <div className={k.examples}>
      {ids.slice(0, 3).map((id) => {
        const r = rows.get(id);
        if (!r) return null;
        return (
          <button key={id} type="button" className={k.example} onClick={() => onOpen(r)} data-testid="journal-leak-trade">
            <b>{coinWord(r.coin)}</b> {tj(r.side)} · {localDate(f, r.openedAt, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })} ·{' '}
            <span className={tone(r.net)} data-pnl="">
              {usdWord(r.net, { sign: true })}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function leakTitle(l: Leak, t: Ti, tj: Tj, f: ReturnType<typeof useFormat>): string {
  if (l.kind === 'hour') return hourWord(Number(l.key));
  if (l.kind === 'weekday') return f.date(MONDAY + (Number(l.key) - 1) * DAY, { weekday: 'long', timeZone: 'UTC' });
  if (l.kind === 'coin') return coinWord(l.key);
  if (l.kind === 'tag') return tagWord(l.key, tj);
  return t(`leaks.kinds.${l.kind}`);
}

function LeakCard({
  leak,
  rows,
  onOpen,
  onFilterLeak,
}: {
  leak: Leak;
  rows: ReadonlyMap<string, JournalTradeRow>;
  onOpen: (row: JournalTradeRow) => void;
  onFilterLeak: (l: Leak) => void;
}) {
  const t = useT('journalInsight');
  const tj = useT('traderJournal');
  const f = useFormat();
  return (
    <div className={k.leak} data-testid="journal-leak" data-kind={leak.kind}>
      <p className={k.leakGroup}>{t(`leaks.groups.${leak.group}`)}</p>
      <h3 className={k.leakTitle}>{leakTitle(leak, t, tj, f)}</h3>
      <p className={`${k.leakUsd} ${s.down}`} data-pnl="">
        {usdWord(leak.net, { sign: true })}
      </p>
      <p className={k.leakLine}>{t('leaks.trades', { count: leak.count, share: pct(leak.winShare) })}</p>
      <p className={k.leakLine}>
        {rich(t('leaks.without', { usd: `<b>${usdWord(leak.without, { sign: true })}</b>` }), { b: (w) => <b className={tone(leak.without)} data-pnl="">{w}</b> })}
      </p>
      <Examples ids={leak.examples} rows={rows} onOpen={onOpen} />
      <div className={v.leakActionRow}>
        <button type="button" className={v.leakGhost} onClick={() => onFilterLeak(leak)}>
          {tj('v2.coaching.showTrades')}
        </button>
      </div>
    </div>
  );
}

function EdgeCard({
  edge,
  rows,
  onOpen,
  onFilterEdge,
}: {
  edge: TopEdge | null;
  rows: ReadonlyMap<string, JournalTradeRow>;
  onOpen: (row: JournalTradeRow) => void;
  onFilterEdge: (e: TopEdge) => void;
}) {
  const tj = useT('traderJournal');
  const f = useFormat();
  const label = edge
    ? edge.kind === 'coin'
      ? coinWord(edge.key)
      : edge.kind === 'tag'
        ? tagWord(edge.key, tj)
        : edge.kind === 'hour'
          ? hourWord(Number(edge.key))
          : edge.kind === 'weekday'
            ? f.date(MONDAY + (Number(edge.key) - 1) * DAY, { weekday: 'long', timeZone: 'UTC' })
            : tj(edge.key as 'long' | 'short')
    : null;

  return (
    <aside className={`${v.glass} ${v.edgeCard}`} data-testid="journal-top-edge">
      <div>
        <p className={v.edgeEyebrow}>✦ {tj('v2.coaching.topEdge')}</p>
        {edge && label ? (
          <>
            <h3 style={{ margin: '8px 0 0', fontSize: 19, fontWeight: 800 }}>{label}</h3>
            <p className={v.edgeBig} data-pnl="">
              {usdWord(edge.net, { sign: true })}
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 14px', marginTop: 10, fontSize: 12.5, color: 'var(--text-dim)', fontVariantNumeric: 'tabular-nums' }}>
              <span>
                {tj('v2.playbooks.winrate')}: <b className={s.up}>{pct(edge.winShare)}</b>
              </span>
              <span>
                {tj('v2.coaching.tradesCount', { count: edge.count })}
              </span>
              <span>
                {tj('v2.kpi.perTrade')}: <b className={s.up} data-pnl="">{usdWord(edge.avg, { sign: true })}</b>
              </span>
            </div>
            <p style={{ margin: '10px 0 12px', fontSize: 12, color: 'var(--text-faint)', lineHeight: 1.45 }}>
              {tj('v2.coaching.edgeNote')}
            </p>
            {edge.examples.length > 0 && <Examples ids={edge.examples} rows={rows} onOpen={onOpen} />}
          </>
        ) : (
          <p style={{ margin: '14px 0 0', fontSize: 13, color: 'var(--text-dim)', lineHeight: 1.5 }}>
            {tj('v2.coaching.edgeEmpty')}
          </p>
        )}
      </div>

      {edge && (edge.kind === 'coin' || edge.kind === 'tag' || edge.kind === 'side') && (
        <div className={v.leakActionRow}>
          <button type="button" className={v.leakCta} style={{ background: 'rgba(20, 241, 149, 0.16)', boxShadow: 'inset 0 0 0 1px rgba(20, 241, 149, 0.36)', color: 'var(--long)' }} onClick={() => onFilterEdge(edge)}>
            {tj('v2.coaching.showTrades')} →
          </button>
        </div>
      )}
    </aside>
  );
}

function BreaksBlock({
  breaks,
  rows,
  onOpen,
  place,
  own,
  onFilterBroken,
}: {
  breaks: Breaks;
  rows: ReadonlyMap<string, JournalTradeRow>;
  onOpen: (row: JournalTradeRow) => void;
  place: JournalPlace;
  own: boolean;
  onFilterBroken: () => void;
}) {
  const t = useT('journalInsight');
  const tj = useT('traderJournal');
  const hint = place === 'demo' ? t('breaks.demo') : !own ? t('breaks.lookup') : t('breaks.asNow');
  const codes = BREAK_CODES.filter((c) => breaks.byCode[c].count > 0);
  return (
    <div className={k.breaks} data-testid="journal-breaks" data-count={breaks.count}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <h3 className={k.breaksTitle} style={{ margin: 0 }}>
          {t('breaks.title')}
          {breaks.count > 0 && (
            <>
              {' · '}
              <span className={tone(breaks.net)} data-pnl="">
                {t('breaks.cost', { usd: usdWord(breaks.net, { sign: true }), count: breaks.count })}
              </span>
            </>
          )}
        </h3>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          {breaks.count > 0 && (
            <button type="button" className={v.leakCta} onClick={onFilterBroken}>
              {tj('v2.coaching.showBroken')}
            </button>
          )}
          <span className={v.help} tabIndex={0} aria-label={hint}>
            ?
            <span className={v.helpTip}>{hint}</span>
          </span>
        </div>
      </div>
      {!breaks.measured ? (
        <p className={k.leakLine}>{t('breaks.unmeasured')}</p>
      ) : breaks.count === 0 ? (
        <p className={k.leakLine}>{t('breaks.none')}</p>
      ) : (
        <>
          <p className={k.leakLine}>
            {rich(t('breaks.without', { usd: `<b>${usdWord(breaks.without, { sign: true })}</b>` }), { b: (w) => <b className={tone(breaks.without)} data-pnl="">{w}</b> })}
            {' · '}
            {codes.map((c) => t('breaks.code', { what: t(`breaks.codes.${c}`), count: breaks.byCode[c].count })).join(' · ')}
          </p>
          <Examples ids={breaks.examples} rows={rows} onOpen={onOpen} />
        </>
      )}
    </div>
  );
}

function CoachingStrip({
  leaks,
  breaks,
  edge,
  rows,
  onOpen,
  onFilterLeak,
  onFilterEdge,
  onFilterBroken,
  place,
  own,
  wholeCount,
  periodAll,
}: {
  leaks: Leaks;
  breaks: Breaks;
  edge: TopEdge | null;
  rows: ReadonlyMap<string, JournalTradeRow>;
  onOpen: (row: JournalTradeRow) => void;
  onFilterLeak: (l: Leak) => void;
  onFilterEdge: (e: TopEdge) => void;
  onFilterBroken: () => void;
  place: JournalPlace;
  own: boolean;
  wholeCount: number;
  periodAll: boolean;
}) {
  const t = useT('journalInsight');
  return (
    <div className={v.coachGrid}>
      <section className={`${v.glass} ${v.leaksBox}`} data-testid="journal-leaks" data-need={leaks.need}>
        <div className={v.panelHead} style={{ marginBottom: 10 }}>
          <h2 className={k.leaksTitle} style={{ margin: 0 }}>
            {t('leaks.title')}
          </h2>
          {leaks.need === 0 && leaks.leaks.length > 0 && (
            <span className={v.help} tabIndex={0} aria-label={t('leaks.lead', { count: leaks.count })}>
              ?
              <span className={v.helpTip}>{t('leaks.lead', { count: leaks.count })}</span>
            </span>
          )}
        </div>

        {leaks.need > 0 ? (
          <div className={k.need}>
            <p>
              {t('leaks.need', { from: leaks.from, count: leaks.count, need: leaks.need })}
              {!periodAll && wholeCount >= leaks.from && <> {t('leaks.needAll')}</>}
            </p>
            <div className={k.needBar} role="progressbar" aria-valuemin={0} aria-valuemax={leaks.from} aria-valuenow={leaks.count}>
              <i style={{ width: `${Math.min(100, (leaks.count / leaks.from) * 100)}%` }} />
            </div>
          </div>
        ) : leaks.leaks.length === 0 ? (
          <p className={k.leakLine}>{t('leaks.none')}</p>
        ) : (
          <div className={k.leakGrid}>
            {leaks.leaks.map((l) => (
              <LeakCard key={`${l.kind}:${l.key}`} leak={l} rows={rows} onOpen={onOpen} onFilterLeak={onFilterLeak} />
            ))}
          </div>
        )}
        <BreaksBlock breaks={breaks} rows={rows} onOpen={onOpen} place={place} own={own} onFilterBroken={onFilterBroken} />
      </section>

      <EdgeCard edge={edge} rows={rows} onOpen={onOpen} onFilterEdge={onFilterEdge} />
    </div>
  );
}

/* ------------------------------------------------------------ Compact Details Tables -- */

function CutTable({ title, cuts, label, testId }: { title: string; cuts: readonly Cut[]; label: (c: Cut) => string; testId?: string }) {
  const t = useT('journalInsight');
  const most = Math.max(0.01, ...cuts.map((c) => Math.abs(c.net)));
  return (
    <div className={`${v.glass} ${k.block}`} data-testid={testId}>
      <p className={j.blockHead}>
        <span>{title}</span>
      </p>
      <table className={k.table}>
        <thead>
          <tr>
            <th scope="col">
              <span className={k.sr}>{title}</span>
            </th>
            <th scope="col">{t('details.cols.trades')}</th>
            <th scope="col">{t('details.cols.wins')}</th>
            <th scope="col">{t('details.cols.result')}</th>
            <th scope="col" className={k.avgCol}>
              {t('details.cols.avg')}
            </th>
          </tr>
        </thead>
        <tbody>
          {cuts.map((c) => (
            <tr key={c.key} className={c.count === 0 ? k.empty : ''}>
              <th scope="row">{label(c)}</th>
              <td>{c.count}</td>
              <td>{c.count ? pct(c.winShare) : '—'}</td>
              <td className={tone(c.net)}>
                <span className={k.netCell} data-pnl="">
                  {c.count ? usdWord(c.net, { sign: true }) : '—'}
                  <i className={k.netBar} style={{ width: `${Math.round((Math.abs(c.net) / most) * 40)}px`, background: c.net >= 0 ? 'var(--long)' : 'var(--short)' }} aria-hidden="true" />
                </span>
              </td>
              <td className={`${k.avgCol} ${tone(c.avg)}`} data-pnl="">
                {c.count ? usdWord(c.avg, { sign: true }) : '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Details({ cuts, place }: { cuts: InsightCuts; place: JournalPlace }) {
  const t = useT('journalInsight');
  const tj = useT('traderJournal');
  const f = useFormat();
  const took = (ms: number | null) => (ms === null ? '—' : tookOf(ms, tj));
  const c = cuts.costs;
  return (
    <div data-testid="journal-details" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className={k.facts} style={{ margin: 0 }}>
        <div className={`${v.glass} ${j.fig}`}>
          <p className={j.figLabel}>{t('details.perTrade')}</p>
          <p className={`${j.figValue} ${tone(cuts.perTrade ?? 0)}`} data-pnl="">
            {cuts.perTrade === null ? '—' : usdWord(cuts.perTrade, { sign: true })}
          </p>
        </div>
        <div className={`${v.glass} ${j.fig}`}>
          <p className={j.figLabel}>{t('details.runs')}</p>
          <p className={`${j.figValue} ${k.factWrap}`}>{t('details.runsValue', { wins: cuts.runs.wins, losses: cuts.runs.losses })}</p>
        </div>
        <div className={`${v.glass} ${j.fig}`}>
          <p className={j.figLabel}>{t('details.held')}</p>
          <p className={`${j.figValue} ${k.factWrap}`}>
            <span className={s.up}>{took(cuts.held.win)}</span> · <span className={s.down}>{took(cuts.held.loss)}</span>
          </p>
        </div>
        <div className={`${v.glass} ${j.fig}`}>
          <p className={j.figLabel}>{t('details.costs')}</p>
          <p className={j.figValue} data-pnl="">
            {c.share === null ? usdWord(c.total) : pct(c.share)}
          </p>
          <p className={j.figSub}>{place === 'demo' || c.app === null ? t('details.costsSplitDemo', { fees: usdWord(c.venue), funding: usdWord(c.funding, { sign: true }) }) : t('details.costsSplit', { hl: usdWord(c.venue), app: usdWord(c.app), funding: usdWord(c.funding, { sign: true }) })}</p>
          <p className={j.figSub} data-testid="journal-funding-read" data-read={cuts.fundingRead} data-count={cuts.count}>
            {cuts.fundingRead === cuts.count ? t('details.fundingAll', { count: cuts.count }) : t('details.fundingPart', { read: cuts.fundingRead, count: cuts.count })}
          </p>
        </div>
      </div>

      <div className={k.cuts}>
        <CutTable title={t('details.cuts.side')} cuts={cuts.side} label={(x) => tj(x.key as 'long' | 'short')} />
        <CutTable title={t('details.cuts.weekday')} cuts={cuts.weekday} label={(x) => f.date(MONDAY + (Number(x.key) - 1) * DAY, { weekday: 'short', timeZone: 'UTC' })} testId="journal-cut-weekday" />
        <CutTable title={t('details.cuts.length')} cuts={cuts.length} label={(x) => stepWord(x, (ms) => spanWord(ms, t), t)} />
        <CutTable title={t('details.cuts.size')} cuts={cuts.size} label={(x) => stepWord(x, dollars, t)} />
      </div>
    </div>
  );
}

/* --------------------------------------------------------- Practice Readiness Strip -- */

function ReadinessStrip({ trades, broke }: { trades: readonly ProTrade[]; broke: ReadonlyMap<string, readonly BreakCode[]> }) {
  const tj = useT('traderJournal');
  const href = useHref();
  const r = useMemo(() => practiceReadiness(trades, broke), [trades, broke]);
  const tradesGate = r.gates.find((g) => g.key === 'trades')!;
  const discGate = r.gates.find((g) => g.key === 'discipline')!;
  const stopsGate = r.gates.find((g) => g.key === 'stops')!;
  const expGate = r.gates.find((g) => g.key === 'expectancy')!;
  return (
    <div className={v.readyStrip} data-testid="journal-readiness">
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <b style={{ fontSize: 13 }}>{tj('v2.readiness.title')}</b>
        <span className={v.deltaBadge}>
          {r.passed}/{r.total}
        </span>
      </div>
      <div className={v.readyGates}>
        <span className={`${v.readyGate} ${tradesGate.done ? v.readyGateDone : ''}`}>
          {tradesGate.done ? '✓' : '○'} {tj('v2.readiness.trades', { count: tradesGate.current, target: tradesGate.target })}
        </span>
        <span className={`${v.readyGate} ${discGate.done ? v.readyGateDone : ''}`}>
          {discGate.done ? '✓' : '○'} {tj('v2.readiness.discipline', { score: discGate.current })}
        </span>
        <span className={`${v.readyGate} ${stopsGate.done ? v.readyGateDone : ''}`}>
          {stopsGate.done ? '✓' : '○'} {tj('v2.readiness.stops')}
        </span>
        <span className={`${v.readyGate} ${expGate.done ? v.readyGateDone : ''}`}>
          {expGate.done ? '✓' : '○'} {tj('v2.readiness.positive')}
        </span>
      </div>
      {r.ready && (
        <a className={v.btnPrimary} style={{ height: 32, padding: '0 14px', fontSize: 12 }} href={href(TERMINAL)}>
          {tj('v2.readiness.goLive')} →
        </a>
      )}
    </div>
  );
}

/* --------------------------------------------------------- Main Workspace -- */

/**
 * RXN Journal v2 Analytics & Workspace Shell (`RXN_JOURNAL_INSIGHT`):
 * Top-level tabs (`Огляд · Угоди · Аналітика · Щоденник · Плейбуки`) + cross-tab filter & CSV export bar +
 * Coaching Strip (Money Leaks + Top #1 Edge) + Edge Lab (What-If Simulator, MFE/MAE Scatter, 7×24 Heatmap,
 * Market Treemap, Tag/Pair Matrix) + Editable Diary + Live Playbooks.
 * Every financial metric is computed in `engine/journal-insight.ts` and `engine/journal-pro.ts`.
 */
export default function JournalInsight({
  place,
  rows,
  all,
  from,
  address,
  own,
  periodAll,
  day,
  onOpen,
  onDay,
  book,
  sample = false,
  sampleNotes,
  sampleWays,
  sampleDiary,
  sampleMeta,
  depth = 'pro',
}: {
  place: JournalPlace;
  rows: readonly JournalTradeRow[];
  all: readonly JournalTradeRow[];
  from: number;
  address: string | null;
  own: boolean;
  periodAll: boolean;
  day: string | null;
  onOpen: (row: JournalTradeRow) => void;
  onDay: (day: string | null) => void;
  book: InsightBook;
  sample?: boolean;
  sampleNotes?: Readonly<Record<string, JournalNote>>;
  sampleWays?: Readonly<Record<string, KeptWay>>;
  sampleDiary?: Readonly<Record<string, DiaryNote>>;
  sampleMeta?: Readonly<Record<string, TradeExtra>>;
  depth?: JournalDepth;
}) {
  const t = useT('journalInsight');
  const tj = useT('traderJournal');
  const storeNotes = useJournalBook((st) => (place === 'demo' ? st.demoNotes : st.notes));
  const storeWays = useJournalBook((st) => st.ways);
  const notes = sample && sampleNotes ? sampleNotes : storeNotes;
  const ways = sample && sampleWays ? sampleWays : storeWays;

  const [filter, setFilter] = useState<InsightFilter>(NO_FILTER);
  const [view, setView] = useState<InsightView>('overview');

  const byId = useMemo(() => new Map(all.map((r) => [r.id, r] as const)), [all]);
  const every = useMemo(() => all.map((r) => insightTradeOf(r, notes[r.id])), [all, notes]);
  const period = useMemo(() => {
    const ids = new Set(rows.map((r) => r.id));
    return every.filter((x) => ids.has(x.id));
  }, [every, rows]);

  const rules = useMemo(() => insightRulesFor(place, address, own), [place, address, own]);
  const broke = useMemo(() => breakMap(every, rules, deviceOffset), [every, rules]);
  const picked = useMemo(() => filterTrades(period, filter, broke), [period, filter, broke]);
  const pickedRows = useMemo(() => picked.map((x) => byId.get(x.id)!).filter(Boolean), [picked, byId]);
  const extraMeta = useJournalExtra((st) => st.meta);
  const strategies = useStrategies((st) => st.strategies);
  const strategyTags = useStrategies((st) => st.tradeTags);
  const loadStrategies = useStrategies((st) => st.load);
  const pendingByCoin = usePendingIntents((st) => st.byCoin);
  const loadPending = usePendingIntents((st) => st.load);

  useEffect(() => {
    loadStrategies();
    loadPending();
  }, [loadStrategies, loadPending]);

  const pickedPro = useMemo(
    () =>
      picked.map((x) => {
        const pb = extraMeta[x.id]?.playbookId ?? (sample ? sampleMeta?.[x.id]?.playbookId : null);
        return toProTrade(byId.get(x.id)!, x, pb, notes[x.id]?.rating);
      }),
    [picked, byId, extraMeta, sample, sampleMeta, notes],
  );

  // Sync device-local focus snapshot (Live or Demo — never sample data) so Screener shows up-to-date Trader Memory.
  useEffect(() => {
    if (sample || all.length < 3) return;
    const allPro = every.map((x) => toProTrade(byId.get(x.id)!, x, extraMeta[x.id]?.playbookId ?? null, notes[x.id]?.rating));
    const mem = buildTraderMemory({
      trades: allPro,
      strategies,
      strategyTags,
      broke,
      tzOffsetMin: new Date().getTimezoneOffset(),
    });
    saveDeviceFocusSnapshot(mem, place);
  }, [sample, all.length, every, byId, extraMeta, notes, strategies, strategyTags, broke, place]);

  // Auto-carry any matching pre-trade strategy intent, entry tag & 1-line plan note chosen in Ticket2 onto newly closed trades.
  useEffect(() => {
    if (sample || !own || all.length === 0) return;
    if (Object.keys(pendingByCoin).length === 0) return;
    const stratStore = useStrategies.getState();
    const pendingStore = usePendingIntents.getState();
    const bookState = useJournalBook.getState();
    const currentNotes = place === 'demo' ? bookState.demoNotes : bookState.notes;
    for (const r of all) {
      const hit = matchPendingIntent(pendingByCoin, r.coin, r.openedAt);
      if (!hit) continue;
      let carried = false;
      if (hit.strategyId && !stratStore.tradeTags[r.id]) {
        stratStore.tagTrade(r.id, {
          strategyId: hit.strategyId,
          version: hit.version,
          adherence: hit.adherence,
        });
        carried = true;
      }
      if (hit.note || hit.enterTag) {
        const cur = currentNotes[r.id] ?? EMPTY_NOTE;
        const merged = carryPendingIntentNote(cur, hit);
        if (merged.changed) {
          void bookState.writeNote(r, { ...cur, why: merged.why, enter: [...merged.enter] });
          carried = true;
        }
      }
      if (carried) pendingStore.clearForCoin(r.coin);
    }
  }, [sample, own, all, pendingByCoin, place]);

  const leaks = useMemo(() => moneyLeaks(picked, deviceOffset), [picked]);
  const wholeCount = useMemo(() => filterTrades(every, filter, broke).length, [every, filter, broke]);
  const breaks = useMemo(() => breakSummary(picked, broke, rules), [picked, broke, rules]);
  const edge = useMemo(() => topEdge(pickedPro, deviceOffset), [pickedPro]);
  const cuts = useMemo(() => (view === 'details' ? insightCuts(picked, deviceOffset) : null), [view, picked]);
  const weeks = useMemo(() => (view === 'weeks' ? insightWeeks(picked, deviceOffset, from, broke) : null), [view, picked, from, broke]);

  const on = filterSet(filter);
  const listed = useMemo(() => (day ? picked.filter((x) => dayKeyOf(x.closedAt, deviceOffset) === day) : picked), [picked, day]);
  const save = () => saveCsv(journalCsv(listed, deviceOffset, broke), csvNameOf(place, Date.now(), new Date().getTimezoneOffset()));
  const filterKey = [filter.coin, filter.side, filter.result, filter.plan, filter.tag, filter.rules].map((val) => val ?? '').join('|');

  const applyLeakFilter = (l: Leak) => {
    if (l.kind === 'coin') setFilter({ ...NO_FILTER, coin: l.key });
    else if (l.kind === 'tag') setFilter({ ...NO_FILTER, tag: l.key });
    else if (l.kind === 'noPlan') setFilter({ ...NO_FILTER, plan: 'without' });
    else if (l.kind === 'addedLoser') setFilter({ ...NO_FILTER, rules: 'broken' });
    else setFilter({ ...NO_FILTER, result: 'loss' });
    setView('trades');
  };

  const applyEdgeFilter = (e: TopEdge) => {
    if (e.kind === 'coin') setFilter({ ...NO_FILTER, coin: e.key });
    else if (e.kind === 'tag') setFilter({ ...NO_FILTER, tag: e.key });
    else setFilter({ ...NO_FILTER, side: e.key as 'long' | 'short' });
    setView('trades');
  };

  const tabItems: readonly { id: InsightView; label: string; count?: number; testId: string }[] = [
    { id: 'overview', label: tj('v2.views.overview'), testId: 'journal-view-overview' },
    { id: 'trades', label: t('views.trades'), count: listed.length, testId: 'journal-view-trades' },
    { id: 'details', label: tj('v2.views.analytics'), testId: 'journal-view-details' },
    { id: 'weeks', label: tj('v2.views.diary'), testId: 'journal-view-weeks' },
    ...(depth === 'pro' ? [{ id: 'playbooks' as const, label: tj('v2.views.playbooks'), testId: 'journal-view-playbooks' }] : []),
    { id: 'memory', label: tj('v2.views.memory'), testId: 'journal-view-memory' },
  ];

  const handleOpenById = (id: string) => {
    const r = byId.get(id);
    if (r) onOpen(r);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Top Workspace Tabs + Cross-Tab Filters & Export */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px 14px' }}>
        <div className={v.navTabs} role="tablist" aria-label={t('viewsLabel')}>
          {tabItems.map((tb) => (
            <button
              key={tb.id}
              type="button"
              role="tab"
              className={v.navTab}
              aria-selected={view === tb.id}
              onClick={() => setView(tb.id)}
              data-testid={tb.testId}
            >
              <span>{tb.label}</span>
              {tb.count !== undefined && <span className={v.navCount}>{tb.count}</span>}
            </button>
          ))}
        </div>

        <Bar trades={period} filter={filter} set={setFilter} onExport={save} count={listed.length} day={day !== null} />
      </div>

      {/* Active Filter Status Chip (only noisy when a filter or day is actually active) */}
      {(on || day) && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }} data-testid="journal-shown">
          <span className={v.deltaBadge}>
            {t('filters.shown', { shown: listed.length, count: period.length })}
            {day ? ` · ${day}` : ''}
          </span>
          <button
            type="button"
            className={v.leakGhost}
            onClick={() => {
              setFilter(NO_FILTER);
              onDay(null);
            }}
          >
            {t('filters.clear')}
          </button>
        </div>
      )}

      {picked.length === 0 ? (
        <div className={`${v.glass} ${v.emptyHero}`} data-testid="journal-filter-none">
          <p style={{ margin: 0 }}>{t('filters.none')}</p>
          <button type="button" className={v.btnSample} onClick={() => setFilter(NO_FILTER)}>
            {t('filters.clear')}
          </button>
        </div>
      ) : view === 'overview' ? (
        book({
          rows: pickedRows,
          between: (
            <>
              {(place === 'demo' || sample) && <ReadinessStrip trades={pickedPro} broke={broke} />}
              <CoachingStrip
                leaks={leaks}
                breaks={breaks}
                edge={edge}
                rows={byId}
                onOpen={onOpen}
                onFilterLeak={applyLeakFilter}
                onFilterEdge={applyEdgeFilter}
                onFilterBroken={() => {
                  setFilter({ ...NO_FILTER, rules: 'broken' });
                  setView('trades');
                }}
                place={place}
                own={own}
                wholeCount={wholeCount}
                periodAll={periodAll}
              />
            </>
          ),
          instead: day ? null : (
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="button" className={v.btnSample} style={{ height: 34, fontSize: 12.5 }} onClick={() => setView('trades')}>
                {tj('v2.coaching.allTrades', { count: listed.length })} →
              </button>
            </div>
          ),
          broke,
          brokeWord: t('breaks.mark'),
          filterKey,
          hideOverview: false,
        })
      ) : view === 'trades' ? (
        book({
          rows: pickedRows,
          between: null,
          instead: null,
          broke,
          brokeWord: t('breaks.mark'),
          filterKey,
          hideOverview: true,
        })
      ) : view === 'details' && cuts ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <JournalEdgeLab
            trades={pickedPro}
            broke={broke}
            ways={ways}
            coinCuts={cuts.coin}
            tagCuts={cuts.tag}
            onOpenTrade={handleOpenById}
            onFilterCoin={(coin) => {
              setFilter({ ...NO_FILTER, coin });
              setView('trades');
            }}
            onFilterTag={(tag) => {
              setFilter({ ...NO_FILTER, tag });
              setView('trades');
            }}
          />
          <Details cuts={cuts} place={place} />
        </div>
      ) : view === 'weeks' && weeks ? (
        <JournalDiary weeks={weeks} sampleDiary={sample ? sampleDiary : undefined} onDay={(d) => (setView('trades'), onDay(d))} />
      ) : view === 'memory' ? (
        <JournalMemory
          trades={pickedPro}
          broke={broke}
          onOpenTrade={handleOpenById}
          onFilterCoin={(coin) => {
            setFilter({ ...NO_FILTER, coin });
            setView('trades');
          }}
          onFilterTag={(tag) => {
            setFilter({ ...NO_FILTER, tag });
            setView('trades');
          }}
        />
      ) : (
        <JournalPlaybooks
          trades={pickedPro}
          sample={sample}
          onFilterTag={(tag) => {
            setFilter({ ...NO_FILTER, tag });
            setView('trades');
          }}
        />
      )}
    </div>
  );
}
