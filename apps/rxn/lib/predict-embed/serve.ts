/**
 * The answer of rxn.gg/embed/event: a prediction event's widget, whole HTML from `widget.ts`, under the
 * partners' widgets' own policy (`lib/csp.ts` `embedCsp`, its style named by this widget's hash) — any site may frame
 * it, it runs nothing and is sandboxed. Every other page of rxn.gg keeps `frame-ancestors 'none'`.
 *
 * - **Off** (`RXN_PREDICT_EMBED`, or the partners' widgets themselves, `switch.ts`): a 404 that no site may frame.
 * - **At its own address only**, letter for letter (`isWidgetAddress`): `/EMBED/event` is the site's 404, never a widget.
 * - **One spelling an event.** The CDN keeps a copy per address, so any other spelling — a word it does not read, the
 *   words in another order, a partner's code no partner holds (or one taken back) — is led once to the canonical address
 *   (`link.ts` `eventSrc`, a 308 the CDN keeps), never drawn: a random `code=` or a junk word costs one light answer, not
 *   a read of the venue. The copies an event can have are its themes × languages × live partner codes.
 * - **The partner's code outside the read.** What the venue says of an event is read once per event (`keepCards`: shared
 *   by every theme, language and code, kept as long as the CDN keeps a copy); the code is checked against the live list
 *   (`keepCodes`, the same rule as `rxn.gg/r/<code>`) and written into the page as it is drawn.
 * - **Weight when the venue stumbles.** A read that failed rests half a minute in this instance, as the partners' other
 *   widgets' reads do (`lib/embed/serve.ts` `resting`); meanwhile, and whenever a read fails, the last good copy of the
 *   event stands in (its own time of reading said in its footer), kept on the CDN half a minute. With no copy at all: a
 *   503, said so. An event not found: a minute.
 *
 * Pure but for what `deps` reads: tested by `widget.test.mjs`.
 */

import { createHash } from 'node:crypto';
import { CLOSED_CSP, embedCsp, isWidgetAddress } from '../csp.ts';
import { EVENT_WIDGET_PATH, eventAskOf, eventSrc } from './link.ts';
import { EVENT_CSS, eventLostPage, eventPage, eventUnavailablePage, type EventCard, type EventFrame } from './widget.ts';

/** The hash of the widget's one style, as its policy names it. */
export const EVENT_STYLE_HASH = createHash('sha256').update(EVENT_CSS, 'utf8').digest('base64');

/** A minute on the CDN, five more served stale while the next copy is drawn, a day if the venue stumbles. */
export const LIVE_CACHE = 'public, max-age=0, s-maxage=60, stale-while-revalidate=300, stale-if-error=86400';
export const LOST_CACHE = 'public, max-age=0, s-maxage=60';
export const DOWN_CACHE = 'public, max-age=0, s-maxage=30';
/** Another spelling of a widget's address, led to its own: five minutes — a code made live meanwhile waits that long. */
export const MOVED_CACHE = 'public, max-age=300, s-maxage=300';

/** How long an event's read stands for everyone who asks: as long as the CDN keeps a copy of its widget. */
export const CARD_FRESH_MS = 60_000;
/** How long a good copy of an event may stand in while the venue does not answer: its footer says when it was read. */
export const CARD_LAST_MS = 60 * 60_000;
/** How long a read that failed rests before the venue is asked again (as `lib/embed/serve.ts` `REST_MS`). */
export const CARD_REST_MS = 30_000;
/** How long a partner code's word — live or not — stands before the list is asked again. */
export const CODE_KEEP_MS = 5 * 60_000;
/** The most events and codes one instance keeps: a sweep of random ids pushes out the oldest, never grows the memory. */
export const KEPT_MOST = 500;

/** What the programme's list says of a code. */
export type CodeWord = 'live' | 'none' | 'unread';

/** An event as the widget has it: the card (null — no such event now) and whether it is this minute's read or the last good one. */
export type KeptCard = Readonly<{ card: EventCard | null; fresh: boolean }>;

export type EventDeps = Readonly<{
  /** `RXN_PREDICT_EMBED` with the partners' widgets on (`predictEmbedOn`). */
  on: boolean;
  /**
   * The event as the widget shows it (`keepCards` over this server's reads), kept by its id alone; a throw — the venue did
   * not answer and no copy stands. `origin` — the request's, which `deps.ts` takes only off Vercel (this machine's stand).
   */
  card: (id: string, origin: string) => Promise<KeptCard>;
  /** A code's word on the programme's list (`keepCodes`): a partner's live one, none (no one holds it, or it was taken back), or the list not read. */
  partner: (code: string) => Promise<CodeWord>;
  dev: boolean;
}>;

const bounded = <K, V>(map: Map<K, V>, most: number) => {
  while (map.size > most) map.delete(map.keys().next().value as K);
};

/**
 * An event's reads, one per event for everyone (`CARD_FRESH_MS`), shared while under way. A read that fails rests
 * (`CARD_REST_MS`): meanwhile the venue is not asked. A failure — the read's own, or a rest — hands the last good copy of
 * the last hour (`fresh: false`); with none, it throws. Memory is this instance's, bounded (`KEPT_MOST`).
 */
