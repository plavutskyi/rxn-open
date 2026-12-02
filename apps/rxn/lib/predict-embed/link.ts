/**
 * A prediction event's widget as addresses: where a frame loads it (`/embed/event?id=…`), the one line a
 * person pastes into a site or a blog, and where its button leads — the event's page on RXN, in a new tab.
 *
 * - **The partner's code from the widget's address** (`?code=`), once the server has found it live (`serve.ts`): its
 *   button goes through the partner's link, as the partners' other widgets do (`rxn.gg/r/<code>?c=embed&event=<id>`,
 *   `lib/embed/link.ts` `actionHref`) — the click counted under the channel `embed`, the code kept only when the
 *   programme knows it (`lib/partners/code.ts` `landingOf`). Without one the button goes straight to the event with the
 *   widgets' place tag alone (`ref=embed`): a place, never a person.
 * - **Only words that are one** are taken: an event's id in the tab's shape — Hyperliquid's (`o6297`, `q545`) or AGG's
 *   (`agg:<id>`) — a partner's code's shape, a theme of three, a language RXN speaks. Anything else is dropped, and the
 *   server leads any other spelling of an address to its one canonical spelling (`eventSrc`).
 *
 * Pure, and light enough for the page that offers the line. Relative imports only: `node --test` imports it.
 */

import { DEFAULT_LOCALE, isLiveLocale, localePath, type Locale } from '../../i18n/config.ts';
import { CHANNEL_PARAM, codeOf, EVENT_PARAM, LANG_PARAM, PARTNER_PATH, PREDICTION_EVENT } from '../partners/code.ts';
import { EMBED_REFS, REF_PARAM } from '../ref.ts';

export const EVENT_WIDGET_PATH = '/embed/event';

/** The frame the widget is drawn for: a phone's column wide; it stretches to the frame it is given. */
export const EVENT_SIZE = { width: 360, height: 260 } as const;

/** An event's id as the tab names it: Hyperliquid's outcome (`o…`) or question (`q…`), or AGG's (`agg:…`). */
export const EVENT_ID = PREDICTION_EVENT;
export const isEventId = (value: unknown): value is string => typeof value === 'string' && EVENT_ID.test(value);

export const EVENT_THEMES = ['dark', 'light', 'auto'] as const;
export type EventTheme = (typeof EVENT_THEMES)[number];

export type EventAsk = Readonly<{ id: string | null; code: string | null; theme: EventTheme; locale: Locale }>;

/** What a widget's address asks for, each word checked; a word that is not one is the default (none, dark, English). */
export function eventAskOf(query: URLSearchParams): EventAsk {
  const id = query.get('id')?.trim() ?? '';
  const theme = query.get('theme') ?? '';
  const lang = query.get('lang')?.trim().toLowerCase();
  return {
    id: isEventId(id) ? id : null,
    code: codeOf(query.get('code')),
    theme: (EVENT_THEMES as readonly string[]).includes(theme) ? (theme as EventTheme) : 'dark',
    locale: isLiveLocale(lang) ? lang : DEFAULT_LOCALE,
  };
}

const site = (origin: string) => origin.replace(/\/+$/, '');

/** The widget's own address, as a frame loads it: its one canonical spelling — the words in this order, defaults left out. */
export function eventSrc(origin: string, ask: Readonly<{ id: string; code?: string | null; theme?: EventTheme; locale?: Locale }>): string {
  const query = new URLSearchParams({ id: ask.id });
  const code = ask.code ? codeOf(ask.code) : null;
  if (code) query.set('code', code);
  if (ask.theme && ask.theme !== 'dark') query.set('theme', ask.theme);
  if (ask.locale && ask.locale !== DEFAULT_LOCALE) query.set('lang', ask.locale);
  return `${site(origin)}${EVENT_WIDGET_PATH}?${query.toString().replace(/%3A/gi, ':')}`;
}

const attr = (text: string) => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * The line a person pastes: a frame sandboxed to what a widget needs — a link that opens a new tab outside the sandbox —
 * so even the frame on their own page runs nothing (the widget runs nothing either: `lib/csp.ts` `embedCsp`).
 */
export function eventIframe(origin: string, ask: Parameters<typeof eventSrc>[1], title: string): string {
  return `<iframe src="${attr(eventSrc(origin, ask))}" width="${EVENT_SIZE.width}" height="${EVENT_SIZE.height}" title="${attr(title)}" loading="lazy" style="border:0;max-width:100%" sandbox="allow-popups allow-popups-to-escape-sandbox"></iframe>`;
}

/**
 * Where the widget's button leads: with a partner's code, through their link to the event in the widget's language; else
 * straight to the event's page on RXN in that language with the widgets' place tag. `code` is one the server found live.
 */
export function eventHref(origin: string, id: string, code: string | null, locale: Locale = DEFAULT_LOCALE): string {
  const partner = code ? codeOf(code) : null;
  const event = encodeURIComponent(id).replace(/%3A/gi, ':');
  if (partner) return `${site(origin)}${PARTNER_PATH}/${partner}?${CHANNEL_PARAM}=embed&${EVENT_PARAM}=${event}${locale !== DEFAULT_LOCALE ? `&${LANG_PARAM}=${locale}` : ''}`;
  return `${site(origin)}${localePath(locale, '/trade')}?tab=predictions&${EVENT_PARAM}=${event}&${REF_PARAM}=${EMBED_REFS[0]}`;
}
