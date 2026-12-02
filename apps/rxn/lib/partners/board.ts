/**
 * The partner's board on rxn.gg/referrals, worked out in the browser from what the signed page gave — the
 * cabinet (`cabinet.ts`), the link's counts by place and the last statement's figures. Nothing is made up here: a period
 * is a run of the statements' days ending on the last day a statement covers (never today, which no statement has read
 * yet); a day before the cabinet's first (`since`) is no zero but unknown, and the board says so.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import type { Cabinet, CabinetRow } from './cabinet.ts';
import { SOURCES, type Source } from './code.ts';
import { PARTNER, shareEndsAt } from './rules.ts';

const DAY = 86_400_000;

/** The periods a partner picks: the last 7, 30 or 90 days a statement covers, or everything. */
export const PERIODS = [7, 30, 90, null] as const;
export type Period = (typeof PERIODS)[number];

export type Span = Readonly<{
  /** First day in the period, `YYYY-MM-DD`; null for everything. */
  from: string | null;
  /** Last day: the last a statement covers. */
  to: string;
  fromMs: number;
  toMs: number;
  /** The period begins before the cabinet's day-by-day figures do: its days before `since` are not known. */
  before: boolean;
}>;

const dayMs = (day: string) => Date.parse(`${day}T00:00:00Z`);
const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export function spanOf(cabinet: Pick<Cabinet, 'through' | 'since'>, period: Period): Span {
  const toMs = dayMs(cabinet.through) + DAY;
  if (period === null) return { from: null, to: cabinet.through, fromMs: 0, toMs, before: false };
  const fromMs = toMs - period * DAY;
  return {
    from: dayOf(fromMs),
    to: cabinet.through,
    fromMs,
    toMs,
    before: cabinet.since === null || dayMs(cabinet.since) > fromMs,
  };
}

/**
 * The figures over the board for a period. All time — the sum of every week's referral line (the statements' own sums;
 * an agent creator's share is not in them); a period — its days. Referrals — those bound by the latest week; active — a
 * counted trade inside the period.
 */
export type Summary = Readonly<{
  referrals: number;
  active: number;
  volumeMicro: number;
  feesMicro: number;
  earnedMicro: number;
}>;

const sumOf = <T extends { volumeMicro: number; feesMicro: number; earnedMicro: number }>(list: readonly T[]) => ({
  volumeMicro: list.reduce((s, x) => s + x.volumeMicro, 0),
  feesMicro: list.reduce((s, x) => s + x.feesMicro, 0),
  earnedMicro: list.reduce((s, x) => s + x.earnedMicro, 0),
});

export function summaryOf(cabinet: Cabinet, period: Period): Summary {
  const span = spanOf(cabinet, period);
  const inSpan = (ms: number | null) => ms !== null && ms >= span.fromMs && ms < span.toMs;
  const active = cabinet.referrals.filter((r) => !r.out && inSpan(r.lastAt)).length + cabinet.earlier.lastDays.filter((d) => inSpan(dayMs(d))).length;
  const figures = period === null ? sumOf(cabinet.weeks) : sumOf(cabinet.days.filter((d) => d.day >= (span.from as string) && d.day <= span.to));
  return { referrals: cabinet.referees, active, ...figures };
}

/** What a partner earned to date beyond their referrals — an agent's creator's share, paid from the same books. */
export const otherEarnedOf = (cabinet: Cabinet, earnedToDateMicro: number): number => Math.max(0, earnedToDateMicro - sumOf(cabinet.weeks).earnedMicro);

export type Point = Readonly<{
  key: string;
  from: string;
  to: string;
  volumeMicro: number;
  earnedMicro: number;
  traders: number;
}>;

/**
 * The chart's bars: each day of the period from the cabinet's first day on (a day with no fill is a zero — it was read),
 * or each week kept that ends inside the period.
 */
export function seriesOf(cabinet: Cabinet, period: Period, by: 'day' | 'week'): readonly Point[] {
  const span = spanOf(cabinet, period);
  if (by === 'week') {
    return cabinet.weeks
      // Whole weeks inside the period: 30 days show four weeks, never five (the oldest only in part).
      .filter((w) => dayMs(w.start) >= span.fromMs)
      .map((w) => ({
        key: w.start,
        from: w.start,
        to: w.end,
        volumeMicro: w.volumeMicro,
        earnedMicro: w.earnedMicro,
        traders: w.traders,
      }));
  }
  if (cabinet.since === null) return [];
  const byDay = new Map(cabinet.days.map((d) => [d.day, d]));
  const out: Point[] = [];
  for (let at = Math.max(span.fromMs, dayMs(cabinet.since)); at < span.toMs; at += DAY) {
    const day = dayOf(at);
    const d = byDay.get(day);
    out.push({
      key: day,
      from: day,
      to: day,
      volumeMicro: d?.volumeMicro ?? 0,
      earnedMicro: d?.earnedMicro ?? 0,
      traders: d?.traders ?? 0,
    });
  }
  return out;
}

