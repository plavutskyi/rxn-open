/**
 * A partner's widgets as whole HTML, written by the server for a frame on someone else's page: a «Trade on RXN»
 * button, a market's card, a class's mini screener, HIP-3's events of the week, the RXN Weekend Index, the arena's row —
 * and the page for a market that is not one, or a venue that did not answer. Each empty state says its own reason: a
 * class with no market, an arena before its season or with a table not read are never the venue's silence.
 *
 * - **Nothing to run.** No script at all — not Next's, not one of its own — no form, no font file: one style block (by
 *   hash, `style.ts`) and links. The policy (`lib/csp.ts` `embedCsp`) sandboxes the page besides; a test holds every
 *   widget to it, and to no trading word, no wallet and no key (`embed.test.mjs`).
 * - **Every action is a link to a new tab** (`target="_blank"`), through the partner's link when the widget carries
 *   their code (`link.ts` `actionHref`): the person reviews and signs on rxn.gg, in its top window.
 * - **Public numbers only,** as the venue gave them, with the moment they were read; a loss is drawn as a gain is.
 *
 * Pure: tested by `embed.test.mjs`. Relative imports only.
 */

import { DEFAULT_LOCALE, LOCALE_INFO, type Locale } from '../../i18n/config.ts';
import { formatOf, type Format } from '../../i18n/format.ts';
import { en, messagesOf } from '../../i18n/messages/index.ts';
import { translator, type T } from '../../i18n/t.ts';
import type { ArenaData } from '../agents/arena-page.ts';
import type { MarketClass } from '../market/classes.ts';
import { formatPrice, fundingYear, openInterestUsd } from '../market/hyperliquid.ts';
import { logoOf, monogramOf } from '../market/names.ts';
import { humanNameOf, pairOf, type Hip3Weekend, type Market } from '../markets/data.ts';
import { esc } from '../news/markdown.ts';
import { actionHref, type Action, type Theme } from './link.ts';
import { EMBED_CSS } from './style.ts';

/** A widget's words, numbers and dates in its language, and the address its actions lead from. */
export type Say = Readonly<{ locale: Locale; t: T<'embed'>; desk: T<'desk'>; f: Format }>;

export function sayOf(locale: Locale = DEFAULT_LOCALE): Say {
  const messages = messagesOf(locale);
  return { locale, t: translator(locale, messages, 'embed', en), desk: translator(locale, messages, 'desk', en), f: formatOf(locale) };
}

/** Where a widget is drawn for: the site's own address, the partner's code, the theme, the words. */
export type Frame = Readonly<{ origin: string; code: string | null; theme: Theme; say: Say }>;

const MINUS = '−';

