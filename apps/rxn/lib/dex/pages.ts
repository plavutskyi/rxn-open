/**
 * A HIP-3 venue's page, rxn.gg/dex/<name>, as whole HTML written by the server with no script of
 * Next's — as the markets' pages are (`../markets/pages.ts`, whose document, header and footer it shares): the venue's
 * name and four numbers (volume, open interest, markets, growth mode), the one orange button into its busiest market,
 * its ten busiest markets as the list's rows each with its own «Trade» and the rest behind «All» (as rxn.gg/markets
 * shows a class), its newest listings, its hours, its facts from Hyperliquid's list behind «Details», and what its own
 * team can copy — the widgets and a partner link — only those the site's registry of features says are live
 * (`lib/docs/features.ts`). Every name and figure is Hyperliquid's or the venue's own. Pure: tested by `dex.test.mjs`.
 * Relative imports only.
 */

import { DEFAULT_LOCALE } from '../../i18n/config.ts';
import { formatOf } from '../../i18n/format.ts';
import { en, messagesOf } from '../../i18n/messages/index.ts';
import { translator, type T } from '../../i18n/t.ts';
import { badgeMarkdown, iframeHtml, type Choice } from '../embed/link.ts';
import { formatFunding, formatPct, formatPrice, formatUsdCompact, openInterestUsd } from '../market/hyperliquid.ts';
import { twinName } from '../market/lines.ts';
import { pairOf, tradeHref, twinsOfMarkets, type Market } from '../markets/data.ts';
import { doc, exchangeChip, logoHtml, nameOf, pctIn, sayOf as marketsSayOf, type Say as MarketsSay } from '../markets/pages.ts';
import { esc } from '../news/markdown.ts';
import { dayOf } from '../news/pages.ts';
import { PARTNER_PATH, tradeQuery } from '../partners/code.ts';
import { SITE } from '../site.ts';
import { dexPath, type DexView } from './data.ts';
import { dexInSearch } from './seo.ts';
import { DEX_CSS } from './style.ts';

/**
 * The words of a venue's page in a language: its own, the markets' pages' it shares (the chip, the heads, «All»), and
 * the site's «Page not found» (`common`) for an address while the pages are switched off.
 */
export type Say = MarketsSay & Readonly<{ d: T<'dex'>; c: T<'common'> }>;

export function sayOf(locale: Say['locale'] = DEFAULT_LOCALE): Say {
  const messages = messagesOf(locale);
  return { ...marketsSayOf(locale), d: translator(locale, messages, 'dex', en), c: translator(locale, messages, 'common', en) };
}

const ENGLISH = sayOf();

/**
 * Where each of what the venue's team can copy stands on this deployment, as the registry of features says
 * (`lib/docs/features.ts` `stateOf`): the widgets (`RXN_EMBED`) and the partner program (`referrals`).
 */
export type Kit = Readonly<{ widgets: boolean; partners: boolean }>;

const moveClass = (pct: number) => (pct < 0 ? 'down' : 'up');
const timeOf = (at: number) => {
  const d = new Date(at);
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')} UTC`;
};

/** An «i» of a few words in place: a `<details>`, so it needs no script (the markets' own). */
const info = (label: string, html: string) => `<details class="i"><summary aria-label="${esc(label)}">i</summary><div class="i-in">${html}</div></details>`;

const chevron = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square"/></svg>';

/** A figure under the venue's name: its term (an «i» where it is a trader's word), its value and a note. */
const stat = (term: string, value: string, note = '', about = '') => `<div><dt>${esc(term)}${about}</dt><dd>${value}${note ? `<small>${esc(note)}</small>` : ''}</dd></div>`;

/** The venue's search words and its link's preview: no promise, no leverage, no word of a campaign. */
export function dexWords(view: DexView, { d }: Say = ENGLISH): Readonly<{ path: string; title: string; description: string }> {
  return { path: dexPath(view.dex.name), title: d('title', { venue: view.venue }), description: d('description', { venue: view.venue }) };
}

/** The busiest market: the orange button's, and the one the widgets' code shows. */
const busiestOf = (view: DexView): Market => view.markets.find((m) => m.coin === view.totals.busiest) ?? view.markets[0]!;

/** The day a market first traded, as the blog writes a day in English and each language's calendar in another. */
const dayIn = (ms: number, say: Say) => (say.locale === DEFAULT_LOCALE ? dayOf(new Date(ms).toISOString()) : formatOf(say.locale).date(ms, { day: 'numeric', month: 'short', year: 'numeric' }));

