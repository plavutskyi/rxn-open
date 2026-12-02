/**
 * The pages of rxn.gg/markets as whole HTML, written by the server with no script of Next's, as rxn.gg/news is
 * (`../news/pages.ts`): the list of every market — search, a tab a class, funding and open interest, HIP-3's RXN
 * Weekend Index under it — a market's own page, the page for an address that is no market and the one for a venue
 * that didn't answer. A market's page shows its name, its price, its four numbers and the way into the terminal; the
 * rest waits behind «Details». The site's one header and footer (`../chrome.ts`). One style and one small script, both
 * allowed by hash (`serve.ts`). Pure: tested by `markets.test.mjs`. Relative imports only.
 */

import { DEFAULT_LOCALE, LIVE_LOCALES, LOCALE_INFO, localePath, type Locale } from '../../i18n/config.ts';
import { formatOf } from '../../i18n/format.ts';
import { languagesOf } from '../../i18n/meta.ts';
import { en, messagesOf } from '../../i18n/messages/index.ts';
import { translator, type T } from '../../i18n/t.ts';
import { footerHtml, headerHtml } from '../chrome.ts';
import { nyParts, usSession } from '../calendar/sessions.ts';
import { MARKET_CLASSES, type MarketClass } from '../market/classes.ts';
import { findPlain, findWordsOf } from '../market/find.ts';
import { logoOf, monogramOf } from '../market/names.ts';
import { ON_LIGHT } from '../market/plates.ts';
import { formatFunding, formatPct, formatPrice, formatUsdCompact, fundingYear, openInterestUsd, oracleOf, priceDecimals } from '../market/hyperliquid.ts';
import { esc } from '../news/markdown.ts';
import { dayOf, REF_SCRIPT } from '../news/pages.ts';
import { FONT_FILES } from '../news/style.ts';
import { jsonLd, PAGES, SITE } from '../site.ts';
import { twinName } from '../market/lines.ts';
import { companyOf, followsUs, humanNameOf, lineNameOf, linesOf, ownUnit, pairOf, shownOf, tradeHref, twinsOfLines, unitOf, type Hip3Weekend, type Line, type Market, type Weekend } from './data.ts';
import { marketInSearch } from './seo.ts';
import { MARKETS_CSS } from './style.ts';
import { SCREENER_PATH } from '../movers/flag.ts';
import { NEW_DCA_PATH, NEW_GRID_PATH } from '../bots/paths.ts';
import { SPOT_PATH } from '../spot/switch.ts';

const TERMINAL = '/trade';

/**
 * The words of a markets page in a language: its own, the class names and venue words the terminal's list
 * uses, the terminal's word on funding, its addresses.
 */
export type Say = Readonly<{ locale: Locale; t: T<'markets'>; desk: T<'desk'>; chrome: T<'chrome'>; rules: T<'venueRules'>; to: (path: string) => string }>;

export function sayOf(locale: Locale = DEFAULT_LOCALE): Say {
  const messages = messagesOf(locale);
  return { locale, t: translator(locale, messages, 'markets', en), desk: translator(locale, messages, 'desk', en), chrome: translator(locale, messages, 'chrome', en), rules: translator(locale, messages, 'venueRules', en), to: (path) => localePath(locale, path) };
}

const ENGLISH = sayOf();

/**
 * A percent the venue's formatter wrote («+0.29%», «−0.0714%»), in the page's language: «+0,29%», «%0,29»; the same
 * digits and sign. English keeps the formatter's own.
 */
/** A class's name inside a sentence: «stocks», but «Pre-IPO» and «FX» as they are — only a capital before small letters drops. */
const inSentence = (name: string, locale: Locale): string => (/^\p{Lu}\p{Ll}/u.test(name) ? name[0]!.toLocaleLowerCase(LOCALE_INFO[locale].intl) + name.slice(1) : name);

export function pctIn(text: string, { locale }: Say): string {
  const m = text.match(/^([+−-]?)(\d+(?:\.\d+)?)%$/);
  if (!m || locale === DEFAULT_LOCALE) return text;
  const places = m[2]!.split('.')[1]?.length ?? 0;
  const said = formatOf(locale).percent(Number(m[2]) / 100, { minimumFractionDigits: places, maximumFractionDigits: places });
  return `${m[1]}${said}`;
}

/**
 * The page's live price: while a market's page is open and in view, its mid is asked of Hyperliquid every ten seconds
 * (`allMids`, the dex the page names) and the price and the day's move are written again. The venue's mids still give a
 * delisted market's last price, frozen, so whether it trades is asked apart: which markets of its dex the venue delisted
 * (`data-state`, the site's own answer from the venue's list, kept a minute on the CDN — `serve.ts` `serveDelisted`),
 * as the page opens — a copy the CDN kept from before is put right at once — and then once a minute. A market delisted,
 * or missing from two answers of the mids in a row: its last price stays, grey, with the page's word for it beside it
 * («Delisted — last price», `data-gone-word`), its note shows, the day's move and figures and the button to trade go,
 * and the asking stops — never a price left standing as if it were live. The chips of other markets ask the same of
 * their own dexes (each `a[data-coin][data-state]`, one ask a dex): a chip of a market delisted since hides — a copy the
 * CDN kept never leads to a page that is gone. Read only. Its text is fixed: the policy names it by hash.
 */
export const LIVE_SCRIPT =
  "(function(){var m=document.querySelector('[data-live][data-api]');if(!m)return;var coin=m.getAttribute('data-coin'),dex=m.getAttribute('data-dex'),api=m.getAttribute('data-api'),st=m.getAttribute('data-state'),prev=+m.getAttribute('data-prev'),d=+m.getAttribute('data-dec'),px=m.querySelector('[data-px]'),ch=m.querySelector('[data-chg]'),busy=false,miss=0,last=0,done=false,timer;function gone(){if(done)return;done=true;clearInterval(timer);px.className='gone';ch.textContent='';ch.className='chg';[].forEach.call(m.querySelectorAll('[data-gone-word],[data-gone-note]'),function(n){n.hidden=false});[].forEach.call(document.querySelectorAll('[data-gone-hide]'),function(n){n.hidden=true})}function state(){if(done)return;last=Date.now();var asks={},chips=[].slice.call(document.querySelectorAll('a[data-coin][data-state]'));if(st)asks[st]=1;chips.forEach(function(a){asks[a.getAttribute('data-state')]=1});Object.keys(asks).forEach(function(u){fetch(u).then(function(r){return r.ok?r.json():null}).then(function(j){if(!j||!Array.isArray(j.delisted))return;chips.forEach(function(a){if(a.getAttribute('data-state')===u&&j.delisted.indexOf(a.getAttribute('data-coin'))>=0)a.hidden=true});if(u===st&&j.delisted.indexOf(coin)>=0)gone()}).catch(function(){})})}function tick(){if(done||document.hidden)return;if(Date.now()-last>=60000)state();if(busy)return;busy=true;fetch(api,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(dex?{type:'allMids',dex:dex}:{type:'allMids'})}).then(function(r){return r.ok?r.json():null}).then(function(j){if(done||!j||typeof j!=='object')return;var v=+j[coin];if(!(v>0)){if(++miss>=2)gone();return}miss=0;px.textContent=v.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});if(prev>0){var p=(v-prev)/prev*100,a=Math.abs(p).toFixed(2),l=m.getAttribute('data-intl');ch.textContent=(+a===0?'':(p<0?'\\u2212':'+'))+(l?(+a/100).toLocaleString(l,{style:'percent',minimumFractionDigits:2,maximumFractionDigits:2}).replace(/\\s+%/,'%'):a+'%');ch.className='chg '+(p<0?'down':'up')}}).catch(function(){}).then(function(){busy=false})}state();timer=setInterval(tick,10000);document.addEventListener('visibilitychange',tick)})();";