/** A signed percent in the widget's language: «+1.24%», «−0.31%» — a loss in the same weight as a gain. */
function signed(f: Format, pct: number, digits = 2): string {
  const said = f.percent(Math.abs(pct) / 100, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  if (Number(Math.abs(pct).toFixed(digits)) === 0) return said;
  return `${pct < 0 ? MINUS : '+'}${said}`;
}

const dir = (pct: number) => (pct < 0 ? 'down' : 'up');
const usdShort = (f: Format, n: number) => f.usd(n, { notation: 'compact', maximumFractionDigits: 1 });
const timeOf = (f: Format, ms: number) => f.date(ms, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC' });
/** This hour's funding (a fraction) as the widget says it: «0.0013%». */
const fundingOf = (f: Format, rate: number) => `${rate < 0 ? MINUS : ''}${f.percent(Math.abs(rate), { minimumFractionDigits: 4, maximumFractionDigits: 4 })}`;

/** A link out of the frame: a new tab, the page around the widget left as it was; its words say so to a screen reader. */
function out(cls: string, href: string, inner: string, { t }: Say, label?: string): string {
  return `<a class="${cls}" href="${esc(href)}" target="_blank" rel="noopener"${label ? ` aria-label="${esc(label)}"` : ''}>${inner}<span class="sr"> (${esc(t('widget.newTab'))})</span></a>`;
}

/** A market's mark: its logo from this site's own files, or its ticker's letters where no venue shows one. */
function logo(coin: string, small = false): string {
  const src = logoOf(coin);
  const cls = `logo${small ? ' sm' : ''}`;
  const size = small ? 20 : 28;
  return src ? `<img class="${cls}" src="${esc(src)}" alt="" width="${size}" height="${size}" decoding="async">` : `<span class="${cls} mono" aria-hidden="true">${esc(monogramOf(coin))}</span>`;
}

/** A market's name as a person reads it: «Bitcoin», «NVIDIA», or its pair where it has no name of its own. */
const nameOf = (m: Pick<Market, 'coin' | 'symbol'>) => humanNameOf(m) ?? pairOf(m);
const venueOf = (m: Pick<Market, 'dex' | 'venue'>, { t }: Say) => (m.dex ? t('widget.hip3', { venue: m.venue }) : m.venue);

/** The foot of a widget: when its numbers were read, and RXN's mark — a link to the terminal. */
function foot(frame: Frame, at: number | null): string {
  const { say } = frame;
  const read = at === null ? '' : `<span>${esc(say.t('widget.asOf', { time: timeOf(say.f, at) }))}</span>`;
  return `<footer class="foot">${read || '<span></span>'}${out('mark', actionHref(frame.origin, frame.code, { terminal: true }), 'RXN', say, 'RXN')}</footer>`;
}

/** One whole widget: the head that keeps it out of search, its one style, its body. */
function page(frame: Frame, title: string, body: string): string {
  const lang = LOCALE_INFO[frame.say.locale].tag;
  return `<!doctype html><html lang="${esc(lang)}" class="t-${frame.theme}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${esc(title)}</title><style>${EMBED_CSS}</style></head><body>${body}</body></html>`;
}

const card = (cls: string, inner: string) => `<main class="w ${cls}">${inner}</main>`;

/** «Trade on RXN» — or «Trade BTC on RXN», its ticket on the side asked for. */
export function buttonPage(frame: Frame, market: string | null, side: 'long' | 'short' | null): string {
  const { t } = frame.say;
  const symbol = market ? (market.includes(':') ? market.slice(market.indexOf(':') + 1) : market) : null;
  const words = symbol ? t('widget.tradeMarket', { market: symbol }) : t('widget.trade');
  const action: Action = market ? { trade: { market, ...(side ? { side } : {}) } } : { terminal: true };
  return page(frame, words, `<main class="btn">${out('go', actionHref(frame.origin, frame.code, action), esc(words), frame.say)}</main>`);
}

/** A market's card: its name and venue, its price and day, funding, open interest and volume; «Trade», Long and Short. */
export function marketPage(frame: Frame, m: Market): string {
  const { say } = frame;
  const { t, f } = say;
  const name = nameOf(m);
  const symbol = m.symbol;
  const go = (side?: 'long' | 'short') => actionHref(frame.origin, frame.code, { trade: { market: m.coin, ...(side ? { side } : {}) } });
  const body = card(
    'mk',
    `<header class="top">${logo(m.coin)}<div><h1 class="h">${esc(name)}</h1><p class="s">${esc(humanNameOf(m) ? pairOf(m) : m.cls ? say.desk(`markets.classOne.${m.cls}`) : pairOf(m))}</p></div><span class="chip">${esc(venueOf(m, say))}</span></header>` +
      `<div class="px"><b class="n">${esc(formatPrice(m.price, m.szDecimals))}</b><span class="chg n ${dir(m.change)}">${esc(signed(f, m.change))}</span><span class="s">${esc(t('widget.day'))}</span></div>` +
      `<dl class="facts"><div><dt>${esc(t('widget.funding'))}</dt><dd class="n">${esc(t('widget.fundingHour', { rate: fundingOf(f, m.ctx.funding) }))}<small>${esc(t('widget.fundingYear', { rate: signed(f, fundingYear(m.ctx.funding) * 100, 1) }))}</small></dd></div>` +
      `<div><dt>${esc(t('widget.openInterest'))}</dt><dd class="n">${esc(usdShort(f, openInterestUsd(m.ctx)))}</dd></div>` +
      `<div><dt>${esc(t('widget.volume'))}</dt><dd class="n">${esc(usdShort(f, m.ctx.dayNtlVlm))}</dd></div></dl>` +
      `<div class="acts">${out('go', go(), esc(t('widget.tradeShort', { market: symbol })), say)}${out('q l', go('long'), esc(t('widget.long')), say)}${out('q sh', go('short'), esc(t('widget.short')), say)}</div>` +
      foot(frame, m.readAt),
  );
  return page(frame, t('widget.tradeMarket', { market: symbol }), body);
}

/**
 * A class's busiest markets: name, price, the day's move and this hour's funding — each row the market's ticket. None:
 * the venue answered and lists no market of the class, said so.
 */
export function screenerPage(frame: Frame, cls: MarketClass, markets: readonly Market[], at: number | null): string {
  const { say } = frame;
  const { t, f, desk } = say;
  const className = desk(`markets.classes.${cls}`);
  const rows = markets
    .map((m) =>
      `<li>${out(
        'row',
        actionHref(frame.origin, frame.code, { trade: { market: m.coin } }),
        `${logo(m.coin, true)}<span class="nm"><b>${esc(m.symbol)}</b><small>${esc(m.dex ? m.venue : nameOf(m))}</small></span><span class="v n">${esc(formatPrice(m.price, m.szDecimals))}<small>${esc(fundingOf(f, m.ctx.funding))}</small></span><span class="c n ${dir(m.change)}">${esc(signed(f, m.change))}</span>`,
        say,
        `${t('widget.tradeShort', { market: m.symbol })}: ${formatPrice(m.price, m.szDecimals)}, ${signed(f, m.change)}`,
      )}</li>`,
    )
    .join('');
  const head = `<div class="head" aria-hidden="true"><span></span><span>${esc(t('widget.screenerHead.market'))}</span><span>${esc(t('widget.screenerHead.price'))} · ${esc(t('widget.screenerHead.funding'))}</span><span>${esc(t('widget.day'))}</span></div>`;
  const list = rows ? `${head}<ul class="rows">${rows}</ul>` : `<p class="none">${esc(t('widget.screenerNone'))}</p>`;
  const body = card('sc', `<header class="top"><div><h1 class="h">${esc(t('widget.screenerTitle', { class: className }))}</h1></div></header>${list}${foot(frame, at)}`);
  return page(frame, t('widget.screenerTitle', { class: className }), body);
}

/** An event of the week as the widget lists it: when, what, the market it is (earnings), RXN's suggested leverage through it. */
export type EmbedEvent = Readonly<{ at: number; kind: 'earnings' | 'cpi' | 'jobs' | 'fomc'; when: 'pre' | 'post' | 'day' | null; leverage: number; coin: string | null; symbol: string | null }>;

/** HIP-3's events of the next seven days: earnings of the stocks RXN lists, and the US releases that move every class. */
export function calendarPage(frame: Frame, events: readonly EmbedEvent[], at: number): string {
  const { say } = frame;
  const { t, f } = say;
  const day = (ms: number) => f.date(ms, { weekday: 'short', day: 'numeric', timeZone: 'UTC' });
  const rows = events
    .map((e) => {
      const when = e.when && e.when !== 'day' ? `${t(`widget.when.${e.when}`)} · ` : e.when === 'day' ? `${t('widget.when.day')} · ` : '';
      const inner = `<time datetime="${new Date(e.at).toISOString()}"><b>${esc(day(e.at))}</b>${e.when === 'day' ? '' : `${esc(timeOf(f, e.at))} UTC`}</time><span class="nm"><b>${esc(t(`widget.event.${e.kind}`, { market: e.symbol ?? '' }))}</b><small>${esc(`${when}${t('widget.suggested', { x: e.leverage })}`)}</small></span>`;
      return e.coin && e.symbol
        ? `<li>${out('ev', actionHref(frame.origin, frame.code, { trade: { market: e.coin } }), `${inner}<span class="to">${esc(t('widget.tradeShort', { market: e.symbol }))}</span>`, say)}</li>`
        : `<li><div class="ev">${inner}<span></span></div></li>`;
    })
    .join('');
  const list = rows ? `<ul class="rows">${rows}</ul>` : `<p class="none">${esc(t('widget.calendarNone'))}</p>`;
  const body = card('ca', `<header class="top"><div><h1 class="h">${esc(t('widget.calendarTitle'))}</h1></div></header>${list}${foot(frame, at)}`);
  return page(frame, t('widget.calendarTitle'), body);
}

/** The RXN Weekend Index of HIP-3: a weekend day's volume against a weekday's, HIP-3's share of each, and its busiest market. */
export function weekendPage(frame: Frame, weekend: Hip3Weekend | null, top: Market | null, at: number): string {
  const { say } = frame;
  const { t, f } = say;
  const pct = (n: number) => f.percent(n / 100, { maximumFractionDigits: 0 });
  const said = weekend
    ? `<div class="big"><b class="n">${esc(pct(weekend.weekend.index))}</b></div><p class="line">${esc(t('widget.weekendLine', { index: pct(weekend.weekend.index) }))}</p><p class="line">${esc(t('widget.weekendShare', { weekend: pct(weekend.shareWeekend), weekday: pct(weekend.shareWeekday) }))}</p>`
    : `<p class="none">${esc(t('widget.weekendNone'))}</p>`;
  const act = top ? `<div class="acts">${out('go', actionHref(frame.origin, frame.code, { trade: { market: top.coin } }), esc(t('widget.tradeMarket', { market: top.symbol })), say)}</div>` : '';
  const body = card('wk', `<header class="top"><div><h1 class="h">${esc(t('widget.weekendTitle'))}</h1></div></header>${said}${act}${foot(frame, at)}`);
  return page(frame, t('widget.weekendTitle'), body);
}

/** An agent's line on the arena's board, as the widget shows it. */
export type ArenaLine = Readonly<{ place: number; name: string; returnBps: number | null; netMicro: number }>;

/** The way from the arena's widget to the arena's whole board, in a new tab. */
const arenaAct = (frame: Frame) => `<div class="acts">${out('go', actionHref(frame.origin, frame.code, { place: 'arena' }), esc(frame.say.t('widget.arenaOpen')), frame.say)}</div>`;

/**
 * The widget's board from the arena's view: its ranked live agents, best first, by their listings' names; `season` 0 until
 * RXN's season is open — the widget names no season then; `lines` null when the table could not be read.
 */
export function arenaBoardOf(view: ArenaData): Readonly<{ season: number; at: number | null; lines: readonly ArenaLine[] | null }> {
  const season = view.open ? view.season.n : 0;
  if (!view.snapshot) return { season, at: null, lines: null };
  const lines = view.snapshot.board.live
    .filter((row) => row.place !== null)
    .sort((a, b) => (a.place ?? 0) - (b.place ?? 0))
    .map((row) => ({ place: row.place ?? 0, name: view.agents[row.agent]?.listing.name ?? row.agent, returnBps: row.returnBps, netMicro: row.netMicro }));
  return { season, at: view.snapshot.at, lines };
}

/**
 * The arena's leaders: place, agent, return on its budget, its net — and the way to the whole board. `lines` null: the
 * table could not be read just now (RXN's own read, not the venue's silence); `season` null: not known either; 0: before
 * RXN's season opens — no season named.
 */
export function arenaPage(frame: Frame, season: number | null, lines: readonly ArenaLine[] | null, at: number | null): string {
  const { say } = frame;
  const { t, f } = say;
  const rows = (lines ?? [])
    .map(
      (l) =>
        `<li><div class="row"><span class="place n">${l.place}</span><span class="nm"><b>${esc(l.name)}</b></span><span class="v n">${esc(`${l.netMicro < 0 ? MINUS : ''}${f.usd(Math.abs(l.netMicro) / 1_000_000, { maximumFractionDigits: 0 })}`)}</span><span class="c n ${l.returnBps === null ? '' : dir(l.returnBps)}">${l.returnBps === null ? '—' : esc(signed(f, l.returnBps / 100, 1))}</span></div></li>`,
    )
    .join('');
  const named = season !== null && season > 0;
  const list = rows ? `<div class="head" aria-hidden="true"><span></span><span></span><span></span><span>${esc(t('widget.arenaReturn'))}</span></div><ul class="rows">${rows}</ul>` : `<p class="none">${esc(t(lines === null ? 'widget.arenaUnread' : named ? 'widget.arenaNone' : 'widget.arenaNonePlain'))}</p>`;
  const title = season === null ? t('widget.arenaUnread') : named ? t('widget.arenaTitle', { n: season }) : t('widget.arenaTitlePlain');
  const top = season === null ? '' : `<header class="top"><div><h1 class="h">${esc(title)}</h1></div></header>`;
  const body = card('ar', `${top}${list}${arenaAct(frame)}${foot(frame, at)}`);
  return page(frame, title, body);
}

/** A widget for a market the venue does not list. */
export function lostPage(frame: Frame): string {
  return page(frame, frame.say.t('widget.lost'), card('x', `<p class="none">${esc(frame.say.t('widget.lost'))}</p>${foot(frame, null)}`));
}

/** A widget whose numbers the venue did not give: said so, never a blank card — and only then, never for an empty answer. */
export function unavailablePage(frame: Frame): string {
  return page(frame, frame.say.t('widget.unavailable'), card('x', `<p class="none">${esc(frame.say.t('widget.unavailable'))}</p>${foot(frame, null)}`));
}
