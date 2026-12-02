/**
 * The US stock market's hours as moments: New York's clock with its changes, NYSE's holidays and early closes
 * (`schedule.ts`). A HIP-3 stock trades on Hyperliquid round the clock while its own exchange is shut: overnight, at the
 * weekend and on a holiday its price has nothing to follow, and the open can jump past a stop. Past the last year the
 * calendars cover, nothing is said.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { US_CALENDAR_UNTIL, US_CLOSE, US_EARLY_CLOSE, US_EARLY_CLOSES, US_HOLIDAYS, US_OPEN } from './schedule.ts';

const NY = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short' });

/** A moment in New York: its date, its minutes past midnight and its weekday (0 — Sunday). */
export function nyParts(ms: number): Readonly<{ date: string; minutes: number; weekday: number }> {
  const parts = Object.fromEntries(NY.formatToParts(new Date(ms)).map((p) => [p.type, p.value]));
  const weekday = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.weekday!);
  return { date: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute), weekday };
}

/** The moment a New York clock shows `time` («09:30») on `date` («2026-11-10»): either side of the clock change. */
export function nyMoment(date: string, time: string): number {
  const [y, m, d] = date.split('-').map(Number);
  const [h, min] = time.split(':').map(Number);
  const wall = Date.UTC(y!, m! - 1, d!, h!, min!);
  for (const hours of [4, 5]) {
    const at = wall + hours * 3_600_000;
    const seen = nyParts(at);
    if (seen.date === date && seen.minutes === h! * 60 + min!) return at;
  }
  return wall + 5 * 3_600_000;
}

const HOLIDAYS = new Map(US_HOLIDAYS);
const EARLY = new Map(US_EARLY_CLOSES);
const DAY = 86_400_000;

/** The next date in New York's calendar. */
function nextDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y!, m! - 1, d! + 1)).toISOString().slice(0, 10);
}

function weekdayOf(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y!, m! - 1, d!)).getUTCDay();
}

/** A trading day's session, or why the day has none. */
export function usDay(date: string): Readonly<{ opensAt: number; closesAt: number; early: string | null }> | Readonly<{ closed: 'weekend' | 'holiday'; name: string | null }> | null {
  if (date > US_CALENDAR_UNTIL) return null;
  const weekday = weekdayOf(date);
  if (weekday === 0 || weekday === 6) return { closed: 'weekend', name: null };
  const holiday = HOLIDAYS.get(date);
  if (holiday) return { closed: 'holiday', name: holiday };
  const early = EARLY.get(date) ?? null;
  return { opensAt: nyMoment(date, US_OPEN), closesAt: nyMoment(date, early ? US_EARLY_CLOSE : US_CLOSE), early };
}

export type UsSession =
  | Readonly<{ open: true; closesAt: number; early: string | null }>
  | Readonly<{ open: false; opensAt: number; why: 'night' | 'weekend' | 'holiday'; holiday: string | null }>;

/** Whether the US stock market is open at `at`, and until when — or why not, and when it opens. Null past the calendars. */
export function usSession(at: number): UsSession | null {
  const today = nyParts(at).date;
  const day = usDay(today);
  if (day && 'opensAt' in day && at >= day.opensAt && at < day.closesAt) return { open: true, closesAt: day.closesAt, early: day.early };
  /* Closed: the next open, and what stands between — a holiday or a weekend in the way names the closure. */
  let date = day && 'opensAt' in day && at < day.opensAt ? today : nextDate(today);
  let why: 'night' | 'weekend' | 'holiday' = day && 'closed' in day ? day.closed : 'night';
  let holiday: string | null = day && 'closed' in day ? day.name : null;
  for (let i = 0; i < 10; i += 1) {
    const next = usDay(date);
    if (!next) return null;
    if ('opensAt' in next) return { open: false, opensAt: next.opensAt, why, holiday };
    if (next.closed === 'holiday') {
      why = 'holiday';
      holiday = next.name;
    } else if (why === 'night') why = 'weekend';
    date = nextDate(date);
  }
  return null;
}

export type Closure = Readonly<{ from: number; until: number; why: 'night' | 'weekend' | 'holiday'; holiday: string | null }>;

/** The closures between `from` and `to` — each from a close to the next open. */
export function usClosures(from: number, to: number): readonly Closure[] {
  const out: Closure[] = [];
  let at = from;
  for (let i = 0; i < 40 && at < to; i += 1) {
    const now = usSession(at);
    if (!now) break;
    if (now.open) {
      at = now.closesAt;
      continue;
    }
    out.push({ from: at, until: now.opensAt, why: now.why, holiday: now.holiday });
    at = now.opensAt + 1;
  }
  return out.filter((c) => c.until > from).map((c, i) => (i === 0 && c.from < from ? { ...c, from } : c));
}

export const HOUR_MS = 3_600_000;
export { DAY as DAY_MS };
