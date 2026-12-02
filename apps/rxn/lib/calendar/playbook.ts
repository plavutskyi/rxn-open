/**
 * A playbook: the card a HIP-3 position gets before an event that can jump its price past a stop — its
 * company's earnings, a US release (CPI, the jobs report, the Fed), oil's own (the EIA, OPEC+), the US stock exchange
 * shut for a weekend or a holiday — and the fact after it: how far the price jumped, and what closed the position.
 *
 * - **Only with a source.** The events are the calendar's (`events.ts`): a date not read from its source, or an earnings
 *   read gone stale, is not there, and no card is shown for it. A night's closure is not a playbook — every night has one.
 * - **Phases.** Before: from `PLAYBOOK.leadHours` ahead of the event until it starts. During: from its start until a few
 *   minutes after the last moment the price can jump (a report: from the close before it — a report before the open may
 *   land at any hour of the night — to the open after it; a weekend: when the stock's own price comes back on XYZ, then
 *   the open). After: the move measured (`spansOf`) and what closed the position, for `PLAYBOOK.afterMs`.
 * - **What the card remembers** (`Watch`, on this device): the event, where the Guard and the person's stop stood — a
 *   stop gone from the orders is never forgotten for it, it may be the one that just fired — so the fact after it can say
 *   «the stop stood at 180, it filled at 174.2», the position may be gone by then; and what «Reduce to N×» was to leave,
 *   so it does not ask for the same cut again. Never the margin: the leverage is the value and the margin of this moment.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { averageFill, type Reduced } from '../../engine/playbook.ts';
import { CALENDAR, closureEvent, earningsFresh, endOf, eventsFor, groupOf, type CalendarClass, type EventGroup, type MarketEvent } from './events.ts';
import { EARNINGS, type EarningsRead } from './earnings.ts';
import { ENERGY, XYZ_INTERNAL, type EnergyDate } from './schedule.ts';
import { HOUR_MS, nyMoment, nyParts, usDay, usSession } from './sessions.ts';

/** The playbook's settings — the one place to change them. */
export const PLAYBOOK = {
  /** How long before an event its card shows, hours: a report a day ahead; a release, and the Friday close, the morning of it. */
  leadHours: { earnings: 24, macro: 6, closed: 6 } satisfies Record<EventGroup, number>,
  /** A jump is the move from the last minute before a moment to the end of this window after it. */
  windowMs: 5 * 60_000,
  /** How long the fact stays after the last moment. */
  afterMs: 12 * HOUR_MS,
  /** A move this big or bigger is called a gap. */
  gapMin: 0.01,
} as const;

export type PlaybookPhase = 'before' | 'during' | 'after';

export type Playbook = Readonly<{
  event: MarketEvent;
  /** The event's own key on this market: its kind and its moment. */
  key: string;
  phase: PlaybookPhase;
  /** When it starts: the release; for a report, the close before it (one after the close: that close); the close of a closure. */
  start: number;
  /** When the price can jump, in order: the release; the open after a report; on XYZ, when the stock's price comes back, then the open. */
  moments: readonly number[];
  /** The stock's internal session on XYZ within a weekend: who sets the price meanwhile. */
  internal: Readonly<{ from: number; until: number }> | null;
  /** RXN's suggested leverage at most through it (`CALENDAR.leverage`). */
  cap: number;
}>;

const dexOf = (coin: string) => (coin.includes(':') ? coin.slice(0, coin.indexOf(':')) : '');

/** Whether a market is HIP-3's: a deployer's dex names it. The playbook is theirs alone. */
export const isHip3 = (coin: string): boolean => dexOf(coin) !== '';

/** Why the US exchange is shut, as the calendar's closure names it: the night, a weekend, or a holiday. */
export function closureWhy(e: Pick<MarketEvent, 'kind' | 'title'>): 'night' | 'weekend' | 'holiday' | null {
  if (e.kind !== 'closed') return null;
  return e.title.endsWith('overnight') ? 'night' : e.title.endsWith('weekend') ? 'weekend' : 'holiday';
}

const nextDate = (date: string) => {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y!, m! - 1, d! + 1)).toISOString().slice(0, 10);
};
const weekdayOf = (date: string) => {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y!, m! - 1, d!)).getUTCDay();
};

/**
 * trade.xyz's internal session inside a weekend's closure, for a stock of that dex (`XYZ_INTERNAL`): from its Friday 20:00
 * to its Sunday 20:05, New York time. Null for another dex, another class, a closure with no weekend in it.
 */
