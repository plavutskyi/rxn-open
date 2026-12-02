/**
 * The chance RXN shows for an outcome — a model of the market's own price, never RXN's forecast and never
 * advice. One rule, the chart kit’s (`chart/river.ts` `readingOf`), so the list, the card, the chart's legend
 * and the «i» always say the same:
 *
 * - **Both sides of the book and a spread of at most 10 points** — the middle of bid and ask. A Yes share pays $1 if
 *   the outcome happens, so its price in dollars reads as a chance.
 * - **A spread wider than 10 points, or one side only** — «Thin market»: any single percent would be a guess. The last
 *   trade is kept beside it, said as a trade, not as a chance.
 * - **No book** — the last trade, said as one, with its time.
 * - **Not read yet** — the venue's own middle from the day's contexts, at most a minute old, said as that (`day`):
 *   the list never shows a dash where the venue has a price.
 * - **Nothing** — nothing: no 50 / 50 is ever made up.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { THIN_SPREAD } from './chart/river.ts';
import { ENGLISH, type Words } from './words.ts';

export type Chance =
  | Readonly<{ kind: 'mid'; p: number; bid: number; ask: number; spread: number }>
  | Readonly<{ kind: 'thin'; bid: number | null; ask: number | null; spread: number; last: number | null }>
  | Readonly<{ kind: 'last'; p: number; at: number | null }>
  | Readonly<{ kind: 'day'; p: number }>
  | Readonly<{ kind: 'none' }>;

export type ChanceInput = Readonly<{
  /** The best bid and ask of the outcome's book, 0–1 a share; null where that side is empty or not read. */
  bid: number | null;
  ask: number | null;
  /** The last trade, 0–1 a share, and when it was (ms); null before any. */
  last?: number | null;
  lastAt?: number | null;
}>;

const share = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1;

export function chanceOf(input: ChanceInput, threshold: number = THIN_SPREAD): Chance {
  const bid = share(input.bid) ? input.bid : null;
  const ask = share(input.ask) ? input.ask : null;
  const last = share(input.last) ? input.last : null;
  if (bid !== null && ask !== null && ask >= bid) {
    const spread = ask - bid;
    /* A hair of floating point is not a wider market: 0.55 − 0.45 is the threshold, not past it. */
    if (spread > threshold + 1e-9) return { kind: 'thin', bid, ask, spread, last };
    return { kind: 'mid', p: (bid + ask) / 2, bid, ask, spread };
  }
  if (bid !== null || ask !== null) return { kind: 'thin', bid, ask, spread: 1, last };
  if (last !== null) return { kind: 'last', p: last, at: typeof input.lastAt === 'number' && Number.isFinite(input.lastAt) ? input.lastAt : null };
  return { kind: 'none' };
}

/** The chance as one number to sort and draw by, or null where the rule gives none (thin, nothing). */
export function chanceValue(chance: Chance): number | null {
  return chance.kind === 'mid' || chance.kind === 'last' || chance.kind === 'day' ? chance.p : null;
}

/** Before a side's own book answers: the venue's middle from the day's contexts (`midPx`), said as that; else nothing. */
export function dayChance(mid: number | null): Chance {
  return share(mid) ? { kind: 'day', p: mid } : { kind: 'none' };
}

/**
 * Where a side stands among others, to rank them and nothing more: its chance, or for a thin market the middle of what is
 * quoted, or its one quoted side — so an outcome bid at 99.7¢ with no one selling never ranks under one at 1%, nor one bid
 * at 1¢ over one at 41%.
 */
export function chanceRank(chance: Chance): number | null {
  if (chance.kind !== 'thin') return chanceValue(chance);
  return chance.bid !== null && chance.ask !== null ? (chance.bid + chance.ask) / 2 : (chance.bid ?? chance.ask);
}

/**
 * A share's price in cents, one place after the point wherever the tab shows a price: «62.0¢», «0.4¢»,
 * «99.9¢» — never «100.0¢» for a share that can still lose, nor «0.0¢» for one that can still win.
 */
export function cents(price: number): string {
  if (!Number.isFinite(price)) return '—';
  let tenths = Math.round(price * 1000);
  if (price > 0 && tenths === 0) tenths = 1;
  if (price < 1 && tenths === 1000) tenths = 999;
  return `${(tenths / 10).toFixed(1)}¢`;
}

/** A tenth of a cent toward the person's worse side: a price to buy at rounds up, one to sell at down; within 0.1–99.9¢. */
function tenth(price: number, way: 'up' | 'down'): number {
  const t = way === 'up' ? Math.ceil(price * 1000 - 1e-6) : Math.floor(price * 1000 + 1e-6);
  return Math.min(999, Math.max(1, t)) / 1000;
}

