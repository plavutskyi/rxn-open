import { chartFeed } from '../chart/feed.ts';
import { chartSocket } from '../chart/socket.ts';
import { TradeStream } from './stream.ts';

/**
 * The page's trade streams: one per coin, shared by every tape and footprint window of the page, on the page's one
 * socket (`chartFeed`) — the venue's `trades` of a coin are subscribed once, whatever reads them. A stream no window has
 * listened to for a while forgets its trades and leaves this list.
 */

const streams = new Map<string, TradeStream>();

export function tradeStream(coin: string): TradeStream {
  let stream = streams.get(coin);
  if (stream) return stream;
  const feed = chartFeed();
  stream = new TradeStream(coin, {
    hold: (c, listener) => feed.holdTrades(c, listener),
    recent: (c) => feed.recentTrades(c),
    onState: (listener) => chartSocket().onState(listener),
    now: () => Date.now(),
    setTimer: (run, ms) => setTimeout(run, ms),
    clearTimer: (timer) => clearTimeout(timer as ReturnType<typeof setTimeout>),
  });
  const own = stream;
  own.onForget = () => {
    if (streams.get(coin) === own) streams.delete(coin);
  };
  streams.set(coin, own);
  return own;
}

/** The memory every stream of the page holds now, in bytes. */
export function streamBytes(): number {
  let bytes = 0;
  for (const stream of streams.values()) bytes += stream.ring.bytes;
  return bytes;
}
