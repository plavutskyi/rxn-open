/**
 * The two browser parts the desk's windows speak through, each behind a small door so the tests hand in their
 * own: a channel every page of the site hears (`BroadcastChannel`), and a lock only one page holds at a time — the leader
 * (Web Locks). A page whose browser has neither simply stands alone. No React here.
 */

export type Bus = Readonly<{
  post: (message: unknown) => void;
  listen: (listener: (message: unknown) => void) => () => void;
  close: () => void;
}>;

/**
 * A lock held by one page at a time. `hold` waits for it and calls `granted` with a release; `steal` takes it from the
 * page that holds it, which hears `lost`. The returned stop gives it up (or stops waiting).
 */
export type Locks = Readonly<{
  hold: (name: string, granted: () => void, lost?: () => void, options?: Readonly<{ steal?: boolean }>) => () => void;
}>;

/** The site's channel of this name, or null where the browser has none. */
export function browserBus(name: string): Bus | null {
  if (typeof BroadcastChannel === 'undefined') return null;
  let channel: BroadcastChannel;
  try {
    channel = new BroadcastChannel(name);
  } catch {
    return null;
  }
  const listeners = new Set<(message: unknown) => void>();
  channel.onmessage = (event: MessageEvent) => {
    for (const listener of [...listeners]) listener(event.data);
  };
  return {
    post: (message) => {
      try {
        channel.postMessage(message);
      } catch {
        // A message the channel cannot copy, or a channel closed with the page: nothing to say it to.
      }
    },
    listen: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    close: () => {
      listeners.clear();
      try {
        channel.close();
      } catch {
        // Closed already.
      }
    },
  };
}

type LockManager = { request: (name: string, options: { steal?: boolean; signal?: AbortSignal }, run: () => Promise<void>) => Promise<void> };

/** The browser's Web Locks, or null where it has none. A lock is let go by itself when its page closes. */
export function browserLocks(): Locks | null {
  const locks = typeof navigator === 'undefined' ? undefined : (navigator as Navigator & { locks?: LockManager }).locks;
  if (!locks || typeof locks.request !== 'function') return null;
  return {
    hold: (name, granted, lost, options = {}) => {
      const abort = new AbortController();
      let release: (() => void) | null = null;
      let done = false;
      const held = new Promise<void>((resolve) => (release = resolve));
      locks
        .request(name, options.steal ? { steal: true } : { signal: abort.signal }, () => {
          if (done) return Promise.resolve();
          granted();
          return held;
        })
        .catch(() => {
          // Stolen by another page, or the wait was given up: only a lock that was held is lost.
          if (!done) lost?.();
        });
      return () => {
        done = true;
        abort.abort();
        release?.();
      };
    },
  };
}

/** A page's own id among the pages that share the channel. */
export const pageId = (): string => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
