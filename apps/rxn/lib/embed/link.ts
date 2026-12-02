/**
 * A partner's widgets as addresses: what a widget is asked for (`/embed/<widget>?code=…&theme=…&lang=…`), where
 * each of its actions leads, and the code a partner copies from their cabinet — a frame, a link, a picture badge for the
 * places that allow no frame, the same badge in Markdown.
 *
 * - **Every action leaves the frame.** A link opens rxn.gg in a new tab (`target="_blank"`), never inside the widget:
 *   the terminal and the wallet run in the top window, the ticket filled from the link's words (the bot's, read by
 *   `lib/trading/link.ts` there), and nothing is placed until the person reviews it and signs it themselves.
 * - **With a partner's code** the action goes through their link (`rxn.gg/r/<code>?c=embed&…`): the click is counted
 *   under the channel `embed`, the code kept as from any of their links (`lib/partners/code.ts` `landingOf`). Without
 *   one it goes straight to RXN with the widget's place tag (`?ref=embed`, `lib/ref.ts`) — a place, never a person.
 * - **Only words that are one** are taken from a widget's address: a code is a partner's code's shape, a theme one of
 *   three, a language one RXN speaks, a market the venue's coin shape. Anything else is dropped.
 *
 * Pure: the server's widgets and the cabinet's builder both use it. Relative imports only: `node --test` imports it.
 */

import { DEFAULT_LOCALE, isLiveLocale, type Locale } from '../../i18n/config.ts';
import { CHANNEL_PARAM, codeOf, PARTNER_PATH, PLACE_PARAM, tradeQuery, type Trade } from '../partners/code.ts';
import { EMBED_REFS, REF_PARAM } from '../ref.ts';

export const EMBED_PATH = '/embed';

/** Each widget, in the order the builder offers them. */
export const WIDGETS = ['button', 'market', 'screener', 'calendar', 'weekend', 'arena'] as const;
export type Widget = (typeof WIDGETS)[number];
export const isWidget = (value: unknown): value is Widget => typeof value === 'string' && (WIDGETS as readonly string[]).includes(value);

export const THEMES = ['dark', 'light', 'auto'] as const;
export type Theme = (typeof THEMES)[number];

/** The frame each widget is drawn for: its width fits a phone's column; it stretches to the frame it is given. */
export const SIZES: Readonly<Record<Widget, Readonly<{ width: number; height: number }>>> = {
  button: { width: 240, height: 56 },
  market: { width: 360, height: 236 },
  screener: { width: 360, height: 360 },
  calendar: { width: 360, height: 340 },
  weekend: { width: 360, height: 264 },
  arena: { width: 360, height: 236 },
};

/** The query words a widget reads. */
export const EMBED_PARAMS = { code: 'code', theme: 'theme', lang: 'lang', side: 'side' } as const;

/** The venue's coin shape (`lib/market/hyperliquid.ts` `isCoin`, the partners' trade words alike; a test holds them). */
const COIN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,23}$/;

export type Ask = Readonly<{ code: string | null; theme: Theme; locale: Locale; side: 'long' | 'short' | null }>;

/** What a widget's address asks for, each word checked; a word that is not one is the default (no code, dark, English). */
export function askOf(query: URLSearchParams): Ask {
  const theme = query.get(EMBED_PARAMS.theme);
  const lang = query.get(EMBED_PARAMS.lang)?.trim().toLowerCase();
  const side = query.get(EMBED_PARAMS.side);
  return {
    code: codeOf(query.get(EMBED_PARAMS.code)),
    theme: (THEMES as readonly string[]).includes(theme ?? '') ? (theme as Theme) : 'dark',
    locale: isLiveLocale(lang) ? lang : DEFAULT_LOCALE,
    side: side === 'long' || side === 'short' ? side : null,
  };
}

/** Where an action of a widget leads: a market's ticket (with its side, when the action names one), the arena, or the terminal. */
export type Action = Readonly<{ trade: Trade }> | Readonly<{ place: 'arena' }> | Readonly<{ terminal: true }>;

const site = (origin: string) => origin.replace(/\/+$/, '');

