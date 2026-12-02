/**
 * Alerts on an event's chance: «tell me when the chance moves N points» or «when it reaches X %», on any
 * event's outcome, said the way the terminal's own notifications are said (`lib/pwa/notify.ts`). Kept in this browser,
 * watched while RXN is open (`alerts-feed.ts`).
 *
 * - **Moves** — from the chance when it was set: once it has gone N points either way it is said, and the alert stays on,
 *   now counting from there — the next N points are said again, but not within `ALERT_PAUSE_MS` of the last saying: a
 *   one-point rule on a busy book is a note now and then, never a stream.
 * - **Reaches** — a level above or below the chance when it was set: said once it is crossed, then gone, as a price alert
 *   is in the terminal.
 *
 * Only a chance the tab's one rule gives (`chance.ts`): the middle of a book at most 10 points wide. A thin book, a book not
 * read, says nothing — never an alert on a guess. An alert whose event has closed is dropped.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { chanceOf, type Chance } from './chance.ts';

/** At most this many alerts on a device. */
export const ALERTS_MOST = 20;
/** A move in points, as a person types it: 1 to 50. */
export const MOVE_MIN = 1;
export const MOVE_MAX = 50;
/** A level in percent: 1 to 99. */
export const LEVEL_MIN = 1;
export const LEVEL_MAX = 99;

export type AlertRule = Readonly<{ kind: 'move'; points: number; from: number }> | Readonly<{ kind: 'reach'; level: number; op: 'above' | 'below' }>;

export type EventAlert = Readonly<{
  id: string;
  /** The event as the tab names it (`o12`, `q3`, `agg:…`), its title, and the outcome's name in a question of several. */
  event: string;
  title: string;
  outcome: string | null;
  /** The outcome's two sides: its chance is read from their one book (`store.ts` `mergedTop`). */
  yes: string;
  no: string;
  rule: AlertRule;
  /** The chance when it was set: what a notification says it was. */
  start: number;
  /** When it was set, and when the event closes (ms; null — not said). */
  at: number;
  closesAt: number | null;
  /** How many times it has spoken: each saying its own notification. */
  said: number;
  /** When it last spoke (ms); null — not yet. A move keeps quiet for `ALERT_PAUSE_MS` after. */
  last: number | null;
}>;

type Top = Readonly<{ bid: number | null; ask: number | null }>;

const fraction = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0 && v < 1;

/** A move as typed («5», «2.5»): points as a fraction (0.05), or null outside 1–50 points. */
export function movePoints(typed: number): number | null {
  if (!Number.isFinite(typed)) return null;
  const points = Math.round(typed * 10) / 1000;
  return points >= MOVE_MIN / 100 - 1e-12 && points <= MOVE_MAX / 100 + 1e-12 ? points : null;
}

/** A level as typed («70», «12.5»): a fraction (0.7), or null outside 1–99 %. */
export function reachLevel(typed: number): number | null {
  if (!Number.isFinite(typed)) return null;
  const level = Math.round(typed * 10) / 1000;
  return level >= LEVEL_MIN / 100 - 1e-12 && level <= LEVEL_MAX / 100 + 1e-12 ? level : null;
}

/**
 * The chance an alert reads: the outcome's one book (Yes's own top, or one less No's — whichever is better, as the tab's
 * page reads it), its middle where the book is at most 10 points wide; null otherwise.
 */
export function alertChance(tops: Readonly<Record<string, Top | undefined>>, alert: Pick<EventAlert, 'yes' | 'no'>): number | null {
  const yes = tops[alert.yes];
  const no = tops[alert.no];
  const flip = (p: number | null | undefined) => (p != null ? Math.round((1 - p) * 100_000) / 100_000 : null);
  const best = (own: number | null | undefined, mirrored: number | null, pick: (a: number, b: number) => number) => (own != null && mirrored !== null ? pick(own, mirrored) : (own ?? mirrored));
  const chance: Chance = chanceOf({ bid: best(yes?.bid, flip(no?.ask), Math.max), ask: best(yes?.ask, flip(no?.bid), Math.min) });
  return chance.kind === 'mid' ? chance.p : null;
}

