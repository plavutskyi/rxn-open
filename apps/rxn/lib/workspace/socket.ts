import { openChartSocketWith } from '../chart/socket.ts';
import { openWebSocket } from '../market/early.ts';
import { openMarketSocketWith } from '../market/feed.ts';
import { browserBus, browserLocks, pageId } from './bus.ts';
import { Hub, HUB_CHANNEL } from './hub.ts';

/**
 * The desk's pages share one socket to Hyperliquid (`hub.ts`): the desk and each window out on another monitor
 * hand their chart socket and their market feed the hub's way to open one, before either starts. Called once per page.
 */

let hub: Hub | null = null;
let shared = false;

export function deskHub(): Hub {
  // The hub's line is the socket the page's first script already opened, when it did (`early.ts`); inside RXN Desktop,
  // the desktop's own tunnel.
  hub ??= new Hub({ bus: browserBus(HUB_CHANNEL), locks: browserLocks(), open: (url) => openWebSocket(url) as never, me: pageId() });
  return hub;
}

/** Every socket of this page to the venue goes through the hub from now on. */
export function shareSockets(): Hub {
  const h = deskHub();
  if (shared) return h;
  shared = true;
  const open = (url: string) => h.open(url);
  openChartSocketWith(open);
  openMarketSocketWith(open);
  // The page going: its lock and its line are handed on at once, not when the browser gets round to it.
  if (typeof window !== 'undefined') window.addEventListener('pagehide', () => h.dispose(), { once: true });
  return h;
}
