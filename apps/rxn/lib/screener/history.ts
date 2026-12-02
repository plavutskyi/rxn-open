import { isCoin } from '../market/hyperliquid.ts';

/**
 * What the screener remembers of each market's last hour: its price and its open contracts, a point a minute, taken
 * from what the venue already sends — the mids of the socket and the lists read once a minute. A market the page has
 * not watched for an hour takes its price an hour ago from the venue's own 5-minute candles. The move over the hour and
 * the change of open interest come from here; kept on the device in 5-minute steps, so a page opened again within the
 * hour asks the venue nothing. Pure: tested by `history.test.mjs`.
 */

export const HOUR_MS = 3_600_000;
/** An hour and a little more is kept, so the point an hour ago is always there. */
export const KEEP_MS = 75 * 60_000;
/** The furthest a point may stand before exactly an hour ago and still count as the hour's start. */
const SLACK_MS = 10 * 60_000;
/** The shortest span a change of open interest is told over. */
const LEAST_SPAN_MS = 60_000;
/** The step of what is kept on the device. */
const KEPT_STEP_MS = 5 * 60_000;
const MINUTE_MS = 60_000;

export type Point = Readonly<{ t: number; px: number | null; oi: number | null }>;

const positive = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0;

/** A change of open interest and the span it covers. */
export type OiChange = Readonly<{ pct: number; span: number }>;

export class MarketHistory {
  private readonly points = new Map<string, Point[]>();

  /** One reading of a market at `t`: its price and its open contracts, either of them unknown. Older points fall away. */
  record(coin: string, t: number, px: number | null, oi: number | null): void {
    const point = { t, px: positive(px) ? px : null, oi: positive(oi) ? oi : null };
    if (point.px === null && point.oi === null) return;
    const list = this.points.get(coin) ?? [];
    let at = list.length;
    while (at > 0 && list[at - 1]!.t > t) at -= 1;
    list.splice(at, 0, point);
    this.trim(coin, list, Math.max(t, list.at(-1)!.t));
  }

  /**
   * The venue's candles as prices: each candle's open at its start (`[t, open]`). Where the page already holds a point
   * within a minute of a candle's start, its own point stays.
   */
  seed(coin: string, opens: readonly (readonly [number, number])[], now: number): void {
    const list = this.points.get(coin) ?? [];
    for (const [t, open] of opens) {
      if (!positive(open) || !Number.isFinite(t) || t < now - KEEP_MS || t > now) continue;
      if (list.some((p) => p.px !== null && Math.abs(p.t - t) < MINUTE_MS)) continue;
      list.push({ t, px: open, oi: null });
    }
    list.sort((a, b) => a.t - b.t);
    this.trim(coin, list, now);
  }

  private trim(coin: string, list: Point[], now: number): void {
    const from = list.findIndex((p) => p.t >= now - KEEP_MS);
    if (from > 0) list.splice(0, from);
    if (from === -1) list.length = 0;
    if (list.length) this.points.set(coin, list);
    else this.points.delete(coin);
  }

  /** The point that starts the hour for one figure: the last one at least an hour old, if it is not much older. */
  private hourStart(coin: string, now: number, field: 'px' | 'oi'): Point | null {
    const list = this.points.get(coin);
    if (!list) return null;
    for (let i = list.length - 1; i >= 0; i -= 1) {
      const p = list[i]!;
      if (p[field] === null || p.t > now - HOUR_MS) continue;
      return p.t >= now - HOUR_MS - SLACK_MS ? p : null;
    }
    return null;
  }

  /**
   * What another page of the browser kept, taken in figure by figure: its price where this page holds no price within
   * a minute, its open contracts where this page holds none — the hours another page read need not be read again here.
   */
  merge(other: MarketHistory, now: number): void {
    for (const [coin, theirs] of other.points) {
      const mine = this.points.get(coin) ?? [];
      const held = (t: number, field: 'px' | 'oi') => mine.some((q) => q[field] !== null && Math.abs(q.t - t) < MINUTE_MS);
      const fresh: Point[] = [];
      for (const p of theirs) {
        if (p.t < now - KEEP_MS || p.t > now + MINUTE_MS) continue;
        const px = p.px !== null && !held(p.t, 'px') ? p.px : null;
        const oi = p.oi !== null && !held(p.t, 'oi') ? p.oi : null;
        if (px !== null || oi !== null) fresh.push({ t: p.t, px, oi });
      }
      if (!fresh.length) continue;
      const list = [...mine, ...fresh].sort((a, b) => a.t - b.t);
      this.trim(coin, list, now);
    }
  }

