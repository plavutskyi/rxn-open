/**
 * Each market's best bid and ask and its levels while a run of RXN's own trades there, kept only as long as they are
 * live: a child's limit is counted from the middle of the book as it is when the child goes — never from a book the page
 * stopped hearing.
 *
 * - **Held by count** — two runs on one market share one hold, and the last to end lets it go.
 * - **Only what came after the hold**: the book the feed already had when the hold began (it hands it at once) is not
 *   taken — it may be the last one heard before the socket went quiet. The first book heard after it is.
 * - **The socket down**: what was held is forgotten at once. Back up, there is no price until the first whole book heard
 *   since (`BookView.down` false again) — never the last one from before the drop, whatever the market did meanwhile.
 * - **A book quiet for a while** — a quiet market's book may not change for minutes (a HIP-3 market), or the venue may
 *   have dropped that one subscription, or the connection died on the way without a close: the socket's own words say
 *   nothing of one book's stream. A book quiet for `TOP_CONFIRM_MS` is read once over the info API (`snapshot`): the
 *   venue's book as new as the one held and its best prices the same — the held book is vouched for; newer and
 *   different — the stream missed a change, and the venue's book is held instead. A read behind the venue's clock by
 *   more than `TOP_READ_LAG_MS` (an info node that lags) vouches for nothing: the venue's clock is told by the book's own
 *   stream — the time each book it sent carries against when the page heard it. A book neither heard nor vouched for in
 *   `TOP_QUIET_MS` is no price (`prices.ts`).
 *
 * No page here: the hold, the socket's word, the read and the clock come in (`tops.ts` gives the page's; `node --test`
 * the page's own socket and book feed over a made-up connection). Relative imports only.
 */

import type { BookView } from '../book/feed.ts';

/** A held book neither heard nor vouched for this long is no price. */
export const TOP_QUIET_MS = 20_000;
/** A held book quiet this long is read once over the info API to vouch for it. */
export const TOP_CONFIRM_MS = 10_000;
/** A read not answered, or not taken, is asked again no sooner than this. */
export const TOP_READ_EVERY_MS = 5_000;
/** A read whose book is behind the venue's clock by more than this is a node that lags: it vouches for nothing. */
export const TOP_READ_LAG_MS = 3_000;

export type TopLevels = Readonly<{ bids: readonly (readonly [number, number])[]; asks: readonly (readonly [number, number])[] }>;

/** A market's held book as the run reads it: its best prices and levels, and when this page last heard it (null — not since the hold or the drop). */
export type HeldTop = Readonly<{ bid: number | null; ask: number | null; levels: TopLevels | null; heardAt: number | null }>;

/** A market's whole book read over the info API: its best prices, its levels, and its own time on the venue's clock. */
export type TopSnapshot = Readonly<{ bid: number | null; ask: number | null; levels: TopLevels; time: number }>;

export type TopDeps = Readonly<{
  /** Hold a market's whole book on the page's socket; the listener hears the book the feed has at once, then every change. */
  holdBook: (coin: string, listener: (view: BookView) => void) => () => void;
  /** Told each time the socket goes down; returns the stop. */
  onSocketDown: (listener: () => void) => () => void;
  /** A market's whole book read once over the info API; null — not read. */
  snapshot: (coin: string) => Promise<TopSnapshot | null>;
  now: () => number;
}>;

type Top = {
  bid: number | null;
  ask: number | null;
  levels: TopLevels | null;
  /** When the held book was last heard on this page: its stream, or a read that replaced it. */
  heardAt: number | null;
  /** When the held book was last known to be the venue's: heard, or vouched for by a read. */
  vouchedAt: number | null;
  /** The held book's own time on the venue's clock. */
  time: number;
  /** How far this page's clock is ahead of the venue's, by the book's own stream: the least seen (null — not heard yet). */
  ahead: number | null;
  /** When a read was last asked, and whether one is on its way. */
  askedAt: number;
  asking: boolean;
  release: () => void;
  holders: number;
};