/**
 * Which markets of the venue carry a growth mark: the exceptions only. Where most of its markets are in growth
 * mode — XYZ: 117 of 122 — a mark on each says nothing; the few at the standard fee are marked instead, and the «i» by the
 * list says so. Where few are, those few carry «Growth», as before.
 */
export function growthMarkOf(view: Pick<DexView, 'growth' | 'markets'>): 'growth' | 'standard' {
  return view.growth.size * 2 > view.markets.length ? 'standard' : 'growth';
}

/** A row's growth mark: «Growth» on a growth market where they are the few, «Standard fee» on the others where they are. */
const growthTag = (m: Market, view: DexView, { d }: Say): string => {
  const growth = view.growth.has(m.coin);
  if (growthMarkOf(view) === 'growth') return growth ? `<span class="tag g">${esc(d('markets.growth'))}</span>` : '';
  return growth ? '' : `<span class="tag sf">${esc(d('markets.standard'))}</span>`;
};

/** A row of the venue's markets: the market's page from its name, its day, and its own «Trade» into the terminal. */
function row(m: Market, view: DexView, fresh: ReadonlySet<string>, say: Say, mark?: string): string {
  const { to, d } = say;
  // Two markets of the venue under one name, in two units: the busier keeps the name, the other says its ticker beside it (`twinsOfMarkets`).
  const human = twinName(nameOf(m), mark);
  const tags = [growthTag(m, view, say), fresh.has(m.coin) ? `<span class="tag nw">${esc(d('markets.new'))}</span>` : ''].join('');
  const under = `${nameOf(m) !== pairOf(m) ? esc(pairOf(m)) : ''}${tags}`;
  return [
    `<div class="mrow dxrow">`,
    `<a class="n" href="${to(`/markets/${m.slug}`)}">${logoHtml(m.coin, 'lg', 28)}<span class="nt"><b>${esc(human)}</b>${under ? `<span>${under}</span>` : ''}</span></a>`,
    `<span class="p">${esc(formatPrice(m.price, m.szDecimals))}</span>`,
    `<span class="c chg ${moveClass(m.change)}">${esc(pctIn(formatPct(m.change), say))}</span>`,
    `<span class="v">${esc(formatUsdCompact(m.ctx.dayNtlVlm))}</span>`,
    `<span class="f">${esc(pctIn(formatFunding(m.ctx.funding), say))}</span>`,
    `<span class="o">${esc(formatUsdCompact(openInterestUsd(m.ctx)))}</span>`,
    `<span class="t"><a class="tk" href="${esc(to(tradeHref(m)))}" data-ref aria-label="${esc(d('markets.tradeAria', { name: human }))}">${esc(d('markets.trade'))}</a></span>`,
    `</div>`,
  ].join('');
}

/**
 * The list's head. Its «Trade» place holds an unseen «Trade» of the rows' own size: the column is as wide as the button
 * in the page's language («Торгувати», «İşlem yap»), and the head's columns stand over the rows'.
 */
const headRow = ({ t, d }: Say) =>
  `<div class="mrow dxrow headrow" aria-hidden="true"><span>${esc(t('head.market'))}</span><span class="p">${esc(t('head.price'))}</span><span class="c">${esc(t('head.day'))}</span><span class="v">${esc(t('head.volume'))}</span><span class="f">${esc(t('head.funding'))}</span><span class="o">${esc(t('head.openInterest'))}</span><span class="t"><span class="tk ghost">${esc(d('markets.trade'))}</span></span></div>`;

/** How many of the venue's markets show before «All» — as many as rxn.gg/markets shows of a class. */
export const SHOWN = 10;

/**
 * The venue's markets, the busiest first: the first `SHOWN` as rows, the rest behind «All» — in the page, so a search
 * and a reader without script have every one; what follows the list stays a screen away, not 120 rows down.
 */