/** The address an action opens, in a new tab: through the partner's link when there is a code, else straight to RXN. */
export function actionHref(origin: string, code: string | null, action: Action): string {
  const words = 'trade' in action && COIN.test(action.trade.market) ? tradeQuery(action.trade) : 'place' in action ? `${PLACE_PARAM}=${action.place}` : '';
  const partner = code ? codeOf(code) : null;
  if (partner) return `${site(origin)}${PARTNER_PATH}/${partner}?${CHANNEL_PARAM}=embed${words ? `&${words}` : ''}`;
  const tag = `${REF_PARAM}=${EMBED_REFS[0]}`;
  if ('place' in action) return `${site(origin)}/agents/arena?${tag}`;
  return `${site(origin)}/trade?${words ? `${words}&` : ''}${tag}`;
}

/** A market's address under /embed and /markets: `btc`, `xyz-nvda` — the coin in small letters, the dex by a hyphen. */
export const slugOfCoin = (coin: string): string => coin.trim().toLowerCase().replace(':', '-');

/** What the builder chose. */
export type Choice = Readonly<{ widget: Widget; market: string; side: 'long' | 'short' | null; cls: string; theme: Theme; locale: Locale; code: string | null }>;

/** The widget's own address, as a frame loads it. */
export function widgetSrc(origin: string, c: Choice): string {
  const path =
    c.widget === 'market' ? `/market/${encodeURIComponent(slugOfCoin(c.market))}` : c.widget === 'screener' ? `/screener/${encodeURIComponent(c.cls)}` : `/${c.widget}`;
  const query = new URLSearchParams();
  const code = c.code ? codeOf(c.code) : null;
  if (code) query.set(EMBED_PARAMS.code, code);
  if (c.widget === 'button' && COIN.test(c.market.trim())) query.set('market', c.market.trim());
  if (c.widget === 'button' && c.side) query.set(EMBED_PARAMS.side, c.side);
  if (c.theme !== 'dark') query.set(EMBED_PARAMS.theme, c.theme);
  if (c.locale !== DEFAULT_LOCALE) query.set(EMBED_PARAMS.lang, c.locale);
  const q = query.toString().replace(/%3A/gi, ':');
  return `${site(origin)}${EMBED_PATH}${path}${q ? `?${q}` : ''}`;
}

/** The action of the widget as one plain link — for a post, a bio, a message. */
export function choiceHref(origin: string, c: Choice): string {
  const market = c.market.trim();
  if (c.widget === 'arena') return actionHref(origin, c.code, { place: 'arena' });
  if ((c.widget === 'button' || c.widget === 'market') && COIN.test(market)) return actionHref(origin, c.code, { trade: { market, ...(c.widget === 'button' && c.side ? { side: c.side } : {}) } });
  return actionHref(origin, c.code, { terminal: true });
}

const attr = (text: string) => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * The frame a partner pastes: sandboxed with only what a widget needs — a link that opens a new tab outside the sandbox
 * — so even the frame the partner's own page holds can run nothing (the widget runs nothing either: `embedCsp`).
 */
export function iframeHtml(origin: string, c: Choice, title: string): string {
  const { width, height } = SIZES[c.widget];
  return `<iframe src="${attr(widgetSrc(origin, c))}" width="${width}" height="${height}" title="${attr(title)}" loading="lazy" style="border:0;max-width:100%" sandbox="allow-popups allow-popups-to-escape-sandbox"></iframe>`;
}

/** The badge's picture: the market's (its price and its day), or RXN's own where the widget names no market. */
export function badgeSrc(origin: string, c: Choice): string {
  const market = c.market.trim();
  return (c.widget === 'button' || c.widget === 'market') && COIN.test(market) ? `${site(origin)}${EMBED_PATH}/badge/${slugOfCoin(market)}.svg` : `${site(origin)}${EMBED_PATH}/badge.svg`;
}

/** The badge as a link with its picture: for a page that allows no frame. */
export function badgeHtml(origin: string, c: Choice, alt: string): string {
  return `<a href="${attr(choiceHref(origin, c))}" target="_blank" rel="noopener"><img src="${attr(badgeSrc(origin, c))}" alt="${attr(alt)}" height="20"></a>`;
}

/** The badge in Markdown: a README, a forum, a post that takes no HTML. */
export function badgeMarkdown(origin: string, c: Choice, alt: string): string {
  return `[![${alt.replace(/[[\]]/g, '')}](${badgeSrc(origin, c)})](${choiceHref(origin, c)})`;
}
