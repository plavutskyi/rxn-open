/**
 * rxn.gg/points: the season's weekly snapshot as the page reads it, and the words it says. The snapshot is made by
 * `apps/rxn-points` from public data only and published by its daily run as a file (`latest.json`, the page's view of the
 * newest week; `publish.ts`); until the season's first week is scored there is no file and the page says so plainly.
 * Before the season opens (`SEASON_OPEN`) the page reads no snapshot at all and says «soon».
 *
 * Public words follow the points wording rule: points, a season, a rank — never a token, a drop or money; «Points have no cash value.
 * Rules may change.» wherever points show. The words are the dictionary's (`i18n/messages/en/points.ts`); here the
 * data and the functions that put the language's words together. Pure; tested by `points.test.mjs`. Relative imports only.
 */

import type { Format } from '../../i18n/format.ts';
import type { T } from '../../i18n/t.ts';
import { SEASON_START } from '../network.ts';
import { BANNED } from '../share/card.ts';

/** Where the page reads the snapshot: beside the page, served from the project's store (`app/points/latest.json`, `blob.ts`). */
export const POINTS_URL = '/points/latest.json';

/**
 * Season 1's number and length, as `apps/rxn-points/src/rules.ts` has them. Its first day is no rule of the code: the
 * owner names it, and the deployment says it (`lib/network.ts` `RXN_SEASON_START`).
 */
export const SEASON = { n: 1, weeks: 12 } as const;

/** A season that is open: its number, its length and its first day (UTC). */
export type OpenSeason = Readonly<{ n: number; weeks: number; start: string }>;

/** The season from the day the deployment names; null while it names none — the season is «soon». */
export const seasonFrom = (start: string | null): OpenSeason | null => (start === null ? null : { ...SEASON, start });

/**
 * This build's season: open from its first day, or null — «soon». While it is null no page says a date,
 * a week's number, a standing or a table: rxn.gg/points and rxn.gg/leaderboard are one short card each
 * (`components/points/Season.tsx` `SeasonSoon`), the landing's block and the bar say «Season 1 — soon», and the
 * snapshots' addresses answer as with nothing published (`app/(site)/points/latest.json/route.ts`).
 */
export const SEASON_OPEN: OpenSeason | null = seasonFrom(SEASON_START);

/** `[address, points, rank, points this week]`. */
export type Row = readonly [address: string, points: number, rank: number, week: number];

export type View = Readonly<{ season: number; week: number; weeks: number; label: string; from: string; to: string; root: string | null; rows: readonly Row[] }>;

const ADDRESS = /^0x[0-9a-f]{40}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const whole = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n);

/** The snapshot file, checked: anything not whole and well-formed is no snapshot (the page then says it has none). */
export function parseView(raw: unknown): View | null {
  if (!raw || typeof raw !== 'object') return null;
  const v = raw as Record<string, unknown>;
  if (v.v !== 1 || !whole(v.season) || !whole(v.week) || !whole(v.weeks) || typeof v.label !== 'string' || !Array.isArray(v.rows)) return null;
  if (typeof v.from !== 'string' || !DAY.test(v.from) || typeof v.to !== 'string' || !DAY.test(v.to)) return null;
  const rows: Row[] = [];
  for (const r of v.rows as unknown[]) {
    if (!Array.isArray(r) || r.length !== 4 || typeof r[0] !== 'string' || !ADDRESS.test(r[0]) || !whole(r[1]) || !whole(r[2]) || !whole(r[3]) || r[1] <= 0 || r[2] < 1) return null;
    rows.push([r[0], r[1], r[2], r[3]]);
  }
  return { season: v.season, week: v.week, weeks: v.weeks, label: v.label, from: v.from, to: v.to, root: typeof v.root === 'string' ? v.root : null, rows };
}

/** An address as a person types or pastes it: trimmed, lower case; null when it is not one. */
export function addressOf(input: string): string | null {
  const a = input.trim().toLowerCase();
  return ADDRESS.test(a) ? a : null;
}

export type Standing = Readonly<{ points: number; rank: number; of: number; week: number }>;

