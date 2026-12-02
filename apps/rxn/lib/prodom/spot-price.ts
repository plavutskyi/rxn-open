import { freshness } from '../../engine/prodom.ts';
import { proFeeds } from './feed.ts';
import { spotMidNow } from './day-start.ts';

/**
 * A spot pair's price now for spot's day on the desk, the same for the live account and Demo: the best bid of a book on
 * the page that still speaks (`freshness` — a silent or dropped book tells nothing of the price now), else the pair's
 * middle from the venue's list of every middle (`spotMidNow`: undefined — not read yet or too old, null — no middle).
 */
export function freshBid(coin: string, now: number = Date.now()): number | null {
  const view = proFeeds().read(coin);
  if (!view || freshness({ socketUp: view.socketUp, lastAt: view.lastAt, now }).state !== 'live') return null;
  return view.bids[0]?.price ?? null;
}

export { spotMidNow };
