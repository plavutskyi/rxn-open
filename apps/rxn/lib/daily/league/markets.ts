/**
 * The markets the free league asks a chance of: Hyperliquid's live HIP-4 outcomes read as the Predictions tab
 * reads them (`lib/predictions/hip4.ts`), only those that still ask something — one outcome of two sides, a time it is
 * due, and a chance between `OUTCOME_OPEN` and one less it (a market all but decided asks nothing) — the soonest due
 * first. A market's chance is its first side's mid (`allMids`, by `#` coin; the contexts' when a side has none there).
 * What every instance shares of them, and the fresh chance a forecast is stamped with, is `shared.ts`'s.
 *
 * Pure but for `read`. Relative imports only: `node --test` imports this module directly.
 */

import { OUTCOME_OPEN } from '../../../engine/daily-call.ts';
import { eventsOf, parseOutcomeCtxs, parseOutcomeMeta, templatesOf } from '../../predictions/hip4.ts';
import type { Read } from '../source.ts';

export type LiveMarket = Readonly<{
  market: number;
  title: string;
  sides: readonly [string, string];
  /** When the venue says the result is due. */
  due: number;
  /** The first side's chance now, 0–1. */
  chance: number;
}>;

/** Forecasts close this long before a market is due. */
export const CLOSE_BEFORE_MS = 60 * 60_000;
/** The page offers this many. */
export const OFFERED = 6;

/** A side's coin, `#` and `10 · market + side` — what its mid and its book are asked by. */
export const sideCoinOf = (market: number, side: 0 | 1): string => `#${market * 10 + side}`;

const chanceNum = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : Number.NaN;
  return Number.isFinite(n) && n >= 0 && n <= 1 ? n : null;
};

/** `allMids` as the venue answers it — a price a coin, as text — the HIP-4 sides' only (`#` coins), as numbers 0–1. */
export function outcomeMidsOf(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [coin, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^#\d+$/.test(coin)) continue;
    const n = chanceNum(v);
    if (n !== null) out[coin] = n;
  }
  return out;
}

/** A side's mid from its book (`l2Book`): halfway between the best bid and the best ask; null without both. */
export function bookMidOf(raw: unknown): number | null {
  const levels = (raw as { levels?: unknown } | null)?.levels;
  if (!Array.isArray(levels) || levels.length < 2) return null;
  const best = (side: unknown) => (Array.isArray(side) && side.length ? chanceNum((side[0] as { px?: unknown } | null)?.px) : null);
  const bid = best(levels[0]);
  const ask = best(levels[1]);
  return bid === null || ask === null || bid > ask ? null : (bid + ask) / 2;
}

/** A list of live markets as it was kept for every instance, checked whole; null when any of it is not one (another shape: read again). */
export function parseLiveList(raw: unknown): readonly LiveMarket[] | null {
  if (!Array.isArray(raw)) return null;
  const out: LiveMarket[] = [];
  for (const e of raw) {
    const r = e as Record<string, unknown> | null;
    if (!r || typeof r !== 'object' || !Number.isSafeInteger(r.market) || (r.market as number) < 0 || typeof r.title !== 'string' || !Number.isFinite(r.due)) return null;
    const sides = Array.isArray(r.sides) && r.sides.length === 2 && r.sides.every((s) => typeof s === 'string') ? ([r.sides[0], r.sides[1]] as const) : null;
    if (!sides) return null;
    out.push({ market: r.market as number, title: r.title, sides, due: r.due as number, chance: chanceNum(r.chance) ?? Number.NaN });
  }
  return out;
}

/** Whether a market still takes forecasts at `now`. */
export const takes = (m: Pick<LiveMarket, 'due' | 'chance'>, now: number): boolean => m.due - CLOSE_BEFORE_MS > now && m.chance >= OUTCOME_OPEN && m.chance <= 1 - OUTCOME_OPEN;

/**
 * Every live market of one outcome of two sides with a time it is due, whatever its chance — the soonest due first. The
 * league keeps each one's due time (`store.ts` `keepMarkets`), so a wallet's buys on a market nobody forecast are still
 * held to an hour before it was due, not to its settle.
 */
export async function seenMarkets(read: Read): Promise<readonly LiveMarket[]> {
  const [list, ctxs, templates, mids] = await Promise.all([read({ type: 'outcomeMeta' }), read({ type: 'spotMetaAndAssetCtxs' }).catch(() => null), read({ type: 'outcomeTemplates' }).catch(() => null), read({ type: 'allMids' }).catch(() => ({}))]);
  const meta = parseOutcomeMeta(list);
  if (!meta) throw new Error('no outcome list');
  const out: (LiveMarket & { volume: number })[] = [];
  for (const e of eventsOf(meta, parseOutcomeCtxs(ctxs), outcomeMidsOf(mids), templatesOf(templates))) {
    if (e.kind !== 'binary' || e.markets.length !== 1 || e.closesAt === null) continue;
    const m = e.markets[0];
    out.push({ market: m.outcome, title: e.title, sides: [m.yes.label, m.no.label] as const, due: e.closesAt, chance: m.mid ?? Number.NaN, volume: e.volume ?? 0 });
  }
  return out.sort((a, b) => a.due - b.due || b.volume - a.volume).map(({ volume: _v, ...m }) => m);
}

/** The live markets that take forecasts at `now`, of those seen. */
export const takingOf = (seen: readonly LiveMarket[], now: number): readonly LiveMarket[] => seen.filter((m) => Number.isFinite(m.chance) && takes(m, now));

/** Every live market that takes forecasts now, the soonest due first — read of the venue directly, not shared. */
export async function liveMarkets(read: Read, now: number): Promise<readonly LiveMarket[]> {
  return takingOf(await seenMarkets(read), now);
}
