/**
 * The fee meter on rxn.gg/portfolio: where an account's trading went, in facts — never a verdict, never «trade
 * more», no streaks and nothing earned by a count of trades.
 *
 * - **The last 30 days** are the results card's own (`lib/share/results.ts`), read the very same way — the
 *   account's every fill Hyperliquid serves, its funding from the span's start, its value over the span from `portfolio` —
 *   and cut the very same way, dollars shown: every fee (Hyperliquid's and RXN's), funding, the net after both (closed
 *   positions only). Beside them, one line: the fees as a percent of the account's average value — the card's own base.
 * - **Volume** is not summed from the fills here: it is Hyperliquid's own volume of the 30 days
 *   (`engine/account-history.ts` `volumeOf`), the one the value card above says of «30D» — written the same way, to the
 *   cent. Fills alone would leave out spot and any fee paid in another token, and two volumes would stand on one screen.
 * - **The last 7 days**: trades a day (whole trades closed in the span, as the card counts them, over its 7 days), the
 *   dollars traded as maker and as taker, and how many times RXN's Guard fired (`engine/fee-meter.ts`).
 * - **Every figure is cut toward its worse side**, as the card's are: a volume and a gain down, a fee and a loss up; the
 *   maker's share down and the taker's up (taking costs more), trades a day up (each costs a fee). A loss is written as a
 *   gain is: the same place, the same size, its own sign.
 *
 * Pure: tested by `meter.test.mjs`, which holds the 30 days to the results card of the same period. Relative imports
 * only: `node --test` imports this module directly.
 */

import { volumeOf } from '../../engine/account-history.ts';
import { feesOfValue, guardFires, makerTaker, perDay } from '../../engine/fee-meter.ts';
import type { Locale } from '../../i18n/config.ts';
import meterWordsEn from '../../i18n/messages/en/meter.ts';
import type { Messages } from '../../i18n/messages/index.ts';
import { translator, type T } from '../../i18n/t.ts';
import { averageValue, cutPct, dollars, factsOf, percent, resultsOf, sinceWord, withVenueVolume, worse, type FundingRow, type Period, type ResultFacts, type ResultsFill, type ResultsView } from '../share/results.ts';
import { windowOf } from '../share/results-read.ts';
import { usdWord } from './view.ts';

/** What the meter reads — what a results card of the account reads (`readLive`, `readFunding`). */
export type MeterRecord = Readonly<{
  /** Every fill read, oldest first; and how far back they reach (0 — the whole record). */
  fills: readonly ResultsFill[];
  readFrom: number;
  /** Hyperliquid's `portfolio` answer: the account's value over each window. */
  portfolio: unknown;
  /** When it was read. */
  at: number;
  /** Funding from 30 days before `at`; `fundingPartial` — the pages ran out before `at`. */
  funding: readonly FundingRow[];
  fundingPartial: boolean;
}>;

/** The days the meter covers: the results card's periods of the same name. */
export const MONTH: Period = '30d';
export const WEEK: Period = '7d';

/**
 * The card's figures of the account over `period`, exactly as the card's window counts them for one's own account
 * (`components/share/ResultsDialog.tsx`): the account's every fill and its funding, the average value over the span as the
 * base. Null — nothing traded in it (the card is not drawn either).
 */
export function accountView(record: MeterRecord, period: Period): ResultsView | null {
  const first = resultsOf({ scope: 'account', period, practice: false, fills: record.fills, funding: record.funding, fundingPartial: record.fundingPartial, now: record.at, readFrom: record.readFrom, base: null, baseKind: null });
  if (!first) return null;
  const points = windowOf(record.portfolio, period);
  const base = points ? averageValue(points, first.from, first.to) : null;
  return withVenueVolume({ ...first, base, baseKind: base !== null ? 'account' : null }, record.portfolio);
}

export type MonthMeter = Readonly<{
  /** The results card's own facts of the 30 days, dollars shown: the page writes these figures and no others. */
  facts: ResultFacts & Readonly<{ usd: NonNullable<ResultFacts['usd']> }>;
  /** The net after fees and funding, dollars, cut as the card cuts it. */
  net: number;
  /** Every fee as a percent of the account's average value over the 30 days, cut up; null without that value. */
  feesOfValue: number | null;
  /** That average value, cut down; null when Hyperliquid's `portfolio` was not read. */
  average: number | null;
  /** Hyperliquid's own volume of the 30 days (`volumeOf`): the value card's «Volume · 30D»; null when `portfolio` was not read. */
  volume: number | null;
}>;

/** The last 30 days, as the results card of «30 days» says them. */
export function monthOf(record: MeterRecord): MonthMeter | null {
  const view = accountView(record, MONTH);
  if (!view) return null;
  const facts = factsOf(view, { usd: true });
  if (!facts || !facts.usd || facts.hero !== 'usd') return null;
  const share = feesOfValue(view.fees, view.base);
  return {
    facts: facts as MonthMeter['facts'],
    net: facts.figure,
    feesOfValue: share === null ? null : cutPct(share, false),
    average: view.base === null ? null : worse(view.base, 0.01),
    volume: volumeOf(record.portfolio, 'month'),
  };
}

