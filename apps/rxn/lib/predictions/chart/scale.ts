/**
 * Scales of the predictions charts: a value to a pixel and back, the racer's price frame around its target, and the
 * frame's easing towards a new one. Pure numbers, no canvas: the components draw with them, the tests check them.
 */

export type Scale = Readonly<{
  /** The value at the start and the end of the range. */
  d0: number;
  d1: number;
  /** The pixels the start and the end land on (a Y scale runs bottom to top: r0 > r1). */
  r0: number;
  r1: number;
}>;

export function scale(d0: number, d1: number, r0: number, r1: number): Scale {
  return { d0, d1, r0, r1 };
}

/** A value's pixel; a scale with no span puts everything in the middle of its range. */
export function at(s: Scale, v: number): number {
  const span = s.d1 - s.d0;
  if (!Number.isFinite(span) || span === 0) return (s.r0 + s.r1) / 2;
  return s.r0 + ((v - s.d0) / span) * (s.r1 - s.r0);
}

/** A pixel's value. */
export function invert(s: Scale, px: number): number {
  const span = s.r1 - s.r0;
  if (span === 0) return (s.d0 + s.d1) / 2;
  return s.d0 + ((px - s.r0) / span) * (s.d1 - s.d0);
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export type Domain = Readonly<{ lo: number; hi: number }>;

/**
 * The racer's price frame: every price seen and the price to beat inside it, a little air above and below, and never
 * thinner than `minSpanRatio` of the target — so a quiet round does not blow a cent up into a cliff. The target stays
 * inside even when the price runs far from it: the distance is the whole point of the chart.
 */
export function racerDomain(prices: readonly number[], target: number | null, minSpanRatio = 0.001, air = 0.18): Domain | null {
  let lo = Infinity;
  let hi = -Infinity;
  for (const p of prices) {
    if (!Number.isFinite(p)) continue;
    if (p < lo) lo = p;
    if (p > hi) hi = p;
  }
  if (target !== null && Number.isFinite(target)) {
    lo = Math.min(lo, target);
    hi = Math.max(hi, target);
  }
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return null;
  const anchor = target !== null && Number.isFinite(target) ? Math.abs(target) : Math.abs((lo + hi) / 2);
  const minSpan = Math.max(anchor * minSpanRatio, 1e-9);
  let span = hi - lo;
  if (span < minSpan) {
    const mid = (lo + hi) / 2;
    lo = mid - minSpan / 2;
    hi = mid + minSpan / 2;
    span = minSpan;
  }
  return { lo: lo - span * air, hi: hi + span * air };
}

/**
 * A frame that follows a new one smoothly, the same speed at any frame rate: `tau` ms is how long it takes to cover
 * about two thirds of the way. A first frame, or a jump of `dt` past five `tau`, lands at once.
 */
export function followDomain(current: Domain | null, next: Domain, dtMs: number, tauMs = 140): Domain {
  if (!current || dtMs >= tauMs * 5) return next;
  const k = 1 - Math.exp(-Math.max(0, dtMs) / tauMs);
  return { lo: current.lo + (next.lo - current.lo) * k, hi: current.hi + (next.hi - current.hi) * k };
}

/** A probability's pixel on the river's fixed 0–100 % axis: anything outside 0–1 is held at the edge. */
export function chanceY(p: number, top: number, bottom: number): number {
  return bottom - clamp(p, 0, 1) * (bottom - top);
}
