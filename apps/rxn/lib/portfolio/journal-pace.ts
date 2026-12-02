/**
 * The journal's reads of the venue give way to trading, as the screener's do (`lib/movers/pace.ts`). Every tab
 * of RXN in one browser is one address to Hyperliquid — 1 200 weight a minute, the page's budget 900 (`lib/market/info.ts`)
 * — and a terminal or a desk open beside the journal must never wait for a list because the journal read history. So a
 * read of the journal goes only when:
 *
 * - **no pause** after a 429 is running — it waits it out and a little more; a 429 of its own holds it a minute;
 * - **the tabs together** spent under `ROOM` the last minute, its weight counted in;
 * - **its own share** stays under `SHARE` a minute — half of it while another tab reads the venue (a terminal, a desk);
 * - **a card the person opened** goes first: the reads in the background (the newest trades kept while the list stands)
 *   stop `FOR_CARD` short of the share and of the room.
 *
 * Otherwise it waits and looks again. Pure, on a clock it is given: tested by `journal-card.test.mjs`.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

/** The weight all tabs may have spent the last minute for a read of the journal to go: of the page's budget of 900. */
export const ROOM = 650;
/** The journal's own weight a minute at most; half of it beside another tab that reads the venue. */
export const SHARE = 600;
/** What the background leaves of the share and of the room to a card the person opened. */
export const FOR_CARD = 150;
export const LOOK_AGAIN_MS = 5_000;
export const AFTER_PAUSE_MS = 5_000;
/** How long the journal stops after it found the venue busy: a 429, a pause, a read let go. */
export const BUSY_HOLD_MS = 60_000;
/** A read the page cannot stand without (the fills) waits its turn no longer than this. */
export const FIRST_WAIT_MS = 8_000;
/** The page's budget for all tabs' lists a minute (`lib/market/info.ts` `BUDGET`). */
export const PAGE_BUDGET = 900;
/** What a terminal's own lists keep of that budget, whatever the journal waited: a read past its wait never takes it. */
export const TRADING_KEEPS = 150;
/** All tabs' weight the last minute, the read's own counted in, up to which a read past its wait goes anyway. */
export const BOUND_ROOM = PAGE_BUDGET - TRADING_KEEPS;

export type Load = Readonly<{ spent: number; pausedFor: number; peers: number }>;

/**
 * How long the next read of `weight` waits: 0 — it goes now. `held` — the journal's own hold after a 429, until when;
 * `background` — a read no one is looking at yet.
 */
export function journalWait(load: Load | null, mine: number, weight: number, held: number, now: number, background = false): number {
  if (now < held) return held - now;
  if (!load) return 0;
  if (load.pausedFor > 0) return load.pausedFor + AFTER_PAUSE_MS;
  const share = (load.peers > 0 ? SHARE / 2 : SHARE) - (background ? FOR_CARD : 0);
  const room = ROOM - (background ? FOR_CARD : 0);
  /* A read heavier than the whole share still goes, alone: else a long list could never be read. */
  if (mine > 0 && mine + weight > share) return LOOK_AGAIN_MS;
  if (load.spent > 0 && load.spent + weight > room) return LOOK_AGAIN_MS;
  return 0;
}

/**
 * Hyperliquid's weight of a read before it goes, as the page's reader counts it (`lib/market/info.ts` `weightOf`): 20
 * for most, 2 for an account's state, candles one more per 60 asked; a long list one more per 20 rows it answers, up to
 * 100 more — counted here at the most it can be.
 */
export function readWeight(body: Readonly<Record<string, unknown>>): number {
  const type = body.type;
  if (type === 'clearinghouseState' || type === 'spotClearinghouseState') return 2;
  if (type === 'userFills' || type === 'userFillsByTime' || type === 'historicalOrders') return 120;
  if (type === 'userFunding') return 45;
  if (type === 'candleSnapshot') {
    const req = (body.req ?? {}) as { interval?: unknown; startTime?: unknown; endTime?: unknown };
    const span = Number(req.endTime) - Number(req.startTime);
    const period = INTERVAL_MS[String(req.interval)] ?? 60_000;
    return 20 + Math.floor(Math.min(Number.isFinite(span) ? span / period : 0, 5_000) / 60);
  }
  return 20;
}

