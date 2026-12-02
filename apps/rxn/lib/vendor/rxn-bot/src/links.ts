/**
 * Where the bot's buttons go. Every button is a plain link — to rxn.gg, or to the bot in Telegram — never a Mini App:
 * Telegram allows Mini Apps only TON (core.telegram.org/bots/blockchain-guidelines), and a trade is confirmed on rxn.gg
 * with the person's own wallet. A link fills the ticket; it never places anything.
 *
 * The trade link is the contract with the site's ticket (`apps/rxn/lib/trading/link.ts`):
 *
 *   https://rxn.gg/trade?market=BTC&side=long&margin=50&lev=5
 *
 * `market` — Hyperliquid's coin (`BTC`, `xyz:TSLA`); `side` — `long` or `short`; `margin` — USDC the order puts up (the
 * ticket's amount in margin); `lev` — leverage, which the ticket still holds to the market's maximum and the consent above 20×.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import type { BotConfig } from './config.ts';

export type Side = 'long' | 'short';

/** The query's names: the same keys and words as the first four of the site's (`apps/rxn/lib/trading/ticket-link.ts` `LINK_PARAMS`). */
export const TRADE_PARAMS = { market: 'market', side: 'side', margin: 'margin', leverage: 'lev' } as const;

/**
 * The `ref` tag on every link to rxn.gg (the contract is `apps/rxn/lib/ref.ts`, tested in
 * `tests/contract.test.mjs`): which kind of message the visit came from — never who. rxn.gg keeps it in the browser
 * alone and drops it from the address bar; the weekly report counts the funnel by it.
 */
export const REF_PARAM = 'ref';
export const BOT_REFS = {
  /** /long, /short — the ticket filled. */
  trade: 'tg-trade',
  /** Price, funding and basis alerts; the liquidation warning. */
  alert: 'tg-alert',
  /** The Guard closed a position; a liquidation. */
  guard: 'tg-guard',
  /** New listings. */
  listing: 'tg-listing',
  /** The bot's own «Open RXN». */
  bot: 'tg',
  /** A post in RXN's channel, sent from rxn.gg/admin's «To Telegram» (`channel.ts`). */
  channel: 'tg-channel',
} as const;
export type BotRef = (typeof BOT_REFS)[keyof typeof BOT_REFS];

/** A coin as Hyperliquid writes one, a HIP-3 dex's with its prefix (`xyz:TSLA`) — the site's own rule. */
const COIN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,23}$/;

export const isCoin = (value: unknown): value is string => typeof value === 'string' && COIN.test(value);

/** A HIP-3 market's dex — the prefix of its coin; `''` for Hyperliquid's own perps. */
export const dexOf = (coin: string): string => (coin.includes(':') ? coin.slice(0, coin.indexOf(':')) : '');

/**
 * The market a person typed: `btc`, `$BTC`, `BTC-USD`, `BTC-PERP`, `xyz:tsla` — as a key to find it by (`coinKey`), or
 * null when it cannot be a coin. Which market it is, and how the venue spells it, the list of markets says (`findCoin`).
 */
export function typedCoin(text: string): string | null {
  const clean = text.trim().replace(/^\$/, '').replace(/-(USD|USDC|PERP)$/i, '');
  if (!isCoin(clean) || clean.split(':').length > 2) return null;
  return clean;
}

/** One key for a coin however it is written: `xyz:tsla`, `XYZ:TSLA` and `xyz:TSLA` are one market. */
export const coinKey = (coin: string): string => coin.toUpperCase();

/** The venue's spelling of a typed coin, from the coins it lists; null when it lists no such market. */
export function findCoin(typed: string, coins: Iterable<string>): string | null {
  const key = coinKey(typed);
  for (const coin of coins) if (coinKey(coin) === key) return coin;
  return null;
}

/** A coin's name in a line: `BTC`, `TSLA (xyz)`. */
export function coinName(coin: string): string {
  const dex = dexOf(coin);
  return dex ? `${coin.slice(dex.length + 1)} (${dex})` : coin;
}

/** Dollars to the cent, never rounded up — a link never asks for more than was typed. */
export function cents(value: number): number {
  return Math.floor(value * 100 + 1e-6) / 100;
}

/** A number as a query writes it: no trailing zeros. */
function amount(value: number): string {
  return String(cents(value));
}

/** The query, with the colon of a HIP-3 coin left as it is — the links the site itself writes (`?market=xyz:TSLA`). */
function query(params: ReadonlyArray<readonly [string, string]>): string {
  return params.map(([key, value]) => `${key}=${encodeURIComponent(value).replace(/%3A/gi, ':')}`).join('&');
}

/** The terminal on a market; with the message's tag when given. */
export function marketUrl(config: Pick<BotConfig, 'siteUrl' | 'tradePath'>, coin: string, ref?: BotRef): string {
  return `${config.siteUrl}${config.tradePath}?${query([[TRADE_PARAMS.market, coin], ...tagged(ref)])}`;
}

/** The terminal itself, with the message's tag when given. */
export function terminalUrl(config: Pick<BotConfig, 'siteUrl' | 'tradePath'>, ref?: BotRef): string {
  return `${config.siteUrl}${config.tradePath}${ref ? `?${query(tagged(ref))}` : ''}`;
}

const tagged = (ref: BotRef | undefined): Array<readonly [string, string]> => (ref ? [[REF_PARAM, ref]] : []);

export type TradeLink = Readonly<{ coin: string; side: Side; margin?: number | null; leverage?: number | null }>;

/** The terminal on a market with the ticket filled: the side, and the margin and leverage when said — and the tag. Never more. */
export function tradeUrl(config: Pick<BotConfig, 'siteUrl' | 'tradePath'>, link: TradeLink, ref?: BotRef): string {
  const params: Array<readonly [string, string]> = [
    [TRADE_PARAMS.market, link.coin],
    [TRADE_PARAMS.side, link.side],
  ];
  if (link.margin != null && Number.isFinite(link.margin) && cents(link.margin) > 0) params.push([TRADE_PARAMS.margin, amount(link.margin)]);
  if (link.leverage != null && Number.isInteger(link.leverage) && link.leverage >= 1) params.push([TRADE_PARAMS.leverage, String(link.leverage)]);
  params.push(...tagged(ref));
  return `${config.siteUrl}${config.tradePath}?${query(params)}`;
}

/** The bot in Telegram, opened with a code: Telegram sends `/start <code>` when the person taps Start. */
export function startUrl(username: string, code: string): string {
  return `https://t.me/${username}?start=${encodeURIComponent(code)}`;
}

/** The bot in Telegram, plain. */
export function botUrl(username: string): string {
  return `https://t.me/${username}`;
}