/**
 * How old the list is (beside its count): «Live» while Hyperliquid answered under a minute ago, else «Updated 75 s ago»,
 * «Updated 4 min ago» — counted in the browser from the moment the venue answered (`data-at`), so a copy the CDN kept
 * says its own age, and written again every ten seconds. The words are the page's (`data-live`, `data-s`, `data-m`, the
 * number in place of `#`). Its text is fixed: the policy names it by hash.
 */
export const AGE_SCRIPT =
  "(function(){var a=document.querySelector('[data-age]');if(!a)return;var at=+a.getAttribute('data-at');function tick(){var s=Math.max(0,Math.round((Date.now()-at)/1000));if(s<60){a.textContent=a.getAttribute('data-live');a.className='age live'}else{a.textContent=s<120?a.getAttribute('data-s').replace('#',String(s)):a.getAttribute('data-m').replace('#',String(Math.floor(s/60)));a.className='age'}}tick();setInterval(tick,10000)})();";

/**
 * The list's search and tabs: a tab shows its class whole, the search shows every market whose words hold what is typed,
 * across the classes, and — by the rule of the terminal's search (`../market/find.ts`) — every market whose class or
 * thing starts with it in any of the site's languages, from three letters (two signs of Chinese, Japanese or Korean),
 * a shorter word only whole: «ar» never pulls every stock in by «shares». The script names the accents and the signs it
 * drops by their ranges, not by Unicode classes: a page's text never holds a brace a test would read as an unfilled word.
 * Nothing found says so. Without the script the tabs are links to their class and the search stays
 * hidden. Its text is fixed: the policy names it by hash.
 */
export const FIND_SCRIPT =
  "(function(){var bar=document.querySelector('[data-find]');if(!bar)return;var q=bar.querySelector('input'),tabs=[].slice.call(bar.querySelectorAll('[data-tab]')),secs=[].slice.call(document.querySelectorAll('[data-cls]')),none=document.querySelector('[data-none]'),cur='all',dense=/[\\u3040-\\u30ff\\u3400-\\u9fff\\uac00-\\ud7af]/;function plain(s){return s.toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f\\u3099\\u309a]/g,'').normalize('NFC').replace(/[\\s\\-\\u2010-\\u2015.,:;'\\u2019()\\/&+\\u00b7]/g,'')}q.parentNode.hidden=false;function apply(){var t=q.value.trim().toLowerCase(),p=plain(t),enough=p.length>=3||(p.length>=2&&dense.test(p)),any=false;secs.forEach(function(s){var on=cur==='all'||s.getAttribute('data-cls')===cur,n=0;[].forEach.call(s.querySelectorAll('a.mrow'),function(r){var w=r.getAttribute('data-w')||'',hit=!t||r.getAttribute('data-k').indexOf(t)>=0||(!!p&&!!w&&w.split(' ').some(function(x){return x===p||(enough&&x.indexOf(p)===0)}));r.hidden=!hit;if(hit)n++});var d=s.querySelector('details.rest');if(d&&(t||cur!=='all'))d.open=true;s.hidden=!on||!n;if(on&&n)any=true});none.hidden=any;tabs.forEach(function(b){if(b.getAttribute('data-tab')===cur)b.setAttribute('aria-current','true');else b.removeAttribute('aria-current')})}tabs.forEach(function(b){b.addEventListener('click',function(e){e.preventDefault();cur=b.getAttribute('data-tab');apply()})});q.addEventListener('input',apply)})();";

/**
 * The list's columns in order (as Binance Markets and CoinGlass sort theirs): a head pressed orders every
 * class by it, largest first, again the other way, a third time back to the day's volume — the order the page is written
 * in. The ten first stay in view and the rest under «All»; a market with no figure stays last. Each head is a column
 * head with `aria-sort` (its own small table, labelled by its class's heading: the lines under it are links). Without
 * the script the list keeps its volume order. Its text is fixed: the policy names it by hash.
 */
export const SORT_SCRIPT =
  "(function(){var heads=[].slice.call(document.querySelectorAll('[data-sort]')),qbar=document.querySelector('[data-qsort-bar]'),qbtns=[].slice.call(document.querySelectorAll('[data-qsort]'));if(!heads.length)return;if(qbar)qbar.hidden=false;var key='v',dir=-1;function val(r){var v=parseFloat(r.getAttribute('data-s'+key));return isNaN(v)?null:v}function apply(){[].forEach.call(document.querySelectorAll('[data-cls]'),function(s){var boxes=s.querySelectorAll('.rows'),rows=[].slice.call(s.querySelectorAll('a.mrow')),n=+(s.getAttribute('data-n')||10);rows.sort(function(a,b){var x=val(a),y=val(b);if(x===null)return y===null?0:1;if(y===null)return -1;return (x-y)*dir});rows.forEach(function(r,i){(i<n||boxes.length<2?boxes[0]:boxes[1]).appendChild(r)})});heads.forEach(function(h){var on=h.getAttribute('data-sort')===key;h.parentNode.setAttribute('aria-sort',on?(dir<0?'descending':'ascending'):'none');if(on)h.setAttribute('data-dir',dir<0?'desc':'asc');else h.removeAttribute('data-dir')});var cur=key+':'+(dir<0?'desc':'asc');qbtns.forEach(function(b){b.setAttribute('aria-pressed',b.getAttribute('data-qsort')===cur?'true':'false')})}heads.forEach(function(h){h.addEventListener('click',function(){var k=h.getAttribute('data-sort');if(k===key){if(dir<0)dir=1;else{key='v';dir=-1}}else{key=k;dir=-1}apply()})});qbtns.forEach(function(b){b.addEventListener('click',function(){var p=b.getAttribute('data-qsort').split(':');key=p[0];dir=p[1]==='asc'?1:-1;apply()})})})();";

/**
 * Direct 1-click Trade trigger inside a market row without nesting an anchor inside an anchor (`a.mrow`): click or
 * Enter/Space on `[data-trade]` stops the row navigation and opens the terminal straight on that market. Without JS,
 * the row itself still navigates cleanly to the market's page. Its text is fixed: the policy names it by hash.
 */
export const TRADE_CLICK_SCRIPT =
  "(function(){function go(el,e){var u=el&&el.getAttribute('data-trade');if(!u)return;e.preventDefault();e.stopPropagation();location.assign(u)}document.addEventListener('click',function(e){var t=e.target&&e.target.closest&&e.target.closest('[data-trade]');if(t)go(t,e)});document.addEventListener('keydown',function(e){if(e.key!=='Enter'&&e.key!==' ')return;var t=e.target&&e.target.closest&&e.target.closest('[data-trade]');if(t)go(t,e)})})();";

/** The one script of every markets page: the tag a post's link carries (as on /news), the live price, the list's age, search, 1-click trade and order. */
export const MARKETS_SCRIPT = `${REF_SCRIPT}${LIVE_SCRIPT}${AGE_SCRIPT}${FIND_SCRIPT}${TRADE_CLICK_SCRIPT}${SORT_SCRIPT}`;

type Image = Readonly<{ url: string; width: number; height: number; alt: string }>;

/** The preview of the list and of a page with none of its own. */
const listImage = ({ t }: Say): Image => ({ url: `${SITE}/markets/opengraph-image.png`, width: 1200, height: 630, alt: t('listImageAlt') });

const chevron = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square"/></svg>';

function details(title: string, html: string, cls = ''): string {
  return `<details class="details${cls ? ` ${cls}` : ''}"><summary>${esc(title)}${chevron}</summary><div class="details-in">${html}</div></details>`;
}

/** An «i» that opens a few words in place: a `<details>`, so it needs no script. */
function info(label: string, html: string): string {
  return `<details class="i"><summary aria-label="${esc(label)}">i</summary><div class="i-in">${html}</div></details>`;
}

/**
 * A market's mark: the logo the venue shows, from the site's own files (`img-src 'self'`), or — where no venue
 * shows one — its ticker's letters (`monogramOf`), as the terminal draws them.
 */
