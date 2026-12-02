/**
 * rxn.gg/leaderboard: the week's three tables as the page reads them, and the words it says. The tables are made
 * by `apps/rxn-points` (`boards` after `score`) from public data only and published by its daily run as a file
 * (`latest.json`, `../points/publish.ts`); until the season's first week is scored there is no file and the page says so plainly.
 *
 * Public words follow the points wording rule: points, a season, a rank, a week's PnL as a record of the past — never a token, a drop,
 * money anyone gets or a promise. Pure; tested by `leaderboard.test.mjs`. Relative imports only.
 */

import type { Format } from '../../i18n/format.ts';
import leaderboardEn from '../../i18n/messages/en/leaderboard.ts';
import pointsEn from '../../i18n/messages/en/points.ts';
import type { T } from '../../i18n/t.ts';
import type { PointsWords } from '../points/card.ts';
import { pointsIn, pointsWord, weekWord, type Row as PointsRow, type Say as PointsSay } from '../points/view.ts';
import { withRef } from '../ref.ts';

/** Where the page reads the tables: beside the page, served from the project's store (`app/leaderboard/latest.json`). */
export const BOARDS_URL = '/leaderboard/latest.json';

/** Under the PnL and Quality tables, and on their cards — English's words; a page says `past` of its dictionary. */
export const PAST = leaderboardEn.past;
const DISCLAIMER = pointsEn.disclaimer;

/**
 * The words of a language for the leaderboard: its `t` of `leaderboard`, of `points` (the season, the week, the card's
 * rank) and its figures. A page has them from `useT` and `useFormat`; a test from the English dictionary.
 */
export type Say = Readonly<{ t: T<'leaderboard'>; p: T<'points'>; f: Format }>;
const pointsSay = (say: Say): PointsSay => ({ t: say.p, f: say.f });

export type Tab = 'points' | 'pnl' | 'quality';
export const TABS: readonly (readonly [tab: Tab, label: string])[] = [
  ['points', 'Points'],
  ['pnl', 'Weekly PnL'],
  ['quality', 'Quality'],
];
export const isTab = (v: unknown): v is Tab => TABS.some(([t]) => t === v);

/** `[address, rank, PnL in hundredths of a percent, closing fills]`. */
export type PnlRow = readonly [address: string, rank: number, pnlBps: number, closes: number];
/** `[address, rank, Sortino × 100, drawdown in hundredths of a percent, days traded]`. */
export type QualityRow = readonly [address: string, rank: number, sortino: number, drawdownBps: number, days: number];
export type Table<R> = Readonly<{ of: number; rows: readonly R[] }>;
/** `[address, rank, whole dollars]`: RXN volume, or PnL (signed) — the traders' tables. */
export type UsdRow = readonly [address: string, rank: number, usd: number];
export type Period = 'week' | 'month' | 'season';
export type Metric = 'volume' | 'pnl';
export type PeriodTables = Readonly<Record<Metric, Table<UsdRow>>>;
export type Periods = Readonly<Record<Period, PeriodTables>>;

export type Boards = Readonly<{
  season: number;
  week: number;
  weeks: number;
  label: string;
  from: string;
  to: string;
  points: Table<PointsRow>;
  pnl: Table<PnlRow>;
  quality: Table<QualityRow>;
  /** Volume and PnL by week, month and season; null in an older file. */
  periods: Periods | null;
}>;

const ADDRESS = /^0x[0-9a-f]{40}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const whole = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n);

function table<R>(raw: unknown, row: (r: unknown[]) => R | null): Table<R> | null {
  if (!raw || typeof raw !== 'object') return null;
  const t = raw as { of?: unknown; rows?: unknown };
  if (!whole(t.of) || t.of < 0 || !Array.isArray(t.rows) || t.rows.length > t.of) return null;
  const rows: R[] = [];
  for (const r of t.rows) {
    const ok = Array.isArray(r) && typeof r[0] === 'string' && ADDRESS.test(r[0]) ? row(r) : null;
    if (!ok) return null;
    rows.push(ok);
  }
  return { of: t.of, rows };
}