/** A link's counts as the signed page gives them. */
export type LinkCounts = Readonly<{
  clicks: number;
  joins: number;
  sources?: Readonly<{
    clicks: Readonly<Record<Source, number>>;
    joins: Readonly<Record<Source, number>>;
  }>;
}>;

export type SourceRow = Readonly<{
  source: Source | null;
  clicks: number;
  joins: number;
  trading: number;
}>;

/**
 * Clicks → joins → trading, a row a place. Clicks and joins are the link's live counts; trading — the referrals the
 * statements counted with a fill, by the place their join said. The places are counted for newer joins only: what came before
 * is one row (`source: null`), so every row adds up to the link's whole.
 */
export function sourcesOf(counts: LinkCounts | null | undefined, cabinet: Cabinet | null): readonly SourceRow[] {
  const held = (cabinet?.referrals ?? []).filter((r) => !r.out && r.fills > 0);
  const rows: SourceRow[] = SOURCES.map((source) => ({
    source,
    clicks: counts?.sources?.clicks[source] ?? 0,
    joins: counts?.sources?.joins[source] ?? 0,
    trading: held.filter((r) => r.source === source).length,
  }));
  const rest = {
    source: null,
    clicks: Math.max(0, (counts?.clicks ?? 0) - rows.reduce((s, r) => s + r.clicks, 0)),
    joins: Math.max(0, (counts?.joins ?? 0) - rows.reduce((s, r) => s + r.joins, 0)),
    trading: held.filter((r) => r.source === null).length + (cabinet?.earlier.trading ?? 0),
  };
  return [...rows, ...(rest.clicks || rest.joins || rest.trading ? [rest] : [])];
}

export const SORTS = ['who', 'at', 'source', 'volumeMicro', 'feesMicro', 'earnedMicro', 'firstAt', 'lastAt'] as const;
export type Sort = (typeof SORTS)[number];

export type RowAsk = Readonly<{
  query: string;
  active: boolean;
  period: Period;
  sort: Sort;
  down: boolean;
}>;

/** The table's rows: found by the shortened address or the place, active in the period if asked, sorted. */
export function rowsOf(cabinet: Cabinet, ask: RowAsk, sourceName: (s: Source | null) => string = (s) => s ?? ''): readonly CabinetRow[] {
  const span = spanOf(cabinet, ask.period);
  const q = ask.query.trim().toLowerCase();
  const found = cabinet.referrals.filter((r) => {
    if (ask.active && (r.out || r.lastAt === null || r.lastAt < span.fromMs || r.lastAt >= span.toMs)) return false;
    if (!q) return true;
    return r.who.toLowerCase().includes(q.replace('...', '…')) || sourceName(r.source).toLowerCase().includes(q);
  });
  const key = (r: CabinetRow): number | string => {
    if (ask.sort === 'who') return r.who;
    if (ask.sort === 'source') return sourceName(r.source);
    const v = r[ask.sort];
    return v ?? -1;
  };
  return [...found].sort((a, b) => {
    const x = key(a);
    const y = key(b);
    const c = x < y ? -1 : x > y ? 1 : b.at - a.at;
    return ask.down ? -c : c;
  });
}

