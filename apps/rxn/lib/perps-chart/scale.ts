/**
 * The tick chart's geometry: prices to heights and back, time to width, the levels a position carries placed
 * on the chart or pointed at from its edge, and a TP/SL line dragged to a price — snapped to the market's step and kept
 * on the side of the mark where it can trigger. Pure; the canvas only draws what these give.
 */

export type Domain = Readonly<{ lo: number; hi: number }>;
/** The plot inside the canvas, CSS pixels. */
export type Box = Readonly<{ left: number; right: number; top: number; bottom: number }>;

/** Air above and under the drawn prices, of the span. */
export const DOMAIN_PAD = 0.14;
/** The narrowest span the chart draws, of the price: a flat market still shows a line, not noise blown up. */
export const MIN_SPAN = 0.0006;

/** The range that holds these prices with air around them; null without one. */
export function targetDomain(values: readonly number[], pad = DOMAIN_PAD, minSpan = MIN_SPAN): Domain | null {
  let lo = Infinity;
  let hi = -Infinity;
  for (const value of values) {
    if (!Number.isFinite(value) || value <= 0) continue;
    if (value < lo) lo = value;
    if (value > hi) hi = value;
  }
  if (lo === Infinity) return null;
  const mid = (lo + hi) / 2;
  const span = Math.max(hi - lo, mid * minSpan);
  const centre = (lo + hi) / 2;
  return { lo: centre - span / 2 - span * pad, hi: centre + span / 2 + span * pad };
}

/**
 * The range widened to the levels near the mark: a level within `reach` spans of the mark is drawn in place; one farther
 * (a liquidation a long way off, most often) keeps the line readable and is pointed at from the edge.
 */
export function withLevels(domain: Domain, levels: readonly number[], mark: number, reach = 3): Domain {
  const span = domain.hi - domain.lo;
  let { lo, hi } = domain;
  for (const level of levels) {
    if (!Number.isFinite(level) || level <= 0 || Math.abs(level - mark) > span * reach) continue;
    if (level < lo + span * 0.04) lo = level - span * 0.08;
    if (level > hi - span * 0.04) hi = level + span * 0.08;
  }
  return { lo, hi };
}

export function priceToY(price: number, domain: Domain, box: Box): number {
  const span = domain.hi - domain.lo || 1;
  return box.bottom - ((price - domain.lo) / span) * (box.bottom - box.top);
}

export function yToPrice(y: number, domain: Domain, box: Box): number {
  const height = box.bottom - box.top || 1;
  return domain.lo + ((box.bottom - y) / height) * (domain.hi - domain.lo);
}

/** Time to width: `now` at the right edge, `span` ms of history across the plot. */
export function timeToX(t: number, now: number, span: number, box: Box): number {
  return box.right - ((now - t) / span) * (box.right - box.left);
}

/** Where a level stands: its height in the plot, or the edge it is beyond (drawn as a pointer there). */
export function placeLevel(price: number, domain: Domain, box: Box): Readonly<{ y: number; off: 'above' | 'below' | null }> {
  const y = priceToY(price, domain, box);
  if (y < box.top) return { y: box.top, off: 'above' };
  if (y > box.bottom) return { y: box.bottom, off: 'below' };
  return { y, off: null };
}

/** Gridlines: three to five round prices inside the range. */
export function gridPrices(domain: Domain, count = 4): number[] {
  const span = domain.hi - domain.lo;
  if (!(span > 0)) return [];
  const raw = span / count;
  const power = 10 ** Math.floor(Math.log10(raw));
  const unit = raw / power;
  const step = (unit < 1.5 ? 1 : unit < 3 ? 2 : unit < 7 ? 5 : 10) * power;
  const out: number[] = [];
  for (let p = Math.ceil(domain.lo / step) * step; p <= domain.hi; p += step) out.push(Number(p.toPrecision(12)));
  return out;
}

/** A price on the market's step; unchanged without one. */
export function snapToTick(price: number, tickUsd: number | null): number {
  if (!tickUsd || !(tickUsd > 0)) return price;
  return Number((Math.round(price / tickUsd) * tickUsd).toPrecision(12));
}

export type StageKind = 'tp' | 'sl';
export type PositionSide = 'long' | 'short';

/**
 * Where a staged TP or SL may stand, so it can trigger and stops before liquidation: a long takes profit above the mark
 * and stops below it, above its liquidation; a short the other way round. One step inside each bound.
 */
export function stageBounds(side: PositionSide, kind: StageKind, mark: number, liquidation: number | null, tickUsd: number | null): Readonly<{ min: number; max: number }> {
  const step = tickUsd && tickUsd > 0 ? tickUsd : mark * 1e-5;
  const up = (side === 'long') === (kind === 'tp');
  if (up) return { min: mark + step, max: kind === 'sl' && liquidation !== null && liquidation > mark ? liquidation - step : Infinity };
  return { min: kind === 'sl' && liquidation !== null && liquidation < mark ? liquidation + step : step, max: mark - step };
}

/**
 * A dragged line's price: the height read back as a price, kept inside its bounds and snapped to the step inside them.
 * With `grab` — where the finger took the line, and the line's price then — the line moves by the finger's travel, so a
 * line taken a little off its stroke, or a far one taken by its pointer at the edge, never jumps under the finger.
 */
export function dragToPrice(
  y: number,
  domain: Domain,
  box: Box,
  stage: Readonly<{ side: PositionSide; kind: StageKind; mark: number; liquidation: number | null; tickUsd: number | null }>,
  grab?: Readonly<{ y: number; price: number }>,
): number {
  const raw = grab ? grab.price + yToPrice(y, domain, box) - yToPrice(grab.y, domain, box) : yToPrice(Math.min(box.bottom, Math.max(box.top, y)), domain, box);
  const { min, max } = stageBounds(stage.side, stage.kind, stage.mark, stage.liquidation, stage.tickUsd);
  const snapped = snapToTick(Math.min(max, Math.max(min, raw)), stage.tickUsd);
  const tick = stage.tickUsd && stage.tickUsd > 0 ? stage.tickUsd : null;
  // Rounding to the step may cross a bound by part of a step: the next step inside it instead.
  if (tick && snapped < min) return Number((Math.ceil(min / tick) * tick).toPrecision(12));
  if (tick && snapped > max) return Number((Math.floor(max / tick) * tick).toPrecision(12));
  return snapped;
}

/**
 * Label heights pushed apart so no two overlap: each at least `gap` from the next, inside [top, bottom], as close to
 * where it wants to be as that allows. Returned in the order given.
 */
export function spreadLabels(ys: readonly number[], gap: number, top: number, bottom: number): number[] {
  const order = ys.map((y, index) => ({ y, index })).sort((a, b) => a.y - b.y || a.index - b.index);
  const at = order.map((item) => Math.min(bottom, Math.max(top, item.y)));
  for (let i = 1; i < at.length; i += 1) at[i] = Math.max(at[i]!, at[i - 1]! + gap);
  if (at.length && at[at.length - 1]! > bottom) {
    at[at.length - 1] = bottom;
    for (let i = at.length - 2; i >= 0; i -= 1) at[i] = Math.min(at[i]!, at[i + 1]! - gap);
  }
  const out = new Array<number>(ys.length);
  order.forEach((item, i) => {
    out[item.index] = at[i]!;
  });
  return out;
}
