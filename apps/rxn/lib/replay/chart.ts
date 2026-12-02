/**
 * Where a replay's chart puts things: the candles, the band of the trade, the entry, the stops and the
 * take-profits, the exit, the fills' marks and the price and time labels — positions only, in a box of the caller's size.
 * The page draws it as SVG (`page.ts`, the wide box and the phone's), the card for X as the picture's chart (`card.tsx`).
 * Every number it places is the engine's (`engine/replay.ts` `ReplayView`); it counts no money.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import type { ReplayLevelKind, ReplayPieceKind, ReplayView } from '../../engine/replay.ts';

export type ChartBox = Readonly<{
  width: number;
  height: number;
  /** The plot's edges inside the box; the price labels stand right of `right`, the time labels under `bottom`. */
  left: number;
  right: number;
  top: number;
  bottom: number;
}>;

/** The page's wide chart and the phone's: one box each, the same model. */
export const WIDE: ChartBox = { width: 1000, height: 440, left: 8, right: 884, top: 18, bottom: 396 };
export const NARROW: ChartBox = { width: 400, height: 330, left: 4, right: 322, top: 14, bottom: 292 };

export type ChartCandle = Readonly<{ i: number; x: number; wickTop: number; wickBottom: number; y: number; h: number; w: number; up: boolean; dim: boolean }>;
export type ChartLine = Readonly<{ kind: 'entry' | 'exit' | ReplayLevelKind; x1: number; x2: number; y: number; px: number; i: number }>;
export type ChartMark = Readonly<{ i: number; x: number; y: number; kind: ReplayPieceKind; px: number; part: number; liquidation: boolean }>;
export type ChartTag = Readonly<{ kind: 'entry' | 'exit' | ReplayLevelKind; y: number; px: number; i: number }>;

export type ChartModel = Readonly<{
  box: ChartBox;
  step: number;
  candles: readonly ChartCandle[];
  /** The trade's band: from its open's candle to its close's. */
  band: Readonly<{ x: number; w: number; i: number }>;
  lines: readonly ChartLine[];
  marks: readonly ChartMark[];
  /** The labels at the right edge — the entry, the last stop and take-profit, the exit — kept apart from each other. */
  tags: readonly ChartTag[];
  /** Price ticks along the right edge. */
  ticks: readonly Readonly<{ y: number; px: number }>[];
  /** Candles whose time stands under the plot. */
  times: readonly Readonly<{ x: number; i: number; anchor: 'start' | 'middle' | 'end' }>[];
  /** Each candle's middle: where the play head stands on it. */
  xs: readonly number[];
}>;

/** A step of 1, 2, 2.5 or 5 × a power of ten: the price ticks' spacing. */
function niceStep(span: number, count: number): number {
  const raw = span / Math.max(1, count);
  const pow = 10 ** Math.floor(Math.log10(raw));
  const unit = raw / pow;
  return (unit <= 1 ? 1 : unit <= 2 ? 2 : unit <= 2.5 ? 2.5 : unit <= 5 ? 5 : 10) * pow;
}

/** The chart of a replay in `box`: every position the drawing needs. */
export function chartOf(view: ReplayView, box: ChartBox): ChartModel {
  const n = view.candles.length;
  const step = (box.right - box.left) / n;
  const prices = [...view.candles.flatMap(([, , h, l]) => [h, l]), view.entry, view.exit, ...view.levels.map((l) => l.px), ...view.marks.map((m) => m.px)];
  let lo = Math.min(...prices);
  let hi = Math.max(...prices);
  const pad = (hi - lo) * 0.08 || hi * 0.01;
  lo -= pad;
  hi += pad;
  const y = (p: number) => box.top + ((hi - p) / (hi - lo)) * (box.bottom - box.top);
  const cx = (i: number) => box.left + step * (i + 0.5);
  const w = Math.max(1, step * 0.64);
  const candles = view.candles.map(([, o, h, l, c], i) => {
    const top = y(Math.max(o, c));
    return { i, x: cx(i), wickTop: y(h), wickBottom: y(l), y: top, h: Math.max(1, y(Math.min(o, c)) - top), w, up: c >= o, dim: i < view.open || i > view.close };
  });
  const lines: ChartLine[] = [
    { kind: 'entry', x1: cx(view.open), x2: cx(view.close), y: y(view.entry), px: view.entry, i: view.open },
    ...view.levels.map((l) => ({ kind: l.kind, x1: cx(l.from), x2: cx(l.to), y: y(l.px), px: l.px, i: l.from })),
    { kind: 'exit' as const, x1: cx(view.close), x2: box.right, y: y(view.exit), px: view.exit, i: view.close },
  ];
  const marks = view.marks.map((m) => ({ i: m.i, x: cx(m.i), y: y(m.px), kind: m.kind, px: m.px, part: m.part, liquidation: m.liquidation }));
  // The tags: the entry, the last stop and take-profit the trade had, the exit — at their prices, never on one another.
  const last = (kind: ReplayLevelKind) => [...view.levels].reverse().find((l) => l.kind === kind);
  const raw: ChartTag[] = [{ kind: 'entry', y: y(view.entry), px: view.entry, i: view.open }];
  for (const kind of ['stop', 'take-profit'] as const) {
    const l = last(kind);
    if (l) raw.push({ kind, y: y(l.px), px: l.px, i: l.from });
  }
  raw.push({ kind: 'exit', y: y(view.exit), px: view.exit, i: view.close });
  const gap = Math.max(18, (box.bottom - box.top) / 16);
  const sorted = [...raw].sort((a, b) => a.y - b.y);
  for (let k = 1; k < sorted.length; k += 1) if (sorted[k]!.y - sorted[k - 1]!.y < gap) sorted[k] = { ...sorted[k]!, y: sorted[k - 1]!.y + gap };
  // Pushed past the foot: lifted back from below, in the same order.
  for (let k = sorted.length - 1; k >= 0; k -= 1) {
    const floor = k === sorted.length - 1 ? box.bottom - gap / 2 : sorted[k + 1]!.y - gap;
    if (sorted[k]!.y > floor) sorted[k] = { ...sorted[k]!, y: floor };
  }
  const tickStep = niceStep(hi - lo, 4);
  const ticks: { y: number; px: number }[] = [];
  for (let p = Math.ceil(lo / tickStep) * tickStep; p <= hi; p += tickStep) ticks.push({ y: y(p), px: Number(p.toPrecision(10)) });
  // A price tick under a tag would be read through it: the tag says the price there.
  const clear = ticks.filter((t) => sorted.every((g) => Math.abs(g.y - t.y) >= gap * 0.9));
  // The time labels: the open and the close first, then the first candle and the last — those that leave room.
  const room = (box.right - box.left) * 0.16;
  const times: { x: number; i: number; anchor: 'start' | 'middle' | 'end' }[] = [];
  for (const i of [view.open, view.close, 0, n - 1]) {
    const x = cx(i);
    if (times.some((t) => Math.abs(t.x - x) < room)) continue;
    // Near an edge a label reads inward, never cut by it.
    const edge = (box.right - box.left) * 0.06;
    times.push({ x, i, anchor: x - box.left < edge ? 'start' : box.right - x < edge ? 'end' : 'middle' });
  }
  times.sort((a, b) => a.i - b.i);
  return {
    box,
    step,
    candles,
    band: { x: box.left + step * view.open, w: step * (view.close - view.open + 1), i: view.open },
    lines,
    marks,
    tags: sorted,
    ticks: clear,
    times,
    xs: candles.map((c) => c.x),
  };
}
