/**
 * The prediction screener's rows in the browser: the server's snapshot (`wire.ts`) with the books the page
 * holds live for the rows in sight, read into the engine's figures (`engine/outcome-screen.ts`). The page only shows
 * them: every figure is the engine's.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { buyLevels, figuresOf, inLens, LENSES, passesUsd, type Book, type Lens, type ScreenClass, type ScreenFigures } from '../../engine/outcome-screen.ts';
import type { ScreenWire, WireRow } from './wire.ts';

/** A book the page holds on its socket: its top, what a buy of each side passes within 1%, and when it came. */
export type LiveBook = Readonly<{ bid: number | null; ask: number | null; passes: readonly [number | null, number | null]; at: number }>;

/** A whole book read into what a row takes of it. */
export function liveOf(book: Book, at: number): LiveBook {
  return { bid: book.bids[0]?.price ?? null, ask: book.asks[0]?.price ?? null, passes: [passesUsd(buyLevels(book, 0)), passesUsd(buyLevels(book, 1))], at };
}

export type ScreenRow = Readonly<{
  key: string;
  wire: WireRow;
  cls: ScreenClass;
  figures: ScreenFigures;
  /** The shown side's name and coin: what the row's link opens the ticket on. */
  sideLabel: string;
  sideCoin: string;
  /** What a search is matched in. */
  words: string;
  /** The small chart's points, the chance now last; empty — nothing to draw. */
  spark: readonly number[];
  lenses: ReadonlySet<Lens>;
}>;

/**
 * Each row of the snapshot at `now` (the server's clock): its book the page's own where that came after the server's
 * read, else the server's; its chart the server's day with the chance now at its end.
 */
export function screenRows(wire: ScreenWire, live: Readonly<Record<string, LiveBook>>, now: number): readonly ScreenRow[] {
  return wire.rows.map((w) => {
    const own = live[w.key];
    const book = own && own.at >= (w.bookAt ?? 0) ? own : { bid: w.bid, ask: w.ask, passes: w.passes };
    const figures = figuresOf(
      {
        key: w.key,
        cls: w.cls,
        named: w.named,
        bid: book.bid,
        ask: book.ask,
        dayMid: w.dayMid,
        prevDay: w.prevDay,
        hourAgo: w.hourAgo,
        volume: w.volume,
        usual: w.usual,
        passes: book.passes,
        closesAt: w.startsAt != null && w.startsAt > now ? w.startsAt : w.closesAt,
        model: w.price?.model ?? null,
        price: w.price !== null,
      },
      now,
    );
    const yes = figures.side === 0;
    const first = figures.chance === null ? null : yes ? figures.chance : 1 - figures.chance;
    const points = w.spark.length >= 2 ? [...w.spark, ...(first !== null ? [first] : [])] : w.prevDay !== null && first !== null ? [w.prevDay, first] : [];
    const spark = yes ? points : points.map((p) => 1 - p);
    const lenses = new Set(LENSES.filter((lens) => inLens(figures, lens, w.price !== null)));
    return {
      key: w.key,
      wire: w,
      cls: w.cls,
      figures,
      sideLabel: w.sides[figures.side],
      sideCoin: w.coins[figures.side],
      words: [w.title, w.sub ?? '', w.leg ?? '', w.sides[0], w.sides[1], w.underlying ?? ''].join(' '),
      spark,
      lenses,
    };
  });
}

/** How many rows each lens holds among `rows`. */
export function lensCounts(rows: readonly ScreenRow[]): Readonly<Record<Lens, number>> {
  const out = Object.fromEntries(LENSES.map((l) => [l, 0])) as Record<Lens, number>;
  for (const r of rows) for (const l of r.lenses) out[l] += 1;
  return out;
}

/**
 * The order rows stand in while the pointer is over the table: as they stood when it came (`frozen`), rows gone left out
 * and new ones after — so a row never moves under the mouse; null — the order as it is now.
 */
export function heldOrder(frozen: readonly string[] | null, keys: readonly string[]): readonly string[] {
  if (!frozen) return keys;
  const now = new Set(keys);
  const kept = frozen.filter((k) => now.has(k));
  const stay = new Set(kept);
  return [...kept, ...keys.filter((k) => !stay.has(k))];
}