export function createTops(deps: TopDeps) {
  const tops = new Map<string, Top>();
  let watching = false;
  /** Counts the socket's drops: a read asked before one is not taken after it. */
  let drops = 0;

  /* The socket down: nothing held is known now. */
  const forget = () => {
    drops += 1;
    for (const top of tops.values()) {
      top.bid = null;
      top.ask = null;
      top.levels = null;
      top.heardAt = null;
      top.vouchedAt = null;
      top.time = 0;
    }
  };

  /** One read of the venue's book for a held book gone quiet: vouched for, or replaced by the newer one. */
  const confirm = (coin: string, t: Top, now: number) => {
    if (t.asking) return;
    t.asking = true;
    t.askedAt = now;
    const drop = drops;
    const heard = t.heardAt;
    deps
      .snapshot(coin)
      .catch(() => null)
      .then((read) => {
        t.asking = false;
        /* Let go, dropped, or heard on its stream meanwhile: the read says nothing the page does not know. */
        if (!read || tops.get(coin) !== t || drop !== drops || t.heardAt !== heard || t.heardAt === null || t.ahead === null) return;
        const at = deps.now();
        /* Behind the venue's clock — an info node that lags — or older than the book held: it vouches for nothing. */
        const behind = at - t.ahead - read.time;
        if (behind > TOP_READ_LAG_MS || read.time < t.time) return;
        if (read.bid === t.bid && read.ask === t.ask) {
          t.vouchedAt = at - Math.max(0, behind);
          return;
        }
        if (read.time === t.time) return;
        t.bid = read.bid;
        t.ask = read.ask;
        t.levels = read.levels;
        t.time = read.time;
        t.heardAt = at - Math.max(0, behind);
        t.vouchedAt = t.heardAt;
      });
  };

  return {
    /** Hold a market's book; the returned call lets it go once. */
    hold(coin: string): () => void {
      if (!watching) {
        watching = true;
        deps.onSocketDown(forget);
      }
      let entry = tops.get(coin);
      if (!entry) {
        const fresh: Top = { bid: null, ask: null, levels: null, heardAt: null, vouchedAt: null, time: 0, ahead: null, askedAt: -Infinity, asking: false, release: () => {}, holders: 0 };
        /* The book the feed hands at once, inside the hold itself, is not one heard now. */
        let handing = true;
        fresh.release = deps.holdBook(coin, (view) => {
          if (handing || view.down) return;
          const sent = Math.max(view.depthAt ?? 0, view.top?.time ?? 0);
          const now = deps.now();
          fresh.bid = view.top?.bid?.price ?? view.book.bids[0]?.price ?? null;
          fresh.ask = view.top?.ask?.price ?? view.book.asks[0]?.price ?? null;
          fresh.levels = { bids: view.book.bids.map((l) => [l.price, l.size] as const), asks: view.book.asks.map((l) => [l.price, l.size] as const) };
          fresh.time = Math.max(sent, fresh.time);
          if (sent > 0) fresh.ahead = fresh.ahead === null ? now - sent : Math.min(fresh.ahead, now - sent);
          fresh.heardAt = now;
          fresh.vouchedAt = now;
        });
        handing = false;
        tops.set(coin, fresh);
        entry = fresh;
      }
      entry.holders += 1;
      let gone = false;
      return () => {
        if (gone) return;
        gone = true;
        const now = tops.get(coin);
        if (!now) return;
        now.holders -= 1;
        if (now.holders <= 0) {
          now.release();
          tops.delete(coin);
        }
      };
    },
    /**
     * The held book of a market as it stands, or null: not held. `heardAt` — the last moment it is known to be the book:
     * when it was heard, or later, vouched for by a read of the venue's book (a drop forgets the book).
     */
    top(coin: string): HeldTop | null {
      const t = tops.get(coin);
      if (!t) return null;
      let heardAt = t.heardAt;
      if (heardAt !== null) {
        const now = deps.now();
        heardAt = Math.max(heardAt, t.vouchedAt ?? heardAt);
        if (now - heardAt >= TOP_CONFIRM_MS && now - t.askedAt >= TOP_READ_EVERY_MS) confirm(coin, t, now);
      }
      return { bid: t.bid, ask: t.ask, levels: t.levels, heardAt };
    },
  };
}
