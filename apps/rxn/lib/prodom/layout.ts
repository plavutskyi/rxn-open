import type { Column } from '../../engine/prodom.ts';
import type { ColumnSet } from './settings.ts';

/**
 * Where a pro order book's columns stand across its width (Pro Desk v3):
 * - At generous widths every active column stands at full width and the tape absorbs extra room.
 * - On multi-DOM screens (4–8 DOMs side-by-side on 1440px), readouts drop first (`delta`, `volume`, `pullStack`),
 *   then `clusters` compresses smoothly down to a single crisp candle (`CLUSTER_COMPACT`) before dropping,
 *   then `tape` compresses smoothly down to `TAPE_COMPACT` before dropping — so 4 DOMs keep Clusters + Tape + Ladder
 *   and 6 DOMs keep Tape + Ladder!
 * - Even at ultra-narrow widths (80–160px), `[orders, book, price]` ALWAYS fit strictly inside `width` with zero
 *   overflow, zero negative widths, and zero clipped price digits!
 *
 * Pure: relative imports only.
 */

export type Placed = Readonly<{ key: Column; x: number; w: number }>;

/** The least a column shrinks to when the window is narrower than the columns, px. */
export const SHRINK_LEAST = 16;

/** What a narrow window lets go of first, in order; the size, the price and the orders' margin always stand. */
export const DROP_ORDER: readonly Column[] = ['delta', 'volume', 'pullStack', 'clusters', 'tape'];

/** Preferred minimum tape width when full columns fit, px. */
export const TAPE_LEAST = 120;
/** Compact tape width kept on 4–6 multi-DOM layouts before dropping tape altogether, px. */
export const TAPE_COMPACT = 56;
/** Compact 1-candle cluster width kept on 4-DOM layouts before dropping clusters altogether, px. */
export const CLUSTER_COMPACT = 46;

/** The column that takes the room the others leave: the tape; with none, the sizes; with none of those, the price. */
function flexAt(on: readonly Readonly<{ key: Column }>[]): number {
  for (const key of ['tape', 'book', 'price'] as const) {
    const at = on.findIndex((c) => c.key === key);
    if (at >= 0) return at;
  }
  return 0;
}

export function placeColumns(columns: readonly ColumnSet[], width: number): readonly Placed[] {
  let on = columns.filter((c) => c.on);
  const W = Math.floor(width);
  if (on.length === 0 || !(W > 0)) return [];

  /* Compact minimum width for each column: clusters & tape compress smoothly before being dropped. */
  const minWant = (c: ColumnSet) =>
    c.key === 'tape'
      ? TAPE_COMPACT
      : c.key === 'clusters'
        ? Math.min(c.width, CLUSTER_COMPACT)
        : c.width;
  const fullWant = (c: ColumnSet) => (c.key === 'tape' ? TAPE_LEAST : c.width);
  const sumMin = (list: readonly ColumnSet[]) => list.reduce((s, c) => s + minWant(c), 0);

  for (const key of DROP_ORDER) {
    if (sumMin(on) <= W) break;
    on = on.filter((c) => c.key !== key);
  }
  if (on.length === 0) return [];

  /* Allocate widths: start from compact minimums, grow clusters up to full width, then hand spare width to flex column. */
  let widths = on.map(minWant);
  let total = widths.reduce((a, b) => a + b, 0);

  if (total < W) {
    let spare = W - total;
    /* First restore clusters back toward its full configured width if spare room allows keeping tape >= TAPE_COMPACT. */
    const clIdx = on.findIndex((c) => c.key === 'clusters');
    if (clIdx >= 0 && spare > 0) {
      const wantMore = Math.max(0, fullWant(on[clIdx]!) - widths[clIdx]!);
      const tapeIdx = on.findIndex((c) => c.key === 'tape');
      /* Only expand clusters beyond compact when tape also has comfortable room (>= 76px). */
      const tapeReserve = tapeIdx >= 0 ? Math.max(0, 76 - widths[tapeIdx]!) : 0;
      const availForCl = Math.max(0, spare - tapeReserve);
      const addCl = Math.min(wantMore, availForCl);
      if (addCl > 0) {
        widths[clIdx] = widths[clIdx]! + addCl;
        spare -= addCl;
      }
    }
    const flex = flexAt(on);
    widths[flex] = widths[flex]! + spare;
  } else if (total > W) {
    /* Ultra-narrow window (< sum of orders+book+price): scale proportionally without overflowing W! */
    const scale = W / total;
    const floor = Math.min(SHRINK_LEAST, Math.floor(W / on.length));
    widths = widths.map((w) => Math.max(floor, w * scale));
    /* Re-normalize so sum never exceeds W even when floor lifts smaller columns. */
    const lifted = widths.reduce((a, b) => a + b, 0);
    if (lifted > W) {
      const fix = W / lifted;
      widths = widths.map((w) => w * fix);
    }
  }

  /* Whole pixels, strictly summing to W with non-negative widths so the right edge never clips. */
  const out: Placed[] = [];
  let x = 0;
  on.forEach((c, i) => {
    const remaining = Math.max(0, W - x);
    const w = i === on.length - 1 ? remaining : Math.min(remaining, Math.max(0, Math.round(widths[i]!)));
    out.push({ key: c.key, x, w });
    x += w;
  });
  return out;
}

