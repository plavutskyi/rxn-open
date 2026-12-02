/**
 * A partner's code and link: `https://rxn.gg/r/<code>` — a word the partner picks, never an address. The link
 * names the partner by the code alone; which wallet holds a code is the server's to know.
 *
 * - **A code** is 3 to 20 of `a–z`, `0–9` and single hyphens inside, lower case. Not one that reads as an address or a
 *   long hex (`0x4480…`, sixteen hex letters in a row), a phone (seven digits or more) or holds RXN's own words anywhere
 *   (`rxn`, `admin`, `support`, `official`…), so a link can neither carry a wallet nor pass for RXN. One that passes for
 *   someone else the operator takes back (`REVOKED_CODES`, `rules.ts`).
 * - **A channel** (`?c=x`, `?c=tg`, `?c=li`, `?c=card`, `?c=embed`) says where a partner posted the link: X, Telegram,
 *   LinkedIn, a shared card of a trade (`rxn.gg/s/<id>`) or a widget on their own site (`rxn.gg/embed/*`). It
 *   becomes the visit's `ref` tag (`lib/ref.ts`: `partner`, `partner-x`, `partner-tg`, `partner-li`, `partner-card`,
 *   `partner-embed`) — a place, never a person — and the link's click and join are counted under it (`Source`),
 *   so the partner sees which place brings whom.
 * - **A trade** a widget's button names (`?market=BTC&side=long`, the bot's link words — `lib/trading/link.ts`) rides
 *   on to the terminal, where the person reviews the filled ticket and signs it, or not; `?to=arena` leads to the arena;
 *   a prediction event's widget names its event (`?event=q545&lang=uk`) and leads to that event in the widget's language.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { isLiveLocale, localePath } from '../../i18n/config.ts';

export const PARTNER_PATH = '/r';

/** The query word that carries the code from the link to the page, read once and dropped from the address bar. */
export const VIA_PARAM = 'via';

/** The query word of the channel on a partner's link. */
export const CHANNEL_PARAM = 'c';

const RESERVED = new Set([
  'rxn',
  'rxngg',
  'ryntra',
  'admin',
  'api',
  'app',
  'docs',
  'help',
  'support',
  'official',
  'team',
  'staff',
  'mod',
  'hyperliquid',
  'hype',
  'trade',
  'partners',
  'partner',
  'points',
  'news',
  'null',
  'undefined',
  'test',
]);

const SHAPE = /^[a-z0-9](?:[a-z0-9]|-(?=[a-z0-9])){2,19}$/;

/** Whether a word may be a partner's code. */
export function isCode(value: unknown): value is string {
  if (typeof value !== 'string' || !SHAPE.test(value)) return false;
  if (RESERVED.has(value) || RESERVED.has(value.replaceAll('-', ''))) return false;
  // Words that pass for RXN, the venue or its staff, anywhere in the code: `rxnsupport`, `officialrxn`, `hyperliquid-team`.
  if (/rxn|ryntra|hyperliquid|official|support|admin|moderator/.test(value.replaceAll('-', ''))) return false;
  if (/^0x[0-9a-f]{4,}/.test(value) || /[0-9a-f]{16,}/.test(value)) return false;
  return (value.match(/\d/g)?.length ?? 0) < 7;
}

/** A code as someone typed it: trimmed and lower-cased; null when it is not one. */
export function codeOf(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const code = raw.trim().toLowerCase();
  return isCode(code) ? code : null;
}

export const CHANNELS = { x: 'partner-x', tg: 'partner-tg', li: 'partner-li', card: 'partner-card', embed: 'partner-embed' } as const;
export type Channel = keyof typeof CHANNELS;

/**
 * Where a referral came from, as the partner's cabinet says it: the plain link (`direct`) or one of its
 * channels. A place, never a person: what a click and a join are counted under.
 */
export const SOURCES = ['direct', 'x', 'tg', 'li', 'card', 'embed'] as const;
export type Source = (typeof SOURCES)[number];

export const isSource = (value: unknown): value is Source => typeof value === 'string' && (SOURCES as readonly string[]).includes(value);

/** The source of a click on `rxn.gg/r/<code>?c=…`: its channel, or the plain link for none or a word that is no channel. */
export const sourceOfChannel = (raw: string | null | undefined): Source => (raw && Object.hasOwn(CHANNELS, raw) ? (raw as Channel) : 'direct');