export function internalSession(coin: string, cls: CalendarClass, closure: Pick<MarketEvent, 'kind' | 'title' | 'at' | 'until'>): Readonly<{ from: number; until: number }> | null {
  if (dexOf(coin) !== XYZ_INTERNAL.dex || cls !== 'stocks' || closureWhy(closure) === 'night' || closure.until === null) return null;
  let friday: string | null = null;
  let date = nyParts(closure.at).date;
  const last = nyParts(closure.until).date;
  for (let i = 0; i < 7 && date <= last; i += 1) {
    const weekday = weekdayOf(date);
    if (weekday === XYZ_INTERNAL.from.weekday) friday = date;
    if (weekday === XYZ_INTERNAL.until.weekday && friday) {
      const from = nyMoment(friday, XYZ_INTERNAL.from.time);
      const until = nyMoment(date, XYZ_INTERNAL.until.time);
      return from < closure.until && until > closure.at ? { from, until } : null;
    }
    date = nextDate(date);
  }
  return null;
}

/** When an event can jump the price: see `Playbook.moments`. */
export function momentsOf(e: MarketEvent, internal: Readonly<{ until: number }> | null): readonly number[] {
  if (e.kind === 'closed') return e.until === null ? [] : internal && internal.until < e.until ? [internal.until, e.until] : [e.until];
  if (e.kind !== 'earnings') return [e.at];
  if (e.when === 'pre') return [e.at];
  const next = endOf(e) - HOUR_MS;
  if (e.when === 'post') return [next];
  /* A day without a time: before that day's open, or after its close — both opens. */
  const day = usDay(nyParts(e.at).date);
  const open = day && 'opensAt' in day ? day.opensAt : null;
  return open !== null && open < next ? [open, next] : [next];
}

/**
 * When a closure began: the close of the last session before it reopens. The calendar counts a closure under way from
 * the moment asked about; the card needs its own start, the same whenever it is asked.
 */
export function closedSince(until: number): number | null {
  let date = nyParts(until - HOUR_MS).date;
  for (let i = 0; i < 10; i += 1) {
    const day = usDay(date);
    if (day && 'closesAt' in day && day.closesAt < until) return day.closesAt;
    const [y, m, d] = date.split('-').map(Number);
    date = new Date(Date.UTC(y!, m! - 1, d! - 1)).toISOString().slice(0, 10);
  }
  return null;
}

/**
 * When an event's risk starts: a release, at its time; a report after the close, at that close; a report before the open
 * or on a day without a time, at the close before that open — the company may publish at any hour of the night; a
 * closure, at its close.
 */
export function startOf(e: MarketEvent, moments: readonly number[]): number {
  if (e.kind !== 'earnings' || e.when === 'post') return e.at;
  const first = moments[0];
  return (first !== undefined ? closedSince(first) : null) ?? e.at;
}

/**
 * What the fact measures: a report, the whole span from its start to five minutes after the open after it — the move
 * after hours counts; a release or a closure, five minutes after each moment.
 */
export function spansOf(e: Pick<Watch, 'kind' | 'start' | 'moments'>): readonly Readonly<{ from: number; to: number }>[] {
  const last = e.moments[e.moments.length - 1];
  if (e.kind === 'earnings' && last !== undefined) return [{ from: e.start, to: last + PLAYBOOK.windowMs }];
  return e.moments.map((m) => ({ from: m, to: m + PLAYBOOK.windowMs }));
}

/** Which card wins when several could show: a report first, then a release, then a closed exchange. */
const RANK: Readonly<Record<EventGroup, number>> = { earnings: 0, macro: 1, closed: 2 };

/**
 * A closure as it is from its own close: the calendar counts one under way from the moment asked about, and names it by
 * that moment — Monday's small hours read as a night. From its close it is the weekend or the holiday it is.
 */
function wholeClosure(e: MarketEvent): MarketEvent | null {
  if (e.until === null) return null;
  const since = closedSince(e.until) ?? e.at;
  const session = usSession(since);
  if (!session || session.open) return e;
  return closureEvent({ from: since, until: e.until, why: session.why, holiday: session.holiday });
}

/**
 * The playbook of a position on `coin` now, or null: HIP-3 only, an event with its source, in its lead, under way, or
 * just after. Several at once: one under way or ahead first — a report, a release, a closure, soonest first — else the
 * latest fact.
 */
