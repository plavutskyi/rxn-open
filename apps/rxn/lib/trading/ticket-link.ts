/**
 * A whole order in a link to rxn.gg's ticket: what an agent's preview hands the person — the hosted MCP server at
 * rxn.gg/mcp and RXN's MCP package without a key — and what the ticket reads back (`link.ts`):
 *
 *   /trade?market=BTC&side=long&type=limit&price=95000&coins=0.01&sl=93000&tp=99000&lev=5&mode=isolated
 *
 * Only the order's own fields ride on it: the market, the side, the type, one size, the prices, the leverage, the margin
 * mode, post-only and reduce-only — never a figure worked out from them (a fee, a liquidation, a price paid) and never a
 * word of the agent's. The ticket takes nothing else from the link: it fills its fields and prices the order again on the
 * live market, as an order typed by hand; the person reviews it and sends it — the first order from a link always asks
 * them to confirm (`form-store.ts`). A link places nothing.
 *
 * A link that names a whole order is read whole or not at all: a field that is not one, two sizes, a limit without its
 * price, a price beside a market order — and nothing of it is filled, so an order is never taken for another kind.
 *
 * Pure, no imports: `node --test` imports this module directly, and the MCP package bundles it.
 */

/** The query's names. The first four are the Telegram bot's too (`apps/rxn-bot/src/links.ts`). */
export const LINK_PARAMS = {
  market: 'market',
  side: 'side',
  margin: 'margin',
  leverage: 'lev',
  type: 'type',
  coins: 'coins',
  risk: 'risk',
  price: 'price',
  trigger: 'trigger',
  tp: 'tp',
  sl: 'sl',
  mode: 'mode',
  postOnly: 'post',
  reduceOnly: 'reduce',
} as const;

/** The words that make a link a whole order, beyond the bot's market, side, margin and leverage. */
export const ORDER_PARAMS: readonly string[] = [LINK_PARAMS.type, LINK_PARAMS.coins, LINK_PARAMS.risk, LINK_PARAMS.price, LINK_PARAMS.trigger, LINK_PARAMS.tp, LINK_PARAMS.sl, LINK_PARAMS.mode, LINK_PARAMS.postOnly, LINK_PARAMS.reduceOnly];

export type LinkOrderType = 'market' | 'limit' | 'stop';

/** The ticket's amount as a link gives it: dollars put up, coins, or dollars lost at the stop-loss. */
export type LinkSize = Readonly<{ unit: 'margin' | 'coins' | 'risk'; amount: string }>;

export type LinkOrder = Readonly<{
  type: LinkOrderType;
  /** The one size; null — the ticket keeps its own amount. */
  size: LinkSize | null;
  /** A limit's price. */
  price: string | null;
  /** A stop's trigger: it fills at the market once it fires. */
  trigger: string | null;
  tp: string | null;
  sl: string | null;
  /** Null — the ticket's own margin mode. */
  mode: 'isolated' | 'cross' | null;
  postOnly: boolean;
  reduceOnly: boolean;
}>;

/** An order as an agent's tool names it (`lib/reads/read.ts` `orderRequestOf`), its market already the venue's. */
export type LinkableOrder = Readonly<{
  coin: string;
  side: 'long' | 'short';
  type: LinkOrderType;
  tif?: 'Gtc' | 'Ioc' | 'Alo';
  size: Readonly<{ margin: number }> | Readonly<{ coins: number }> | Readonly<{ risk: number }>;
  price?: number | null;
  trigger?: number | null;
  tp?: number | null;
  sl?: number | null;
  reduceOnly?: boolean;
  /** 0 or null — the ticket's own default. */
  leverage?: number | null;
  margin?: 'isolated' | 'cross';
}>;

/** A price or a size as a link writes it: plain digits, at most twelve significant, never an exponent. */
export function linkNumber(value: number): string {
  const text = Number(value.toPrecision(12)).toFixed(12);
  return text.replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
}

/** Dollars as a link writes them: cents, never more than was asked. */
export function linkDollars(value: number): string {
  return (Math.floor(value * 100 + 1e-9) / 100).toFixed(2).replace(/\.00$/, '');
}