/**
 * A new alert against the chance now: a move counts from it; a level is above or below it — none at the chance itself,
 * and none without a chance to set it against.
 */
export function newAlert(input: Readonly<{
  id: string;
  event: string;
  title: string;
  outcome: string | null;
  yes: string;
  no: string;
  closesAt: number | null;
  chance: number | null;
  now: number;
  rule: Readonly<{ kind: 'move'; points: number }> | Readonly<{ kind: 'reach'; level: number }>;
}>): EventAlert | null {
  const { chance, rule } = input;
  if (!fraction(chance) || !input.event || !input.yes || !input.no) return null;
  let made: AlertRule;
  if (rule.kind === 'move') {
    if (movePoints(rule.points * 100) === null) return null;
    made = { kind: 'move', points: rule.points, from: chance };
  } else {
    if (reachLevel(rule.level * 100) === null || Math.abs(rule.level - chance) < 1e-9) return null;
    made = { kind: 'reach', level: rule.level, op: rule.level > chance ? 'above' : 'below' };
  }
  return { id: input.id, event: input.event, title: input.title.slice(0, 200), outcome: input.outcome ? input.outcome.slice(0, 120) : null, yes: input.yes, no: input.no, rule: made, start: chance, at: input.now, closesAt: input.closesAt, said: 0, last: null };
}

/** After a move is said, the same alert keeps quiet this long. */
export const ALERT_PAUSE_MS = 5 * 60_000;

/** Whether an alert said lately is in its pause; a clock set back by less than the pause holds it there too. */
export function alertPaused(alert: Pick<EventAlert, 'last'>, now: number): boolean {
  return alert.last !== null && Math.abs(now - alert.last) < ALERT_PAUSE_MS;
}

/** What one look at an alert decides: whether to say it (and the chance it says), and the alert after — null, it is done. */
export type AlertStep = Readonly<{ tell: number | null; next: EventAlert | null }>;

/**
 * One look at an alert with the chance now: a move of its N points from where it counts — said, and counted from here,
 * unless it spoke within its pause (`alertPaused`: then it waits, and speaks of the move once the pause is over if it still
 * stands); a level crossed — said, and gone; an event closed — gone; no chance (a thin book, not read) — nothing changes.
 */
export function alertStep(alert: EventAlert, chance: number | null, now: number): AlertStep {
  if (alert.closesAt !== null && now >= alert.closesAt) return { tell: null, next: null };
  if (chance === null || !Number.isFinite(chance) || chance < 0 || chance > 1) return { tell: null, next: alert };
  const p = chance;
  const rule = alert.rule;
  if (rule.kind === 'move') {
    if (alertPaused(alert, now)) return { tell: null, next: alert };
    /* A hair of floating point is not a shorter move: 0.55 − 0.50 is the five points, not under them. */
    if (Math.abs(p - rule.from) + 1e-9 < rule.points) return { tell: null, next: alert };
    return { tell: p, next: { ...alert, rule: { ...rule, from: p }, said: alert.said + 1, last: now } };
  }
  const reached = rule.op === 'above' ? p >= rule.level - 1e-9 : p <= rule.level + 1e-9;
  return reached ? { tell: p, next: null } : { tell: null, next: alert };
}

