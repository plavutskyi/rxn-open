/**
 * «Stop copy», the same steps in Demo and with real money — each step told by what is read again, never by what a
 * step answered of itself:
 *
 * 1. **Its grid stopped** by its own store: its orders taken off. The copy counts as stopped only once its store says
 *    it is over and none of its orders is left resting (`over`, the venue's list read again between looks) — within
 *    `COPY_STOP.overMs`; not so — it did not stop, said so, and nothing is closed (an order of it still resting could
 *    open again what a close took).
 * 2. **Its position read again, and its own part of it** (`engine/copy-held.ts` `copyPart`): the copy's coins are what
 *    its own orders filled (`own`) — never more than its market holds, and only on its own side. What the market holds
 *    beyond them is not the copy's to close: it is never closed here, and is said as what stays open — never as whose it
 *    is, which no fill tells. Nothing of the copy's held — stopped, nothing to close (a close asked of nothing is refused
 *    by the venue, and that refusal is never «still open»). Its own part read again until it is known, within
 *    `COPY_STOP.closeMs` (one failed read of the fills is not «nothing»); still not known — nothing is closed, and what
 *    the market holds is said as not known to be the copy's.
 * 3. **Its own coins closed at the market**, reduce-only, on its side and no more — and the position read again until
 *    the copy's part of it is gone or `COPY_STOP.closeMs` passes (`copyLeft`): a paper close fills on the market's next
 *    price, a close with real money may fill only in part. Gone — stopped and closed. Not gone — stopped, its orders off,
 *    and what is left of the copy said in coins and side, so the person sees what to close; not read — said so.
 *
 * A copy whose grid ended on its own — its loss limit, an end of its range, a trade of the person's on its market — is
 * closed by the same steps with nothing to stop (`endedHands`): only its own coins, only once asked.
 *
 * Pure: its hands are handed in (`StopHands`), so the tests run it on a made-up venue and a made-up clock.
 * Relative imports only: `node --test` imports this module directly.
 */

import { copyLeft, copyPart } from '../../engine/copy-held.ts';

/** What «Stop copy» needs of the copy's grid and its market, in Demo or with real money. */
export type StopHands = Readonly<{
  /** Its grid stopped by its own store: its orders taken off. */
  stop(): Promise<unknown> | unknown;
  /** Over by its store, and none of its orders resting as last read. */
  over(): boolean;
  /** The venue's orders and the account read again (Demo: the paper is in the page; nothing to read). */
  reread(): Promise<unknown>;
  /** What its market holds now as last read: signed coins, 0 — nothing; null — not read. */
  held(): number | null;
  /**
   * What the copy holds of its own once its grid is over: signed coins — from the venue's fills of its orders with real
   * money (`engine/copy-held.ts`), from its paper slots in Demo; null — not known (read again within `closeMs`).
   */
  own(): Promise<number | null> | number | null;
  /**
   * That many coins of its market's position closed at the market, reduce-only, on that side only; absent — this build
   * cannot close here. Its answer is not trusted: the position is read again.
   */
  close?: (coins: number, side: 'long' | 'short') => Promise<unknown> | unknown;
  pause(ms: number): Promise<void>;
  now(): number;
}>;

/** How long «Stop copy» waits for its grid to be over, and then for its own coins and its close to show; how often it looks. */
export const COPY_STOP = { overMs: 30_000, closeMs: 20_000, everyMs: 1_000 } as const;

/** Coins closer to zero than this are no position: sizes come from strings of at most 8 decimals. */
const FLAT_EPS = 1e-9;

/**
 * - `stopped` — over, nothing of the copy's left, nothing else on its market;
 * - `stoppedOther` — over, nothing of the copy's left, and its market still holds a position that was not the copy's;
 * - `stoppedOpen` — over, but some of the copy's coins are still open (`left`);
 * - `stoppedUnknown` — over, but which part of what its market holds is the copy's could not be read: nothing closed;
 * - `stoppedUnread` — over, its market not read;
 * - `stopFailed` — not over.
 */
export type CopyStopWords = 'stopped' | 'stoppedOther' | 'stoppedOpen' | 'stoppedUnknown' | 'stoppedUnread' | 'stopFailed';

