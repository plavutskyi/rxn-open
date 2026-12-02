/**
 * The screener's reads of the venue's candles give way to trading. Every tab of RXN in one browser shares one
 * minute of Hyperliquid's weight (`lib/market/info.ts`: 1 200 a minute for an address, a budget of 900 for the tabs' lists),
 * and a terminal or a desk open beside the screener must never wait on a list because the screener read candles. So a
 * read of the screener goes only when:
 *
 * - **no pause** after a 429 is running — it waits the pause out and a little more, never asks into it;
 * - **the tabs together** have spent under `ROOM` the last minute, its weight counted in — well under the page's budget,
 *   so the lists and the trading code always have room;
 * - **its own share** stays under `SHARE` a minute — and under half that for the reads in the background (markets not on
 *   screen) while another tab is reading too: that tab is a terminal, a desk, or another page that trades.
 * - **the tiles on screen** always find room: the background stops `FOR_SCREEN` short of the share and `SCREEN_ROOM` short
 *   of the room, so a pick opened after a minute of reading in the background fills at once.
 *
 * Otherwise it waits and looks again. Pure, on a clock it is given: tested by `movers.test.mjs`.
 */

/** The weight all tabs may have spent the last minute for a read of the screener to go: of the page's budget of 900. */
export const ROOM = 650;
/** The screener's own weight a minute at most: about 25 reads of a day of 5-minute candles. */
export const SHARE = 600;
/** What the background leaves of its share and of the room to the tiles on screen: about six reads. */
export const FOR_SCREEN = 150;
export const SCREEN_ROOM = 150;
/** How long a read that found no room waits before it looks again. */
export const LOOK_AGAIN_MS = 5_000;
/** After a pause or a 429, how much longer the screener waits than the pause itself. */
export const AFTER_PAUSE_MS = 5_000;
/** How long the screener stops after a 429 of its own. */
export const BUSY_HOLD_MS = 60_000;

const MINUTE = 61_000;

export type Load = Readonly<{
  /** Weight all tabs spent the last minute, as the page's reader knows it. */
  spent: number;
  /** How long the venue's pause has left, ms. */
  pausedFor: number;
  /** How many other tabs of this browser read the venue: a terminal, a desk, another page that trades. */
  peers: number;
}>;

/** The screener's own reads the last minute: when, and their weight. */
export class OwnLog {
  private log: (readonly [number, number])[] = [];

  add(at: number, weight: number): void {
    this.log.push([at, weight]);
  }

  /** Weight spent the last minute before `now`. */
  spent(now: number): number {
    this.log = this.log.filter(([at]) => now - at < MINUTE);
    return this.log.reduce((sum, [, w]) => sum + w, 0);
  }
}

/**
 * How long the next read of `weight` waits: 0 — it goes now. `background` — a market not on screen; `held` — the
 * screener's own hold after a 429, until when.
 */
export function waitFor(load: Load | null, mine: number, weight: number, background: boolean, held: number, now: number): number {
  if (now < held) return held - now;
  if (!load) return 0;
  if (load.pausedFor > 0) return load.pausedFor + AFTER_PAUSE_MS;
  const share = !background ? SHARE : load.peers > 0 ? SHARE / 2 : SHARE - FOR_SCREEN;
  const room = background ? ROOM - SCREEN_ROOM : ROOM;
  if (mine + weight > share) return LOOK_AGAIN_MS;
  if (load.spent + weight > room) return LOOK_AGAIN_MS;
  return 0;
}

/** Hyperliquid's weight of a candle read: 20, one more for each 60 candles asked. */
export const candleWeight = (spanMs: number, periodMs: number): number => 20 + Math.floor(Math.min(spanMs / periodMs, 5_000) / 60);
