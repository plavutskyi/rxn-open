/**
 * The account's week as the ticket's plan reads it: every fill and every hour of funding since local midnight
 * on Monday, and — for the check of money added after the day's loss limit — the day's deposits, read from Hyperliquid's
 * `userFillsByTime`, `userFunding` and `userNonFundingLedgerUpdates`. The engine counts them (`engine/plan.ts`:
 * `weekTally`, `weekStanding`, `topUpCheck`); nothing here adds a dollar.
 *
 * - **Read only what a rule needs**: the week with a weekly budget, the day's deposits with a daily loss limit; with
 *   neither, nothing is read and the week stands «no budget» — the ticket as before.
 * - **Whole or not at all**: page by page while a page Hyperliquid sent is full, at most the day limit's pages
 *   (`DAY_FILL_PAGES`, `DAY_FUNDING_PAGES`); a page that fails, a fill paid in a token not counted in dollars, or more
 *   rows than the pages hold — the read is null, and the week is «not read», never a week of nothing. Which of them it
 *   was is said (`readAccountWeek`): a page that failed is asked again; a week that cannot be counted whole stays so
 *   until it ends, and the ticket says that, not «reading».
 * - **Kept a short while**: `WEEK_READ.keepMs`, or until the page sees a new fill (`stale`).
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { DAY_FILL_PAGE, DAY_FILL_PAGES, DAY_FUNDING_PAGE, DAY_FUNDING_PAGES, dayBounds, dayFillKey, dayFundingKey, nextPageFrom, parseDayFills, type DayOffset } from '../../engine/day-limit.ts';
import { parseUserFunding, type OwnFunding } from '../../engine/funding.ts';
import type { PerpFill } from '../../engine/info.ts';
import { parseLedger, type LedgerMove } from '../../engine/journal.ts';
import { weekBounds, weekStanding, weekTally, type Rules, type WeekStanding } from '../../engine/plan.ts';

export const WEEK_READ = {
  /** A read stands this long while the page sees no new fill. */
  keepMs: 60_000,
  /** A read that failed is asked again after this long. */
  retryMs: 30_000,
} as const;

/** What a rule asks to be read: the week's fills and funding (a weekly budget), the day's deposits (a daily loss limit). */
export function readsWanted(rules: Rules): Readonly<{ week: boolean; deposits: boolean }> {
  return { week: rules.weeklyBudgetUsd !== null || rules.dayLimit.lossUsd !== null, deposits: rules.dayLimit.lossUsd !== null };
}

/** The account's rows as read: fills and funding from `since`, deposits of the day (null — not asked), read at `at`. */
export type AccountRows = Readonly<{ since: number; at: number; fills: readonly PerpFill[]; funding: readonly OwnFunding[]; ledger: readonly LedgerMove[] | null }>;

type Info = (body: unknown) => Promise<unknown>;

/** Why the week was not read: a list that did not answer or parse (asked again), or one that cannot be counted whole this week. */
export type WeekUnread = 'failed' | 'uncountable';

/** A page that cannot be counted in dollars — a fee paid in another token: no read of this week ever will. */
const UNCOUNTABLE = Symbol('uncountable');

/** A list from `since` on, page by page while a page is full; why not, when one did not answer or parse, or the pages ran out. */
async function pages<T extends { time: number }>(info: Info, body: (from: number) => unknown, parse: (raw: unknown) => Readonly<{ rows: readonly T[]; sent: number; newest: number | null }> | null | typeof UNCOUNTABLE, size: number, most: number, since: number, key: (row: T) => string): Promise<T[] | WeekUnread> {
  const seen = new Set<string>();
  const out: T[] = [];
  let from: number | null = since;
  for (let n = 0; n < most && from !== null; n += 1) {
    const page = parse(await info(body(from)));
    if (page === UNCOUNTABLE) return 'uncountable';
    if (!page) return 'failed';
    for (const row of page.rows) {
      const k = key(row);
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(row);
    }
    from = nextPageFrom({ rows: page.sent, newest: page.newest }, size);
  }
  /* More rows than the pages hold: the week has more than is read — the next read finds no fewer. */
  return from === null ? out : 'uncountable';
}

const fillsPage = (raw: unknown) => {
  const page = parseDayFills(raw);
  if (!page) return null;
  return page.foreign.length === 0 ? { rows: page.fills, sent: page.rows, newest: page.newest } : UNCOUNTABLE;
};

const fundingPage = (raw: unknown) => {
  const rows = parseUserFunding(raw);
  if (!rows || !Array.isArray(raw)) return null;
  let newest: number | null = null;
  for (const row of raw) {
    const time = Number((row as { time?: unknown } | null)?.time);
    if (Number.isFinite(time)) newest = newest === null ? time : Math.max(newest, time);
  }
  return { rows, sent: raw.length, newest };
};

/** The week as read: its rows, or why there are none. */
export type WeekRead = Readonly<{ rows: AccountRows; unread: null } | { rows: null; unread: WeekUnread }>;

/**
 * The rows the rules need, read now: the week's fills and funding from local Monday's midnight, and the day's deposits
 * when asked — or why they could not be read whole.
 */
export async function readAccountWeek(info: Info, user: string, now: number, offset: DayOffset, deposits: boolean): Promise<WeekRead> {
  const { since } = weekBounds(now, offset);
  try {
    const [fills, funding, ledger] = await Promise.all([
      pages(info, (from) => ({ type: 'userFillsByTime', user, startTime: Math.floor(from), aggregateByTime: false }), fillsPage, DAY_FILL_PAGE, DAY_FILL_PAGES, since, dayFillKey),
      pages(info, (from) => ({ type: 'userFunding', user, startTime: Math.floor(from) }), fundingPage, DAY_FUNDING_PAGE, DAY_FUNDING_PAGES, since, dayFundingKey),
      deposits ? info({ type: 'userNonFundingLedgerUpdates', user, startTime: dayBounds(now, offset).since }).then((body) => parseLedger(body, user)) : Promise.resolve(null),
    ]);
    if (fills === 'uncountable' || funding === 'uncountable') return { rows: null, unread: 'uncountable' };
    if (fills === 'failed' || funding === 'failed' || (deposits && !ledger)) return { rows: null, unread: 'failed' };
    return { rows: { since, at: now, fills, funding, ledger }, unread: null };
  } catch {
    return { rows: null, unread: 'failed' };
  }
}

/** The rows the rules need, read now; null when any of them could not be read whole (`readAccountWeek` says why). */
export async function readAccountRows(info: Info, user: string, now: number, offset: DayOffset, deposits: boolean): Promise<AccountRows | null> {
  return (await readAccountWeek(info, user, now, offset, deposits)).rows;
}

/** The week's budget against the rows: «not read» when they are missing or of another week. */
export function weekOf(rules: Rules, rows: AccountRows | null, now: number, offset: DayOffset): WeekStanding {
  const fits = rows !== null && rows.since === weekBounds(now, offset).since;
  return weekStanding(rules, fits ? weekTally(rows.fills, rows.funding, Math.min(now, rows.at), offset) : null, now, offset);
}

/** Whether rows read at `at` still stand at `now`: kept a short while, and only while the page saw no newer fill and the week is the same. */
export function stale(rows: AccountRows | null, now: number, offset: DayOffset, newestFill: number | null): boolean {
  if (!rows) return true;
  if (rows.since !== weekBounds(now, offset).since) return true;
  if (now - rows.at >= WEEK_READ.keepMs) return true;
  return newestFill !== null && newestFill >= rows.at - 1_000;
}
