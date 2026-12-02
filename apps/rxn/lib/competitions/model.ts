/**
 * A community's competition: `rxn.gg/c/<code>` — a name, the dates it runs, its rules (`engine/competition.ts`)
 * and, when it has one, the partner's code its «Join» carries (`rxn.gg/r/<code>`, `lib/partners/code.ts`). Only the operator
 * makes one, on rxn.gg/admin (not self-serve yet). No prize, no money: a table of what the people who joined did.
 *
 * - **A code** has the shape of a partner's (3 to 20 of `a–z`, `0–9`, single hyphens inside, never RXN's own words): one
 *   word, one competition. A community's next competition takes a new word (`tg-week-2`), so a finished table stays put.
 * - **The period** is whole UTC days, `from` to `to` both in: it starts at `from` 00:00 UTC and ends after `to`. At most
 *   `COMPETITION_LIMITS.maxDays` (28: `portfolio`'s month — 30 days, daily — still holds the first day an hour after the last).
 * - **The name** is the community's own words, shown as written: plain text, one line, at most 60 characters.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { parseCompetitionRules, type CompetitionRules } from '../../engine/competition.ts';
import { isCode } from '../partners/code.ts';

export const COMPETITION_PATH = '/c';

export type Competition = Readonly<{
  code: string;
  name: string;
  /** The partner's code «Join» carries, or null. */
  partner: string | null;
  /** First and last UTC day, `YYYY-MM-DD`, both in. */
  from: string;
  to: string;
  rules: CompetitionRules;
  /** When the operator made it. */
  at: number;
  /** When the operator closed it to new people (the table stays), or null. */
  closedAt: number | null;
}>;

export const DAY_MS = 86_400_000;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** RXN's first day on mainnet: no builder file, no volume on RXN, before it. */
export const FIRST_DAY = '2026-11-01';
export const NAME_MAX = 60;

export const dayMs = (day: string): number => Date.parse(`${day}T00:00:00Z`);
export const isDay = (v: unknown): v is string => typeof v === 'string' && DAY.test(v) && new Date(dayMs(v)).toISOString().slice(0, 10) === v;

/** The period in milliseconds: its first, and the first after it. */
export const periodOf = (c: Pick<Competition, 'from' | 'to'>): Readonly<{ start: number; end: number }> => ({ start: dayMs(c.from), end: dayMs(c.to) + DAY_MS });

export type Phase = 'soon' | 'live' | 'ended';

/** Before its first day, during it, after its last. */
export function phaseOf(c: Pick<Competition, 'from' | 'to'>, now: number): Phase {
  const { start, end } = periodOf(c);
  return now < start ? 'soon' : now < end ? 'live' : 'ended';
}

/**
 * Why a wallet may not join now, or null: `ended` — the last day is over; `closed` — the operator closed it; `lastDay` — no
 * whole UTC day is left after today, and a late joiner's volume counts from its first whole day (`engine/competition.ts`
 * `volumeFromDay`), so it would stand «counting» to the end.
 */
export function joinBlock(c: Competition, now: number): 'ended' | 'closed' | 'lastDay' | null {
  if (phaseOf(c, now) === 'ended') return 'ended';
  if (c.closedAt !== null) return 'closed';
  return now >= periodOf(c).start && new Date(now).toISOString().slice(0, 10) >= c.to ? 'lastDay' : null;
}

/** Whether a wallet may still join. */
export const joinable = (c: Competition, now: number): boolean => joinBlock(c, now) === null;

/** The days of the period, both edges in. */
export function daysOf(c: Pick<Competition, 'from' | 'to'>): string[] {
  const out: string[] = [];
  for (let t = dayMs(c.from); t <= dayMs(c.to); t += DAY_MS) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
}

/** A name as the operator typed it: one line, no markup's angle brackets or control characters, the spaces tidied; null — none left or too long. */
export function nameOf(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const name = raw.replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim();
  return name.length >= 2 && [...name].length <= NAME_MAX ? name : null;
}

/** A competition kept in the store, checked whole; null — not one. */
export function parseCompetition(raw: unknown): Competition | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const c = raw as Record<string, unknown>;
  const rules = parseCompetitionRules(c.rules);
  const name = nameOf(c.name);
  if (!isCode(c.code) || !name || name !== c.name || !rules || !isDay(c.from) || !isDay(c.to) || c.to < c.from) return null;
  if (c.partner !== null && !isCode(c.partner)) return null;
  if (typeof c.at !== 'number' || !Number.isFinite(c.at) || (c.closedAt !== null && (typeof c.closedAt !== 'number' || !Number.isFinite(c.closedAt)))) return null;
  return { code: c.code, name, partner: c.partner, from: c.from, to: c.to, rules, at: c.at, closedAt: c.closedAt };
}

export const competitionLink = (site: string, code: string): string => `${site.replace(/\/+$/, '')}${COMPETITION_PATH}/${code}`;