  /** Whether the market's price an hour ago is known. */
  hasHour(coin: string, now: number): boolean {
    return this.hourStart(coin, now, 'px') !== null;
  }

  /** The market's move over the last hour, in percent, to the price given; null until its price an hour ago is known. */
  move(coin: string, now: number, px: number | null): number | null {
    const start = this.hourStart(coin, now, 'px');
    if (!start || !positive(px)) return null;
    return ((px - start.px!) / start.px!) * 100;
  }

  /**
   * The change of the market's open contracts, in percent, to the count given: over the last hour, or — until the page
   * has read an hour of them — since its first reading, at least a minute ago.
   */
  oiChange(coin: string, now: number, oi: number | null): OiChange | null {
    if (!positive(oi)) return null;
    const start = this.hourStart(coin, now, 'oi') ?? this.points.get(coin)?.find((p) => p.oi !== null && p.t > now - HOUR_MS && p.t <= now - LEAST_SPAN_MS);
    if (!start) return null;
    return { pct: ((oi - start.oi!) / start.oi!) * 100, span: Math.min(HOUR_MS, now - start.t) };
  }

  /** The longest span of open interest the page holds for any market, at most an hour; 0 before its second reading. */
  oiWindow(now: number): number {
    let longest = 0;
    for (const list of this.points.values()) {
      const first = list.find((p) => p.oi !== null && p.t <= now - LEAST_SPAN_MS);
      if (first) longest = Math.max(longest, Math.min(HOUR_MS, now - first.t));
    }
    return longest;
  }

  /**
   * What the device keeps: one point per market for every five minutes of the last hour and a quarter — the first
   * with its open contracts where the step has one, so the change of open interest survives a page opened again.
   */
  kept(now: number): Kept {
    const coins: Record<string, [number, number | null, number | null][]> = {};
    for (const [coin, list] of this.points) {
      const steps = new Map<number, Point>();
      for (const p of list) {
        if (p.t < now - KEEP_MS) continue;
        const at = Math.floor(p.t / KEPT_STEP_MS);
        const held = steps.get(at);
        if (!held || (held.oi === null && p.oi !== null)) steps.set(at, p);
      }
      const out = [...steps.values()].map((p): [number, number | null, number | null] => [Math.round(p.t / 1000), short(p.px), short(p.oi)]);
      if (out.length) coins[coin] = out;
    }
    return { v: 1, coins };
  }

  /** What a device kept, read back: plain coins and figures only, nothing older than what is kept or from ahead. */
  static from(raw: unknown, now: number): MarketHistory {
    const history = new MarketHistory();
    if (!raw || typeof raw !== 'object' || (raw as Kept).v !== 1) return history;
    const coins = (raw as Kept).coins;
    if (!coins || typeof coins !== 'object') return history;
    for (const [coin, list] of Object.entries(coins).slice(0, MOST_COINS)) {
      if (!isCoin(coin) || !Array.isArray(list)) continue;
      for (const entry of list.slice(0, 64)) {
        if (!Array.isArray(entry)) continue;
        const [s, px, oi] = entry as unknown[];
        const t = typeof s === 'number' ? s * 1000 : NaN;
        if (!Number.isFinite(t) || t < now - KEEP_MS || t > now + MINUTE_MS) continue;
        history.record(coin, t, positive(px) ? px : null, positive(oi) ? oi : null);
      }
    }
    return history;
  }
}

/** The most markets a device's memory holds. */
const MOST_COINS = 2_000;

const short = (value: number | null) => (value === null ? null : Number(value.toPrecision(7)));

/** The device's copy: per market, `[seconds, price, open contracts]`. */
export type Kept = Readonly<{ v: 1; coins: Readonly<Record<string, readonly (readonly [number, number | null, number | null])[]>> }>;