export function logoHtml(coin: string, cls: string, size: number, lazy = true): string {
  const src = logoOf(coin);
  const pad = src && ON_LIGHT.has(src.slice(src.lastIndexOf('/') + 1, -'.webp'.length)) ? ' pad' : '';
  return src ? `<img class="${cls}${pad}" src="${esc(src)}" alt="" width="${size}" height="${size}"${lazy ? ' loading="lazy"' : ''} decoding="async">` : `<span class="${cls} lt" aria-hidden="true">${esc(monogramOf(coin))}</span>`;
}

const terminalLink = (cls: string, words: string, href: string) => `<a class="${cls}" href="${esc(href)}" data-ref>${words}</a>`;

type Doc = Readonly<{
  path: string;
  title: string;
  description: string;
  canonical?: boolean;
  index: boolean;
  /** Out of search but its links followed: a market's page in a language search doesn't keep (`seo.ts`). */
  follow?: boolean;
  /** Names its address in every language by `hreflang`: only a page that is in search in each of them (the list). */
  alternates?: boolean;
  ld?: unknown;
  image?: Image;
  quiet?: boolean;
  main: string;
  say?: Say;
  /** The page's one style block: the markets' own, or a page's that starts from it (a HIP-3 venue's). */
  css?: string;
  /** The page this one stands under, for a phone's «Back»: a market's page and a venue's go back to the markets. */
  back?: string;
}>;

/**
 * One whole page: head for search and the preview, the header, the main part, the footer, the one script. `path` is the
 * English address: the page names itself at its language's and lists every language's.
 */
export function doc({ path, title, description, canonical = true, index, follow = false, alternates = true, ld, image, quiet = false, main, say = ENGLISH, css = MARKETS_CSS, back }: Doc): string {
  const url = `${SITE}${say.to(path)}`;
  const picture = image ?? listImage(say);
  const languages = canonical && alternates && LIVE_LOCALES.length > 1 ? Object.entries(languagesOf(path)).map(([tag, href]) => `<link rel="alternate" hreflang="${tag}" href="${esc(`${SITE}${href}`)}">`).join('') : '';
  const og = [
    ['og:type', 'website'],
    ['og:site_name', 'RXN'],
    ['og:locale', LOCALE_INFO[say.locale].og],
    ...(canonical ? [['og:url', url]] : []),
    ['og:title', title],
    ['og:description', description],
    ['og:image', picture.url],
    ['og:image:width', String(picture.width)],
    ['og:image:height', String(picture.height)],
    ['og:image:alt', picture.alt],
  ];
  const tw = [
    ['twitter:card', 'summary_large_image'],
    ['twitter:title', title],
    ['twitter:description', description],
    ['twitter:image', picture.url],
    ['twitter:image:alt', picture.alt],
  ];
  return [
    `<!doctype html><html lang="${LOCALE_INFO[say.locale].tag}"><head><meta charset="utf-8">`,
    '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="theme-color" content="#06050c"><meta name="color-scheme" content="dark"><meta name="format-detection" content="telephone=no">',
    `<title>${esc(title)}</title><meta name="description" content="${esc(description)}">`,
    canonical ? `<link rel="canonical" href="${esc(url)}">` : '',
    languages,
    `<meta name="robots" content="${index ? 'index, follow, max-image-preview:large' : follow ? 'noindex, follow' : 'noindex, nofollow'}">`,
    og.map(([p, c]) => `<meta property="${p}" content="${esc(c!)}">`).join(''),
    tw.map(([n, c]) => `<meta name="${n}" content="${esc(c!)}">`).join(''),
    '<link rel="icon" href="/favicon.ico" sizes="any"><link rel="icon" href="/icon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/apple-icon.png">',
    FONT_FILES.map((f) => `<link rel="preload" href="${f}" as="font" type="font/woff2" crossorigin>`).join(''),
    `<style>${css}</style>`,
    ld ? `<script type="application/ld+json">${jsonLd(ld)}</script>` : '',
    '</head><body>',
    `<a class="skip" href="#main">${esc(say.t('skip'))}</a>`,
    headerHtml('markets', say.locale, back),
    `<main id="main">${main}</main>`,
    footerHtml(say.locale),
    `<script>${MARKETS_SCRIPT}</script>`,
    '</body></html>',
  ].join('');
}

// ---------- Words of a market ----------

/** Where a market trades, as its page names it: `Hyperliquid`, or `XYZ · HIP-3`. */
export const venueOf = (m: Pick<Market, 'dex' | 'venue'>): string => (m.dex ? `${m.venue} · HIP-3` : m.venue);

/** The kicker over a market's name: its class — a pre-IPO contract says so in any line it stands in (EntropyIO's Anthropic among the stocks). */
const classWord = (m: Pick<Market, 'cls' | 'preipo'>, { t, desk }: Say) => (m.preipo ? desk('markets.classOne.preipo') : m.cls ? desk(`markets.classOne.${m.cls}`) : t('perp'));

/** A class's name, as a list's heading says it; `other` for the markets the venue files under none. */
const className = (id: MarketClass | 'other', { t, desk }: Say) => (id === 'other' ? t('other') : desk(`markets.classes.${id}`));

/** The market's name as a person reads it — the terminal's (`humanNameOf`), otherwise its pair. */
export const nameOf = (m: Pick<Market, 'coin' | 'symbol'>): string => humanNameOf(m) ?? pairOf(m);

/** A market in a row of chips: its name, or — where RXN has none — its symbol alone, never a pair beside names. */
const chipNameOf = (m: Pick<Market, 'coin' | 'symbol'>): string => humanNameOf(m) ?? m.symbol;

/** The market's words for search and the link preview: no promise, no leverage in the title. */
export function marketWords(m: Market, { t }: Say = ENGLISH): Readonly<{ path: string; title: string; description: string }> {
  const pair = pairOf(m);
  const company = companyOf(m);
  const shown = company ?? humanNameOf(m);
  const named = shown ? `${shown} (${pair})` : pair;
  const title = company ? t('title.company', { company, venue: m.venue }) : m.dex ? t('title.dex', { pair, venue: m.venue }) : t('title.plain', { pair });
  const description = m.dex ? t('description.dex', { named, venue: m.venue }) : t('description.plain', { named });
  return { path: `/markets/${m.slug}`, title, description };
}

const timeOf = (at: Date) => `${String(at.getUTCHours()).padStart(2, '0')}:${String(at.getUTCMinutes()).padStart(2, '0')} UTC`;

const moveClass = (pct: number) => (pct < 0 ? 'down' : 'up');

/** The last 30 days as a line: the closes, the price now at the end; nothing when there are fewer than two. */
export function lineSvg(points: readonly number[], say: Say = ENGLISH): string {
  const { t } = say;
  if (points.length < 2) return '';
  const [w, h, pad] = [600, 200, 8];
  const lo = Math.min(...points);
  const hi = Math.max(...points);
  const span = hi - lo || hi || 1;
  const xy = points.map((p, i) => [(i / (points.length - 1)) * w, pad + (1 - (p - lo) / span) * (h - 2 * pad)] as const);
  const path = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');
  const up = points.at(-1)! >= points[0]!;
  const colour = up ? '#14F195' : '#FF4B3A';
  return `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(t('line.aria', { days: points.length, dir: up ? 'up' : 'down', move: pctIn(formatPct(((points.at(-1)! - points[0]!) / points[0]!) * 100, 1).replace(/^[+−]/, ''), say) }))}"><defs><linearGradient id="fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${colour}" stop-opacity=".22"/><stop offset="1" stop-color="${colour}" stop-opacity="0"/></linearGradient></defs><path d="${path}L${w} ${h}L0 ${h}Z" fill="url(#fill)"/><path d="${path}" fill="none" stroke="${colour}" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>`;
}

