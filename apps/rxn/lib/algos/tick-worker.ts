/**
 * The beat of RXN's own TWAP and trailing stop (`store.ts`): a message every `every` milliseconds, from a worker. A tab
 * out of sight has its own timers slowed by the browser, down to once a minute; a worker's timer is not slowed so — so a
 * run's parts go at their own times in the background too. It only beats: every order and every read stays the page's.
 *
 * The page's policy allows a worker from this site's own files (`worker-src 'self'`), not from a blob: this file is it.
 */

type Beat = { onmessage: ((event: { data: unknown }) => void) | null; postMessage(message: unknown): void };

const scope = self as unknown as Beat;
let timer: ReturnType<typeof setInterval> | null = null;

scope.onmessage = (event) => {
  const every = Number((event.data as { every?: unknown } | null)?.every);
  if (timer !== null) clearInterval(timer);
  timer = Number.isFinite(every) && every > 0 ? setInterval(() => scope.postMessage(0), every) : null;
};
