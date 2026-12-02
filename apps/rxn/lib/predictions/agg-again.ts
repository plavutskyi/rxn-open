/**
 * The AGG account read again after a trade: every part of the page that shows it — the balance card and the ticket's
 * «Max» it cuts, the ticket's old balance line, «Mine»'s positions, the event's own position — reads it at once and again over
 * the next seconds, since AGG may book a fill's money a moment after it says the fill ended. No reload, and no wait for a reader's
 * own clock.
 *
 * Pure: no page in it. Relative imports only: `node --test` imports this module directly.
 */

/**
 * When the account is read again after a trade ends, from that moment: at once, a few seconds later — and twice more, as
 * a trade from the person's own wallet reaches AGG's positions only once the venue's chain books it, which can take tens
 * of seconds. «Mine» and the event's position then show it without a reload.
 */
export const AGAIN_AFTER_MS = [0, 5_000, 15_000, 40_000] as const;

const readers = new Set<() => void>();

/** A part of the page that shows the account: `read` runs whenever a trade ended; the answer lets go. */
export function onAggAccountAgain(read: () => void): () => void {
  readers.add(read);
  return () => void readers.delete(read);
}

/** Every reader now, and again after the pause: the readers there at that moment. */
export function aggAccountAgain(later: (run: () => void, ms: number) => unknown = setTimeout): void {
  const all = () => {
    for (const read of [...readers]) read();
  };
  for (const ms of AGAIN_AFTER_MS) {
    if (ms === 0) all();
    else later(all, ms);
  }
}