export function playbookFor(input: Readonly<{ coin: string; cls: CalendarClass; now: number }>, read: EarningsRead = EARNINGS, energy: readonly EnergyDate[] = ENERGY): Playbook | null {
  const { coin, cls, now } = input;
  if (!isHip3(coin)) return null;
  /* From the fact's time back: an event just past still has its card. */
  const events = eventsFor({ coin, cls, now: now - PLAYBOOK.afterMs, days: CALENDAR.days }, read, energy);
  const cards: Playbook[] = [];
  for (const seen of events) {
    /* The earnings read as fresh now, not at the fact's time back. */
    if (seen.kind === 'earnings' && !earningsFresh(now, read)) continue;
    const event = seen.kind === 'closed' ? wholeClosure(seen) : seen;
    if (!event || closureWhy(event) === 'night') continue;
    const internal = event.kind === 'closed' ? internalSession(coin, cls, event) : null;
    const moments = momentsOf(event, internal);
    if (moments.length === 0) continue;
    const last = moments[moments.length - 1]!;
    const group = groupOf(event.kind);
    const start = startOf(event, moments);
    const lead = Math.min(start, event.at) - PLAYBOOK.leadHours[group] * HOUR_MS;
    const phase: PlaybookPhase | null = now >= lead && now < start ? 'before' : now >= start && now < last + PLAYBOOK.windowMs ? 'during' : now >= last + PLAYBOOK.windowMs && now < last + PLAYBOOK.afterMs ? 'after' : null;
    if (!phase) continue;
    cards.push({ event, key: `${event.kind}:${event.at}`, phase, start, moments, internal, cap: CALENDAR.leverage[group] });
  }
  const live = cards.filter((c) => c.phase !== 'after').sort((a, b) => RANK[groupOf(a.event.kind)] - RANK[groupOf(b.event.kind)] || a.start - b.start);
  if (live[0]) return live[0];
  return cards.sort((a, b) => b.moments[b.moments.length - 1]! - a.moments[a.moments.length - 1]!)[0] ?? null;
}

/* ---------------------------------------------------------------- after -- */

/** A fill as the fact needs it — the trading code's own fills fit it (`lib/trading/account.ts`). */
export type PlaybookFill = Readonly<{ coin: string; time: number; price: number; size: number; orderId: number; direction: string; liquidated: boolean; guard: boolean }>;

/** A Guard or a stop as it stood while the card showed. */
export type Standing = Readonly<{ trigger: number; oid: number }>;

/** What the card remembers of a position before its event, on this device. */
export type Watch = Readonly<{
  coin: string;
  key: string;
  kind: MarketEvent['kind'];
  title: string;
  start: number;
  moments: readonly number[];
  side: 'long' | 'short';
  size: number;
  guard: Standing | null;
  stop: Standing | null;
  /** What «Reduce to N×» was to leave for this event, once the person went through with it. */
  reduced: Reduced | null;
  /** «Leave as is»: the person has seen it and keeps the position. */
  kept: boolean;
  /** The fact has been read and closed. */
  done: boolean;
}>;

export type Fired = Readonly<{
  by: 'liquidation' | 'guard' | 'stop' | 'close';
  /** The average price of the fills and their coins. */
  price: number;
  size: number;
  time: number;
  /** Where the Guard or the stop stood, as the card saw it. */
  trigger: number | null;
}>;

const BY_RANK: Readonly<Record<Fired['by'], number>> = { liquidation: 0, guard: 1, stop: 2, close: 3 };

/**
 * What closed the position from the event's start until now: a liquidation, the Guard, the person's stop (its order, as
 * the card saw it), or a close of any other kind — the first of the most telling. Null when nothing closed any of it.
 */
export function firedOf(fills: readonly PlaybookFill[], watch: Pick<Watch, 'coin' | 'start' | 'guard' | 'stop'>, now: number): Fired | null {
  const orders = new Map<number, { by: Fired['by']; fills: PlaybookFill[]; time: number }>();
  for (const f of fills) {
    if (f.coin !== watch.coin || f.time < watch.start || f.time > now) continue;
    if (!f.liquidated && !f.direction.startsWith('Close')) continue;
    const by: Fired['by'] = f.liquidated ? 'liquidation' : f.guard || f.orderId === watch.guard?.oid ? 'guard' : f.orderId === watch.stop?.oid ? 'stop' : 'close';
    const seen = orders.get(f.orderId);
    orders.set(f.orderId, seen ? { ...seen, fills: [...seen.fills, f], time: Math.min(seen.time, f.time) } : { by, fills: [f], time: f.time });
  }
  const best = [...orders.values()].sort((a, b) => BY_RANK[a.by] - BY_RANK[b.by] || a.time - b.time)[0];
  const filled = best ? averageFill(best.fills) : null;
  if (!best || !filled) return null;
  const trigger = best.by === 'guard' ? (watch.guard?.trigger ?? null) : best.by === 'stop' ? (watch.stop?.trigger ?? null) : null;
  return { by: best.by, price: filled.price, size: filled.size, time: best.time, trigger };
}

