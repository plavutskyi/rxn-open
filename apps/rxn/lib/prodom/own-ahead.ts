/**
 * The parts RXN's own TWAPs have still to send, for the desk's trades limit: each part an order of its own,
 * each a trade it may come to. The runs' store (`lib/algos/store.ts`, loaded only behind `RXN_OWN_ALGOS`) tells its count here as
 * it loads; with no store loaded there is no run, and nothing is ahead. No import of the store: the desk reads this
 * without bringing RXN's own algorithms into a build that has them off.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

export type AheadPlace = 'live' | 'practice';

/**
 * A run as the count reads it: a TWAP or not, its place, running or not, whether it only reduces, its parts and their
 * pace (`stepMs`), the parts made, and when each part made went (`children`).
 */
export type AheadRun = Readonly<{ kind: string; place: string; state: string; reduceOnly?: boolean; away?: boolean; made?: number; plan?: Readonly<{ children: readonly unknown[]; stepMs?: number }>; children?: readonly Readonly<{ at: number }>[] }>;

/**
 * The parts still to send of the TWAPs of a place that run and may open — and, as for a TWAP of Hyperliquid's
 * (`twapAhead`), the part sent less than a step ago, which may not be among the fills read yet. A run that only reduces
 * is the way out. One driven by another tab of the device counts here too: each tab counts the day on its own, and a run
 * left out of this tab's count would let this tab's orders past the limit.
 */
export function partsAhead(runs: readonly AheadRun[], place: AheadPlace, now: number = Date.now()): number {
  let n = 0;
  for (const r of runs) {
    if (r.kind !== 'twap' || r.place !== place || r.state !== 'running' || r.reduceOnly === true) continue;
    const total = r.plan?.children.length ?? 0;
    n += Math.max(0, total - (r.made ?? 0));
    const step = r.plan?.stepMs ?? 0;
    const last = r.children?.at(-1)?.at;
    if (typeof last === 'number' && Number.isFinite(last) && step > 0 && now - last < step) n += 1;
  }
  return n;
}

let reader: ((place: AheadPlace) => number) | null = null;

/** The runs' store tells how to count its runs, until the returned release. */
export function tellOwnAhead(read: (place: AheadPlace) => number): () => void {
  reader = read;
  return () => {
    if (reader === read) reader = null;
  };
}

/** The parts RXN's own TWAPs of a place have still to send: none while no store is loaded, or when it cannot tell. */
export function ownAhead(place: AheadPlace): number {
  try {
    return Math.max(0, reader?.(place) ?? 0) || 0;
  } catch {
    return 0;
  }
}