/** The link to `site`'s ticket for an order: every field the order names, nothing worked out from them. */
export function ticketLink(site: string, order: LinkableOrder): string {
  const url = new URL('/trade', site);
  const set = (name: string, value: string) => url.searchParams.set(name, value);
  set(LINK_PARAMS.market, order.coin);
  set(LINK_PARAMS.side, order.side);
  set(LINK_PARAMS.type, order.type);
  const size = order.size;
  if ('margin' in size) set(LINK_PARAMS.margin, linkDollars(size.margin));
  else if ('coins' in size) set(LINK_PARAMS.coins, linkNumber(size.coins));
  else set(LINK_PARAMS.risk, linkDollars(size.risk));
  if (order.type === 'limit' && typeof order.price === 'number') set(LINK_PARAMS.price, linkNumber(order.price));
  if (order.type === 'stop' && typeof order.trigger === 'number') set(LINK_PARAMS.trigger, linkNumber(order.trigger));
  /* An order that only reduces carries no take-profit or stop-loss: the ticket would not send them. */
  if (order.reduceOnly !== true && typeof order.tp === 'number') set(LINK_PARAMS.tp, linkNumber(order.tp));
  if (order.reduceOnly !== true && typeof order.sl === 'number') set(LINK_PARAMS.sl, linkNumber(order.sl));
  if (typeof order.leverage === 'number' && order.leverage >= 1) set(LINK_PARAMS.leverage, String(Math.floor(order.leverage)));
  if (order.margin) set(LINK_PARAMS.mode, order.margin);
  if (order.type === 'limit' && order.tif === 'Alo') set(LINK_PARAMS.postOnly, '1');
  if (order.reduceOnly === true) set(LINK_PARAMS.reduceOnly, '1');
  return url.toString();
}

const NUMBER = /^\d{1,12}(\.\d{1,12})?$/;
const DOLLARS = /^\d{1,9}(\.\d{1,2})?$/;
const TYPES: readonly string[] = ['market', 'limit', 'stop'];

/**
 * The order a link names: null — it names none (the bot's link, or a market alone); `'invalid'` — it names one that is not
 * whole or not RXN's, and nothing of it is taken. The leverage is the bot's word and is read with it (`link.ts`).
 */
export function orderFromLink(params: URLSearchParams): LinkOrder | null | 'invalid' {
  if (!ORDER_PARAMS.some((name) => params.has(name))) return null;
  const text = (name: string): string | null => {
    const value = params.get(name);
    return value === null ? null : value.trim();
  };
  const number = (name: string, rule = NUMBER): string | null | 'invalid' => {
    const value = text(name);
    if (value === null) return null;
    return rule.test(value) && Number(value) > 0 ? value : 'invalid';
  };
  const type = text(LINK_PARAMS.type) ?? 'market';
  if (!TYPES.includes(type)) return 'invalid';
  const sizes = [
    ['margin', number(LINK_PARAMS.margin, DOLLARS)],
    ['coins', number(LINK_PARAMS.coins)],
    ['risk', number(LINK_PARAMS.risk, DOLLARS)],
  ] as const;
  const given = sizes.filter(([, value]) => value !== null);
  if (given.length > 1 || given.some(([, value]) => value === 'invalid')) return 'invalid';
  const [price, trigger, tp, sl] = [number(LINK_PARAMS.price), number(LINK_PARAMS.trigger), number(LINK_PARAMS.tp), number(LINK_PARAMS.sl)];
  if ([price, trigger, tp, sl].includes('invalid')) return 'invalid';
  const flag = (name: string): boolean | 'invalid' => {
    const value = text(name);
    return value === null ? false : value === '1' ? true : 'invalid';
  };
  const postOnly = flag(LINK_PARAMS.postOnly);
  const reduceOnly = flag(LINK_PARAMS.reduceOnly);
  if (postOnly === 'invalid' || reduceOnly === 'invalid') return 'invalid';
  const mode = text(LINK_PARAMS.mode);
  if (mode !== null && mode !== 'isolated' && mode !== 'cross') return 'invalid';
  /* Each kind with its own price and no other's; post-only is a limit's; what only reduces carries no exits. */
  if ((type === 'limit') !== (price !== null) || (type === 'stop') !== (trigger !== null)) return 'invalid';
  if (postOnly && type !== 'limit') return 'invalid';
  if (reduceOnly && (tp !== null || sl !== null)) return 'invalid';
  const size = given[0] ? { unit: given[0][0], amount: given[0][1] as string } : null;
  if (size?.unit === 'risk' && sl === null) return 'invalid';
  return { type: type as LinkOrderType, size, price: price as string | null, trigger: trigger as string | null, tp: tp as string | null, sl: sl as string | null, mode, postOnly, reduceOnly };
}
