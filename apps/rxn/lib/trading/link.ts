/**
 * A trade from a link — what RXN's Telegram bot (`apps/rxn-bot`) answers `/long BTC 50 5x` with:
 *
 *   /trade?market=BTC&side=long&margin=50&lev=5
 *
 * It fills the ticket — a market order, the side, the margin in USDC, the leverage — and opens it; it never places
 * anything: the person reviews it and sends it from the ticket, under every rule the ticket keeps (the market's
 * maximum leverage, the consent above 20×, the cost guard). It is taken only on the market the link names — never on another one
 * the page falls back to.
 *
 * A whole order (`ticket-link.ts`) — what an agent's preview links to from RXN's MCP servers: the type, one size,
 * a limit's price or a stop's trigger, the take-profit and stop-loss, the margin mode — fills every field of the ticket the
 * same way, and only its fields: the ticket prices the order again on the live market, and the person sends it. Only in
 * a build with the hosted MCP server (`RXN_MCP_HOSTED`, `lib/network.ts`): elsewhere such a link fills nothing — the page
 * opens on its market — and is never taken for the bot's market order.
 *
 * Whatever the link, the ticket it filled says «Filled from a link» and its first order is reviewed before it goes — with
 * one-click on, with the gear's review off, from the book, the chart or a key (`sendsAtOnce`, `form-store.ts`): a link is
 * someone else's words, and the person reads them once before an order of theirs goes.
 *
 * And «Connect Telegram»: the bot's address with the account's public address; the bot answers with a one-time code and
 * Telegram (`t.me/<bot>?start=<code>`). No signature: the address is public, and so is all the bot reads.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { coinFromQuery, dexOf, type Asset } from '../market/hyperliquid.ts';
import { zoneQuery } from '../monitor/zone.ts';
import { MCP_HOSTED } from '../network.ts';
import type { TicketForm } from './form.ts';
import { LINK_PARAMS, ORDER_PARAMS, orderFromLink, type LinkOrder } from './ticket-link.ts';

/** The query's names — the first four the same in the bot (`apps/rxn-bot/src/links.ts`); the rest a whole order's. */
export { LINK_PARAMS };

export type LinkTrade = Readonly<{
  /** The market as the link writes it; the page matches it to the venue's list. */
  market: string;
  side: 'long' | 'short';
  /** USDC of margin, as the ticket's amount takes it; null — not said. */
  margin: string | null;
  /** Null — not said: the ticket's own default. */
  leverage: number | null;
  /** A whole order: every field of the ticket it names. Absent — the bot's market order. */
  order?: LinkOrder;
  /** The bot's market order in this margin mode: the only word it carries beyond the bot's own. Absent — the ticket's. */
  mode?: 'isolated' | 'cross';
}>;

const MARGIN = /^\d{1,7}(\.\d{1,2})?$/;
const LEVERAGE = /^\d{1,3}$/;

/**
 * The trade a link asks for; null unless it names a market and a side. For the bot's link, a margin or leverage that is
 * not one is left out; a whole order is read whole or not at all (`orderFromLink`), its leverage with it — and only where
 * `wholeOrders` (the build's `RXN_MCP_HOSTED`): elsewhere a link that names one asks for nothing. A margin mode beside the
 * bot's own words alone is the bot's market order in that mode, in every build: the event page's perp hedge says
 * «isolated» so the most it can lose is its margin.
 */
export function tradeFromLink(search: string, wholeOrders: boolean = MCP_HOSTED): LinkTrade | null {
  const params = new URLSearchParams(search);
  const market = params.get(LINK_PARAMS.market)?.trim();
  const side = params.get(LINK_PARAMS.side);
  if (!market || (side !== 'long' && side !== 'short')) return null;
  const order = orderFromLink(params);
  if (order === 'invalid') return null;
  const modeOnly = order !== null && !wholeOrders && ORDER_PARAMS.every((name) => name === LINK_PARAMS.mode || !params.has(name));
  if (order !== null && !wholeOrders && !modeOnly) return null;
  const whole = modeOnly ? null : order;
  const margin = params.get(LINK_PARAMS.margin)?.trim() ?? '';
  const leverage = params.get(LINK_PARAMS.leverage)?.trim() ?? '';
  const lev = LEVERAGE.test(leverage) ? Number(leverage) : Number.NaN;
  const levOk = Number.isInteger(lev) && lev >= 1 && lev <= 100;
  if (whole && params.has(LINK_PARAMS.leverage) && !levOk) return null;
  return {
    market,
    side,
    margin: whole ? (whole.size?.unit === 'margin' ? whole.size.amount : null) : MARGIN.test(margin) && Number(margin) > 0 ? margin : null,
    leverage: levOk ? lev : null,
    ...(whole ? { order: whole } : {}),
    ...(modeOnly && order?.mode ? { mode: order.mode } : {}),
  };
}