/** The visit's `ref` tag from a partner link's channel: `partner-x`, `partner-li`, or `partner` for the plain link. */
export function refOfChannel(raw: string | null | undefined): string {
  return raw && Object.hasOwn(CHANNELS, raw) ? CHANNELS[raw as Channel] : 'partner';
}

/** The partner's link, on the site given: plain, or for the card of a channel. */
export function partnerLink(site: string, code: string, channel?: Channel): string {
  return `${site.replace(/\/+$/, '')}${PARTNER_PATH}/${code}${channel ? `?${CHANNEL_PARAM}=${channel}` : ''}`;
}

/**
 * The words of a trade a partner's link carries on to the terminal (`lib/trading/link.ts` `LINK_PARAMS`, and the bot's):
 * the market as the venue writes it, and the side — all a widget's button names. A margin or a leverage never
 * rides on a link anyone may write and post: the person types them in the ticket. A test holds the names to the
 * terminal's; a word that is not one is dropped here and never reaches the page.
 */
export const TRADE_PARAMS = { market: 'market', side: 'side' } as const;

const MARKET = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,23}$/;

export type Trade = Readonly<{ market: string; side?: 'long' | 'short' }>;

/** The trade a query names, its words checked one by one; null without a market. Nothing else of the query is taken. */
export function tradeOf(query: URLSearchParams): Trade | null {
  const market = query.get(TRADE_PARAMS.market)?.trim() ?? '';
  if (!MARKET.test(market)) return null;
  const side = query.get(TRADE_PARAMS.side);
  return { market, ...(side === 'long' || side === 'short' ? { side } : {}) };
}

/** A trade as the terminal's query: its HIP-3 colon kept as written (`market=xyz:TSLA`), as the bot writes it. */
export function tradeQuery(trade: Trade): string {
  return [`${TRADE_PARAMS.market}=${trade.market}`, ...(trade.side ? [`${TRADE_PARAMS.side}=${trade.side}`] : [])].join('&');
}

/** The query word that leads a partner's link past the front door to one of RXN's own pages: only these. */
export const PLACE_PARAM = 'to';
export const PLACES = { arena: '/agents/arena' } as const;

/** The query word of a prediction event a widget's button names, and its language beside it. */
export const EVENT_PARAM = 'event';
export const LANG_PARAM = 'lang';

/** A prediction event's id as the Predictions tab names it: Hyperliquid's outcome (`o…`) or question (`q…`), or AGG's (`agg:…`). */
export const PREDICTION_EVENT = /^(?:[oq]\d{1,15}|agg:[A-Za-z0-9_-]{1,120})$/;

/**
 * Where `rxn.gg/r/<code>` sends the browser: the front door with the visit's tag, and the code beside it only when it is
 * one the programme knows (`known`). A trader's browser goes on to the terminal (`lib/route.ts`), the words with it. A
 * link that names a trade (a widget's button) goes to the terminal with its market and side alone — no amount,
 * no leverage — the ticket opened there and signed there or not at all; one that names a place (`?to=arena`) goes to
 * that page; one that names a prediction event (`?event=…`) goes to that event on the Predictions tab, in the language
 * it names when RXN speaks it.
 */
export function landingOf(code: string | null, channel: string | null, known: boolean, query: URLSearchParams = new URLSearchParams()): string {
  const ref = refOfChannel(channel);
  const tagged = code && known ? `ref=${ref}&${VIA_PARAM}=${code}` : `ref=${ref}`;
  const place = query.get(PLACE_PARAM);
  if (place && Object.hasOwn(PLACES, place)) return `${PLACES[place as keyof typeof PLACES]}?${tagged}`;
  const event = query.get(EVENT_PARAM);
  if (event && PREDICTION_EVENT.test(event)) {
    const lang = query.get(LANG_PARAM);
    return `${isLiveLocale(lang) ? localePath(lang, '/trade') : '/trade'}?${tagged}&tab=predictions&${EVENT_PARAM}=${event}`;
  }
  const trade = tradeOf(query);
  return trade ? `/trade?${tagged}&${tradeQuery(trade)}` : `/?${tagged}`;
}