function marketsSection(view: DexView, fresh: ReadonlySet<string>, say: Say): string {
  const { d, t } = say;
  const sorted = [...view.markets].sort((a, b) => b.ctx.dayNtlVlm - a.ctx.dayNtlVlm);
  const twins = twinsOfMarkets(view.markets);
  const rows = (list: readonly Market[]) => list.map((m) => row(m, view, fresh, say, twins.get(m.coin))).join('');
  const rest = sorted.length > SHOWN ? `<details class="details rest"><summary>${esc(t('list.allN', { n: sorted.length }))}${chevron}</summary><div class="details-in"><div class="rows">${rows(sorted.slice(SHOWN))}</div></div></details>` : '';
  // The «i» by the list: what its marks are — the few at the standard fee, or the few in growth mode.
  const marks = growthMarkOf(view) === 'standard' ? d('terms.marksStandard') : d('terms.growth');
  const about = view.growth.size > 0 ? info(d('terms.aboutGrowth'), `<p>${esc(marks)}</p>`) : '';
  return `<section class="dx-sec" id="markets" aria-labelledby="markets-title"><h2 id="markets-title">${esc(d('markets.title'))}<span>${view.markets.length}</span>${about}</h2><div class="rows">${headRow(say)}${rows(sorted.slice(0, SHOWN))}</div>${rest}</section>`;
}

/** The newest listings: the last markets by the venue's numbering, the day each first traded. */
function newestSection(view: DexView, say: Say): string {
  const { d, to } = say;
  if (!view.newest.length) return '';
  const twins = twinsOfMarkets(view.markets);
  const cards = view.newest
    .map(({ market: m, listing }) => {
      const human = twinName(nameOf(m), twins.get(m.coin));
      const day = listing ? `${esc(d('newest.since', { day: dayIn(listing.since, say) }))}${listing.fresh ? ` <span class="tag nw">${esc(d('markets.new'))}</span>` : ''}` : esc(d('newest.unknown'));
      return `<div class="nw-card"><div class="nw-top">${logoHtml(m.coin, 'lg', 28)}<a class="nm" href="${to(`/markets/${m.slug}`)}">${esc(human)}</a></div><div class="nw-day">${day}</div><div class="nw-px"><span>${esc(formatPrice(m.price, m.szDecimals))}</span><span class="chg ${moveClass(m.change)}">${esc(pctIn(formatPct(m.change), say))}</span></div><a class="tk" href="${esc(to(tradeHref(m)))}" data-ref aria-label="${esc(d('markets.tradeAria', { name: human }))}">${esc(d('markets.trade'))}</a></div>`;
    })
    .join('');
  return `<section class="dx-sec" id="new" aria-labelledby="new-title"><h2 id="new-title">${esc(d('newest.title'))}</h2><p class="dx-lead">${esc(d('newest.line', { venue: view.venue }))}</p><div class="newest">${cards}</div></section>`;
}

/** The venue's hours: Hyperliquid's books never close; a US stock's exchange does, and its state now is said. */
function hoursSection(view: DexView, now: number, say: Say): string {
  const { d } = say;
  const chip = view.usStocks ? exchangeChip(now, say) : '';
  const stocks = view.usStocks ? `<p>${esc(d('hours.stocks', { n: view.usStocks }))}</p>${chip}<p>${esc(d('hours.weekendPrices'))}</p>` : '';
  return `<section class="dx-sec" id="hours" aria-labelledby="hours-title"><h2 id="hours-title">${esc(d('hours.title'))}</h2><div class="hours"><p>${esc(d('hours.always'))}</p>${stocks}</div></section>`;
}

/**
 * Where the venue takes cross margin: on all of its markets, on none, or on so many of them — a HIP-3 deployer
 * opens it market by market. Nothing where the build does not say Hyperliquid's rules, or no market is read.
 */
export function marginFact(view: Pick<DexView, 'margin'>, say: Say = ENGLISH): string {
  const m = view.margin;
  if (!m || m.verdict === 'none') return '';
  const { rules } = say;
  const value = m.verdict === 'cross' ? rules('dex.cross') : m.verdict === 'isolated' ? rules('dex.isolated') : rules('dex.mixed', { cross: m.cross, n: m.live });
  return `<div><dt>${esc(rules('dex.label'))}</dt><dd>${esc(value)}<small>${esc(m.verdict === 'mixed' ? `${rules('dex.rest')}. ${rules('dex.about')}` : rules('dex.about'))}</small></dd></div>`;
}

/**
 * The venue as Hyperliquid's list gives it, behind «Details»: its names, deployer, oracle updater and fee recipient. An
 * oracle updater the list leaves empty is no missing oracle: a dex deployed without one has its deployer as its oracle
 * updater (Hyperliquid's HIP-3 deploy, `oracleUpdater`: «if not provided, the deployer is assumed to be oracle updater»).
 */
