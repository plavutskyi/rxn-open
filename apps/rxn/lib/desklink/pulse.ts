import type { DayReading, Print } from '../../engine/screen.ts';

/**
 * What the desk's screener remembers of each market's last hour and a quarter: its price and its rolling
 * day's dollars, a point every 15 seconds at most, taken from what the venue already sends — the lists of every dex and
 * the spot list, read once a minute (or their streams, more often), and the socket's middles; and the trades of the
 * markets the screener watches, the last 20 minutes of them, with when they were first heard. Nothing more is asked of
 * the venue. Spot pairs too: the screener of markets keeps perps alone.
 *
 * Pure: tested by `pulse.test.mjs`.
 */

export const KEEP_MS = 75 * 60_000;
/** The closest two prices of one market stand. */
export const POINT_EVERY_MS = 15_000;
/** How long the trades of a watched market are kept. */
export const PRINTS_KEEP_MS = 20 * 60_000;
/** The most trades kept of one market. */
const PRINTS_MOST = 5_000;

const positive = (value: number | null | undefined): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0;
const known = (value: number | null | undefined): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;

/** Drops what is older than the memory keeps. */
function trim<T extends readonly [number, number]>(list: T[], now: number): void {
  const from = list.findIndex((p) => p[0] >= now - KEEP_MS);
  if (from > 0) list.splice(0, from);
  else if (from === -1) list.length = 0;
}

export class Pulse {
  /** Each market's readings of its rolling day: when a new figure came, and the figure. */
  private readonly days = new Map<string, [number, number][]>();
  /** Each market's price, a point every 15 s at most. */
  private readonly prices = new Map<string, [number, number][]>();

  /**
   * One reading of a market at `t`: its price, its rolling day's dollars, either unknown. The day is noted only when it
   * says a new figure — the moment it came is the reading's moment, never moved by a later price; a price only when 15 s
   * have passed since the last.
   */
  note(coin: string, t: number, px: number | null, day: number | null): void {
    if (known(day)) {
      const list = this.days.get(coin) ?? [];
      const last = list.at(-1);
      if (!last || (t > last[0] && day !== last[1])) {
        list.push([t, day]);
        trim(list, t);
        this.days.set(coin, list);
      }
    }
    if (positive(px)) {
      const list = this.prices.get(coin) ?? [];
      const last = list.at(-1);
      if (!last || t - last[0] >= POINT_EVERY_MS) {
        list.push([t, px]);
        trim(list, t);
        this.prices.set(coin, list);
      }
    }
  }

  /** The market's readings of its rolling day, oldest first. */
  readings(coin: string): readonly DayReading[] {
    return this.days.get(coin) ?? [];
  }

  /** The market's price nearest `t`, within `slack` of it; null when none stands there. */
  priceAt(coin: string, t: number, slack: number): number | null {
    let best: [number, number] | null = null;
    for (const p of this.prices.get(coin) ?? []) {
      if (Math.abs(p[0] - t) > slack) continue;
      if (!best || Math.abs(p[0] - t) < Math.abs(best[0] - t)) best = p;
    }
    return best?.[1] ?? null;
  }

  /** The markets it holds. */
  coins(): string[] {
    return [...new Set([...this.days.keys(), ...this.prices.keys()])];
  }
}

/** The trades of the markets the screener watches: the last 20 minutes, each once, and since when each market was heard. */
export class Prints {
  private readonly lists = new Map<string, Print[]>();
  private readonly ids = new Map<string, Set<number | string>>();
  private readonly heard = new Map<string, number>();

  /** The market is heard from `t` on (its trades held from then): before that its windows are not counted from trades. */
  start(coin: string, t: number): void {
    if (!this.heard.has(coin)) this.heard.set(coin, t);
  }

  /** It is no longer heard: what it held goes. */
  stop(coin: string): void {
    this.heard.delete(coin);
    this.lists.delete(coin);
    this.ids.delete(coin);
  }

  add(coin: string, prints: readonly Print[], now: number): void {
    if (!this.heard.has(coin)) return;
    const list = this.lists.get(coin) ?? [];
    const ids = this.ids.get(coin) ?? new Set();
    for (const p of prints) {
      if (p.coin !== coin || ids.has(p.id) || !(p.price > 0) || !(p.size > 0)) continue;
      ids.add(p.id);
      list.push(p);
    }
    list.sort((a, b) => a.time - b.time);
    const from = list.findIndex((p) => p.time >= now - PRINTS_KEEP_MS);
    const drop = from === -1 ? list.length : from;
    const over = Math.max(drop, list.length - PRINTS_MOST);
    for (const p of list.splice(0, over)) ids.delete(p.id);
    this.lists.set(coin, list);
    this.ids.set(coin, ids);
  }

  list(coin: string): readonly Print[] {
    return this.lists.get(coin) ?? [];
  }

  heardFrom(coin: string): number | null {
    return this.heard.get(coin) ?? null;
  }

  /** The trades of every market heard since `t`. */
  since(t: number): Print[] {
    const out: Print[] = [];
    for (const list of this.lists.values()) for (const p of list) if (p.time >= t) out.push(p);
    return out;
  }
}
