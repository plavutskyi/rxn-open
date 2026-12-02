/**
 * Which market's candles the screener reads next: the tiles on screen first, in the order they stand — their
 * day of 5-minute candles (or again, where theirs stand still), then, where the picture is on 1 minute, their 1-minute
 * candles, then, in Near a level, their hourly candles where an hour has closed since (`staleHours`) — then the rest of
 * the grid never read, in its order (`shown`: the next screen is drawn before it is scrolled to), then the markets of the
 * pick never read, the busiest first, and only then those read before whose candles stand still (`stale`): a pick is
 * whole before anything is read twice. Near a level (`hours`) reads its pick's hourly candles — its levels —
 * where the other picks read their day; with a floor on trades, the day after them. Its tiles are the markets whose levels
 * are read, so until the grid holds its first page of them (`firstPage`, a screen and more on any monitor) the hours of
 * the pick never read are what the screen waits on: read as the tiles on screen are, the busiest first — the first
 * screen fills first. A market whose read failed waits its turn again (`again`); one whose read is under way (`busy`) is
 * passed over, so the next few go at once. Pure: tested by `movers.test.mjs`.
 */

export type ReadKind = '5m' | '1m' | '1h';
export type NextRead = Readonly<{ coin: string; kind: ReadKind; background: boolean }>;

export type QueueState = Readonly<{
  /** The tiles on screen, in order. */
  visible: readonly string[];
  /** Every tile of the grid, in order: read ahead of the scroll, in the background. */
  shown?: readonly string[];
  /** Every market that could stand in the pick, the busiest first. */
  pool: readonly string[];
  /** Whether the picture is on 1 minute. */
  minute: boolean;
  /** The markets whose candles of each kind are read. */
  read: ReadonlySet<string>;
  /** Of those read, the ones whose candles stand still: read again, after every market never read. */
  stale?: ReadonlySet<string>;
  readMinute: ReadonlySet<string>;
  /** Whether the pick stands on hourly candles (Near a level): the pick's markets read those first. */
  hours?: boolean;
  /** The markets whose hourly candles are read, and of them the ones an hour has closed since: read again. */
  readHours?: ReadonlySet<string>;
  staleHours?: ReadonlySet<string>;
  /** Whether the pick needs every market's day as well (a floor on trades): read after the hours. */
  days?: boolean;
  /** How many tiles the grid's first page holds: in Near a level, while it has fewer, the pick's hours go as the tiles on screen. */
  firstPage?: number;
  /** A market whose read failed, by kind and coin (`5m:BTC`): not before then. */
  again: ReadonlyMap<string, number>;
  /** The reads under way, by kind and coin (`5m:BTC`): never asked twice at once. */
  busy?: ReadonlySet<string>;
  now: number;
}>;

const ready = (q: QueueState, kind: ReadKind, coin: string): boolean => (q.again.get(`${kind}:${coin}`) ?? 0) <= q.now && !q.busy?.has(`${kind}:${coin}`);

export function nextRead(q: QueueState): NextRead | null {
  const stale = q.stale ?? new Set<string>();
  const hours = q.hours === true;
  const readHours = q.readHours ?? new Set<string>();
  const staleHours = q.staleHours ?? new Set<string>();
  for (const coin of q.visible) if ((!q.read.has(coin) || stale.has(coin)) && ready(q, '5m', coin)) return { coin, kind: '5m', background: false };
  if (q.minute) for (const coin of q.visible) if (!q.readMinute.has(coin) && ready(q, '1m', coin)) return { coin, kind: '1m', background: false };
  if (hours) for (const coin of q.visible) if ((!readHours.has(coin) || staleHours.has(coin)) && ready(q, '1h', coin)) return { coin, kind: '1h', background: false };
  // Near a level's tiles are the markets whose levels are read: till a page of them stands, the screen waits on the hours.
  if (hours && (q.shown?.length ?? q.visible.length) < (q.firstPage ?? 0)) for (const coin of q.pool) if (!readHours.has(coin) && ready(q, '1h', coin)) return { coin, kind: '1h', background: false };
  for (const coin of q.shown ?? []) if (!q.read.has(coin) && ready(q, '5m', coin)) return { coin, kind: '5m', background: true };
  if (hours) {
    for (const coin of q.pool) if (!readHours.has(coin) && ready(q, '1h', coin)) return { coin, kind: '1h', background: true };
    if (!q.days) {
      for (const coin of q.pool) if (staleHours.has(coin) && ready(q, '1h', coin)) return { coin, kind: '1h', background: true };
      return null;
    }
  }
  for (const coin of q.pool) if (!q.read.has(coin) && ready(q, '5m', coin)) return { coin, kind: '5m', background: true };
  if (hours) for (const coin of q.pool) if (staleHours.has(coin) && ready(q, '1h', coin)) return { coin, kind: '1h', background: true };
  for (const coin of q.pool) if (stale.has(coin) && ready(q, '5m', coin)) return { coin, kind: '5m', background: true };
  return null;
}