function factsSection(view: DexView, say: Say): string {
  const { d } = say;
  const address = (a: string | null) => (a ? `<span class="addr">${esc(a)}</span>` : esc(d('facts.notSet')));
  const oracle = view.dex.oracleUpdater ? address(view.dex.oracleUpdater) : `${esc(d('facts.oracleDeployer'))}<small>${esc(d('facts.oracleDeployerNote'))}</small>`;
  const facts = [
    stat(d('facts.fullName'), esc(view.dex.fullName)),
    stat(d('facts.name'), esc(view.dex.name)),
    `<div><dt>${esc(d('facts.deployer'))}</dt><dd>${address(view.dex.deployer)}</dd></div>`,
    `<div><dt>${esc(d('facts.oracleUpdater'))}</dt><dd>${oracle}</dd></div>`,
    `<div><dt>${esc(d('facts.feeRecipient'))}</dt><dd>${address(view.dex.feeRecipient)}</dd></div>`,
    marginFact(view, say),
  ].join('');
  const notes = [d('facts.source'), d('facts.read', { time: timeOf(view.readAt) }), d('facts.risk')].map((n) => `<p class="mk-note">${esc(n)}</p>`).join('');
  return `<details class="details dx-more"><summary>${esc(d('facts.title', { venue: view.venue }))}${chevron}</summary><div class="details-in"><dl class="facts">${facts}</dl>${notes}</div></details>`;
}

/**
 * What the venue's own team can copy: the widgets of its busiest market and a link with a partner code — only
 * what is live here, its line naming only that; with neither, no section. The code carries no partner code: the
 * cabinet builds it with theirs.
 */
function kitSection(view: DexView, kit: Kit, say: Say): string {
  const { d, to, locale } = say;
  if (!kit.widgets && !kit.partners) return '';
  const m = busiestOf(view);
  const name = nameOf(m);
  const choice = (widget: Choice['widget']): Choice => ({ widget, market: m.coin, side: null, cls: '', theme: 'dark', locale, code: null });
  const snip = (label: string, code: string) => `<b class="lbl">${esc(label)}</b><pre class="snip">${esc(code)}</pre>`;
  const docs = `<a href="${to('/docs/partners#widgets')}">${esc(d(kit.partners ? 'kit.docs' : 'kit.docsWidgets'))}</a>`;
  const widgets = kit.widgets
    ? `<div class="kit-box"><h3>${esc(d('kit.widgets'))}</h3>${[
        snip(d('kit.card', { name }), iframeHtml(SITE, choice('market'), name)),
        snip(d('kit.button', { name }), iframeHtml(SITE, choice('button'), d('kit.button', { name }))),
        `<b class="lbl">${esc(d('kit.badge'))}</b><img class="badge" src="/embed/badge/${esc(m.slug)}.svg" alt="" height="20" loading="lazy" decoding="async"><pre class="snip">${esc(badgeMarkdown(SITE, choice('market'), name))}</pre>`,
        `<p>${esc(d(kit.partners ? 'kit.noCode' : 'kit.noCodeAlone'))}</p>`,
      ].join('')}${kit.partners ? '' : `<div class="kit-links">${docs}</div>`}</div>`
    : '';
  const link = `${SITE}${PARTNER_PATH}/${d('kit.codeWord')}?${tradeQuery({ market: m.coin })}`;
  const partner = kit.partners
    ? `<div class="kit-box"><h3>${esc(d('kit.link'))}</h3><p>${esc(d('kit.linkLine', { venue: view.venue }))}</p><pre class="snip">${esc(link)}</pre><div class="kit-links"><a href="${to('/referrals')}">${esc(d('kit.cabinet'))}</a>${docs}</div></div>`
    : '';
  const line = d(kit.widgets && kit.partners ? 'kit.line' : kit.widgets ? 'kit.lineWidgets' : 'kit.lineLink', { venue: view.venue });
  return `<section class="dx-sec" id="kit" aria-labelledby="kit-title"><h2 id="kit-title">${esc(d('kit.title', { venue: view.venue }))}</h2><p class="dx-lead">${esc(line)}</p><div class="kit">${widgets}${partner}</div></section>`;
}

/** The other HIP-3 venues that trade now, each a link to its own page; the markets' list after them. */
function othersSection(view: DexView, say: Say): string {
  const { d, to } = say;
  const all = `<a href="${to('/markets')}">${esc(d('others.all'))}</a>`;
  const pills = view.others.map((o) => `<a href="${to(dexPath(o.name))}"><b>${esc(o.venue)}</b><span>${esc(d('others.markets', { n: o.markets }))}</span></a>`).join('');
  return `<section class="more" aria-labelledby="others-title"><h2 id="others-title">${esc(d('others.title'))}</h2><div class="pills">${pills}${all}</div></section>`;
}