export function keepCards(
  read: (id: string, origin: string) => Promise<EventCard | null>,
  now: () => number = Date.now,
  o: Readonly<{ freshMs?: number; lastMs?: number; restMs?: number; most?: number }> = {},
): (id: string, origin: string) => Promise<KeptCard> {
  const freshMs = o.freshMs ?? CARD_FRESH_MS;
  const lastMs = o.lastMs ?? CARD_LAST_MS;
  const restMs = o.restMs ?? CARD_REST_MS;
  const most = o.most ?? KEPT_MOST;
  const kept = new Map<string, Readonly<{ at: number; answer: Promise<KeptCard> }>>();
  const last = new Map<string, Readonly<{ at: number; card: EventCard }>>();
  const failed = new Map<string, Readonly<{ at: number; error: unknown }>>();
  const standIn = (id: string, error: unknown): KeptCard => {
    const copy = last.get(id);
    if (copy && now() - copy.at < lastMs) return { card: copy.card, fresh: false };
    throw error;
  };
  return async (id, origin) => {
    const at = now();
    const hit = kept.get(id);
    if (hit && at - hit.at >= 0 && at - hit.at < freshMs) return hit.answer;
    const rest = failed.get(id);
    if (rest && at - rest.at >= 0 && at - rest.at < restMs) return standIn(id, rest.error);
    const answer: Promise<KeptCard> = read(id, origin).then(
      (card) => {
        failed.delete(id);
        last.delete(id);
        if (card) {
          last.set(id, { at: now(), card });
          bounded(last, most);
        }
        return { card, fresh: true };
      },
      (error: unknown) => {
        failed.set(id, { at: now(), error });
        bounded(failed, most);
        if (kept.get(id)?.answer === answer) kept.delete(id);
        return standIn(id, error);
      },
    );
    kept.delete(id);
    kept.set(id, { at, answer });
    bounded(kept, most);
    return answer;
  };
}

/**
 * A partner code's word, kept a while (`CODE_KEEP_MS`) whether live or not, shared while under way: a widget on a busy
 * blog asks the programme's list once in a while, a sweep of made-up codes once each. A list that did not answer is
 * `unread` and is not kept: the next reader asks again.
 */
export function keepCodes(check: (code: string) => Promise<boolean>, now: () => number = Date.now, o: Readonly<{ ms?: number; most?: number }> = {}): (code: string) => Promise<CodeWord> {
  const ms = o.ms ?? CODE_KEEP_MS;
  const most = o.most ?? KEPT_MOST;
  const kept = new Map<string, Readonly<{ at: number; live: Promise<CodeWord> }>>();
  return (code) => {
    const at = now();
    const hit = kept.get(code);
    if (hit && at - hit.at >= 0 && at - hit.at < ms) return hit.live;
    const live: Promise<CodeWord> = check(code).then(
      (yes): CodeWord => (yes === true ? 'live' : 'none'),
      (): CodeWord => {
        if (kept.get(code)?.live === live) kept.delete(code);
        return 'unread';
      },
    );
    kept.delete(code);
    kept.set(code, { at, live });
    bounded(kept, most);
    return live;
  };
}

/** Off, or not this widget's own address: a 404 no site may frame. */
export function closedEvent(): Response {
  return new Response('Not found.', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Content-Security-Policy': CLOSED_CSP, 'X-Frame-Options': 'DENY', 'Cache-Control': LOST_CACHE, 'X-Robots-Tag': 'noindex, nofollow' } });
}

function answer(body: string, status: number, cache: string, origin: string, dev: boolean): Response {
  return new Response(body, {
    status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': embedCsp({ style: EVENT_STYLE_HASH, origin, dev }),
      'Cache-Control': cache,
      'X-Robots-Tag': 'noindex, nofollow',
      'Cross-Origin-Resource-Policy': 'cross-origin',
      ...(status === 503 ? { 'Retry-After': '60' } : {}),
    },
  });
}

/** Another spelling of the widget's address, led to its canonical one (a relative `Location`: the same host, whatever proxy). */
function moved(location: string): Response {
  return new Response(null, { status: 308, headers: { Location: location, 'Cache-Control': MOVED_CACHE, 'X-Robots-Tag': 'noindex, nofollow' } });
}

/** rxn.gg/embed/event?id=<event>&code=…&theme=…&lang=…: the event's widget, or why there is none. */
export async function serveEventWidget(request: Request, deps: EventDeps): Promise<Response> {
  const url = new URL(request.url);
  if (!deps.on || !isWidgetAddress(url.pathname)) return closedEvent();
  const ask = eventAskOf(url.searchParams);
  const plain: EventFrame = { origin: url.origin, code: null, theme: ask.theme, locale: ask.locale };
  if (!ask.id) return answer(eventLostPage(plain), 404, LOST_CACHE, url.origin, deps.dev);
  /*
   * A code no one holds (or one taken back) is dropped from the address for good: the 308 is kept. While the list cannot
   * be read the address keeps the code and the button still goes through the partner's link — where `rxn.gg/r/<code>`
   * checks it again and keeps it only if live — and the page is kept half a minute: a partner loses no clicks to a moment
   * of the store's, and a made-up code gains nothing.
   */
  const word = ask.code ? await deps.partner(ask.code) : 'none';
  const code = word === 'none' ? null : ask.code;
  const canonical = new URL(eventSrc(url.origin, { id: ask.id, code, theme: ask.theme, locale: ask.locale }));
  if (url.search !== canonical.search) return moved(`${EVENT_WIDGET_PATH}${canonical.search}`);
  const frame: EventFrame = { ...plain, code };
  let kept: KeptCard;
  try {
    kept = await deps.card(ask.id, url.origin);
  } catch (error) {
    console.error(`embed/event: the venue did not answer: ${(error as Error).message}`);
    return answer(eventUnavailablePage(frame), 503, DOWN_CACHE, url.origin, deps.dev);
  }
  if (!kept.card) return answer(eventLostPage(frame), 404, LOST_CACHE, url.origin, deps.dev);
  return answer(eventPage(frame, kept.card), 200, kept.fresh && word !== 'unread' ? LIVE_CACHE : DOWN_CACHE, url.origin, deps.dev);
}