/**
 * What «Stop copy» came to: `stopped` — its grid over and none of its orders resting; `left` — what is left of the
 * copy's own coins after it, read again (0 — nothing; null — not read or not known); `other` — what its market holds that
 * is not the copy's, signed (0 — nothing; null — not read or not known); `held` — what its market held when the copy's
 * part was looked at (null — not read); `closed` — a close of the copy's coins was sent and its part then read gone; and
 * the words the page says.
 */
export type CopyStopped = Readonly<{ stopped: boolean; left: number | null; other: number | null; held: number | null; closed: boolean; words: CopyStopWords }>;

const flat = (v: number | null): boolean => v !== null && Math.abs(v) <= FLAT_EPS;

/** The words of an outcome (`CopyStopWords`). */
export function copyStopWordsOf(out: Pick<CopyStopped, 'stopped' | 'left'> & Partial<Pick<CopyStopped, 'other' | 'held'>>): CopyStopWords {
  if (!out.stopped) return 'stopFailed';
  if (flat(out.left)) return out.other !== undefined && out.other !== null && !flat(out.other) ? 'stoppedOther' : 'stopped';
  if (out.left !== null) return 'stoppedOpen';
  return out.held !== undefined && out.held !== null && !flat(out.held) ? 'stoppedUnknown' : 'stoppedUnread';
}

/** The hands of a copy whose grid already ended: nothing to stop, over as it is — only its own coins to read and close. */
export const endedHands = (hands: Omit<StopHands, 'stop' | 'over'>): StopHands => ({ ...hands, stop: () => undefined, over: () => true });

/** «Stop copy»: its grid stopped and over, its own part of its market read, closed at the market, and read again (`COPY_STOP`). */
export async function stopCopy(hands: StopHands, limits: Readonly<{ overMs: number; closeMs: number; everyMs: number }> = COPY_STOP): Promise<CopyStopped> {
  const done = (stopped: boolean, left: number | null, other: number | null, held: number | null, closed: boolean): CopyStopped => ({
    stopped,
    left,
    other,
    held,
    closed,
    words: copyStopWordsOf({ stopped, left, other, held }),
  });
  await Promise.resolve(hands.stop()).catch(() => undefined);
  const overBy = hands.now() + limits.overMs;
  while (!hands.over()) {
    if (hands.now() >= overBy) return done(false, null, null, null, false);
    await hands.reread().catch(() => undefined);
    if (hands.over()) break;
    await hands.pause(limits.everyMs);
  }
  await hands.reread().catch(() => undefined);
  let before = hands.held();
  if (before === null) return done(true, null, null, null, false);
  if (flat(before)) return done(true, 0, 0, 0, false);
  /* Its own coins read again until they are known: one failed read of the venue's fills is never «nothing to close». */
  const ownBy = hands.now() + limits.closeMs;
  let own = await Promise.resolve(hands.own()).catch(() => null);
  while (own === null && hands.now() < ownBy) {
    await hands.pause(limits.everyMs);
    await hands.reread().catch(() => undefined);
    before = hands.held() ?? before;
    own = await Promise.resolve(hands.own()).catch(() => null);
  }
  if (flat(before)) return done(true, 0, 0, 0, false);
  const part = copyPart(before, own);
  /* Its own part not known: nothing closed — what the market holds is said, never taken for the copy's. */
  if (!part) return done(true, null, null, before, false);
  if (flat(part.mine)) return done(true, 0, part.other, before, false);
  if (!hands.close) return done(true, part.mine, part.other, before, false);
  await Promise.resolve(hands.close(Math.abs(part.mine), part.mine > 0 ? 'long' : 'short')).catch(() => undefined);
  const closeBy = hands.now() + limits.closeMs;
  for (;;) {
    await hands.reread().catch(() => undefined);
    const { left, other } = copyLeft(hands.held(), part);
    if (left !== null && flat(left)) return done(true, 0, other, before, true);
    if (hands.now() >= closeBy) return done(true, left, other, before, false);
    await hands.pause(limits.everyMs);
  }
}
