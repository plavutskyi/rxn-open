/**
 * A prediction event's widget as whole HTML, written by the server for a frame on someone else's site or blog:
 * the event's question, where it trades and when it ends, its chance large, a week of that chance as a small line, and
 * one button — «Trade on RXN» — that opens the event on RXN in a new tab, with the partner's code from the widget's
 * address. The partners' widgets' look and rules (`lib/embed/`): their style first, a few rules of its own after.
 *
 * - **Nothing to run.** No script at all, no form, no font file, no picture from another host: one style block (named by
 *   its hash in the widget's policy, `lib/csp.ts` `embedCsp`), the line drawn as SVG by the server, links.
 * - **The chance by the tab's one rule** (`lib/predictions/chance.ts`): a percent, «Thin market» where any one number
 *   would be a guess, the last trade said as one, or «No price yet» — never a made-up number. A reading of the market's
 *   price, not RXN's forecast.
 * - **An event RXN cannot buy** (only Kalshi and the venues like it list it, `lib/predict-browse/names.ts` `viewOnly`):
 *   its button says «Open on RXN», never «Trade».
 *
 * Pure: tested by `widget.test.mjs`. Relative imports only.
 */

import { LOCALE_INFO, type Locale } from '../../i18n/config.ts';
import { formatOf, type Format } from '../../i18n/format.ts';
import { en, messagesOf } from '../../i18n/messages/index.ts';
import { translator, type T } from '../../i18n/t.ts';
import { EMBED_CSS } from '../embed/style.ts';
import { esc } from '../news/markdown.ts';
import { chancePercent, cents, type Chance } from '../predictions/chance.ts';
import { readLine } from '../predict-browse/lines.ts';
import { readName } from '../predict-browse/names.ts';
import { eventHref, type EventTheme } from './link.ts';

/** The widget's own rules, after the partners' widgets' style: the chance's colour in each theme, the line, the picture. */
const OWN_CSS = `
html{--chance:#b48cff;--chance-soft:rgba(180,140,255,.16)}
html.t-light{--chance:#6b3fd6;--chance-soft:rgba(107,63,214,.1)}
@media (prefers-color-scheme:light){html.t-auto{--chance:#6b3fd6;--chance-soft:rgba(107,63,214,.1)}}
.pe{gap:8px}
.pe .h{white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.art{flex:none;width:32px;height:32px;border-radius:8px;object-fit:cover;background:var(--mono)}
.evc{display:flex;align-items:baseline;gap:8px;min-width:0}
.evc b{flex:none;font-size:34px;font-weight:900;letter-spacing:-.02em;line-height:1}
.evc b.word{font-size:18px;font-weight:700;color:var(--dim);letter-spacing:0}
.evc span{min-width:0;color:var(--dim);font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sp{display:block;flex:1 1 40px;width:100%;min-height:28px;max-height:64px}
.sp .ln{fill:none;stroke:var(--chance);stroke-width:2;stroke-linejoin:round;stroke-linecap:round;vector-effect:non-scaling-stroke}
.sp .ar{fill:var(--chance-soft);stroke:none}
.pe .acts .go{flex:1 1 auto}
`
  .trim()
  .replace(/\n/g, '');

/** The widget's one style: the partners' widgets', then its own. Its hash goes in the widget's policy. */
export const EVENT_CSS = `${EMBED_CSS}${OWN_CSS}`;

/** What the widget shows of an event, read by the server (`deps.ts`). */
export type EventCard = Readonly<{
  id: string;
  title: string;
  /** A question's likeliest outcome (or a match's first side), as the venue names it; null for a Yes-or-No. */
  outcome: string | null;
  chance: Chance;
  /** The chance a week back to now, 0–1, oldest first; fewer than two — no line. */
  points: readonly Readonly<{ t: number; p: number }>[];
  closesAt: number | null;
  /** AGG's venues, those RXN buys on first; null — Hyperliquid's own. */
  venues: readonly string[] | null;
  /** The event's picture, a file of this site's own (`/predictions/…`); null for none. */
  art: string | null;
  /** No venue of it lets RXN buy. */
  viewOnly: boolean;
  readAt: number;
}>;

/** Where the widget is drawn for: the site's own address, the partner's code, the theme, the language. */
export type EventFrame = Readonly<{ origin: string; code: string | null; theme: EventTheme; locale: Locale }>;

type Say = Readonly<{ w: T<'predictBrowse'>; e: T<'embed'>; p: T<'predictions'>; f: Format }>;

function sayOf(locale: Locale): Say {
  const messages = messagesOf(locale);
  return { w: translator(locale, messages, 'predictBrowse', en), e: translator(locale, messages, 'embed', en), p: translator(locale, messages, 'predictions', en), f: formatOf(locale) };
}

/** A venue's common word in the widget's language («Draw» — «Нічия», «Over 2.5» — «Більше 2.5»); a name as it is. */
function nameOf(label: string, say: Say): string {
  const read = readName(label);
  if (read && 'word' in read) return say.w(`names.${read.word}`);
  if (read) return say.p(`side.${read.bound}`, { price: read.price });
  const line = readLine(label);
  if (line && 'word' in line) return say.w(`lines.${line.word}`);
  if (line) return say.w(`lines.${line.line}`, { line: line.value });
  return label;
}

/**
 * The line of a chance, as SVG paths in a box of `w` × `h`: its own range, at least ten points tall, so a calm week is
 * not drawn as a storm; null with fewer than two points.
 */