/** Compact 14-day sparkline for a market row; a quiet dash where daily candles were not pre-read. */
export function sparkSvg(points?: readonly number[]): string {
  if (!points || points.length < 2) return '<span class="sp-dash" aria-hidden="true">—</span>';
  const [w, h, pad] = [64, 20, 2];
  const lo = Math.min(...points);
  const hi = Math.max(...points);
  const span = hi - lo || hi || 1;
  const d = points
    .map((p, i) => `${i ? 'L' : 'M'}${((i / (points.length - 1)) * w).toFixed(1)} ${(pad + (1 - (p - lo) / span) * (h - 2 * pad)).toFixed(1)}`)
    .join('');
  const stroke = points.at(-1)! >= points[0]! ? '#14F195' : '#FF4B3A';
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true"><path d="${d}" fill="none" stroke="${stroke}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

/** An hourly rate as the page shows it (four decimals of a percent), so the year's figure beside it is that rate's. */
const shownRate = (rate: number) => Math.round(rate * 1e6) / 1e6;

/** A figure: its term, with an «i» of plain words where it is a trader's word (`about`), its value and a note. */
const fact = (term: string, value: string, note = '', about = '') => `<div><dt>${esc(term)}${about}</dt><dd>${value}${note ? `<small>${esc(note)}</small>` : ''}</dd></div>`;

/** The index as a figure: a weekend day against a weekday, in percent. */
export const indexText = (w: Weekend) => `${Math.round(w.index)}%`;

const nyClock = (ms: number) => {
  const { minutes } = nyParts(ms);
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
};

/**
 * A hyperp's mark beside the market's class: the venue's own word, with what it means for a ticket behind it —
 * no outside price, isolated margin only, the leverage the market allows. Nothing for any other market.
 */
export function hyperpChip(m: Pick<Market, 'hyperp' | 'maxLeverage'>, say: Say = ENGLISH): string {
  if (!m.hyperp) return '';
  const about = `${say.rules('about.hyperp')} ${say.rules('about.hyperpTerms', { lev: `${m.maxLeverage}×` })}`;
  return `<span class="chip rule" title="${esc(about)}">${esc(say.rules('mark.hyperp'))}</span>`;
}

/**
 * Whether the US market a stock follows is open at `at`, as one chip: «US market open · closes 16:00 ET», «US market
 * closed · opens Mon 09:30 ET» — NYSE and Nasdaq keep the same hours. Nothing past the calendars the site keeps.
 */
export function exchangeChip(at: number, { t }: Say = ENGLISH): string {
  const s = usSession(at);
  if (!s) return '';
  if (s.open) return `<span class="chip state open">${esc(t('chip.open', { time: nyClock(s.closesAt) }))}</span>`;
  const opens = nyParts(s.opensAt);
  const time = nyClock(s.opensAt);
  const words = opens.date === nyParts(at).date ? t('chip.closed', { time }) : t('chip.closedOn', { time, day: t('chip.day', { d: String(opens.weekday) }) });
  return `<span class="chip state">${esc(words)}</span>`;
}

export type MarketPageData = Readonly<{
  market: Market;
  /** The line under the price; empty when the candles didn't come. */
  line: readonly number[];
  /** The market's own RXN Weekend Index; null when it is too new or the candles didn't come. */
  weekend: Weekend | null;
  /** Others of its class on the same venue, largest first. */
  related: readonly Market[];
  /** The same market on other venues, the busiest first; none where it stands alone. */
  venues?: readonly Market[];
  /**
   * What each market's line says beside its name where another line reads the same (`data.ts` `twinsOfMarkets`), by
   * coin, over every market read: the heading and the chips of others read as their lines do in the list.
   */
  twins?: ReadonlyMap<string, string>;
  /** Where the live price is asked. */
  api: string;
  /** Where the page asks which markets of its dex the venue delisted (`serve.ts` `delistedPath`); none — it asks only the mids. */
  state?: string;
  /**
   * Where it asks the same of any dex (`serve.ts` `delistedPath`): each chip of another market carries its dex's, so a copy
   * the CDN kept from before a delisting hides the chips of markets that are gone (`LIVE_SCRIPT`); none — chips stay.
   */
  stateOf?: (dex: string) => string;
  /** The moment the page is drawn, for the exchange's hours; the moment the venue was read when not given. */
  now?: number;
  /** The page's language; English when not given. */
  say?: Say;
  /** Its HIP-3 venue's own page, where the deployment has them: the venue's name links there. */
  dexLink?: Readonly<{ href: string; label: string }> | null;
  /** Whether the deployment serves the live Screener (`/screener?coin=...`). */
  screener?: boolean;
  /** Whether the deployment serves the Bots pages (`/bots/new/grid`, `/bots/new/dca`). */
  bots?: boolean;
}>;

/** The preview of a market's page: its own card, drawn from its numbers (`app/markets/[market]/og.png`). */
export function marketImage(m: Market, say: Say = ENGLISH): Image {
  const { t } = say;
  return { url: `${SITE}/markets/${m.slug}/og.png`, width: 1200, height: 630, alt: t('imageAlt', { name: nameOf(m), price: formatPrice(m.price, m.szDecimals), change: pctIn(formatPct(m.change), say), venue: venueOf(m) }) };
}

/** What a figure of an unusual market is in, in the page's words; null where the price says it all. */
function unitWords(m: Market, { t }: Say): string | null {
  const unit = unitOf(m);
  if (!unit) return null;
  const symbol = m.symbol.toUpperCase();
  if (symbol === 'TOTAL2') return t('unit.total2');
  if (symbol === 'OTHERS') return t('unit.others');
  if (symbol === 'BTCD') return t('unit.btcd');
  if (m.cls === 'preipo' || m.preipo) return t('unit.preipo', { venue: m.venue });
  if (m.cls === 'rates') return t('unit.rates');
  if (m.cls === 'indices') return t('unit.indices');
  return unit;
}

/**
 * A pre-IPO contract's paragraph, the one the terminal's tickets show behind their «i»
 * (`components/trading/PreIpo.tsx`): no share, the venue's oracle and unit, this market's funding a year at the rate now,
 * a thin book, a venue that can close or move it. «Before it lists» only while no exchange lists the company.
 */
export function preIpoWords(m: Market, say: Say = ENGLISH): string {
  const { desk } = say;
  const company = companyOf(m) ?? m.symbol;
  return [
    desk(m.listed ? 'preipo.whatListed' : 'preipo.what', { venue: m.venue, company }),
    desk('preipo.funding', { rate: pctIn(formatFunding(fundingYear(shownRate(m.ctx.funding)), 1), say) }),
    desk('preipo.risk'),
  ].join(' ');
}

/** A market's page: its name, its price, its four numbers, the button; the rest behind «Details». */
export function marketPage({ market: m, line, weekend, related, venues = [], twins = new Map(), api, state, stateOf, now = m.readAt, say = ENGLISH, dexLink = null, screener = false, bots = false }: MarketPageData): string {
  const { t, to, desk, chrome } = say;
  const words = marketWords(m, say);
  const pair = pairOf(m);
  const company = companyOf(m);
  const d = priceDecimals(m.price, m.szDecimals);
  // The heading leads with the name a person knows, as the list and the terminal do; the pair stands under it.
  const human = humanNameOf(m);
  const shown = human ?? pair;
  // The heading reads as the market's line does in the list: a twin of another line's name says what is its own beside it.
  const headName = twinName(shown, twins.get(m.coin));
  const full = company ? `<span class="mk-full">${esc(t('preipoFull', { pair }))}</span>` : human ? `<span class="mk-full">${esc(pair)}</span>` : '';
  const chart = lineSvg(line, say);
  const first = line[0];
  const lineMove = chart && first ? `<span class="chg ${moveClass(line.at(-1)! - first)}">${esc(pctIn(formatPct(((line.at(-1)! - first) / first) * 100), say))}</span>` : '';
  const right = chart ? `<figure class="mk-chart">${chart}<figcaption><span>${esc(t('line.days', { n: line.length }))}</span>${lineMove}</figcaption></figure>` : '<div></div>';
  const live = `data-live data-coin="${esc(m.coin)}" data-dex="${esc(m.dex)}" data-api="${esc(api)}"${state ? ` data-state="${esc(state)}"` : ''} data-prev="${m.ctx.prevDayPx}" data-dec="${d}"${say.locale === DEFAULT_LOCALE ? '' : ` data-intl="${LOCALE_INFO[say.locale].intl}"`}`;
  const unit = unitWords(m, say);
  // A pre-IPO contract says what it is under its price, its paragraph behind an «i» — the terminal's tickets say the same.
  const pre = m.preipo || m.cls === 'preipo' ? `<div class="mk-pre"><span>${esc(desk('preipo.line'))}</span>${info(desk('preipo.about'), `<p>${esc(preIpoWords(m, say))}</p>`)}</div>` : '';
  // Shown only once the venue has delisted the market (`LIVE_SCRIPT`): its last price stays, grey, with these words beside it.
  const goneWord = `<span class="mk-last" data-gone-word hidden>${esc(desk('delisted.last'))}</span>`;
  const goneNote = `<p class="mk-gone" data-gone-note hidden>${esc(desk('delisted.note'))}</p>`;
  const chip = `${followsUs(m) ? exchangeChip(now, say) : ''}${hyperpChip(m, say)}`;
  const stats = [
    fact(t('facts.funding'), esc(pctIn(formatFunding(m.ctx.funding), say)), t('facts.fundingYear', { rate: pctIn(formatFunding(fundingYear(shownRate(m.ctx.funding)), 2), say) }), info(chrome('row.aboutFunding'), `<p>${esc(chrome('row.fundingNote'))}</p>`)),
    fact(t('facts.openInterest'), esc(formatUsdCompact(openInterestUsd(m.ctx))), '', info(t('terms.aboutOpenInterest'), `<p>${esc(t('terms.openInterest'))}</p>`)),
    fact(t('facts.volume'), esc(formatUsdCompact(m.ctx.dayNtlVlm))),
    fact(t('facts.maxLeverage'), `${m.maxLeverage}×`, m.onlyIsolated ? t('facts.byVenueIsolated') : t('facts.byVenue')),
  ].join('');
  const coinParam = encodeURIComponent(m.coin);
  const secActs = [
    screener ? `<a class="sec" href="${esc(to(`${SCREENER_PATH}?coin=${coinParam}`))}" data-mk-action="screener">${esc(t('actions.screener'))}</a>` : '',
    bots && !m.dex ? `<a class="sec" href="${esc(to(`${NEW_GRID_PATH}?coin=${coinParam}`))}" data-mk-action="grid">${esc(t('actions.grid'))}</a>` : '',
    bots && !m.dex ? `<a class="sec" href="${esc(to(`${NEW_DCA_PATH}?coin=${coinParam}`))}" data-mk-action="dca">${esc(t('actions.dca'))}</a>` : '',
  ]
    .filter(Boolean)
    .join('');
  const left = `<div ${live}><div class="kicker"><span class="rubric">${esc(classWord(m, say))}</span>${chip}</div><h1 class="mk-name${headName.length > 9 ? ' long' : ''}">${logoHtml(m.coin, 'mk-logo', 64, false)}${esc(headName)}${full}</h1><div class="mk-price"><b data-px>${esc(formatPrice(m.price, m.szDecimals))}</b><span class="chg ${moveClass(m.change)}" data-chg>${esc(pctIn(formatPct(m.change), say))}</span><span class="mk-day" data-gone-hide>${esc(t('day'))}</span>${goneWord}</div>${unit ? `<p class="mk-unit">${esc(unit)}</p>` : ''}${pre}${goneNote}<div class="mk-act" data-gone-hide>${terminalLink('go', esc(t('trade', { name: shown })), to(tradeHref(m)))}${secActs ? `<div class="mk-sec">${secActs}</div>` : ''}</div></div>`;
  const oracle = oracleOf(m.ctx);
  const facts = [
    fact(t('facts.mark'), esc(formatPrice(m.ctx.markPx, m.szDecimals)), t('facts.markNote')),
    // Where the venue gives no oracle, «—» as in the terminal's header — never the mark under the oracle's name.
    // A hyperp has no outside price: its oracle is an average of its own mark, so the usual note under it does not stand.
    fact(t('facts.oracle'), oracle === null ? '—' : esc(formatPrice(oracle, m.szDecimals)), m.hyperp ? '' : t('facts.oracleNote')),
    fact(t('facts.venue'), dexLink ? `<a href="${esc(dexLink.href)}">${esc(venueOf(m))}</a>` : esc(venueOf(m))),
    weekend ? fact(t('facts.weekendIndex'), esc(pctIn(indexText(weekend), say)), t('facts.weekendIndexNote')) : '',
  ].join('');
  const notes = [
    t('notes.read', { time: timeOf(new Date(m.readAt)) }),
    weekend ? t('notes.weekend', { days: weekend.weekendDays + weekend.weekdays }) : '',
    m.hyperp ? `${say.rules('about.hyperp')} ${say.rules('about.hyperpTerms', { lev: `${m.maxLeverage}×` })}` : '',
    m.dex ? t('notes.weekendPrices') : '',
    t('notes.risk'),
  ].filter(Boolean);
  const more = details(t('details'), `<dl class="facts">${facts}</dl>${notes.map((n) => `<p class="mk-note">${esc(n)}</p>`).join('')}`, 'mk-more');
  const all = `${dexLink ? `<a href="${esc(dexLink.href)}">${esc(dexLink.label)}</a>` : ''}<a href="${to('/markets')}">${esc(t('more.all'))}</a>`;
  const heading = m.cls ? t('more.title', { cls: inSentence(className(m.cls, say), say.locale) }) : t('more.titleAny');
  // A chip of another market says which it is and where its dex's delisted markets are asked: a copy the CDN kept hides it once it is gone.
  const chipState = (o: Market) => `data-coin="${esc(o.coin)}"${stateOf ? ` data-state="${esc(stateOf(o.dex))}"` : ''}`;
  // One market on several venues: each venue's price and day, this one first, the others a link to their page.
  const name = human ?? m.symbol;
  // A pre-IPO contract among a listed company's venues says its price counts a unit of its own — never one to compare.
  const venue = (v: Market, here: boolean) => {
    const body = `<b>${esc(v.venue)}</b><span>${esc(formatPrice(v.price, v.szDecimals))}</span><span class="chg ${moveClass(v.change)}">${esc(pctIn(formatPct(v.change), say))}</span>${ownUnit(v) ? `<small>${esc(desk('venues.ownUnit'))}</small>` : ''}`;
    return here ? `<span class="here" aria-current="page">${body}</span>` : `<a href="${to(`/markets/${v.slug}`)}" ${chipState(v)}>${body}</a>`;
  };
  const elsewhere = venues.length
    ? `<section class="more venues" aria-labelledby="venues-title"><h2 id="venues-title">${esc(desk('venues.head', { name, n: venues.length + 1 }))}</h2><p class="mk-note">${esc(desk('venues.note', { name }))}</p><div class="pills">${[venue(m, true), ...venues.map((v) => venue(v, false))].join('')}</div></section>`
    : '';
  const others = related.length
    ? `<section class="more" aria-labelledby="more-title"><h2 id="more-title">${esc(heading)}</h2><div class="pills">${related
        .map((r) => `<a href="${to(`/markets/${r.slug}`)}" ${chipState(r)}><b>${esc(twinName(chipNameOf(r), twins.get(r.coin)))}</b><span class="chg ${moveClass(r.change)}">${esc(pctIn(formatPct(r.change), say))}</span></a>`)
        .join('')}${all}</div></section>`
    : `<section class="more"><div class="pills">${all}</div></section>`;
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: t('list.title'), item: `${SITE}${to('/markets')}` },
      { '@type': 'ListItem', position: 2, name: company ?? pair, item: `${SITE}${to(words.path)}` },
    ],
  };
  // The four numbers under the price and chart on a computer, right under the button on a phone (style.ts).
  const main = `<section class="mk"><div class="mk-in">${left}${right}<dl class="mk-stats" data-gone-hide>${stats}</dl></div></section>${more}${elsewhere}${others}`;
  // In search in English and when people trade it; in every other language a page for its reader alone (`seo.ts`).
  return doc({ ...words, index: marketInSearch(m, say.locale), follow: true, alternates: false, ld, image: marketImage(m, say), quiet: true, main, say, back: '/markets' });
}