export function edgeAt(placed: readonly Placed[], x: number, slack = 4): Readonly<{ key: Column; sign: 1 | -1 }> | null {
  const flex = flexAt(placed);
  for (let i = 1; i < placed.length; i += 1) {
    if (Math.abs(x - placed[i]!.x) > slack) continue;
    return i > flex ? { key: placed[i]!.key, sign: -1 } : { key: placed[i - 1]!.key, sign: 1 };
  }
  return null;
}

export function columnAt(placed: readonly Placed[], x: number): Column | null {
  for (const p of placed) if (x >= p.x && x < p.x + p.w) return p.key;
  return null;
}

export function rowsFit(height: number, rowHeight: number): number {
  return Math.max(3, Math.floor(height / Math.max(1, rowHeight)));
}

export function shouldRecentre(input: Readonly<{ centre: number; priceRow: number | null; rows: number; still: boolean; auto: boolean; share?: number }>): boolean {
  if (!input.auto || input.still || input.priceRow === null) return false;
  const band = Math.max(1, Math.floor(input.rows * (input.share ?? 0.3)));
  return Math.abs(input.priceRow - input.centre) > band;
}

export function rowAt(topKey: number, y: number, rowHeight: number): number {
  return topKey - Math.floor(y / Math.max(1, rowHeight));
}

export function shortNumber(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  const fixed = (v: number, d: number) => v.toFixed(d).replace(/\.0+$/, '').replace(/(\.\d*?)0+$/, '$1');
  if (abs >= 1e9) return `${sign}${fixed(abs / 1e9, abs >= 1e10 ? 1 : 2)}B`;
  if (abs >= 1e6) return `${sign}${fixed(abs / 1e6, abs >= 1e7 ? 1 : 2)}M`;
  if (abs >= 1e4) return `${sign}${fixed(abs / 1e3, abs >= 1e5 ? 0 : 1)}K`;
  if (abs >= 1e3) return `${sign}${fixed(abs / 1e3, 2)}K`;
  if (abs >= 100) return `${sign}${Math.round(abs)}`;
  if (abs >= 1) return `${sign}${fixed(abs, 2)}`;
  if (abs === 0) return '0';
  return `${sign}${Number(abs.toPrecision(3)).toString().replace(/^0(?=\.)/, '0')}`;
}

export function compactSize(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  const trim = (text: string) => (text.includes('.') ? text.replace(/0+$/, '').replace(/[.]$/, '') : text);
  if (abs >= 1e9) return sign + trim((abs / 1e9).toFixed(2)) + 'B';
  if (abs >= 1e7) return sign + trim((abs / 1e6).toFixed(1)) + 'M';
  if (abs >= 999_950) return sign + trim((abs / 1e6).toFixed(2)) + 'M';
  if (abs >= 99_950) return sign + Math.round(abs / 1e3) + 'K';
  if (abs >= 999.5) return sign + trim((abs / 1e3).toFixed(1)) + 'K';
  if (abs >= 100) return sign + Math.round(abs);
  if (abs >= 1) return sign + Number(abs.toFixed(2));
  if (abs === 0) return '0';
  return sign + Number(abs.toPrecision(3));
}

export function ladderNumber(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1e6) return `${sign}${(abs / 1e6).toFixed(abs >= 1e7 ? 1 : 2).replace(/\.?0+$/, '')}M`;
  if (abs >= 1_000) return `${sign}${Math.round(abs).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ')}`;
  if (abs >= 1) return `${sign}${Number(abs.toFixed(abs >= 100 ? 0 : 2))}`;
  if (abs === 0) return '0';
  return `${sign}${Number(abs.toPrecision(3))}`;
}

export function quantile(values: readonly number[], q: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(q * sorted.length)))]!;
}