const ID = /^[a-z0-9]{4,24}$/;
const COIN = /^(?:agg:[A-Za-z0-9_.:-]{1,120}|[#+]\d{1,15})$/;
const EVENT = /^[A-Za-z0-9_.:#@-]{1,160}$/;

/** Alerts as data from anywhere — this browser's storage, another tab — checked; anything else is dropped. */
export function sanitizeAlerts(raw: unknown): readonly EventAlert[] {
  if (!Array.isArray(raw)) return [];
  const out: EventAlert[] = [];
  const ids = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const a = item as Record<string, unknown>;
    const r = a.rule && typeof a.rule === 'object' ? (a.rule as Record<string, unknown>) : null;
    if (typeof a.id !== 'string' || !ID.test(a.id) || ids.has(a.id)) continue;
    if (typeof a.event !== 'string' || !EVENT.test(a.event) || typeof a.title !== 'string' || !a.title) continue;
    if (typeof a.yes !== 'string' || !COIN.test(a.yes) || typeof a.no !== 'string' || !COIN.test(a.no)) continue;
    if (a.outcome !== null && typeof a.outcome !== 'string') continue;
    if (typeof a.at !== 'number' || !Number.isFinite(a.at)) continue;
    if (typeof a.start !== 'number' || !(a.start >= 0 && a.start <= 1)) continue;
    if (a.closesAt !== null && (typeof a.closesAt !== 'number' || !Number.isFinite(a.closesAt))) continue;
    let rule: AlertRule | null = null;
    if (r?.kind === 'move' && typeof r.points === 'number' && movePoints(r.points * 100) !== null && typeof r.from === 'number' && r.from >= 0 && r.from <= 1) rule = { kind: 'move', points: r.points, from: r.from };
    if (r?.kind === 'reach' && typeof r.level === 'number' && reachLevel(r.level * 100) !== null && (r.op === 'above' || r.op === 'below')) rule = { kind: 'reach', level: r.level, op: r.op };
    if (!rule) continue;
    const said = typeof a.said === 'number' && Number.isInteger(a.said) && a.said >= 0 ? a.said : 0;
    /* Kept before the pause existed, or not a time: not said lately. */
    const last = typeof a.last === 'number' && Number.isFinite(a.last) ? a.last : null;
    ids.add(a.id);
    out.push({ id: a.id, event: a.event, title: a.title.slice(0, 200), outcome: typeof a.outcome === 'string' ? a.outcome.slice(0, 120) : null, yes: a.yes, no: a.no, rule, start: a.start, at: a.at, closesAt: a.closesAt as number | null, said, last });
    if (out.length === ALERTS_MOST) break;
  }
  return out;
}

/** The tag of one saying of an alert: a move said twice is two notifications, never one swapped in silently. */
export const alertTag = (alert: Pick<EventAlert, 'id' | 'said'>): string => `predict:${alert.id}:${alert.said}`;

/** The alert one more of `kind` on the outcome whose Yes is `yes` would push out past `ALERTS_MOST` — the oldest; null for none. */
export function alertDropped(alerts: readonly EventAlert[], next: Readonly<{ yes: string; kind: AlertRule['kind'] }>): EventAlert | null {
  const kept = alerts.filter((a) => !(a.yes === next.yes && a.rule.kind === next.kind));
  return kept.length + 1 > ALERTS_MOST ? kept[0]! : null;
}

/**
 * The alerts after one more is set: one of the same kind on the same outcome is replaced; past `ALERTS_MOST` the oldest
 * goes — the one `alertDropped` names, which the form says before it is set, never in silence.
 */
export function alertsWith(alerts: readonly EventAlert[], alert: EventAlert): readonly EventAlert[] {
  const kept = alerts.filter((a) => !(a.yes === alert.yes && a.rule.kind === alert.rule.kind));
  return [...kept, alert].slice(-ALERTS_MOST);
}

/** An AGG event behind an alert is read whole this often while its reads answer. */
export const AGG_READ_EVERY_MS = 60_000;
/** After a failed read: 10 s, then twice as long each time, at most 10 minutes — never a read every few seconds. */
export const AGG_RETRY_FIRST_MS = 10_000;
export const AGG_RETRY_MOST_MS = 10 * 60_000;

/** How long to wait before reading an AGG event again, after `failures` reads in a row failed (0 — the last one answered). */
export function aggReadWait(failures: number): number {
  if (!(failures > 0)) return AGG_READ_EVERY_MS;
  return Math.min(AGG_RETRY_MOST_MS, AGG_RETRY_FIRST_MS * 2 ** Math.min(16, Math.floor(failures) - 1));
}

/**
 * Whether an AGG event behind an alert is due a read: never read, its wait over (`aggReadWait`), or the clock set back.
 * In sight or not: an alert is said while RXN is open, and a tab out of sight is still open (its browser slows its timers
 * to about a minute, the pace of these reads anyway).
 */
export function aggReadDue(last: Readonly<{ at: number; failures: number }> | undefined, now: number): boolean {
  return !last || now < last.at || now - last.at >= aggReadWait(last.failures);
}