// ---------- Several reads at once ----------

/** Which way a read goes: RXN's server (its weight at the venue), or the venue straight from the browser (this address's). */
export type Way = 'server' | 'venue';
export type PlannedRead = NextRead & Readonly<{ way: Way }>;

export type PlanState = QueueState &
  Readonly<{
    /** Reads under way at most, both ways together (`busy` holds those under way now). */
    atOnce: number;
    /** Of them, straight to the venue at most, and how many are now. */
    directAtOnce: number;
    direct: number;
    /** Whether the server may be asked for this market's candles of this kind now. */
    server: (coin: string, kind: ReadKind) => boolean;
    /** How long a read straight to the venue would wait, 0 — it goes now; `extra` — the weight this plan already sends. */
    pace: (next: NextRead, extra: number) => number;
    weightOf: (kind: ReadKind) => number;
  }>;

export type Plan = Readonly<{ reads: readonly PlannedRead[]; waitMs: number }>;

/**
 * The reads to start now, in the queue's order (`nextRead`), as many as may be under way at once: a day of candles for a
 * tile on screen from the server while it answers; everything else straight from the venue while the pace allows. A tile
 * on screen that must wait for the pace is passed over, so the tiles behind it still go by the server; the background
 * waits in line — its days never go by the server, whose small budget is for the tiles on screen. The hourly candles of
 * Near a level go by the server first, in the background too: the server reads hours only within a share smaller than
 * the days' (`day.ts`), so the days of the tiles on screen always keep room, and the server and the CDN keep an answer
 * till its hour closes, so one read serves every visitor of the hour. `waitMs` — when to look again for a read the pace
 * held back; 0 — none was.
 */
export function planReads(p: PlanState): Plan {
  const busy = new Set(p.busy ?? []);
  const under = busy.size;
  const reads: PlannedRead[] = [];
  let direct = p.direct;
  let extra = 0;
  let waitMs = 0;
  while (under + reads.length < p.atOnce) {
    const next = nextRead({ ...p, busy });
    if (!next) break;
    busy.add(`${next.kind}:${next.coin}`);
    if (((next.kind === '5m' && !next.background) || next.kind === '1h') && p.server(next.coin, next.kind)) {
      reads.push({ ...next, way: 'server' });
      continue;
    }
    // A read straight to the venue frees a place soon, and the next turn comes then.
    if (direct >= p.directAtOnce) {
      if (next.background) break;
      continue;
    }
    const wait = p.pace(next, extra);
    if (wait > 0) {
      waitMs = waitMs > 0 ? Math.min(waitMs, wait) : wait;
      if (next.background) break;
      continue;
    }
    reads.push({ ...next, way: 'venue' });
    direct += 1;
    extra += p.weightOf(next.kind);
  }
  return { reads, waitMs };
}

// ---------- Live candles ----------

/**
 * The most candle streams the screeners of one browser keep open: Hyperliquid allows an address 1 000 subscriptions in
 * all, and a terminal or a desk beside the screener needs its own — so the screener keeps a small part, shared out among
 * the tabs that read the venue (`liveCap`), never less than the tiles of one screen.
 */
export const LIVE_MOST = 120;
export const LIVE_LEAST = 30;

/** How many candle streams this tab keeps, with `peers` other tabs of the browser reading the venue. */
export const liveCap = (peers: number): number => Math.max(LIVE_LEAST, Math.floor(LIVE_MOST / (1 + Math.max(0, Math.floor(peers)))));

/**
 * The markets whose candles stay live, in order — the tiles on screen, then the rest of the grid, then the rest of the
 * pick — those read only, each once, at most `cap`.
 */
export function liveOrder(lists: readonly (readonly string[])[], read: ReadonlySet<string>, cap: number): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const list of lists) {
    for (const coin of list) {
      if (out.length >= cap) return out;
      if (seen.has(coin) || !read.has(coin)) continue;
      seen.add(coin);
      out.push(coin);
    }
  }
  return out;
}

/** A read market whose candles nobody keeps live stands still; past this long it is read again. */
export const STALE_MS = 10 * 60_000;

/** The read markets to count as unread: not kept live and not heard from for `STALE_MS`. */
export function staleOf(read: ReadonlySet<string>, live: ReadonlySet<string>, heardAt: ReadonlyMap<string, number>, now: number): Set<string> {
  const out = new Set<string>();
  for (const coin of read) if (!live.has(coin) && now - (heardAt.get(coin) ?? 0) > STALE_MS) out.add(coin);
  return out;
}