// ---------- The list ----------

/** How many rows of a class show before «All». */
const SHOWN = 10;

/** The words a search finds a market by anywhere in them: its symbol, pair, names, venue and the venue's own words. */
const findWords = (m: Market) => [m.symbol, pairOf(m), humanNameOf(m), m.displayName, m.venue, m.dex, ...(m.keywords ?? [])].filter(Boolean).join(' ').toLowerCase();

/**
 * The words people search a line's class and thing by in any of the site's languages — «stocks», «акції», «золото»
 * (`../market/find.ts`) — as the search compares them; matched from their start only (`FIND_SCRIPT`).
 */
const classWords = (line: Line) => [...new Set(line.venues.flatMap((m) => findWordsOf(m).map(findPlain)))].join(' ');

/** A figure for the list's order: a plain number, or nothing for one the venue did not give. */
const sortValue = (value: number | null | undefined) => (value === null || value === undefined || !Number.isFinite(value) ? '' : String(value));

/**
 * A line of the list: the market's mark and the name a person knows (`NVIDIA`, `Crude oil (WTI)` — the terminal's,
 * `lib/market/names.ts`), under it the pair and, for a market several venues list, how many. The line shows
 * and links to its busiest venue; a search finds it by any venue's words. A venue's code is no word for the list
 * — it stands on the market's page, in its facts.
 */
