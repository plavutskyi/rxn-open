/**
 * How the predictions charts move: the line's head eases to each new tick, bars settle on a spring, a pulse never
 * beats faster than three times a second, and with less motion asked for a chart redraws once a second and jumps
 * straight to the truth. Pure numbers; the components keep the clock.
 */

/** How long the head takes to reach a new tick: within 120–180 ms, whatever a caller asks. */
export const HEAD_MS = 150;
export const HEAD_MIN_MS = 120;
export const HEAD_MAX_MS = 180;

/** The fastest anything on a chart may flash or pulse (WCAG 2.3.1 asks for no more than three flashes a second). */
export const MAX_HZ = 3;

/** With less motion asked for, a chart redraws this often and no more. */
export const REDUCED_FRAME_MS = 1000;

export function headMs(ms: number = HEAD_MS): number {
  if (!Number.isFinite(ms)) return HEAD_MS;
  return Math.min(HEAD_MAX_MS, Math.max(HEAD_MIN_MS, ms));
}

/** Fast out, soft landing. */
export function easeOutCubic(x: number): number {
  const t = x <= 0 ? 0 : x >= 1 ? 1 : x;
  return 1 - (1 - t) ** 3;
}

/** A value on its way from one tick to the next. */
export type Tween = Readonly<{ from: number; to: number; start: number; ms: number }>;

export function tween(from: number, to: number, start: number, ms: number = HEAD_MS): Tween {
  return { from, to, start, ms: headMs(ms) };
}

/** Where a tween is at `now`; past its end — at its end. */
export function tweenAt(t: Tween, now: number): number {
  if (t.ms <= 0) return t.to;
  const k = easeOutCubic((now - t.start) / t.ms);
  return t.from + (t.to - t.from) * k;
}

export function tweenDone(t: Tween, now: number): boolean {
  return now - t.start >= t.ms;
}

/**
 * A new target for a tween that may still be running: it starts again from where it is now, so a burst of ticks never
 * snaps the head back to the previous one.
 */
export function retarget(t: Tween | null, to: number, now: number, ms: number = HEAD_MS): Tween {
  const from = t ? tweenAt(t, now) : to;
  return tween(from, to, now, ms);
}

export type Spring = Readonly<{ x: number; v: number }>;

/**
 * The pool bar's spring: stiff and nearly critically damped, so a new split lands in about 250 ms with a hair of
 * overshoot. Stepped in slices of at most 1/120 s, so a slow frame does not blow it up.
 */
export const POOL_SPRING = { stiffness: 420, damping: 40 } as const;

export function springStep(s: Spring, target: number, dtMs: number, k: { stiffness: number; damping: number } = POOL_SPRING): Spring {
  let { x, v } = s;
  let left = Math.max(0, Math.min(dtMs, 250)) / 1000;
  while (left > 0) {
    const h = Math.min(left, 1 / 120);
    const a = -k.stiffness * (x - target) - k.damping * v;
    v += a * h;
    x += v * h;
    left -= h;
  }
  return { x, v };
}

export function springSettled(s: Spring, target: number, eps = 0.0005): boolean {
  return Math.abs(s.x - target) < eps && Math.abs(s.v) < eps * 10;
}

/** A pulse of 0–1 that rises and falls `hz` times a second; any ask above three a second is held at three. */
export function pulse(now: number, hz: number): number {
  const f = Math.min(MAX_HZ, Math.max(0, hz));
  if (f === 0) return 0;
  return 0.5 - 0.5 * Math.cos(2 * Math.PI * f * (now / 1000));
}

/** Whether a chart in reduced motion may draw now: once a second, on the second. */
export function reducedDue(now: number, last: number | null): boolean {
  return last === null || Math.floor(now / REDUCED_FRAME_MS) !== Math.floor(last / REDUCED_FRAME_MS);
}