/**
 * The price a share is bought at, as every button and the book's head say it: its tenth above — the same figure the book's
 * first ask row shows, never a hair better than the book.
 */
export function askCents(price: number): string {
  return Number.isFinite(price) ? cents(tenth(price, 'up')) : '—';
}

/**
 * What a share pays back for each dollar spent at a price, before the fee: the inverse of the price a button
 * buys at, its tenth above — «1.61x» under 2, «2.6x» under 10, «14x» from there. A dash where there is no price.
 */
export function payoutTimes(price: number | null): string {
  if (price === null || !Number.isFinite(price) || price <= 0) return '—';
  const x = 1 / tenth(price, 'up');
  return `${x < 2 ? x.toFixed(2) : x < 10 ? x.toFixed(1) : Math.round(x).toString()}x`;
}

/** A price to the venue's tick of 0.001¢, no trailing zeros: «81.313¢» — a limit and a resting order, as the wire names them. */
export function centsExact(price: number): string {
  if (!Number.isFinite(price)) return '—';
  return `${(Math.round(price * 100_000) / 1000).toFixed(3).replace(/\.?0+$/, '')}¢`;
}

export type Level = Readonly<{ price: number; size: number }>;

/**
 * One side of a book in tenths of a cent, as the card shows it: the venue's levels within one tenth are one row,
 * their shares summed — asks up to the tenth above, bids down to the tenth below, so a row never shows a better price
 * than the book holds; within 0.1–99.9¢. Levels come best first, and leave the same way.
 */
export function tenthsOf(levels: readonly Level[], side: 'ask' | 'bid'): readonly Level[] {
  const out: { price: number; size: number }[] = [];
  for (const level of levels) {
    if (!(level.size > 0) || !(level.price >= 0)) continue;
    const price = tenth(level.price, side === 'ask' ? 'up' : 'down');
    const last = out.at(-1);
    if (last && Math.abs(last.price - price) < 1e-9) last.size += level.size;
    else out.push({ price, size: level.size });
  }
  return out;
}

/**
 * The chance as a percent in the list and on the card: whole percent, never 0 % or 100 % while the outcome can still
 * win or lose (the kit's `percent`, without its padding).
 */
export function chancePercent(p: number): string {
  if (!Number.isFinite(p)) return '—';
  let n = Math.round(Math.min(1, Math.max(0, p)) * 100);
  if (p > 0 && n === 0) n = 1;
  if (p < 1 && n === 100) n = 99;
  return `${n}%`;
}

/** How long ago, in a few words: «just now», «5 min ago», «3 h ago», «2 d ago». */
export function ago(at: number, now: number, { t }: Words = ENGLISH): string {
  const s = Math.max(0, Math.round((now - at) / 1000));
  if (s < 60) return t('ago.now');
  if (s < 3600) return t('ago.minutes', { n: String(Math.floor(s / 60)) });
  if (s < 86_400) return t('ago.hours', { n: String(Math.floor(s / 3600)) });
  return t('ago.days', { n: String(Math.floor(s / 86_400)) });
}

/**
 * What the «i» beside a chance says — the rule as it applied, in plain words, and that it is a model of the market's
 * price, not a forecast or advice. Sentences, no numbers made up: every figure is one the rule read.
 */
export function chanceNote(chance: Chance, outcome: string, now: number, w: Words = ENGLISH): readonly string[] {
  const { t } = w;
  const pays = t('note.pays', { outcome });
  const model = t('note.model');
  switch (chance.kind) {
    case 'mid':
      return [t('note.mid', { chance: chancePercent(chance.p), outcome, bid: cents(chance.bid), ask: cents(chance.ask) }), pays, model];
    case 'thin': {
      const sides =
        chance.bid !== null && chance.ask !== null
          ? t('note.thinBoth', { bid: cents(chance.bid), ask: cents(chance.ask), points: String(Math.round(chance.spread * 100)) })
          : chance.bid !== null
            ? t('note.thinBuyers', { bid: cents(chance.bid) })
            : t('note.thinSellers', { ask: cents(chance.ask ?? 0) });
      return [sides, ...(chance.last !== null ? [t('note.lastTrade', { price: cents(chance.last) })] : []), model];
    }
    case 'last':
      return [chance.at !== null ? t('note.lastAgo', { outcome, price: cents(chance.p), ago: ago(chance.at, now, w) }) : t('note.last', { outcome, price: cents(chance.p) }), pays, model];
    case 'day':
      return [t('note.day', { chance: chancePercent(chance.p), outcome }), pays, model];
    case 'none':
      return [t('note.none'), model];
  }
}