function row(line: Line, say: Say, mark?: string, sparks?: ReadonlyMap<string, readonly number[]>): string {
  const { to, desk } = say;
  const m = shownOf(line);
  // The name a person knows, from any venue of the line (`lineNameOf`); a twin of another line's name says what is its own
  // beside it (`twinsOfLines`).
  const human = lineNameOf(line);
  const n = line.venues.length;
  // A line that shows a pre-IPO contract among the stocks (no venue lists the share yet) says so: its price is the venue's own unit.
  const under = [human ? pairOf(m) : '', ownUnit(m) ? desk('markets.classOne.preipo') : '', n > 1 ? desk('markets.venues', { n }) : ''].filter(Boolean).join(' · ');
  const figures = `data-sp="${sortValue(m.price)}" data-sc="${sortValue(m.change)}" data-sv="${sortValue(m.ctx.dayNtlVlm)}" data-sf="${sortValue(m.ctx.funding)}" data-so="${sortValue(openInterestUsd(m.ctx))}"`;
  const label = human ?? pairOf(m);
  return `<a class="mrow" href="${to(`/markets/${m.slug}`)}" data-k="${esc(line.venues.map(findWords).join(' '))}" data-w="${esc(classWords(line))}" ${figures}><span class="n">${logoHtml(m.coin, 'lg', 28)}<span class="nt"><b>${esc(twinName(label, mark))}</b>${under ? `<span>${esc(under)}</span>` : ''}</span></span><span class="p">${esc(formatPrice(m.price, m.szDecimals))}</span><span class="c chg ${moveClass(m.change)}">${esc(pctIn(formatPct(m.change), say))}</span><span class="v">${esc(formatUsdCompact(m.ctx.dayNtlVlm))}</span><span class="f">${esc(pctIn(formatFunding(m.ctx.funding), say))}</span><span class="o">${esc(formatUsdCompact(openInterestUsd(m.ctx)))}</span><span class="sp">${sparkSvg(sparks?.get(m.coin))}</span><span class="act"><span class="go-btn" data-trade="${esc(to(tradeHref(m)))}" role="link" tabindex="0" aria-label="${esc(desk('markets.tradeLabel', { symbol: label }))}">${esc(desk('markets.trade'))} →</span></span></a>`;
}

/** A column's head: a button that orders the list by it (`SORT_SCRIPT`); the volume's is the order the page opens in. */
const sortHead = (cls: string, key: string, words: string) =>
  `<span role="columnheader" class="${cls}" aria-sort="${key === 'v' ? 'descending' : 'none'}"><button type="button" class="sh" data-sort="${key}"${key === 'v' ? ' data-dir="desc"' : ''}>${esc(words)}</button></span>`;

const headRow = ({ t }: Say, id: string) =>
  `<div class="heads" role="table" aria-labelledby="c-${id}"><div class="mrow headrow" role="row"><span role="columnheader">${esc(t('head.market'))}</span>${sortHead('p', 'p', t('head.price'))}${sortHead('c', 'c', t('head.day'))}${sortHead('v', 'v', t('head.volume'))}${sortHead('f', 'f', t('head.funding'))}${sortHead('o', 'o', t('head.openInterest'))}<span role="columnheader" class="sp">${esc(t('head.trend'))}</span><span role="columnheader" class="act"></span></div></div>`;

/**
 * The lines by class, in the classes' order, each by its busiest venue's volume, largest first; those the venue files
 * under none come last (`other`) — so the classes' counts add up to every line.
 */
export function byClass(lines: readonly Line[]): readonly (readonly [MarketClass | 'other', Line[]])[] {
  const cls = (l: Line) => shownOf(l).cls;
  const groups: [MarketClass | 'other', Line[]][] = [...MARKET_CLASSES.map((c) => [c, lines.filter((l) => cls(l) === c)] as [MarketClass, Line[]]), ['other', lines.filter((l) => !cls(l))]];
  return groups.filter(([, list]) => list.length).map(([id, list]) => [id, [...list].sort((a, b) => shownOf(b).ctx.dayNtlVlm - shownOf(a).ctx.dayNtlVlm)] as const);
}

/** The list's «i»: what funding and open interest are, and why a market of several venues is one line. */
function termsInfo({ t, desk, chrome }: Say): string {
  const term = (name: string, words: string) => `<p><b>${esc(name)}</b> ${esc(words)}</p>`;
  return info(t('terms.label'), [term(t('head.funding'), chrome('row.fundingNote')), term(t('head.openInterest'), t('terms.openInterest')), term(desk('markets.venues', { n: 2 }), t('terms.venues'))].join(''));
}

/** What the «i» beside a class says, where a class needs a word. */
const CLASS_NOTES: readonly MarketClass[] = ['preipo', 'indices'];

function weekendPanel(w: Hip3Weekend, say: Say): string {
  const { t } = say;
  // English as the blog writes a day («5 Oct 2026»); another language as its own calendar does.
  const day = (ms: number) => (say.locale === DEFAULT_LOCALE ? dayOf(new Date(ms).toISOString()) : formatOf(say.locale).date(ms, { day: 'numeric', month: 'short', year: 'numeric' }));
  const body = [
    `<p>${t('index.share', { weekend: w.shareWeekend.toFixed(1), weekday: w.shareWeekday.toFixed(1) })}</p>`,
    `<p>${esc(t('index.range', { range: `${day(w.from)} – ${day(w.to)}`, hip3: w.hip3Markets, hip3Share: Math.round(w.hip3Covered * 100), crypto: w.cryptoMarkets, cryptoShare: Math.round(w.cryptoCovered * 100) }))}</p>`,
    `<p>${esc(t('index.prices'))}</p>`,
  ].join('');
  return `<section class="idx" aria-labelledby="idx-title"><div><h2 id="idx-title">${esc(t('index.title'))}</h2><p>${esc(t('index.line'))}</p></div><div class="big"><b>${esc(pctIn(indexText(w.weekend), say))}</b><span>${esc(t('index.big'))}</span></div>${details(t('details'), body)}</section>`;
}

