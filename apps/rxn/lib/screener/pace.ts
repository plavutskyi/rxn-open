/**
 * The pace of the screener's own reads of the venue: a few at once, then a steady number a minute — far under the
 * weight Hyperliquid allows an address, so the chart, the book and the lists always have room. A busy answer (429)
 * holds every read for a while. Pure, on a clock it is given: tested by `pace.test.mjs`.
 */
export class Pace {
  private readonly perMinute: number;
  private readonly atOnce: number;
  private readonly clock: () => number;
  private tokens: number;
  private at: number;
  private heldUntil = 0;

  constructor(perMinute: number, atOnce: number, clock: () => number = Date.now) {
    this.perMinute = perMinute;
    this.atOnce = atOnce;
    this.clock = clock;
    this.tokens = atOnce;
    this.at = clock();
  }

  private refill(now: number): void {
    this.tokens = Math.min(this.atOnce, this.tokens + ((now - this.at) / 60_000) * this.perMinute);
    this.at = now;
  }

  /** Takes a read's turn: 0 when it may go now, otherwise how many milliseconds until it may. */
  take(): number {
    const now = this.clock();
    if (now < this.heldUntil) return this.heldUntil - now;
    this.refill(now);
    if (this.tokens >= 1) {
      this.tokens -= 1;
      return 0;
    }
    return Math.ceil(((1 - this.tokens) / this.perMinute) * 60_000);
  }

  /** Nothing saved up: the next read waits its turn (a page that takes over the reads from another starts here). */
  drain(): void {
    this.tokens = 0;
    this.at = Math.max(this.clock(), this.heldUntil);
  }

  /** The venue said it is busy: no read for this long, and none saved up meanwhile. */
  hold(ms: number): void {
    const now = this.clock();
    this.heldUntil = Math.max(this.heldUntil, now + ms);
    this.tokens = 0;
    this.at = this.heldUntil;
  }
}
