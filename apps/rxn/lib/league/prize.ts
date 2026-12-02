/**
 * A league's prize of the day: a line set by hand for a UTC day — `RXN_LEAGUE_PRIZE`, read by the server on
 * every request. No setting, or none for today: the page names no prize and says nothing about money. The line is shown
 * as written; nothing here decides, counts or pays a prize.
 *
 * The setting is JSON, one day or a list of them, so days can be set ahead:
 *
 *   {"day":"2026-11-23","league":"practice","note":{"en":"…","uk":"…"}}
 *
 * — the UTC day, the league it is for (`practice`, `live` or `both`), and the line: one text, or one per language with
 * English among them, English standing in for a language it lacks. A setting with anything wrong in it is refused whole,
 * so a half-read prize is never shown.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

type Env = Readonly<Record<string, string | undefined>>;

/** The longest line a prize may carry. */
export const PRIZE_NOTE_MAX = 240;
export const PRIZE_DAYS_MAX = 62;

export type PrizeLeague = 'practice' | 'live' | 'both';

export type LeaguePrize = Readonly<{ day: string; league: PrizeLeague; note: Readonly<Record<string, string>> }>;

export type LeaguePrizes = Readonly<{ days: readonly LeaguePrize[]; problem: string | null }>;

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const plain = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= PRIZE_NOTE_MAX && !/[\u0000-\u001f\u007f<>]/.test(v);
const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && new Date(`${v}T00:00:00.000Z`).toISOString().slice(0, 10) === v;

function dayOfSetting(raw: unknown): LeaguePrize | string {
  if (!isObject(raw)) return 'each day is an object';
  const unknown = Object.keys(raw).filter((k) => !['day', 'league', 'note'].includes(k));
  if (unknown.length) return `unknown field «${unknown[0]}»`;
  if (!isDay(raw.day)) return '«day» is a UTC day: «2026-11-23»';
  const league = raw.league ?? 'both';
  if (league !== 'practice' && league !== 'live' && league !== 'both') return '«league» is «practice», «live» or «both»';
  let note: Record<string, string>;
  if (plain(raw.note)) note = { en: raw.note.trim() };
  else if (isObject(raw.note) && Object.entries(raw.note).every(([k, v]) => /^[a-z]{2}$/.test(k) && plain(v)) && plain(raw.note.en)) note = Object.fromEntries(Object.entries(raw.note).map(([k, v]) => [k, (v as string).trim()]));
  else return `«note» is one line of text, or one per language with «en» among them, at most ${PRIZE_NOTE_MAX} characters, no markup`;
  return { day: raw.day, league, note };
}

/** `RXN_LEAGUE_PRIZE` read: every day it sets, or nothing at all and why. */
export function parseLeaguePrizes(raw: string | undefined): LeaguePrizes {
  const text = raw?.trim() ?? '';
  if (!text) return { days: [], problem: null };
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch {
    return { days: [], problem: 'not JSON' };
  }
  const list = Array.isArray(v) ? v : [v];
  if (!list.length || list.length > PRIZE_DAYS_MAX) return { days: [], problem: `1–${PRIZE_DAYS_MAX} days` };
  const days: LeaguePrize[] = [];
  for (const item of list) {
    const d = dayOfSetting(item);
    if (typeof d === 'string') return { days: [], problem: d };
    if (days.some((x) => x.day === d.day && (x.league === d.league || x.league === 'both' || d.league === 'both'))) return { days: [], problem: `«${d.day}» is set twice` };
    days.push(d);
  }
  return { days, problem: null };
}

/** Today's prize line in a language — English standing in — with the league it is for; null — none today. */
export function prizeToday(env: Env, now: number, locale: string): Readonly<{ day: string; league: PrizeLeague; text: string }> | null {
  const today = new Date(now).toISOString().slice(0, 10);
  const p = parseLeaguePrizes(env.RXN_LEAGUE_PRIZE).days.find((d) => d.day === today);
  return p ? { day: p.day, league: p.league, text: p.note[locale] ?? p.note.en! } : null;
}