/** Micro-USDC as a CSV reads it: dot decimals, two places — the board's dollars, no thousands sign. */
const dollars = (micro: number) => (micro / 1_000_000).toFixed(2);
const isoDay = (ms: number | null) => (ms === null ? '' : dayOf(ms));
/** A cell quoted when it must be; a cell that a spreadsheet would read as a formula starts with a quote. */
const cell = (v: string) => {
  const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[",\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
};
const csv = (rows: readonly (readonly string[])[]) => `${rows.map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`;

/**
 * The last whole day a referral earns the partner a share: the day before the same date twelve months after their first
 * trade (the share ends during that day, at the hour of the first trade, which the cabinet does not keep).
 */
export const untilOf = (r: Pick<CabinetRow, 'firstAt'>, months: number | null = PARTNER.months): number | null => {
  if (r.firstAt === null) return null;
  const ends = shareEndsAt(r.firstAt, months);
  // A term with no end has no last day.
  return Number.isFinite(ends) ? ends - DAY : null;
};

/**
 * The table as a file: one line a referral, the address shortened as on the page, the figures since `since`; then one
 * line for the referrals who joined before addresses were shown, as the page has them.
 */
export function referralsCsv(rows: readonly CabinetRow[], earlier?: Cabinet['earlier'], months: number | null = PARTNER.months): string {
  return csv([
    ['address', 'joined', 'source', 'first_trade', 'earning_until', 'fills', 'volume_usd', 'rxn_fees_usd', 'your_earnings_usd', 'last_counted_trade', 'still_counted'],
    ...rows.map((r) => [r.who, isoDay(r.at), r.source ?? 'unknown', isoDay(r.firstAt), isoDay(untilOf(r, months)), String(r.fills), dollars(r.volumeMicro), dollars(r.feesMicro), dollars(r.earnedMicro), isoDay(r.lastAt), r.out ? 'no' : 'yes']),
    ...(earlier && earlier.count ? [[`earlier_referrals_${earlier.count}`, '', '', '', '', '', ...(earlier.summed ? [dollars(earlier.volumeMicro), dollars(earlier.feesMicro), dollars(earlier.earnedMicro)] : ['', '', '']), '', 'yes']] : []),
  ]);
}

/** The chart as a file. */
export function seriesCsv(points: readonly Point[]): string {
  return csv([['from', 'to', 'trading_referrals', 'volume_usd', 'your_earnings_usd'], ...points.map((p) => [p.from, p.to, String(p.traders), dollars(p.volumeMicro), dollars(p.earnedMicro)])]);
}

/** The channels and their funnel as a file. */
export function sourcesCsv(rows: readonly SourceRow[]): string {
  return csv([['source', 'clicks', 'joins', 'trading'], ...rows.map((r) => [r.source ?? 'before_sources', String(r.clicks), String(r.joins), String(r.trading)])]);
}

/**
 * The next payout as the programme's rules have it: the operator pays on Mondays (UTC), by hand, whoever is owed at least
 * the minimum by the last statement. The next Monday from `now` (today on a Monday), and whether the partner is owed enough for it.
 */
export function nextPayoutOf(now: number, owedMicro: number, minMicro: number = PARTNER.payoutMinMicro): Readonly<{ on: number; due: boolean; shortMicro: number }> {
  const d = new Date(now);
  const today = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  // Monday itself is the day: the operator pays in the course of it.
  const ahead = (8 - new Date(today).getUTCDay()) % 7;
  return {
    on: today + ahead * DAY,
    due: owedMicro >= minMicro,
    shortMicro: Math.max(0, minMicro - owedMicro),
  };
}

/**
 * How long after a statement's last day (a Sunday) the next one is due: the seven days of its week, the two days the
 * weekly job waits for that week's last builder file (it reads a week two days after it ends, `apps/rxn-partners`
 * `lastReadable`), and the day the daily run (04:25 UTC) makes it in — the Wednesday. The latest statement is the one due
 * to the end of that day: «late» only once a run has missed it.
 */
export const STATEMENT_DUE_DAYS = 10;

/**
 * What the desk says of the money still to be paid, honestly dated: `none` — no weekly statement yet, so no sum and no
 * day is promised; else the sum owed by the latest statement and the day it runs to (`asOf`), the next Monday only while
 * that statement is the one due (`fresh`) and the sum reaches the minimum — a late statement promises no Monday.
 */
export type PayoutLine = Readonly<{ kind: 'none' } | { kind: 'owed'; owedMicro: number; asOf: string; fresh: boolean; nextOn: number | null }>;

export function payoutLineOf(stats: Readonly<{ through: string; owedMicro: number }> | null | undefined, revoked: boolean, now: number, minMicro: number = PARTNER.payoutMinMicro): PayoutLine {
  if (!stats) return { kind: 'none' };
  const owedMicro = revoked ? 0 : Math.max(0, stats.owedMicro);
  const fresh = now < Date.parse(`${stats.through}T00:00:00Z`) + (STATEMENT_DUE_DAYS + 1) * DAY;
  const next = nextPayoutOf(now, owedMicro, minMicro);
  return { kind: 'owed', owedMicro, asOf: stats.through, fresh, nextOn: fresh && next.due && !revoked ? next.on : null };
}