/** A wallet's place in the snapshot; null when it holds no points there. */
export function standingOf(view: View, address: string): Standing | null {
  const row = view.rows.find((r) => r[0] === address);
  return row ? { points: row[1], rank: row[2], of: view.rows.length, week: row[3] } : null;
}

export const shortAddress = (a: string): string => `${a.slice(0, 6)}…${a.slice(-4)}`;

/** «12,345» — points are whole (the site's chrome; a page says its figures through its language's `Format`). */
export const pointsWord = (n: number): string => Math.round(n).toLocaleString('en-US');

/**
 * The words of a language for points: its `t` of `points` (`i18n/messages/en/points.ts`) and its figures. A page has them
 * from `useT('points')` and `useFormat()` (or `getT` and `getFormat` on the server); a test from the English dictionary.
 */
export type Say = Readonly<{ t: T<'points'>; f: Format }>;

/** Points in the language's figures: whole. */
export const pointsIn = (say: Say, n: number): string => say.f.number(Math.round(n));

/** «Dec 7» of «2026-12-07», in the language. */
export const dayWord = (say: Say, day: string): string => say.f.date(`${day}T00:00:00Z`, { month: 'short', day: 'numeric' });

/** «Week 3 of 12 · Nov 16 – Nov 22». */
export const weekWord = (view: Pick<View, 'week' | 'weeks' | 'from' | 'to'>, say: Say): string =>
  say.t('week', { week: view.week, weeks: view.weeks, from: dayWord(say, view.from), to: dayWord(say, view.to) });

const DAY_MS = 86_400_000;

/**
 * Where the season stands before its first snapshot: the week it is in, and the day its first week is scored — «Week 1
 * of 12 · first standings Mon, Nov 9». From that day on, while no snapshot came yet, the day is no longer promised: «soon».
 */
export function seasonWord(now: number, say: Say, season: Pick<OpenSeason, 'start' | 'weeks'>): string {
  const start = Date.parse(`${season.start}T00:00:00Z`);
  const week = Math.min(season.weeks, Math.max(1, Math.floor((now - start) / (7 * DAY_MS)) + 1));
  const first = new Date(start + 7 * DAY_MS);
  if (now >= first.getTime()) return say.t('firstSoon', { week, weeks: season.weeks });
  return say.t('firstOn', { week, weeks: season.weeks, day: say.f.date(first, { weekday: 'short', month: 'short', day: 'numeric' }) });
}

/** How points are earned, in three figures — the keys of `earn` in the dictionary and the values they take. */
export const EARN = [
  ['fee', { n: 1 }],
  ['bonus', {}],
  ['season', { n: SEASON.weeks, season: SEASON.n }],
] as const;

/** The rules in a few lines, for the «i» — the keys of `rules` in the dictionary, in order. */
export const RULES = ['fee', 'guard', 'postOnly', 'washed', 'source', 'referrals'] as const;

/** The post that goes with a card: what the snapshot says, and the note. No promise. */
export function postText(view: Pick<View, 'season' | 'week' | 'weeks'>, me: Standing, say: Say): string {
  return `${say.t('post', { season: view.season, points: Math.round(me.points), rank: me.rank, of: me.of, week: view.week, weeks: view.weeks })}\n\n${say.t('disclaimer')}`;
}

/** rxn.gg/points with the card's tag: which card, never whose. */
export const SHARE_LINK = 'https://rxn.gg/points?ref=points';

/**
 * Words points never say: the card's own list without its ban on «points», and more — no token, no drop, no
 * claim, no allocation, no reward in money, no ticker of RXN's own.
 */
export const POINTS_BANNED: readonly RegExp[] = [...BANNED.filter((re) => !re.source.includes('points')), /\btoken/i, /\bdrop\b/i, /\bTGE\b/, /\bclaim/i, /\ballocation/i, /\bconvert/i, /\bredeem/i, /\$\s?\d/, /\$RXN\b/i];

export const pointsBannedIn = (text: string): RegExp | null => POINTS_BANNED.find((re) => re.test(text)) ?? null;