/** The tables file, checked: anything not whole and well-formed is no file (the page then says it has none). */
export function parseBoards(raw: unknown): Boards | null {
  if (!raw || typeof raw !== 'object') return null;
  const v = raw as Record<string, unknown>;
  const b = v.boards as Record<string, unknown> | undefined;
  if (v.v !== 1 || !whole(v.season) || !whole(v.week) || !whole(v.weeks) || typeof v.label !== 'string' || !b || typeof b !== 'object') return null;
  if (typeof v.from !== 'string' || !DAY.test(v.from) || typeof v.to !== 'string' || !DAY.test(v.to)) return null;
  const points = table<PointsRow>(b.points, (r) => (r.length === 4 && whole(r[1]) && r[1] > 0 && whole(r[2]) && r[2] >= 1 && whole(r[3]) ? [r[0] as string, r[1], r[2], r[3]] : null));
  const pnl = table<PnlRow>(b.pnl, (r) => (r.length === 4 && whole(r[1]) && r[1] >= 1 && whole(r[2]) && whole(r[3]) && r[3] >= 0 ? [r[0] as string, r[1], r[2], r[3]] : null));
  const quality = table<QualityRow>(b.quality, (r) => (r.length === 5 && whole(r[1]) && r[1] >= 1 && whole(r[2]) && whole(r[3]) && r[3] >= 0 && whole(r[4]) && r[4] >= 0 ? [r[0] as string, r[1], r[2], r[3], r[4]] : null));
  if (!points || !pnl || !quality) return null;
  return { season: v.season, week: v.week, weeks: v.weeks, label: v.label, from: v.from, to: v.to, points, pnl, quality, periods: v.periods === undefined ? null : parsePeriods(v.periods) };
}

const usdRows = (raw: unknown): Table<UsdRow> | null => table<UsdRow>(raw, (r) => (r.length === 3 && whole(r[1]) && r[1] >= 1 && whole(r[2]) ? [r[0] as string, r[1], r[2]] : null));

/** The traders' tables of a boards file: all three periods whole, or none (the page then says it has no traders' tables yet). */
function parsePeriods(raw: unknown): Periods | null {
  if (!raw || typeof raw !== 'object') return null;
  const out: Partial<Record<Period, PeriodTables>> = {};
  for (const period of ['week', 'month', 'season'] as const) {
    const p = (raw as Record<string, unknown>)[period] as Record<string, unknown> | undefined;
    const volume = usdRows(p?.volume);
    const pnl = usdRows(p?.pnl);
    if (!volume || !pnl) return null;
    out[period] = { volume, pnl };
  }
  return out as Periods;
}

/** The switches, in order; their words are the page's (`leaderboard` in the dictionaries). */
export const PERIODS: readonly Period[] = ['week', 'month', 'season'];
export const METRICS: readonly Metric[] = ['volume', 'pnl'];

/** «$1,234,567», «−$1,200», «+$950». */
export const dollarsWord = (usd: number, sign = false): string => `${usd < 0 ? '−' : sign && usd > 0 ? '+' : ''}$${Math.abs(usd).toLocaleString('en-US')}`;

/** A traders' table as the page lists it, the week's PnL with its percentage beside it where the weekly table has one. */
export function traderLines(boards: Boards, period: Period, metric: Metric, f?: Format): readonly Line[] {
  const t = boards.periods?.[period][metric];
  if (!t) return [];
  const pct = new Map(period === 'week' && metric === 'pnl' ? boards.pnl.rows.map(([a, , bps]) => [a, bps] as const) : []);
  return t.rows.map(([address, rank, usd]) => ({
    address,
    rank,
    figure: f ? dollarsIn(f, usd, metric === 'pnl') : dollarsWord(usd, metric === 'pnl'),
    aside: pct.has(address) ? (f ? pnlIn(f, pct.get(address)!) : pnlWord(pct.get(address)!)) : '',
    up: metric === 'pnl' ? (usd > 0 ? true : usd < 0 ? false : null) : null,
  }));
}