/** How long after Hyperliquid answered the list still says «Live» (`AGE_SCRIPT` counts the same). */
export const LIVE_FOR_MS = 60_000;

/**
 * The list's age beside its count: «Live», or how long ago the oldest of its reads was answered — as drawn at `now`; in
 * the browser `AGE_SCRIPT` counts it again from `data-at`.
 */
export function ageHtml(at: number, now: number, { t }: Say = ENGLISH): string {
  const s = Math.max(0, Math.round((now - at) / 1000));
  const words = now - at < LIVE_FOR_MS ? t('list.live') : s < 120 ? t('list.ago', { n: s }) : t('list.agoMin', { n: Math.floor(s / 60) });
  return `<span class="age${now - at < LIVE_FOR_MS ? ' live' : ''}" data-age data-at="${at}" data-live="${esc(t('list.live'))}" data-s="${esc(t('list.ago', { n: '#' }))}" data-m="${esc(t('list.agoMin', { n: '#' }))}">${esc(words)}</span>`;
}

/** Optional cross-product links and pre-fetched sparklines on the markets index. */
export type ListExtras = Readonly<{
  spot?: boolean;
  dexVenues?: readonly Readonly<{ name: string; count: number; href: string }>[];
  sparks?: ReadonlyMap<string, readonly number[]>;
}>;

/** Live trading signals under the KPI strip: breadth meter, top funding APR, top 24h pullback, and 24/7 US stocks status. */
function oppsPanel(lines: readonly Line[], now: number, say: Say): string {
  if (!lines.length) return '';
  const { t, to, desk } = say;
  let up = 0;
  let down = 0;
  for (const l of lines) {
    const ch = shownOf(l).change;
    if (ch > 0) up += 1;
    else if (ch < 0) down += 1;
  }
  const active = up + down;
  const pctUp = active > 0 ? Math.round((up / active) * 100) : 50;
  const breadthCard = `<div class="opp-card"><span class="opp-k">${esc(t('opps.breadth'))}</span><div class="opp-row"><b class="opp-v chg ${pctUp >= 50 ? 'up' : 'down'}">${pctUp}%</b><span class="opp-s">${esc(t('opps.breadthSub', { up, down }))}</span></div><svg class="breadth-bar" viewBox="0 0 100 4" preserveAspectRatio="none" aria-hidden="true"><rect x="0" y="0" width="100" height="4" rx="2" fill="#FF4B3A"/><rect x="0" y="0" width="${pctUp}" height="4" rx="2" fill="#14F195"/></svg></div>`;

  const fundLiquid = lines.filter((l) => shownOf(l).ctx.dayNtlVlm >= 500_000);
  const fundPool = fundLiquid.length ? fundLiquid : lines;
  const fundLine = [...fundPool].sort((a, b) => Math.abs(shownOf(b).ctx.funding) - Math.abs(shownOf(a).ctx.funding) || shownOf(b).ctx.dayNtlVlm - shownOf(a).ctx.dayNtlVlm)[0];
  const fm = fundLine ? shownOf(fundLine) : null;
  const fName = fundLine ? (lineNameOf(fundLine) ?? fm!.symbol) : '';
  const fSide = fm ? (fm.ctx.funding >= 0 ? desk('funding.longsPay') : desk('funding.shortsPay')) : '';
  const fundCard = fm
    ? `<a class="opp-card opp-link" href="${to(`/markets/${fm.slug}`)}"><span class="opp-k">${esc(t('opps.funding'))}</span><span class="opp-mover">${logoHtml(fm.coin, 'lg', 20, false)}<b>${esc(fName)}</b><span class="chg ${fm.ctx.funding < 0 ? 'down' : 'up'}">${esc(pctIn(formatFunding(fundingYear(shownRate(fm.ctx.funding)), 1), say))}</span></span><span class="opp-s">${esc(t('opps.fundingSub', { rate: pctIn(formatFunding(fm.ctx.funding), say), side: fSide }))}</span></a>`
    : '';

  const pullLiquid = lines.filter((l) => shownOf(l).ctx.dayNtlVlm >= 1_000_000);
  const pullPool = pullLiquid.length ? pullLiquid : lines;
  const pullLine = [...pullPool].sort((a, b) => shownOf(a).change - shownOf(b).change || shownOf(b).ctx.dayNtlVlm - shownOf(a).ctx.dayNtlVlm)[0];
  const pm = pullLine ? shownOf(pullLine) : null;
  const pName = pullLine ? (lineNameOf(pullLine) ?? pm!.symbol) : '';
  const pullCard = pm
    ? `<a class="opp-card opp-link" href="${to(`/markets/${pm.slug}`)}"><span class="opp-k">${esc(t('opps.pullback'))}</span><span class="opp-mover">${logoHtml(pm.coin, 'lg', 20, false)}<b>${esc(pName)}</b><span class="chg ${moveClass(pm.change)}">${esc(pctIn(formatPct(pm.change), say))}</span></span><span class="opp-s">${esc(formatPrice(pm.price, pm.szDecimals))} · ${esc(formatUsdCompact(pm.ctx.dayNtlVlm))}</span></a>`
    : '';

  const usLines = lines.filter((l) => followsUs(shownOf(l)));
  const stockPool = usLines.length ? usLines : lines.filter((l) => shownOf(l).cls === 'stocks');
  const stockLine = [...stockPool].sort((a, b) => shownOf(b).ctx.dayNtlVlm - shownOf(a).ctx.dayNtlVlm)[0];
  const sm = stockLine ? shownOf(stockLine) : null;
  const sName = stockLine ? (lineNameOf(stockLine) ?? sm!.symbol) : '';
  const chip = exchangeChip(now, say);
  const stockCard = sm
    ? `<a class="opp-card opp-link" href="${to(`/markets/${sm.slug}`)}"><span class="opp-k">${esc(t('opps.stocks'))}</span><span class="opp-mover">${logoHtml(sm.coin, 'lg', 20, false)}<b>${esc(sName)}</b><span class="chg ${moveClass(sm.change)}">${esc(pctIn(formatPct(sm.change), say))}</span></span><span class="opp-s opp-chip">${chip || esc(t('opps.stocksClosed'))}</span></a>`
    : '';

  return `<section class="opps" aria-label="${esc(t('opps.label'))}" data-testid="markets-opps">${breadthCard}${fundCard}${pullCard}${stockCard}</section>`;
}