export type DexPageData = Readonly<{ view: DexView; kit: Kit; now: number; say?: Say }>;

/** rxn.gg/dex/<name>: the venue, its numbers, its markets each with a ticket, its newest listings, hours and facts. */
export function dexPage({ view, kit, now, say = ENGLISH }: DexPageData): string {
  const { d, t, to } = say;
  const words = dexWords(view, say);
  const busiest = busiestOf(view);
  const fresh = new Set(view.newest.filter((n) => n.listing?.fresh).map((n) => n.market.coin));
  const chip = view.usStocks ? exchangeChip(now, say) : '';
  const growthAbout = info(d('terms.aboutGrowth'), `<p>${esc(d('terms.growth'))}</p>`);
  const stats = [
    stat(d('stats.volume'), esc(formatUsdCompact(view.totals.volumeUsd))),
    stat(d('stats.openInterest'), esc(formatUsdCompact(view.totals.openInterestUsd)), '', info(t('terms.aboutOpenInterest'), `<p>${esc(t('terms.openInterest'))}</p>`)),
    stat(d('stats.markets'), esc(formatOf(say.locale).number(view.totals.markets))),
    // Growth mode is the desk's figure: a phone keeps the plain three (`style.ts`).
    stat(d('stats.growth'), esc(formatOf(say.locale).number(view.totals.growth)), d('stats.growthOf', { n: view.totals.markets }), growthAbout).replace('<div>', '<div class="growth">'),
  ].join('');
  const left = `<div><div class="kicker"><span class="rubric">${esc(d('kicker'))}</span>${chip}</div><h1 class="mk-name${view.venue.length > 9 ? ' long' : ''}">${esc(view.venue)}<span class="mk-full">${esc(d('sub', { dex: view.dex.name, n: view.totals.markets }))}</span></h1><p class="dx-line">${esc(d('line', { venue: view.venue }))}</p><div class="mk-act"><a class="go" href="${esc(to(tradeHref(busiest)))}" data-ref>${esc(d('trade', { name: nameOf(busiest) }))}</a></div></div>`;
  const hero = `<section class="mk dx"><div class="mk-in">${left}<dl class="mk-stats">${stats}</dl></div></section>`;
  const main = `${hero}${marketsSection(view, fresh, say)}${newestSection(view, say)}${hoursSection(view, now, say)}${factsSection(view, say)}${kitSection(view, kit, say)}${othersSection(view, say)}`;
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: t('list.title'), item: `${SITE}${to('/markets')}` },
      { '@type': 'ListItem', position: 2, name: view.venue, item: `${SITE}${to(words.path)}` },
    ],
  };
  // In search in English and while people trade on it; in every other language a page for its reader alone (`seo.ts`).
  return doc({ ...words, index: dexInSearch(view, say.locale), follow: true, alternates: false, ld, quiet: true, main, say, css: DEX_CSS, back: '/markets' });
}

/**
 * An address under /dex while the venues' pages are switched off (`flag.ts`): the site's own «Page not found»
 * (`common.notFound`), saying nothing of any venue — XYZ trades whether or not this site has its page.
 */
export function closedPage(say: Say = ENGLISH): string {
  const { c, to } = say;
  const main = `<div class="lost"><div><h1 class="h1">${esc(c('notFound.heading'))}</h1><p>${esc(c('notFound.line'))}</p><div class="row center"><a class="quiet" href="${to('/markets')}">${esc(c('notFound.markets'))}</a><a class="quiet" href="${to('/')}">${esc(c('notFound.home'))}</a></div></div></div>`;
  return doc({ path: '/markets', title: c('notFound.title'), description: c('notFound.line'), canonical: false, index: false, main, say, css: DEX_CSS });
}

/** An address under /dex that is no HIP-3 venue with a market that trades: the site's 404 in the markets' words. */
export function lostPage(say: Say = ENGLISH): string {
  const { d, to } = say;
  const main = `<div class="lost"><div><h1 class="h1">${esc(d('lost.heading'))}</h1><p>${esc(d('lost.line'))}</p><div class="row center"><a class="quiet" href="${to('/markets')}">${esc(d('lost.all'))}</a><a class="quiet" href="${to('/')}">${esc(d('lost.home'))}</a></div></div></div>`;
  return doc({ path: '/markets', title: d('lost.title'), description: d('lost.description'), canonical: false, index: false, main, say, css: DEX_CSS });
}