/** The ticket's fields for a whole order: each one the link names, and the ones it leaves out cleared. */
function orderPatch(order: LinkOrder, leverage: number | null): Partial<TicketForm> {
  return {
    kind: order.type,
    tif: order.postOnly ? 'Alo' : 'Gtc',
    stopMarket: true,
    unit: order.size?.unit ?? 'margin',
    ...(order.size ? { amount: order.size.amount } : {}),
    price: order.type === 'limit' ? (order.price ?? '') : '',
    trigger: order.type === 'stop' ? (order.trigger ?? '') : '',
    tpsl: order.tp !== null || order.sl !== null,
    tp: order.tp ?? '',
    sl: order.sl ?? '',
    reduceOnly: order.reduceOnly,
    ...(leverage !== null ? { leverage } : {}),
    ...(order.mode ? { margin: order.mode } : {}),
  };
}

/** What the page knows of the markets, as the market store keeps it. */
export type LinkMarkets = Readonly<{ coin: string; assets: readonly Asset[] | null; known: Readonly<Record<string, Asset>>; dexes: readonly string[] }>;

/**
 * What to do with a trade from a link, now: wait (the markets, or the link's HIP-3 dex, not read yet, or the page not yet
 * on the link's market); drop it (the venue lists no such market — the page falls back to BTC, and a trade meant for
 * another market must not land there); or fill the ticket — a market order with the margin and leverage said, or the
 * whole order a link names.
 */
export function linkStep(trade: LinkTrade, markets: LinkMarkets): Readonly<{ kind: 'wait' }> | Readonly<{ kind: 'drop' }> | Readonly<{ kind: 'fill'; side: LinkTrade['side']; patch: Partial<TicketForm> }> {
  const dex = dexOf(trade.market).toLowerCase();
  if (!markets.assets || (dex !== '' && !markets.dexes.includes(dex))) return { kind: 'wait' };
  const wanted = coinFromQuery(trade.market, Object.values(markets.known));
  if (!wanted) return { kind: 'drop' };
  if (markets.coin !== wanted) return { kind: 'wait' };
  return {
    kind: 'fill',
    side: trade.side,
    patch: trade.order ? orderPatch(trade.order, trade.leverage) : { kind: 'market', unit: 'margin', reduceOnly: false, ...(trade.margin !== null ? { amount: trade.margin } : {}), ...(trade.leverage !== null ? { leverage: trade.leverage } : {}), ...(trade.mode ? { margin: trade.mode } : {}) },
  };
}

/**
 * Whether a send may skip its review: `quick` — the person chose so (one-click on, or the gear's «Confirm before an order»
 * off) — and the ticket not filled from a link since its last send. The first order a link filled is always reviewed.
 */
export function sendsAtOnce(quick: boolean, fromLink: boolean): boolean {
  return quick && !fromLink;
}

/** The page's address without the trade — the market stays — so a reload or a copied link does not fill the ticket again. */
export function withoutTrade(href: string): string {
  const url = new URL(href);
  for (const key of [LINK_PARAMS.side, LINK_PARAMS.margin, LINK_PARAMS.leverage, ...ORDER_PARAMS]) url.searchParams.delete(key);
  return url.toString();
}

/**
 * «Connect Telegram»: the bot's `/connect` with the account's address; null when the build names no bot (the button is not
 * drawn). `zone` — the device's (`deviceZone()` of `lib/monitor/zone.ts`): `&tz=` for the Monitor's quiet hours.
 */
export function telegramConnectUrl(bot: string | undefined, address: string, zone: string | null = null): string | null {
  if (!bot || !/^0x[0-9a-fA-F]{40}$/.test(address)) return null;
  try {
    const url = new URL(bot);
    if (url.protocol !== 'https:' || url.search || url.hash) return null;
    return `${url.origin}${url.pathname.replace(/\/+$/, '')}/connect?address=${address.toLowerCase()}${zoneQuery(zone)}`;
  } catch {
    return null;
  }
}