const INTERVAL_MS: Readonly<Record<string, number>> = { '1m': 60_000, '3m': 180_000, '5m': 300_000, '15m': 900_000, '30m': 1_800_000, '1h': 3_600_000, '2h': 7_200_000, '4h': 14_400_000, '8h': 28_800_000, '12h': 43_200_000, '1d': 86_400_000 };

/** The journal's own reads the last minute: when, and their weight. */
export class JournalLog {
  private log: (readonly [number, number])[] = [];

  add(at: number, weight: number): void {
    this.log.push([at, weight]);
  }

  spent(now: number): number {
    this.log = this.log.filter(([at]) => now - at < 61_000);
    return this.log.reduce((sum, [, w]) => sum + w, 0);
  }
}

/** A read that did not come because the venue or the page's reader was busy: a 429, a read let go, a pause running. */
export function busyOf(error: unknown, load: Load | null): boolean {
  const e = error as { status?: unknown; name?: unknown } | null;
  return e?.status === 429 || e?.name === 'TimeoutError' || e?.name === 'AbortError' || (load?.pausedFor ?? 0) > 0;
}

/** What the journal's reads share in a page: its own reads, its hold, how many wait. */
export type PaceState = { log: JournalLog; heldUntil: number; waiting: number };
export const paceState = (): PaceState => ({ log: new JournalLog(), heldUntil: 0, waiting: 0 });

export type PaceDeps = Readonly<{ load: () => Load | null; now: () => number; pause: (ms: number) => Promise<unknown>; onWaiting?: (on: boolean) => void }>;

/**
 * One read of the venue after trading (`journalWait`): it waits its turn, and says so while it does.
 *
 * - `first` — the read the page cannot stand without (the fills) — goes `FIRST_WAIT_MS` at the latest, whatever the other
 *   tabs do: a terminal, a desk and a screener open beside it hold the room for good, and the venue is kept by the page's
 *   own reader (its budget, its pause), not by this wait. Only the journal's own minute of silence holds it longer.
 * - `most` — any other read someone waits on (the orders, the funding, a card's candles) — waits for room no longer than
 *   that, then goes, so tabs that trade without pause can never hold it off for good; but it gives way to trading: past
 *   the bound it goes only while all tabs together, it counted in, stay within `BOUND_ROOM` — the page's budget less what a
 *   terminal's lists keep; nearer the venue's ceiling it waits on and the page says trading goes first. The journal's own
 *   minute of silence and a pause the venue set are waited out whole.
 *
 * A read that finds the venue busy holds the journal `BUSY_HOLD_MS` and is asked once more after it — `first` is not: the
 * page says it could not read, and the person reads again.
 */
export async function readAfterTrading(read: () => Promise<unknown>, weight: number, how: Readonly<{ background?: boolean; first?: boolean; most?: number }>, state: PaceState, deps: PaceDeps): Promise<unknown> {
  const most = how.most ?? (how.first ? FIRST_WAIT_MS : Infinity);
  for (let tries = 0; ; tries += 1) {
    /* How long this read has waited for room — not counting a hold or a pause it waited out. */
    let roomSince: number | null = null;
    let waited = false;
    for (;;) {
      const at = deps.now();
      const load = deps.load();
      const wait = journalWait(load, state.log.spent(at), weight, state.heldUntil, at, !!how.background);
      if (wait <= 0) break;
      /* The venue's pause the page's own reader waits out for the fills itself: they wait only their own hold here. */
      const silent = at < state.heldUntil || (!how.first && (load?.pausedFor ?? 0) > 0);
      if (silent) roomSince = null;
      else {
        roomSince ??= at;
        const nearCeiling = !how.first && !!load && load.spent + weight > BOUND_ROOM;
        if (at - roomSince >= most && !nearCeiling) break;
      }
      if (!waited && !how.background) {
        waited = true;
        if ((state.waiting += 1) === 1) deps.onWaiting?.(true);
      }
      await deps.pause(Math.min(wait, 1_000));
    }
    if (waited && (state.waiting -= 1) === 0) deps.onWaiting?.(false);
    state.log.add(deps.now(), weight);
    try {
      return await read();
    } catch (error) {
      if (!busyOf(error, deps.load())) throw error;
      state.heldUntil = deps.now() + BUSY_HOLD_MS;
      if (tries > 0 || how.first) throw error;
    }
  }
}
