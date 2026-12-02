/**
 * A competition's page in words: the table read on the server (`read.ts`) as the reader's language says it —
 * every address shortened (`0x1234…abcd`, never whole: an address is the person's own), every figure in
 * the language's own figures, a loss shown as plainly as a gain, why each unranked trader is unranked. Pure.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { COMPETITION_LIMITS, type CompetitionRank, type Ranked } from '../../engine/competition.ts';
import type { Format } from '../../i18n/format.ts';
import type { T } from '../../i18n/t.ts';
import { joinBlock, periodOf, type Competition, type Phase } from './model.ts';
import type { Table } from './read.ts';

export const shortOf = (address: string): string => `${address.slice(0, 6)}…${address.slice(-4)}`;

export type RowView = Readonly<{
  /** The shortened address: the row's key and what a connected wallet finds itself by. */
  trader: string;
  rank: string;
  return: string;
  pnl: string;
  volume: string;
  drawdown: string;
  /** The PnL (and so the return): above zero, below, or neither — a loss coloured as plainly as a gain. */
  up: boolean | null;
  /** Why it is not ranked, in words; null when ranked. */
  why: string | null;
}>;

export type PageView = Readonly<{
  code: string;
  name: string;
  phase: Phase;
  joinable: boolean;
  /** Why not, when it is not: the last day is over, the operator closed it, or only today is left. */
  block: 'ended' | 'closed' | 'lastDay' | null;
  kicker: string;
  /** «Live · ends Nov 20». */
  status: string;
  period: string;
  people: string;
  rankedBy: string;
  rank: CompetitionRank;
  /** «With the partner link rxn.gg/r/<code>»: the partner's link the join carries; null — none. */
  host: string | null;
  rows: readonly RowView[];
  /** Under the table: where the volume stands, and when the table was read. */
  notes: readonly string[];
  rules: readonly string[];
  rulesTitle: string;
  past: string;
  /** The table's head, and what it says with nobody on it. */
  head: Readonly<Record<'rank' | 'trader' | 'return' | 'pnl' | 'volume' | 'drawdown', string>>;
  empty: Readonly<{ title: string; line: string }>;
}>;

type Say = Readonly<{ t: T<'competitions'>; f: Format }>;

const DASH = '—';
const dayIn = (f: Format, ms: number | string) => f.date(typeof ms === 'string' ? `${ms}T00:00:00Z` : ms, { month: 'short', day: 'numeric', timeZone: 'UTC' });
const usdIn = (f: Format, usd: number, sign = false) => `${usd < 0 ? '−' : sign && usd > 0 ? '+' : ''}${f.usd(Math.abs(usd), { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
const pctIn = (f: Format, bps: number, sign = false) => `${bps < 0 ? '−' : sign && bps > 0 ? '+' : ''}${f.percent(Math.abs(bps) / 10_000, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
/** A rule's ceiling: «25%», «12.5%». */
const ceilingIn = (f: Format, bps: number) => f.percent(bps / 10_000, { maximumFractionDigits: 2 });

/** One row as the page lists it. */
export function rowView(r: Ranked, c: Competition, { t, f }: Say): RowView {
  const why =
    r.why === null
      ? null
      : r.why === 'volume'
        ? t('why.volume', { min: usdIn(f, c.rules.minVolumeUsd) })
        : r.why === 'capital'
          ? t('why.capital', { min: usdIn(f, COMPETITION_LIMITS.minCapitalUsd) })
          : r.why === 'thin'
            ? t('why.thin', { min: usdIn(f, COMPETITION_LIMITS.minCapitalUsd) })
          : r.why === 'drawdown'
            ? t('why.drawdown', { max: ceilingIn(f, c.rules.maxDrawdownBps ?? 0) })
            : t(`why.${r.why}`);
  return {
    trader: shortOf(r.address),
    rank: r.rank === null ? DASH : f.number(r.rank),
    return: r.returnBps === null ? DASH : pctIn(f, r.returnBps, true),
    pnl: r.pnlUsd === null ? DASH : usdIn(f, r.pnlUsd, true),
    volume: r.volumeUsd === null ? DASH : usdIn(f, r.volumeUsd),
    // A fall, shown as one: «−4.20%»; none — «0.00%».
    drawdown: r.drawdownBps === null ? DASH : pctIn(f, -r.drawdownBps),
    up: r.pnlUsd === null || r.pnlUsd === 0 ? null : r.pnlUsd > 0,
    why,
  };
}

/** The page: its head, its rows, its notes and its rules, in the reader's words. */
export function pageView(table: Table, host: string | null, say: Say, now: number): PageView {
  const { t, f } = say;
  const c = table.competition;
  const { end } = periodOf(c);
  const last = end - 1;
  const status = table.phase === 'soon' ? t('soon', { date: dayIn(f, c.from) }) : table.phase === 'live' ? t('live', { date: dayIn(f, last) }) : t('ended', { date: dayIn(f, last) });
  const max = c.rules.maxDrawdownBps === null ? null : ceilingIn(f, c.rules.maxDrawdownBps);
  const rules = [
    t('rules.who'),
    t('rules.joined'),
    t('rules.volume'),
    t('rules.pnl'),
    t('rules.return'),
    t('rules.drawdown'),
    ...(c.rules.minVolumeUsd > 0 ? [t('rules.floor', { min: usdIn(f, c.rules.minVolumeUsd) })] : []),
    ...(max ? [t('rules.ceiling', { max })] : []),
    ...(c.rules.rank === 'return' ? [t('rules.capital', { min: usdIn(f, COMPETITION_LIMITS.minCapitalUsd) })] : []),
    t('rules.live', { min: usdIn(f, COMPETITION_LIMITS.minCapitalUsd) }),
    t('rules.source'),
  ];
  const notes = table.phase === 'soon' ? [t('soonLine')] : [table.volumeThrough ? t('through', { date: dayIn(f, table.volumeThrough) }) : t('noVolume'), ...(table.readAt ? [t('updated', { time: new Date(table.readAt).toISOString().slice(11, 16) })] : [])];
  return {
    code: c.code,
    name: c.name,
    phase: table.phase,
    joinable: joinBlock(c, now) === null,
    block: joinBlock(c, now),
    kicker: t('kicker'),
    status: c.closedAt !== null && table.phase !== 'ended' ? `${status} · ${t('closed')}` : status,
    period: t('period', { from: dayIn(f, c.from), to: dayIn(f, c.to) }),
    people: t('people', { n: table.members }),
    rankedBy: t('rankedBy', { rule: c.rules.rank }),
    rank: c.rules.rank,
    host: host ? t('host', { link: host }) : null,
    // Before the first day nobody has figures yet: the people who joined, no reason beside them.
    rows: table.rows.map((r) => (table.phase === 'soon' ? { ...rowView(r, c, say), why: null } : rowView(r, c, say))),
    notes,
    rules,
    rulesTitle: t('rulesTitle'),
    past: t('past'),
    head: { rank: t('rank'), trader: t('trader'), return: t('return'), pnl: t('pnl'), volume: t('volume'), drawdown: t('drawdown') },
    empty: { title: t('empty'), line: table.phase === 'soon' ? t('soonLine') : t('emptyLine') },
  };
}
