/**
 * The live league's reads of Hyperliquid, by RXN's server from public answers only, in the background — never
 * on a view of the page (`run.ts`); and once when a wallet joins, to see how long its account has been in use. Each read
 * goes through `Info`, the leagues' own window of Hyperliquid's weight (`budget.ts` `leagueInfoOf`, apart from the score's
 * 300 a minute and the REST's 600).
 *
 * - **A week** (`readLiveWeek`): `portfolio` (weight 20: the account's value and PnL line — the return and the drawdown)
 *   and the week's fills (`userFillsByTime`, 20 and one more for each 20 rows) — read only for the days a fill fell on:
 *   after a full page the next read starts at the next UTC day, and the reading stops once the gate's days are met. A
 *   quiet account costs about 40; one of thousands of fills a day at most `LIVE_READ.pages` pages.
 * - **Joining** (`readAge`): `portfolio` alone — the first moment the account held anything.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { everUsed, parseHistory } from '../../engine/account-history.ts';
import { LEAGUE, liveWeekOf, type WeekLine } from '../../engine/league.ts';
import { dayOf } from '../../engine/missions.ts';

/** One read of Hyperliquid's `/info`: the body in, the answer's JSON out; throws when the venue does not answer. */
export type Info = (body: Readonly<Record<string, unknown>>) => Promise<unknown>;

export const LIVE_READ = { page: 2_000, pages: 3 } as const;

const DAY = 86_400_000;

/**
 * A live account's week: its history and the days it traded on — from the week's start, or from `joinedAt` when the
 * wallet took its place within the week. Throws when either does not answer.
 */
export async function readLiveWeek(info: Info, address: string, week: Readonly<{ from: number; to: number; name: string }>, now: number, joinedAt?: number): Promise<WeekLine> {
  const user = address.toLowerCase();
  const portfolio = await info({ type: 'portfolio', user });
  const pages: unknown[] = [];
  const days = new Set<string>();
  const from = Math.max(week.from, joinedAt ?? week.from);
  let all = true;
  let start = from;
  const end = Math.min(week.to - 1, now);
  for (let page = 0; start <= end; page += 1) {
    if (page >= LIVE_READ.pages) {
      all = false;
      break;
    }
    const answer = await info({ type: 'userFillsByTime', user, startTime: start, endTime: end, aggregateByTime: true });
    if (!Array.isArray(answer)) throw new Error('league: not an answer');
    pages.push(answer);
    const times = answer.map((f) => Number((f as { time?: unknown } | null)?.time)).filter(Number.isFinite);
    for (const t of times) if (t >= from && t < week.to) days.add(dayOf(t));
    if (answer.length < LIVE_READ.page) break;
    if (days.size >= LEAGUE.minActiveDays) {
      all = false;
      break;
    }
    // A full page: the rest of its last day is known to be active — the next read starts at the next day.
    start = (Math.floor(Math.max(...times) / DAY) + 1) * DAY;
  }
  return liveWeekOf({ address: user, week, portfolio, fills: pages, fillsAll: all, readAt: now, from });
}

/** When the account first held anything, from `portfolio`; null — never used, or not the venue's answer. */
export async function readAge(info: Info, address: string): Promise<number | null> {
  const history = parseHistory(await info({ type: 'portfolio', user: address.toLowerCase() }));
  if (!history || !everUsed(history)) return null;
  const first = history.allTime.value.find(([, v]) => v !== 0);
  return first ? first[0] : null;
}