/** A wallet on a traders' table: its line, or null when it is not on it. */
export function traderPlace(boards: Boards, period: Period, metric: Metric, address: string, f?: Format): Place | null {
  const line = traderLines(boards, period, metric, f).find((l) => l.address === address);
  return line ? { rank: line.rank, of: boards.periods![period][metric].of, line } : null;
}


/** «$1,234,567», «−$1,200», «+$950» in the language's figures: whole dollars. */
const dollarsIn = (f: Format, usd: number, sign = false): string => `${usd < 0 ? '−' : sign && usd > 0 ? '+' : ''}${f.usd(Math.abs(usd), { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;

/** «+9.50%» of 950, in the language's figures. */
const pnlIn = (f: Format, bps: number): string => `${bps > 0 ? '+' : bps < 0 ? '−' : ''}${f.percent(Math.abs(bps) / 10_000, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** «+9.50%» of 950. */
export const pnlWord = (bps: number): string => `${bps > 0 ? '+' : bps < 0 ? '−' : ''}${(Math.abs(bps) / 100).toFixed(2)}%`;
/** «2.00» of 200. */
export const sortinoWord = (centi: number): string => `${centi < 0 ? '−' : ''}${(Math.abs(centi) / 100).toFixed(2)}`;
/** «0.5%» of 50. */
export const drawdownWord = (bps: number): string => `${(bps / 100).toFixed(1)}%`;

/** One row of a table as the page lists it: the figure, and a second, quieter word. */
export type Line = Readonly<{ address: string; rank: number; figure: string; aside: string; up: boolean | null }>;

export function linesOf(boards: Boards, tab: Tab): readonly Line[] {
  if (tab === 'points') return boards.points.rows.map(([address, points, rank, week]) => ({ address, rank, figure: pointsWord(points), aside: week > 0 ? `+${pointsWord(week)}` : '', up: null }));
  if (tab === 'pnl') return boards.pnl.rows.map(([address, rank, bps, closes]) => ({ address, rank, figure: pnlWord(bps), aside: `${closes} ${closes === 1 ? 'close' : 'closes'}`, up: bps > 0 ? true : bps < 0 ? false : null }));
  return boards.quality.rows.map(([address, rank, sortino, dd]) => ({ address, rank, figure: sortinoWord(sortino), aside: `DD ${drawdownWord(dd)}`, up: null }));
}

/** A wallet's place on a table; null when it is not in the rows shown. */
export type Place = Readonly<{ rank: number; of: number; line: Line }>;
export function placeOf(boards: Boards, tab: Tab, address: string): Place | null {
  const line = linesOf(boards, tab).find((l) => l.address === address);
  return line ? { rank: line.rank, of: boards[tab].of, line } : null;
}

/** What each table counts, for the «i» — including who is left off and why. */
export const TAB_RULES: Readonly<Record<Tab, readonly string[]>> = {
  points: ['Season points, as rxn.gg/points shows them: they follow the builder fee you pay on RXN, counted from Hyperliquid’s public data until about 12:10 UTC each day.', 'Updated once a week, after the week is scored.'],
  pnl: [
    'The week’s closed PnL — results, fees and funding of your whole perp account — over the money in it: its value at the week’s start (Monday 00:00 UTC) plus the most that came in during the week. Withdrawals don’t shrink it.',
    'Never more than your account’s own PnL over the week on Hyperliquid, so a loss left open still counts.',
    'To be ranked: $1,000 in the account, $25,000 traded on RXN, 5 closing fills on 2 days, at least half your volume on RXN in the hours its daily public record covers (until about 12:10 UTC), and leverage at each of your fills never over 20×.',
    'Left off: wallets whose own trades the points rules flag, wallets trading largely against small accounts or ones that can’t be checked, and accounts Hyperliquid’s public data can’t show whole.',
  ],
  quality: [
    'Sortino of your daily returns over the weeks you traded on RXN this season: the average day over the spread of the losing days, that spread taken as at least 1% a day. DD is the deepest fall from a high, day to day.',
    'To be ranked: 2 weeks or more, 20 closing fills on 5 days, leverage at each of your fills never over 10×, no drawdown over 25%, and each of those weeks clean by the PnL table’s rules (the $25,000 aside).',
  ],
};

/** The note of each table: points have no cash value; a PnL is the past. */
export const noteOf = (tab: Tab): string => (tab === 'points' ? DISCLAIMER : PAST);

/** rxn.gg/leaderboard on the shared card's table, with the card's tag: which card, never whose. */
export const shareLink = (tab: Tab): string => withRef(`https://rxn.gg/leaderboard${tab === 'points' ? '' : `#${tab}`}`, 'leaderboard');

const KICKER: Readonly<Record<Tab, string>> = { points: 'POINTS', pnl: 'WEEKLY PNL', quality: 'QUALITY · SORTINO' };

/** The card's words for a wallet's place (the points card's look, `lib/points/card.ts`): no address on it. */
export function boardCardWords(boards: Boards, tab: Tab, me: Place, say: Say): PointsWords {
  const dd = tab === 'quality' ? boards.quality.rows.find((r) => r[0] === me.line.address)?.[3] : undefined;
  return {
    kicker: `SEASON ${boards.season} · ${KICKER[tab]}`,
    figure: me.line.figure,
    rank: `Rank #${pointsWord(me.rank)} of ${pointsWord(me.of)}${dd !== undefined ? ` · DD ${drawdownWord(dd)}` : ''}`,
    week: weekWord(boards, pointsSay(say)),
    gain: tab === 'points' && me.line.aside ? `${me.line.aside} this week` : null,
    site: 'rxn.gg/leaderboard',
    note: noteOf(tab),
  };
}

/** The post that goes with a card: the place, and the note. No promise. */
export function boardPost(boards: Boards, tab: Tab, me: Place): string {
  const where = `rank #${pointsWord(me.rank)} of ${pointsWord(me.of)} after week ${boards.week} of ${boards.weeks}`;
  const what = tab === 'points' ? `${me.line.figure} points` : tab === 'pnl' ? `${me.line.figure} on the weekly PnL table` : `Sortino ${me.line.figure} on the quality table`;
  return `Season ${boards.season} on RXN: ${what}, ${where}.\n\n${noteOf(tab)}`;
}

/** «rxn-leaderboard-s1-w3-pnl-1x1.png». */
export const boardFileName = (boards: Pick<Boards, 'season' | 'week'>, tab: Tab, format: string): string => `rxn-leaderboard-s${boards.season}-w${boards.week}-${tab}-${format}.png`;

/** The card's words for a wallet's place on a traders' table (the points card's look), in the language: no address on it. */
export function traderCardWords(boards: Boards, period: Period, metric: Metric, me: Place, say: Say): PointsWords {
  const { t, p } = say;
  return {
    kicker: t('card.kicker', { season: boards.season, metric, period }),
    figure: me.line.figure,
    rank: p('card.rank', { rank: pointsIn(pointsSay(say), me.rank), of: pointsIn(pointsSay(say), me.of) }),
    week: weekWord(boards, pointsSay(say)),
    gain: null,
    site: 'rxn.gg/leaderboard',
    note: t('past'),
  };
}

/** The post with a traders' card, in the language: the place, and the note. No promise. */
export function traderPost(boards: Boards, period: Period, metric: Metric, me: Place, say: Say): string {
  const { t } = say;
  const place = t('post', { metric, period, figure: me.line.figure, week: boards.week, season: boards.season, rank: pointsIn(pointsSay(say), me.rank), of: pointsIn(pointsSay(say), me.of) });
  return `${place}

${t('past')}`;
}
