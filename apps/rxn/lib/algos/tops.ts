/**
 * Each market's best bid and ask and its levels, from the page's one socket (`chartFeed`), held while a run of RXN's own
 * trades there: a child's limit is counted from the middle of the book as it is when the child goes, not from a price a
 * minute old. Held by count — two runs on one market share one subscription, and the last to end lets it go. Only
 * prices the page hears live are given (`top-book.ts`, `prices.ts`): with the socket down there is none, back up there is
 * none until the first book heard since. A book quiet for a while is read once over the info API: the venue's own book
 * vouches for it, or replaces it — a stream the venue stopped sending, or a connection dead without a close, is never
 * taken for a still book, and a book neither heard nor vouched for ages out.
 */

import { chartFeed } from '../chart/feed.ts';
import { chartSocket } from '../chart/socket.ts';
import { parseBook } from '../book/book.ts';
import { INFO_URL } from '../market/hyperliquid.ts';
import { hlFetchTick } from '../market/info.ts';
import { useMarket } from '../market/store.ts';
import { liveMark, liveMid } from './prices.ts';
import { createTops, type TopLevels, type TopSnapshot } from './top-book.ts';

/** A market's whole book read once over the info API — the venue's own answer, never one kept. */
async function bookRead(coin: string): Promise<TopSnapshot | null> {
  const res = await hlFetchTick(INFO_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'l2Book', coin }), cache: 'no-store', signal: AbortSignal.timeout(3_000) });
  if (!res.ok) return null;
  const book = parseBook(await res.json());
  if (!book || book.coin !== coin || !book.time) return null;
  return { bid: book.bids[0]?.price ?? null, ask: book.asks[0]?.price ?? null, levels: { bids: book.bids.map((l) => [l.price, l.size] as const), asks: book.asks.map((l) => [l.price, l.size] as const) }, time: book.time };
}

const tops = createTops({
  holdBook: (coin, listener) => chartFeed().holdBook(coin, 'full', listener),
  /* The feed's socket is the page's one (`chartSocket`): its drop is heard here as the book feed hears it. */
  onSocketDown: (listener) => chartSocket().onState((state) => void (state === 'down' && listener())),
  /* A quiet market's book (HIP-3) may not change for minutes, and the socket's words say nothing of one book's stream: a
     quiet book is vouched for by the venue's own, read over the info API. */
  snapshot: bookRead,
  now: () => Date.now(),
});

/** Hold a market's book; the returned call lets it go once. */
export function holdTop(coin: string): () => void {
  return tops.hold(coin);
}

/** The middle of the book now: the held book's while heard live, else — not held — the market data's; none while the socket is down. */
export function topMid(coin: string): number | null {
  const top = tops.top(coin);
  const market = useMarket.getState();
  return liveMid({ socketUp: chartFeed().socketUp(), bid: top?.bid ?? null, ask: top?.ask ?? null, held: Boolean(top), heardAt: top?.heardAt ?? null, now: Date.now(), dataMid: market.mids[coin] ?? market.ctx[coin]?.midPx ?? null });
}

/** The mark a trigger fires on, from the market data: live only for the market the page follows, with the socket up. */
export function topMark(coin: string): number | null {
  const market = useMarket.getState();
  return liveMark({ socketUp: chartFeed().socketUp(), coin, followed: market.coin, dataMark: market.ctx[coin]?.markPx ?? null });
}

/** The held book's levels, for the paper's walk of it: none while not heard live. */
export function topLevels(coin: string): TopLevels | null {
  return tops.top(coin)?.levels ?? null;
}
