/**
 * How the tick chart's line moves: the price is a run of levels — each new trade a step — and the drawing eases
 * from one level to the next in a short, fixed time, so a thin market's sparse prints never jump and a busy one never
 * jitters. The steps are placed on a playback clock a little behind now, so a read always lands before the head reaches
 * it and the drawn history never changes after it was seen. Pure: no clock, no canvas.
 */

/** The head's glide to a new price, ms: inside the 120–180 ms the eye reads as smooth but not late. */
export const EASE_MS = 150;

/**
 * The playback clock runs this far behind now, so a trade lands before the head is due. Hyperliquid's socket pushes each
 * block as it lands, so the clock runs close to now.
 */
export const PLAYBACK_DELAY_MS = 400;

/** One level of the line: from `t` (ms, playback clock) the line glides from `from` to `p` and holds there. */
export type Step = Readonly<{ t: number; p: number; from: number }>;

/** Cubic ease out: fast away from the old price, soft into the new one. */
export const easeOut = (x: number): number => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - (1 - x) ** 3);

/** The drawn price at `t`: the level then, or the point of its glide. Null before the first step. */
export function valueAt(steps: readonly Step[], t: number, ease = EASE_MS): number | null {
  if (steps.length === 0 || t < steps[0]!.t) return steps.length ? steps[0]!.p : null;
  let lo = 0;
  let hi = steps.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (steps[mid]!.t <= t) lo = mid;
    else hi = mid - 1;
  }
  const step = steps[lo]!;
  const progress = ease > 0 ? (t - step.t) / ease : 1;
  return progress >= 1 ? step.p : step.from + (step.p - step.from) * easeOut(progress);
}

/**
 * The line with one more read. The same price adds nothing; a read placed before the last step is placed on it (the
 * line never redraws its past); a glide that starts mid-glide starts from where the line is, so it never jumps.
 */
export function appendStep(steps: readonly Step[], t: number, p: number, ease = EASE_MS): Step[] {
  if (!Number.isFinite(t) || !Number.isFinite(p) || p <= 0) return steps as Step[];
  const last = steps[steps.length - 1];
  if (!last) return [{ t, p, from: p }];
  if (last.p === p) return steps as Step[];
  const at = Math.max(t, last.t);
  const from = valueAt(steps, at, ease) ?? p;
  return [...steps, { t: at, p, from }];
}

/** The steps still worth keeping: everything after `since`, and the one level the line holds at `since`. */
export function trimSteps(steps: readonly Step[], since: number): Step[] {
  let first = 0;
  while (first + 1 < steps.length && steps[first + 1]!.t <= since) first += 1;
  return first === 0 ? (steps as Step[]) : steps.slice(first);
}

/**
 * The line between `from` and `to` as points [t, p] to stroke: flat along each level, eased along each glide (a few
 * points per glide are enough at any width). Empty without a step.
 */
export function pathOf(steps: readonly Step[], from: number, to: number, ease = EASE_MS, samples = 6): Array<[number, number]> {
  const start = valueAt(steps, from, ease);
  if (start === null || to < from) return [];
  const out: Array<[number, number]> = [[from, start]];
  for (const step of steps) {
    if (step.t <= from) continue;
    if (step.t > to) break;
    out.push([step.t, step.from]);
    const end = Math.min(step.t + ease, to);
    for (let i = 1; i <= samples; i += 1) {
      const t = step.t + ((end - step.t) * i) / samples;
      out.push([t, valueAt(steps, t, ease)!]);
    }
  }
  out.push([to, valueAt(steps, to, ease)!]);
  return out;
}

/** A value drawn toward its target with a time constant: the price range breathes instead of snapping. */
export function easeToward(current: number, target: number, dtMs: number, tauMs = 220): number {
  if (!Number.isFinite(current)) return target;
  if (dtMs <= 0) return current;
  return current + (target - current) * (1 - Math.exp(-dtMs / tauMs));
}

/**
 * The browser's clock against the server's: the smallest gap seen is the truest (a slow answer only ever adds to it),
 * and it is forgotten slowly so a clock that drifts is followed.
 */
export function nextOffset(previous: number | null, clientNow: number, serverNow: number, drift = 0.02): number {
  const seen = clientNow - serverNow;
  if (previous === null || seen < previous) return seen;
  return previous + (seen - previous) * drift;
}