/** A minute's candles of `candleSnapshot`, as the jump needs them; null when the answer is not a list. */
export function parseCandles(body: unknown): readonly Readonly<{ t: number; o: number; c: number }>[] | null {
  if (!Array.isArray(body)) return null;
  const out: { t: number; o: number; c: number }[] = [];
  for (const raw of body) {
    const k = raw as { t?: unknown; o?: unknown; c?: unknown } | null;
    const t = Number(k?.t);
    const o = Number(k?.o);
    const c = Number(k?.c);
    if (Number.isFinite(t) && o > 0 && c > 0) out.push({ t, o, c });
  }
  return out;
}

/* --------------------------------------------------------------- memory -- */

/** The browser's storage as the memory needs it: `localStorage`, or a map in a test. */
export type KeyValue = Pick<Storage, 'getItem' | 'setItem'>;

const MEMORY = 'rxn:playbook:v1';

/** A remembered card as this code wrote it: anything else in the store is left out, never trusted. */
const wellFormed = (w: unknown): w is Watch => {
  const x = w as Partial<Watch> | null;
  return !!x && typeof x.coin === 'string' && typeof x.key === 'string' && typeof x.start === 'number' && Array.isArray(x.moments) && x.moments.every((m) => typeof m === 'number');
};

const read = (store: KeyValue, owner: string): Watch[] => {
  try {
    const all = JSON.parse(store.getItem(MEMORY) ?? '{}') as Record<string, unknown>;
    const mine = all[owner.toLowerCase()];
    return Array.isArray(mine) ? mine.filter(wellFormed) : [];
  } catch {
    return [];
  }
};

const write = (store: KeyValue, owner: string, watches: readonly Watch[], now: number) => {
  try {
    const all = JSON.parse(store.getItem(MEMORY) ?? '{}') as Record<string, Watch[]>;
    /* A fact past its time is forgotten: nothing here grows for ever. */
    all[owner.toLowerCase()] = watches.filter((w) => (w.moments[w.moments.length - 1] ?? 0) + PLAYBOOK.afterMs > now);
    store.setItem(MEMORY, JSON.stringify(all));
  } catch {
    /* A private window or a full store: the card works without its memory, and the fact says less. */
  }
};

/** What the card remembers for this account, past facts forgotten. */
export function watchesOf(store: KeyValue, owner: string, now: number): readonly Watch[] {
  return read(store, owner).filter((w) => (w.moments[w.moments.length - 1] ?? 0) + PLAYBOOK.afterMs > now);
}

/**
 * Remember a position before its event — where the Guard and the stop stand now; what the person chose stays. A Guard or
 * a stop no longer among the orders is kept as it was: the one that fired leaves the orders the moment it fills, and the
 * fact must still know it.
 */
export function remember(store: KeyValue, owner: string, watch: Omit<Watch, 'kept' | 'done' | 'reduced'>, now: number): void {
  const all = read(store, owner);
  const seen = all.find((w) => w.coin === watch.coin && w.key === watch.key);
  const next: Watch = { ...watch, guard: watch.guard ?? seen?.guard ?? null, stop: watch.stop ?? seen?.stop ?? null, reduced: seen?.reduced ?? null, kept: seen?.kept ?? false, done: seen?.done ?? false };
  if (seen && JSON.stringify(seen) === JSON.stringify(next)) return;
  write(store, owner, [...all.filter((w) => w !== seen), next], now);
}

/** «Leave as is», a cut gone through, or the fact read and closed. */
export function mark(store: KeyValue, owner: string, coin: string, key: string, change: Partial<Pick<Watch, 'kept' | 'done' | 'reduced'>>, now: number): void {
  write(store, owner, read(store, owner).map((w) => (w.coin === coin && w.key === key ? { ...w, ...change } : w)), now);
}