export function chartPaths(points: EventCard['points'], w = 320, h = 44): Readonly<{ line: string; area: string }> | null {
  const kept = points.filter((x) => Number.isFinite(x.t) && Number.isFinite(x.p) && x.p >= 0 && x.p <= 1).slice().sort((a, b) => a.t - b.t);
  if (kept.length < 2) return null;
  const t0 = kept[0]!.t;
  const t1 = kept.at(-1)!.t;
  let lo = Math.min(...kept.map((x) => x.p));
  let hi = Math.max(...kept.map((x) => x.p));
  const span = Math.max(0.1, hi - lo);
  const mid = (lo + hi) / 2;
  lo = Math.max(0, mid - span * 0.6);
  hi = Math.min(1, mid + span * 0.6);
  const r = (v: number) => Math.round(v * 10) / 10;
  const x = (t: number) => r(t1 > t0 ? ((t - t0) / (t1 - t0)) * w : 0);
  const y = (p: number) => r(h - ((p - lo) / (hi - lo || 1)) * h);
  const line = kept.map((pt, i) => `${i === 0 ? 'M' : 'L'}${x(pt.t)} ${y(pt.p)}`).join('');
  return { line, area: `${line}L${x(t1)} ${h}L${x(t0)} ${h}Z` };
}

/** The chance as the widget says it: the large figure and whether it is a word rather than a number. */
function figureOf(chance: Chance, say: Say): Readonly<{ text: string; word: boolean }> {
  if (chance.kind === 'mid' || chance.kind === 'day') return { text: chancePercent(chance.p), word: false };
  if (chance.kind === 'last') return { text: say.p('side.last', { price: cents(chance.p) }), word: true };
  if (chance.kind === 'thin') return { text: say.w('widget.thin'), word: true };
  return { text: say.w('widget.none'), word: true };
}

const timeOf = (f: Format, ms: number) => f.date(ms, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC' });
const dayOf = (f: Format, ms: number) => f.date(ms, { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

/** A link out of the frame: a new tab, the page around the widget left as it was; its words say so to a screen reader. */
const out = (cls: string, href: string, inner: string, say: Say, label?: string) => `<a class="${cls}" href="${esc(href)}" target="_blank" rel="noopener"${label ? ` aria-label="${esc(label)}"` : ''}>${inner}<span class="sr"> (${esc(say.e('widget.newTab'))})</span></a>`;

function page(frame: EventFrame, title: string, body: string): string {
  const lang = LOCALE_INFO[frame.locale].tag;
  return `<!doctype html><html lang="${esc(lang)}" class="t-${frame.theme}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${esc(title)}</title><style>${EVENT_CSS}</style></head><body>${body}</body></html>`;
}

/** The widget of an event: its question, venue and end, its chance, its week, one button, and when it was read. */
export function eventPage(frame: EventFrame, card: EventCard): string {
  const say = sayOf(frame.locale);
  const { w, e, f } = say;
  const href = eventHref(frame.origin, card.id, frame.code, frame.locale);
  const venues = card.venues === null ? ['Hyperliquid'] : card.venues;
  const where = venues.length > 1 ? `${venues[0]} +${venues.length - 1}` : (venues[0] ?? 'AGG');
  const sub = [where, card.closesAt !== null ? w('widget.ends', { date: dayOf(f, card.closesAt) }) : null].filter(Boolean).join(' · ');
  const figure = figureOf(card.chance, say);
  const label = card.outcome !== null ? nameOf(card.outcome, say) : figure.word ? '' : w('widget.chance');
  const paths = chartPaths(card.points);
  const art = card.art ? `<img class="art" src="${esc(`${frame.origin.replace(/\/+$/, '')}${card.art}`)}" alt="" width="32" height="32" decoding="async">` : '';
  const action = card.viewOnly ? w('widget.open') : e('widget.trade');
  const source = card.venues === null ? e('widget.asOf', { time: timeOf(f, card.readAt) }) : w('widget.sourceAgg', { venues: venues.join(', ') || 'AGG', time: timeOf(f, card.readAt) });
  const body =
    `<main class="w pe">` +
    `<header class="top">${art}<div><h1 class="h">${esc(card.title)}</h1><p class="s">${esc(sub)}</p></div></header>` +
    `<div class="evc"><b class="n${figure.word ? ' word' : ''}">${esc(figure.text)}</b>${label ? `<span>${esc(label)}</span>` : ''}</div>` +
    (paths ? `<svg class="sp" viewBox="0 0 320 44" preserveAspectRatio="none" role="img" aria-label="${esc(w('widget.week'))}"><path class="ar" d="${paths.area}"/><path class="ln" d="${paths.line}"/></svg>` : '') +
    `<div class="acts">${out('go', href, esc(action), say)}</div>` +
    `<footer class="foot"><span>${esc(source)}</span>${out('mark', href, 'RXN', say, 'RXN')}</footer>` +
    `</main>`;
  return page(frame, w('widget.title', { title: card.title }), body);
}

/** An address that names no event RXN shows now: said so, with RXN's mark — never a blank frame. */
export function eventLostPage(frame: EventFrame): string {
  const say = sayOf(frame.locale);
  return page(frame, say.w('widget.lost'), `<main class="w pe"><p class="none">${esc(say.w('widget.lost'))}</p><footer class="foot"><span></span>${out('mark', `${frame.origin.replace(/\/+$/, '')}/trade?tab=predictions&ref=embed`, 'RXN', say, 'RXN')}</footer></main>`);
}

/** A venue that did not answer: said so, and the widget runs nothing to try again — the reader does. */
export function eventUnavailablePage(frame: EventFrame): string {
  const say = sayOf(frame.locale);
  return page(frame, say.w('widget.down'), `<main class="w pe"><p class="none">${esc(say.w('widget.down'))}</p><footer class="foot"><span></span>${out('mark', `${frame.origin.replace(/\/+$/, '')}/trade?tab=predictions&ref=embed`, 'RXN', say, 'RXN')}</footer></main>`);
}
