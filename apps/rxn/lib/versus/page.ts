/**
 * What rxn.gg/agents/arena/versus says, decided apart from how it is drawn (`components/agents/Versus.tsx`
 * draws exactly this, so a test of it is a test of the page): the week asked for — this one, or one of the last eight —
 * its facts and mandate, the table or why there is none, the week's best and worst trade, and the card's words; and the
 * week's prize when the operator set one: its amounts, its close, and who stands to take it. Pure; relative
 * imports only.
 */

import { weekAt, weekBefore, weekDay, weekHour, weekOf, VERSUS, VERSUS_CEILING_USD, VERSUS_LOSS_USD, VERSUS_MARKETS, type VersusWeek } from '../../engine/versus.ts';
import { ARENA_PATH } from '../agents/arena-path.ts';
import type { VersusBoard, VersusHold, VersusRow, VersusShown } from './board.ts';
import { TOP_ROWS } from './limits.ts';
import type { PrizeRow, PrizeView } from './prize.ts';

/** rxn.gg/agents/arena/versus. */
export const VERSUS_PATH = `${ARENA_PATH}/versus`;
/** The week's card for X and Telegram. */
export const VERSUS_CARD_PATH = `${VERSUS_PATH}/card.png`;
/** How many weeks back a page may be asked for: as long as the store keeps a week, and no longer. */
export const WEEKS_BACK = 8;

/** The week its key names when a page may show it — this one or one of the last `WEEKS_BACK`; null otherwise. */
export function weekKept(key: string, now: number): VersusWeek | null {
  const current = weekOf(now);
  const asked = weekAt(key);
  if (!asked || asked.from > current.from || asked.from < current.from - WEEKS_BACK * 7 * 86_400_000) return null;
  return asked;
}

/** The week a page asks for (`?week=`): one of the last `WEEKS_BACK` or this one; anything else — this week. */
export function weekAsked(key: string | null | undefined, now: number): VersusWeek {
  return (key ? weekKept(key, now) : null) ?? weekOf(now);
}

/**
 * The week a card's address names: this week with no query at all, or `?week=` of a week a page may show and nothing
 * else — null for anything more, so a week's card has one address the CDN keeps, and no made-up query draws it again.
 */
export function cardWeekOf(search: URLSearchParams, now: number): VersusWeek | null {
  const keys = [...search.keys()];
  if (!keys.length) return weekOf(now);
  if (keys.length !== 1 || keys[0] !== 'week') return null;
  return weekKept(search.get('week') ?? '', now);
}

/** A week's page and card: this week's at the bare address, an earlier one with its `?week=`. */
export const weekPathOf = (week: VersusWeek, now: number): string => (week.key === weekOf(now).key ? VERSUS_PATH : `${VERSUS_PATH}?week=${week.key}`);
export const cardPathOf = (week: VersusWeek): string => `${VERSUS_CARD_PATH}?week=${week.key}`;

export type VersusPage = Readonly<{
  week: VersusWeek;
  /** Monday 1 … Sunday 7. */
  day: number;
  over: boolean;
  /** This week — the one a person can join. */
  current: boolean;
  /** The week before, when it is still kept: the page links to it. */
  before: VersusWeek | null;
  mandate: Readonly<{ budgetUsd: number; markets: readonly string[]; maxLeverage: number; lossUsd: number; ceilingUsd: number }>;
  /** The table, its one-line reason when there is none — not read just now, or before the week's first close. */
  table: 'table' | 'unread' | 'starts';
  /** The rows listed, by place: the top `top`, and RXN's agents below them. */
  rows: readonly VersusRow[];
  /** Everyone on the table, and how many of the top are listed. */
  ranked: number;
  top: number;
  hold: VersusHold | null;
  waiting: number;
  entrants: number;
  /** The hour the table goes to; `stale` — an older board stands in for this hour's. */
  at: number | null;
  stale: boolean;
  best: VersusShown | null;
  worst: VersusShown | null;
  /** The trades' block: two of them, one only, or none closed yet. */
  trades: 'both' | 'one' | 'none';
  /** The post's words for X and Telegram: the leader and the result, or the week with no trade yet. */
  post: Readonly<{ leader: string; returnBps: number; holdBps: number | null }> | null;
  /** The week's prize: null — none set, and the page says nothing of one. */
  prize: VersusPrize | null;
}>;

/**
 * A week's prize as the page says it: the setting and its dates, its phase, and the people who hold its places — before
 * its close on the table of the hour (`inLine` also marks their rows), after it on the table it was decided at.
 */
export type VersusPrize = PrizeView & Readonly<{
  /** The rows holding a place of the prize, by place. */
  places: readonly PrizeRow[];
  /** Of each id holding a place before the close: its place among the prizes. */
  inLine: ReadonlyMap<string, number>;
}>;

export function prizePageOf(view: PrizeView): VersusPrize {
  const places = view.rows.filter((r) => r.line.prize !== null).sort((a, b) => a.line.prize! - b.line.prize!);
  return { ...view, places, inLine: new Map(view.phase === 'before' ? places.map((r) => [r.person.id, r.line.prize!]) : []) };
}

export function versusPageOf(week: VersusWeek, board: VersusBoard | null, now: number, prize: PrizeView | null = null): VersusPage {
  const current = week.key === weekOf(now).key;
  const before = weekBefore(week);
  const keptBefore = before.from >= weekOf(now).from - WEEKS_BACK * 7 * 86_400_000;
  const hour = weekHour(week, now);
  const table: VersusPage['table'] = !board ? (hour <= week.from ? 'starts' : 'unread') : board.at <= week.from ? 'starts' : 'table';
  const rows = table === 'table' ? board!.rows : [];
  const leader = rows.find((r) => r.run.ended === null) ?? rows[0] ?? null;
  const traded = rows.some((r) => r.run.orders > 0);
  return {
    week,
    day: weekDay(week, Math.min(now, week.to - 1)),
    over: now >= week.to,
    current,
    before: keptBefore ? before : null,
    mandate: { budgetUsd: VERSUS.budgetUsd, markets: VERSUS_MARKETS.map((m) => m.coin), maxLeverage: VERSUS.maxLeverage, lossUsd: VERSUS_LOSS_USD, ceilingUsd: VERSUS_CEILING_USD },
    table,
    rows,
    ranked: table === 'table' ? board!.ranked : 0,
    top: TOP_ROWS,
    hold: table === 'table' ? board!.hold : null,
    waiting: board?.waiting ?? 0,
    entrants: board?.entrants ?? 0,
    at: board?.at ?? null,
    stale: Boolean(board && board.at < hour),
    best: board?.best ?? null,
    worst: board?.worst ?? null,
    trades: board?.best && board.worst ? 'both' : board?.best ? 'one' : 'none',
    post: leader && traded ? { leader: leader.name, returnBps: leader.run.returnBps, holdBps: board?.hold?.returnBps ?? null } : null,
    prize: prize ? prizePageOf(prize) : null,
  };
}

/** X's and Telegram's share links for a page and its words. */
export const xLinkOf = (url: string, text: string): string => `https://x.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`;
export const telegramLinkOf = (url: string, text: string): string => `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