/** Top summary KPI strip over the markets list: total 24h volume, total OI, non-crypto 24/7 count, and top liquid mover. */
function pulsePanel(markets: readonly Market[], lines: readonly Line[], groups: readonly (readonly [MarketClass | 'other', Line[]])[], say: Say): string {
  if (!lines.length) return '';
  const { t, to } = say;
  const totalVol = markets.reduce((sum, m) => sum + (Number.isFinite(m.ctx.dayNtlVlm) ? m.ctx.dayNtlVlm : 0), 0);
  const totalOi = markets.reduce((sum, m) => sum + openInterestUsd(m.ctx), 0);
  const beyond = lines.filter((l) => {
    const c = shownOf(l).cls;
    return c !== null && c !== 'crypto';
  }).length;
  const firstBeyond = groups.find(([id]) => id !== 'crypto' && id !== 'other')?.[0];
  const liquid = lines.filter((l) => shownOf(l).ctx.dayNtlVlm >= 1_000_000);
  const pool = liquid.length ? liquid : lines;
  const moverLine = [...pool].sort((a, b) => shownOf(b).change - shownOf(a).change)[0];
  // The top gainer, beside the top pullback: on a day when nothing liquid is up there is no gainer to show.
  const mover = moverLine && shownOf(moverLine).change > 0 ? shownOf(moverLine) : null;
  const moverName = moverLine && mover ? (lineNameOf(moverLine) ?? mover.symbol) : '';
  const beyondInner = `<span class="pulse-k">${esc(t('pulse.beyond'))}</span><b class="pulse-v">${beyond}</b><span class="pulse-s">${esc(t('pulse.beyondSub'))}</span>`;
  const beyondCard = beyond > 0 && firstBeyond ? `<a class="pulse-card pulse-link" href="#c-${firstBeyond}">${beyondInner}</a>` : `<div class="pulse-card">${beyondInner}</div>`;
  const moverCard = mover
    ? `<a class="pulse-card pulse-link" href="${to(`/markets/${mover.slug}`)}"><span class="pulse-k">${esc(t('pulse.mover'))}</span><span class="pulse-mover">${logoHtml(mover.coin, 'lg', 24, false)}<b>${esc(moverName)}</b><span class="chg ${moveClass(mover.change)}">${esc(pctIn(formatPct(mover.change), say))}</span></span><span class="pulse-s">${esc(formatPrice(mover.price, mover.szDecimals))} · ${esc(formatUsdCompact(mover.ctx.dayNtlVlm))}</span></a>`
    : '';
  return `<section class="pulse" aria-label="${esc(t('pulse.label'))}" data-testid="markets-pulse"><div class="pulse-card"><span class="pulse-k">${esc(t('pulse.volume'))}</span><b class="pulse-v">${esc(formatUsdCompact(totalVol))}</b><span class="pulse-s">${esc(t('pulse.marketsCount', { n: lines.length }))}</span></div><div class="pulse-card"><span class="pulse-k">${esc(t('pulse.openInterest'))}</span><b class="pulse-v">${esc(formatUsdCompact(totalOi))}</b><span class="pulse-s">${esc(t('facts.openInterest'))}</span></div>${beyondCard}${moverCard}</section>`;
}

/**
 * rxn.gg/markets: every market by class. `charts` — the deployment serves the grid of live charts
 * (`RXN_SCREENER`): a link to it stands beside the line under the title.
 */
export function listPage(markets: readonly Market[], weekend: Hip3Weekend | null, say: Say = ENGLISH, now = Date.now(), charts = false, extras: ListExtras = {}): string {
  const { t } = say;
  const page = PAGES.markets;
  const meta = messagesOf(say.locale).meta.markets ?? en.meta.markets;
  // One line a market, however many venues list it: every count below is of lines, and the classes add up to All.
  const lines = linesOf(markets);
  // No two lines under one name: a twin says what is its own beside it.
  const twins = twinsOfLines(lines);
  const groups = byClass(lines);
  const at = markets.length ? Math.min(...markets.map((m) => m.readAt)) : null;
  const age = at === null ? '' : ` ${ageHtml(at, now, say)}`;
  const chrome = messagesOf(say.locale).chrome ?? en.chrome;
  const toSpot = extras.spot ? `<a class="to-spot" data-testid="markets-spot-bridge" href="${esc(say.to(SPOT_PATH))}">${esc(chrome.nav.spot)} →</a>` : '';
  const toCharts = charts ? `<a class="to-charts" data-testid="markets-screener-bridge" href="${esc(say.to(SCREENER_PATH))}">${esc(chrome.nav.screener)} →</a>` : '';
  const subActs = toSpot || toCharts ? `<span class="sub-acts">${toSpot}${toCharts}</span>` : '';
  const head = `<section class="mk mk-list"><div class="wrap"><h1 class="h1">${esc(t('list.title'))}</h1><div class="sub-row"><p class="sub">${esc(t('list.sub', { n: lines.length }))}${age}</p>${termsInfo(say)}${subActs}</div>${pulsePanel(markets, lines, groups, say)}${oppsPanel(lines, now, say)}</div></section>`;
  const tabs = [`<a href="#main" data-tab="all" aria-current="true">${esc(t('list.all'))}<span>${lines.length}</span></a>`, ...groups.map(([id, list]) => `<a href="#c-${id}" data-tab="${id}">${esc(className(id, say))}<span>${list.length}</span></a>`)].join('');
  const qsort = `<div class="qsort" data-qsort-bar role="group" aria-label="${esc(t('sort.label'))}" hidden><button type="button" data-qsort="v:desc" aria-pressed="true">${esc(t('sort.volume'))}</button><button type="button" data-qsort="c:desc" aria-pressed="false">${esc(t('sort.gainers'))}</button><button type="button" data-qsort="c:asc" aria-pressed="false">${esc(t('sort.losers'))}</button><button type="button" data-qsort="f:desc" aria-pressed="false">${esc(t('sort.funding'))}</button><button type="button" data-qsort="o:desc" aria-pressed="false">${esc(t('sort.oi'))}</button></div>`;
  const find = `<div class="find" data-find><label class="search" hidden><span class="sr">${esc(t('list.search'))}</span><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="9" cy="9" r="5.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M13 13l4 4" stroke="currentColor" stroke-width="1.6"/></svg><input type="search" placeholder="${esc(t('list.placeholder'))}" autocomplete="off" spellcheck="false"></label><nav class="tabs" aria-label="${esc(t('list.classes'))}">${tabs}</nav>${qsort}</div>`;
  const sections = groups
    .map(([id, list]) => {
      const name = className(id, say);
      const shown = list.slice(0, SHOWN).map((l) => row(l, say, twins.get(l.key), extras.sparks)).join('');
      const rest = list.length > SHOWN ? details(t('list.allN', { n: list.length }), `<div class="rows">${list.slice(SHOWN).map((l) => row(l, say, twins.get(l.key), extras.sparks)).join('')}</div>`, 'rest') : '';
      const note = id !== 'other' && CLASS_NOTES.includes(id) ? info(t('list.about', { cls: name }), `<p>${esc(t(`classNotes.${id as 'preipo' | 'indices'}`))}</p>`) : '';
      return `<section class="cls" data-cls="${id}" data-n="${SHOWN}" aria-labelledby="c-${id}"><h2 id="c-${id}">${esc(name)}<span>${list.length}</span>${note}</h2><div class="rows">${headRow(say, id)}${shown}</div>${rest}</section>`;
    })
    .join('');
  const none = `<p class="none" data-none hidden>${esc(t('list.none'))}</p>`;
  const dexList = extras.dexVenues?.length
    ? `<section class="more venues-list" aria-labelledby="dex-list-title"><h2 id="dex-list-title">${esc(t('venuesSection'))}</h2><div class="pills">${extras.dexVenues.map((d) => `<a href="${esc(d.href)}"><b>${esc(d.name)}</b><span>${d.count}</span></a>`).join('')}</div></section>`
    : '';
  return doc({ path: page.path, title: meta.title, description: meta.description, index: lines.length > 0, main: `${head}${find}${sections}${none}${weekend ? weekendPanel(weekend, say) : ''}${dexList}`, say });
}

/** An address under /markets that is no market with a real day. */
export function lostPage(say: Say = ENGLISH): string {
  const { t, to } = say;
  const main = `<div class="lost"><div><h1 class="h1">${esc(t('lost.heading'))}</h1><p>${esc(t('lost.line'))}</p><div class="row center"><a class="quiet" href="${to('/markets')}">${esc(t('lost.all'))}</a><a class="quiet" href="${to('/')}">${esc(t('lost.home'))}</a></div></div></div>`;
  return doc({ path: '/markets', title: t('lost.title'), description: t('lost.description'), canonical: false, index: false, main, say });
}

/** The venue didn't answer: a short page, never kept by the CDN. */
export function unavailablePage(say: Say = ENGLISH): string {
  const { t, to } = say;
  const main = `<div class="lost"><div><h1 class="h1">${esc(t('down.heading'))}</h1><p>${esc(t('down.line'))}</p><div class="row center">${terminalLink('quiet', esc(t('down.terminal')), to(TERMINAL))}</div></div></div>`;
  return doc({ path: '/markets', title: t('down.title'), description: t('down.description'), canonical: false, index: false, main, say });
}