export type WeekMeter = Readonly<{
  /** The span the figures cover, ms, and the day it starts when the record reaches no further back (`YYYY-MM-DD`). */
  from: number;
  to: number;
  since: string | null;
  /** Whole trades closed in the span, as the results card counts them; and a day, cut up to a tenth. */
  trades: number;
  perDay: number | null;
  /** Whole percents of the dollars traded: the maker's cut down, the taker's up — they add up to 100. Null: none marked. */
  maker: number | null;
  taker: number | null;
  /** How many times the Guard fired: its orders that filled in the span. */
  guard: number;
}>;

/** The last 7 days: how often, how, and how many times the Guard closed a position. */
export function weekOf(record: MeterRecord): WeekMeter | null {
  const view = accountView(record, WEEK);
  if (!view) return null;
  const trades = view.count ?? 0;
  const day = perDay(trades, view.from, view.to);
  const split = makerTaker(record.fills, view.from, view.to);
  const maker = split.makerShare === null ? null : worse(split.makerShare * 100, 1, true);
  return {
    from: view.from,
    to: view.to,
    since: view.since === null ? null : new Date(view.since).toISOString().slice(0, 10),
    trades,
    perDay: day === null ? null : Number(worse(day, 0.1, false).toFixed(1)),
    maker,
    taker: maker === null ? null : 100 - maker,
    guard: guardFires(record.fills, view.from, view.to),
  };
}

export type Meter = Readonly<{ month: MonthMeter | null; week: WeekMeter | null }>;

export function meterOf(record: MeterRecord): Meter {
  return { month: monthOf(record), week: weekOf(record) };
}

/** «2.5», «0», «12»: trades a day as the page writes them — a tenth only where there is one. */
export function perDayWord(n: number): string {
  return n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 1 });
}

/* -------------------------------------------------------------- words -- */

/** The meter's words in a language, English without one. */
export type MeterLang = Readonly<{ t: T<'meter'>; locale: Locale }>;
export const ENGLISH: MeterLang = { t: translator('en', { meter: meterWordsEn } as unknown as Messages, 'meter'), locale: 'en' };

export type Tone = 'up' | 'down' | 'flat';
/** One figure: what it is, as written, its colour by its sign alone, and a short line under it. */
export type Tile = Readonly<{ key: 'volume' | 'fees' | 'funding' | 'net' | 'perDay' | 'split' | 'guard'; label: string; value: string; tone: Tone; note: string | null }>;
/** A half of the meter: its span, its figures and the line under them — or, with nothing traded, one calm line. */
export type Half = Readonly<{ title: string; tiles: readonly Tile[]; line: string | null; none: string | null }>;

const toneOf = (n: number): Tone => (n > 0 ? 'up' : n < 0 ? 'down' : 'flat');

/**
 * What the meter writes. The 30 days' dollars are written as the results card writes them (`statsOf`, `figureWord`) —
 * but for a fee below zero (a maker's rebate), which keeps its sign. A gain and a loss stand alike: one tile, one size,
 * the sign and its colour.
 */
export function meterWords(m: Meter, lang: MeterLang = ENGLISH): Readonly<{ month: Half; week: Half }> {
  const { t } = lang;
  const titleOf = (since: string | null, span: 'month' | 'week') => (since ? t('since', { day: sinceWord(since, lang) }) : t(span));
  let month: Half = { title: t('month'), tiles: [], line: null, none: t('noneMonth') };
  if (m.month) {
    const f = m.month.facts;
    const fees = f.usd.fees;
    month = {
      title: titleOf(f.since, 'month'),
      tiles: [
        /* The value card's own figure, written as it writes it: one volume of the 30 days on the page. */
        { key: 'volume', label: t('volume'), value: usdWord(m.month.volume), tone: 'flat', note: null },
        { key: 'fees', label: t('fees'), value: dollars(fees, { sign: fees < 0, higher: false, small: true }), tone: 'flat', note: null },
        { key: 'funding', label: t('funding'), value: f.usd.funding === null ? '—' : dollars(f.usd.funding), tone: f.usd.funding === null ? 'flat' : toneOf(f.usd.funding), note: null },
        { key: 'net', label: t('net'), value: dollars(m.month.net), tone: toneOf(m.month.net), note: t('netNote', { funding: f.funding }) },
      ],
      line: m.month.feesOfValue !== null && m.month.average !== null ? t('share', { pct: percent(m.month.feesOfValue, { higher: false, sign: m.month.feesOfValue < 0 }), value: dollars(m.month.average, { sign: false }) }) : null,
      none: null,
    };
  }
  let week: Half = { title: t('week'), tiles: [], line: null, none: m.month ? t('noneWeek') : null };
  if (m.week) {
    const w = m.week;
    week = {
      title: titleOf(w.since, 'week'),
      tiles: [
        { key: 'perDay', label: t('perDay'), value: w.perDay === null ? '—' : perDayWord(w.perDay), tone: 'flat', note: t('closed', { n: w.trades }) },
        { key: 'split', label: t('makerTaker'), value: w.maker === null || w.taker === null ? '—' : `${w.maker}% · ${w.taker}%`, tone: 'flat', note: t('ofVolume') },
        { key: 'guard', label: t('guard'), value: t('times', { n: w.guard }), tone: 'flat', note: null },
      ],
      line: null,
      none: null,
    };
  }
  return { month, week };
}
