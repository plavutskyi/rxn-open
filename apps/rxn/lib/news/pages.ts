/**
 * The pages of rxn.gg/news as whole HTML, written by the server with no script of Next's: the list, a section,
 * an article, the author, the method and how the desk works, and the page for an address that isn't one. Each is one
 * document with its style inside (`style.ts`), its words for search and the link preview, and one small script of
 * its own (`REF_SCRIPT`) — all allowed by hash (`serve.ts`), so the page can be cached whole on the CDN and nothing
 * injected into it runs.
 *
 * **Every language.** Each page is drawn in a language (`Say`): the frame's words from the dictionary
 * (`i18n/messages/<lang>/news.ts`), dates by Intl, the addresses under the language's prefix (`/uk/news/…`), `<html
 * lang>` its own and `hreflang` to every other. An article is drawn from its translation when it has a fresh one
 * (`translation.ts`); without one, its English words stand in the page of that language, marked «not yet translated»,
 * with the English page as its canonical. Pure: tested by `news.test.mjs`. Relative imports only.
 */

import { DEFAULT_LOCALE, LIVE_LOCALES, LOCALE_INFO, localePath, type Locale } from '../../i18n/config.ts';
import { formatOf, type Format } from '../../i18n/format.ts';
import { en, messagesOf } from '../../i18n/messages/index.ts';
import { translator, type T } from '../../i18n/t.ts';
import { AUTHORS, type Article, type AuthorId, type Category, CATEGORY_SLUGS, isLive, modifiedOf } from './article.ts';
import { cardPath, type CardSet } from './cards.ts';
import { anchorOf, esc, inline, plainOf, renderMarkdown } from './markdown.ts';
import { alternatesOf, articleLd, breadcrumbLd, faqLd, howToLd, jsonLd, NEWS_PAGES, newsUrl, profileLd, SITE_URL } from './seo.ts';
import { artShare, artSize, artSrc, isArt } from './shots.ts';
import { isFresh, type Translation } from './translation.ts';
import { footerHtml, headerHtml, type Here, mark } from '../chrome.ts';
import { featureOff, type Flags, lessonOf, nextLesson, standing } from './lessons.ts';
import { LEARN_PATH } from '../places.ts';
import { FONT_FILES, NEWS_CSS } from './style.ts';
import { slugOf } from '../markets/data.ts';
import { titleWith } from '../site.ts';

export { mark };

const TERMINAL = '/trade';

/** An article's own picture: its words drawn at 1200 × 630 (`app/news/[slug]/image.png`), its link preview too. */
export const articleImagePath = (slug: string): string => `/news/${slug}/image.png`;
export const ARTICLE_IMAGE = { width: 1200, height: 630 } as const;
/** The cover above an article's text: its figure alone, the heading being just above (`?cover`). */
export const COVER = { width: 1200, height: 440 } as const;
/**
 * A lead figure's size in an article's own picture: `max`, or less, so its characters stand in one line across `room`
 * pixels — the wide figures' face runs about 0.8 em a character — and a lead of twelve, the longest an article may have,
 * never runs off the cover's or the card's edge.
 */
export const figureSizeOf = (value: string, max: number, room: number): number => Math.min(max, Math.floor(room / ([...value].length * 0.8)));
/**
 * The same card at 16 : 9 (`?wide`): the shape Google Discover asks for, at least 1200 px wide, first in the
 * article's structured data; the link preview keeps 1200 × 630.
 */
export const WIDE_IMAGE = { width: 1200, height: 675 } as const;

/**
 * The page's one script: a link from a post carries `?ref=` (lib/ref.ts). This page keeps no tag itself — it
 * hands it to its ways into the terminal, which keeps it, and drops it from the address bar so a copied link carries
 * no one's tag. Its text is fixed: the policy names it by hash.
 */
export const REF_SCRIPT =
  "(function(){var u=new URL(location.href),r=u.searchParams.get('ref');if(!r||!/^[a-z0-9-]{1,48}$/.test(r))return;document.querySelectorAll('a[data-ref]').forEach(function(a){var l=new URL(a.getAttribute('href'),location.origin);l.searchParams.set('ref',r);a.setAttribute('href',l.pathname+l.search+l.hash)});u.searchParams.delete('ref');history.replaceState(history.state,'',u.pathname+u.search+u.hash)})();";

/**
 * The site's own count of an article's view (`lib/visits`): the page is written whole without React, so the
 * beacon `components/Visit.tsx` sends elsewhere is sent here — one view, the path, the host of the page that linked here
 * and the link's `ref`, read before `REF_SCRIPT` drops it. Nothing in a browser that asks not to be tracked; no cookie.
 */
export const VISIT_SCRIPT =
  "(function(){try{var n=navigator;if(n.globalPrivacyControl===true||n.doNotTrack==='1'||!n.sendBeacon)return;var b={k:'view',p:location.pathname.slice(0,128),e:1},h='';try{h=document.referrer?new URL(document.referrer).hostname.slice(0,64):''}catch(x){}if(h)b.h=h;var r=new URLSearchParams(location.search).get('ref');if(r)b.r=r.trim().toLowerCase().slice(0,40);n.sendBeacon('/api/visit',JSON.stringify(b))}catch(x){}})();";

/** A news page's one script: the count first, then the tag carried on and dropped from the address bar. */
export const NEWS_SCRIPT = `${VISIT_SCRIPT}${REF_SCRIPT}`;

/**
 * A look at a draft from rxn.gg/admin: the page as it will be, its picture from the address the desk gives
 * (`image`), never the CDN's.
 */
export type Preview = Readonly<{ image: string }>;

/**
 * What a page reads by: the clock, whether drafts show, a draft's preview, the lessons an article leads on to (`related`:
 * «Keep learning»; `lessons`: the store's articles, for a lesson's next one — the live ones count, drafts only where drafts show) — and which features stand on this deployment (`flags`, `lib/docs/facts.ts` `flagsOf`): a lesson whose feature is off leaves every
 * list (`lessons.ts`). Unsaid, none stands.
 */
export type Ctx = Readonly<{ now: Date; drafts: boolean; preview?: Preview; related?: readonly Article[]; flags?: Flags; lessons?: readonly Article[] }>;

/** A page's language: its words, its numbers and dates, its addresses. */
export type Say = Readonly<{ locale: Locale; t: T<'news'>; fmt: Format; to: (path: string) => string }>;

export function sayOf(locale: Locale = DEFAULT_LOCALE): Say {
  return { locale, t: translator(locale, messagesOf(locale), 'news', en), fmt: formatOf(locale), to: (path) => localePath(locale, path) };
}

/** The words of rxn.gg/learn and of the mark a lesson carries while its feature is off, in `locale`. */
export const learnT = (locale: Locale): T<'learn'> => translator(locale, messagesOf(locale), 'learn', en);

/** The language a page is drawn in, and that language's translations by slug (none for English). */
export type Lang = Readonly<{ say: Say; translations: ReadonlyMap<string, Translation> }>;
export const langOf = (locale: Locale = DEFAULT_LOCALE, translations: ReadonlyMap<string, Translation> = new Map()): Lang => ({ say: sayOf(locale), translations });
const ENGLISH: Lang = langOf();
export const ENGLISH_LANG = ENGLISH;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** `2 Nov 2026` — the day, UTC; in another language, as Intl writes it there (`2 лист. 2026 р.`, `2026年11月2日`). */
export function dayOf(iso: string, say?: Say): string {
  const d = new Date(iso);
  if (say && say.locale !== DEFAULT_LOCALE) return say.fmt.date(d, { day: 'numeric', month: 'short', year: 'numeric' });
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
/** `2 Nov 2026, 10:00 UTC`. */
export function stampOf(iso: string, say?: Say): string {
  const d = new Date(iso);
  const clock = `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')} UTC`;
  return `${dayOf(iso, say)}${say && ['zh', 'ja', 'ko'].includes(say.locale) ? ' ' : ', '}${clock}`;
}
const time = (iso: string, text: string) => `<time datetime="${esc(iso)}">${esc(text)}</time>`;

/** The Earth at night over a heading, as on /docs: the desk's picture on a computer, the phone's on a phone. */
export function sky(): string {
  const set = (file: string, widths: number[]) => widths.map((w) => `/_next/image?url=${encodeURIComponent(file)}&amp;w=${w}&amp;q=82 ${w}w`).join(', ');
  return `<div class="sky" aria-hidden="true"><picture><source media="(min-width: 761px)" srcset="${set('/landing/night-desk.jpg', [1080, 1200, 1920, 2048])}" sizes="100vw" width="2560" height="1440"><img src="/_next/image?url=${encodeURIComponent('/landing/night-phone.jpg')}&amp;w=828&amp;q=82" srcset="${set('/landing/night-phone.jpg', [640, 750, 828, 1080])}" sizes="100vw" width="1170" height="2080" alt="" fetchpriority="high" decoding="async"></picture></div>`;
}

/** A card's picture through the site's image service: the 16:9 at the width the screen needs. */
function cardPicture(card: CardSet, alt: string, sizes: string, eager: boolean): string {
  const file = card.files.find((f) => f.format === '16x9')!;
  const src = cardPath(card.id, '16x9');
  const set = [640, 828, 1080, 1200, 1920].map((w) => `/_next/image?url=${encodeURIComponent(src)}&amp;w=${w}&amp;q=82 ${w}w`).join(', ');
  return `<img class="shot" src="/_next/image?url=${encodeURIComponent(src)}&amp;w=1200&amp;q=82" srcset="${set}" sizes="${esc(sizes)}" width="${file.width}" height="${file.height}" alt="${esc(alt)}"${eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async">`;
}

const terminalLink = (cls: string, words: string, href = TERMINAL) => `<a class="${cls}" href="${esc(href)}" data-ref>${words}</a>`;

type Image = Readonly<{ url: string; width: number; height: number; alt: string }>;

type Doc = Readonly<{
  lang?: Lang;
  /** Where the page stands in the bar: the blog's pages under Blog, rxn.gg/learn under Learn. */
  here?: Here;
  /** The operator's preview of a draft is no visit: the tag's script alone. */
  preview?: boolean;
  /** `path` — the English address; the page names itself at its language's. */
  page: Readonly<{ path: string; title: string; description: string }>;
  /** A page that is no address of its own (404, 503) names none. */
  canonical?: boolean;
  /** Another address as the canonical: an article not yet translated names its English page. */
  canonicalUrl?: string;
  /** The languages the page is read in, for `hreflang`: every live one unless said (an article: its translations). */
  languages?: readonly Locale[];
  /** The headline in a preview, without the site's name: an article's own. */
  headline?: string;
  index: boolean;
  /** Out of search but its links followed: an empty section, which every section's list links to. */
  follow?: boolean;
  /** The page's words are another language's: an article not yet translated is English (`og:locale`). */
  wordsIn?: Locale;
  type?: 'website' | 'article' | 'profile';
  image?: Image;
  meta?: readonly (readonly [property: string, content: string])[];
  ld?: unknown;
  main: string;
}>;

const defaultImage = (say: Say): Image => ({ url: `${SITE_URL}/opengraph-image.png`, width: 1200, height: 630, alt: say.t('meta.previewAlt') });

/** One whole page: head for search and the preview, the nav, the main part, the foot, the one script. */
export function doc({ lang = ENGLISH, here = 'blog', preview = false, page, canonical = true, canonicalUrl, languages = LIVE_LOCALES, headline = page.title, index, follow = false, wordsIn, type = 'website', image, meta = [], ld, main }: Doc): string {
  const { say } = lang;
  const url = canonicalUrl ?? newsUrl(say.to(page.path));
  const picture = image ?? defaultImage(say);
  const info = LOCALE_INFO[say.locale];
  const others = languages.filter((l) => l !== say.locale).map((l) => LOCALE_INFO[l].og);
  const alternates = canonical && !canonicalUrl && languages.length > 1 ? Object.entries(alternatesOf(page.path, languages, true)).map(([tag, href]) => `<link rel="alternate" hreflang="${tag}" href="${esc(href)}">`).join('') : '';
  const og = [
    ['og:type', type],
    ['og:site_name', 'RXN'],
    ['og:locale', LOCALE_INFO[wordsIn ?? say.locale].og],
    ...(canonical && !canonicalUrl ? others.map((o) => ['og:locale:alternate', o]) : []),
    ...(canonical ? [['og:url', url]] : []),
    ['og:title', headline],
    ['og:description', page.description],
    ['og:image', picture.url],
    ['og:image:width', String(picture.width)],
    ['og:image:height', String(picture.height)],
    ['og:image:alt', picture.alt],
    ...meta,
  ];
  const tw = [
    ['twitter:card', 'summary_large_image'],
    ['twitter:title', headline],
    ['twitter:description', page.description],
    ['twitter:image', picture.url],
    ['twitter:image:alt', picture.alt],
  ];
  return [
    `<!doctype html><html lang="${info.tag}"><head><meta charset="utf-8">`,
    '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="theme-color" content="#06050c"><meta name="color-scheme" content="dark"><meta name="format-detection" content="telephone=no">',
    `<title>${esc(page.title)}</title><meta name="description" content="${esc(page.description)}">`,
    canonical ? `<link rel="canonical" href="${esc(url)}">` : '',
    alternates,
    `<meta name="robots" content="${index ? 'index, follow, max-image-preview:large' : follow ? 'noindex, follow' : 'noindex, nofollow'}">`,
    og.map(([p, c]) => `<meta property="${p}" content="${esc(c!)}">`).join(''),
    tw.map(([n, c]) => `<meta name="${n}" content="${esc(c!)}">`).join(''),
    '<link rel="alternate" type="application/rss+xml" title="RXN Blog" href="/news/rss.xml">',
    '<link rel="icon" href="/favicon.ico" sizes="any"><link rel="icon" href="/icon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/apple-icon.png">',
    FONT_FILES.map((f) => `<link rel="preload" href="${f}" as="font" type="font/woff2" crossorigin>`).join(''),
    `<style>${NEWS_CSS}</style>`,
    ld ? `<script type="application/ld+json">${jsonLd(ld)}</script>` : '',
    '</head><body>',
    `<a class="skip" href="#main">${esc(say.t('skip'))}</a>`,
    headerHtml(here, say.locale),
    `<main id="main">${main}</main>`,
    footerHtml(say.locale),
    /* The operator's preview of a draft is no visit. */
    `<script>${preview ? REF_SCRIPT : NEWS_SCRIPT}</script>`,
    '</body></html>',
  ].join('');
}

const tickerOf = (market: string) => `$${market.split(':').pop()}`;

/** An article as a page in `lang` shows it: its translation's words if it has a fresh one, else the English. */
export type Shown = Readonly<{ a: Article; t: Translation | null; title: string; description: string; lead: Article['lead']; imageAlt: string | null; body: string; corrections: readonly string[] }>;

export function shownIn(a: Article, lang: Lang): Shown {
  const t = lang.say.locale === DEFAULT_LOCALE ? null : (lang.translations.get(a.slug) ?? null);
  if (t && isFresh(t, a)) return { a, t, title: t.title, description: t.description, lead: t.lead, imageAlt: t.imageAlt, body: t.body, corrections: t.corrections };
  return { a, t: null, title: a.title, description: a.description, lead: a.lead, imageAlt: a.image?.alt ?? a.art?.alt ?? null, body: a.body, corrections: a.corrections.map((c) => c.text) };
}

/** A lesson's cover at the size it is shown: the same picture in every language, the title being just above it. */
export function artImg(s: Shown, sizes: string, eager: boolean): string {
  const id = s.a.art!.id;
  if (!isArt(id)) return '';
  const [width, height] = artSize(id);
  return `<img class="art" src="${esc(artSrc(id))}" sizes="${esc(sizes)}" width="${width}" height="${height}" alt="${esc(s.imageAlt ?? s.title)}" decoding="async"${eager ? ' fetchpriority="high"' : ' loading="lazy"'}>`;
}

/** The reading time, from the English original: about the same in every language, and a count that CJK cannot break. */
export const minutesOf = (a: Article): number => Math.max(1, Math.round(plainOf(readOf(a.body)).split(/\s+/).length / 200));

/**
 * A body's words as a reader reads them: what stands inside a lesson's steps, its disclosures and its notes is read too
 * (a lesson of the standard keeps most of its words there) — a step's sentence without its frame's description
 * (after its `|`), a disclosure whole with the cells of a table in it, both halves of each «what can go wrong» line. A
 * block of figures is not read.
 */
const readOf = (body: string): string =>
  body.replace(/^```(step|details|wrong|tip|warn)\b[^\n]*\n([\s\S]*?)^```$/gm, (_, kind: string, inner: string) => (kind === 'step' ? inner.replace(/\s*\|[^\n]*$/gm, '') : inner.replace(/\|/g, ' ')));

/** The chapters of an article: every "## " outside a fence, for its contents. */
function chaptersOf(body: string): readonly Readonly<{ id: string; title: string }>[] {
  let fenced = false;
  const out: { id: string; title: string }[] = [];
  for (const line of body.split('\n')) {
    if (line.startsWith('```')) fenced = !fenced;
    const heading = /^##\s+(.+)$/.exec(line);
    if (!fenced && heading) out.push({ id: anchorOf(heading[1]), title: heading[1].trim() });
  }
  return out;
}

/** Words that are English in a page of another language: marked as such for a reader's screen reader and the browser. */
export const inEnglish = (s: Shown, say: Say) => (say.locale !== DEFAULT_LOCALE && !s.t ? ' lang="en"' : '');

function chips(s: Shown, say: Say): string {
  const { a } = s;
  return [
    a.status === 'draft' ? `<span class="chip">${esc(say.t('chip.draft'))}</span>` : '',
    a.fixture ? `<span class="chip">${esc(say.t('chip.sample'))}</span>` : '',
    a.corrections.length ? `<span class="chip warm">${esc(say.t('chip.corrected'))}</span>` : '',
    say.locale !== DEFAULT_LOCALE && !s.t ? `<span class="chip">${esc(say.t('chip.english'))}</span>` : '',
  ].join('');
}

const categoryLabel = (c: Category, say: Say) => say.t(`category.${c}.name` as 'category.news.name');

/**
 * The section and the day above a headline; on an article's own page the section is a link to its page, and the market
 * it is about a link to that market's page (`$CL` → /markets/xyz-cl): its live numbers one click from the story.
 */
function kicker(s: Shown, say: Say, link = false): string {
  const { a } = s;
  const when = a.published ? time(a.published, dayOf(a.published, say)) : '';
  const name = esc(categoryLabel(a.category, say));
  const section = link ? `<a class="rubric" href="${esc(say.to(`/news/category/${a.category}`))}">${name}</a>` : `<span class="rubric">${name}</span>`;
  const market = link && a.market ? `<a class="chip" href="${esc(say.to(`/markets/${slugOf(a.market)}`))}" lang="en">${esc(tickerOf(a.market))}</a>` : '';
  return `<div class="kicker">${section}${when}${market}${chips(s, say)}</div>`;
}

/** The sections, one link each, the one shown marked: under the list's heading and each section's. */
function sectionsNav(say: Say, current: Category | null): string {
  const item = (href: string, words: string, here: boolean) => `<li><a href="${esc(say.to(href))}"${here ? ' aria-current="page"' : ''}>${esc(words)}</a></li>`;
  return `<nav aria-label="${esc(say.t('sections'))}"><ul class="cats">${item('/news', say.t('all'), current === null)}${CATEGORY_SLUGS.map((c) => item(`/news/category/${c}`, categoryLabel(c, say), current === c)).join('')}</ul></nav>`;
}

/**
 * What the reader may see in a list: live articles, and drafts where drafts are shown — but never a lesson whose feature
 * is switched off here: it leaves the list, and the list closes up around it.
 */
export function visible(articles: readonly Article[], ctx: Ctx): Article[] {
  return standing(articles, ctx.flags ?? {}).filter((a) => isLive(a, ctx.now) || ctx.drafts);
}

/** Whether the list is for search: something live, no draft and no test fixture on it. */
export function listIndexed(articles: readonly Article[], ctx: Ctx): boolean {
  const shown = visible(articles, ctx);
  return !ctx.drafts && shown.some((a) => isLive(a, ctx.now)) && !shown.some((a) => a.fixture);
}

/**
 * Cards in rows with no hole: rows of three, and what is left over as halves — one left over takes the last row
 * of three with it, as two rows of two; two left over stand as one row of halves. One card alone is a half beside none.
 */
function gridOf(list: readonly Shown[], lang: Lang): string {
  if (!list.length) return '';
  const threes = list.length % 3 === 1 ? Math.max(0, list.length - 4) : list.length - (list.length % 3);
  const row = (part: readonly Shown[], two: boolean) => (part.length ? `<div class="grid${two ? ' two' : ''}">${part.map((s) => gridCard(s, lang, two)).join('')}</div>` : '');
  return `${row(list.slice(0, threes), false)}${row(list.slice(threes), true)}`;
}

/** The cards of a list: the newest large, the rest in a grid. */
function cardsOf(shown: readonly Article[], cards: ReadonlyMap<string, CardSet>, lang: Lang): string {
  const { say } = lang;
  const [first, ...rest] = shown.map((a) => shownIn(a, lang));
  if (first!.a.art) return `${leadOfArt(first!, lang)}${gridOf(rest, lang)}`;
  const leadCard = first!.a.image ? cards.get(first!.a.image.card) : undefined;
  const right = leadCard && first!.a.image ? `<div>${cardPicture(leadCard, first!.imageAlt ?? first!.title, '(max-width: 640px) 100vw, 480px', true)}</div>` : first!.lead ? `<div class="big"><b${[...first!.lead.value].length > 6 ? ' class="long"' : ''}>${esc(first!.lead.value)}</b><span>${esc(first!.lead.label)}</span></div>` : '';
  const leadHtml = `<a class="lead" href="${esc(say.to(`/news/${first!.a.slug}`))}"${inEnglish(first!, say)}><div>${kicker(first!, say)}<h2 class="title">${esc(first!.title)}</h2><p class="desc">${esc(first!.description)}</p></div>${right}</a>`;
  return `${leadHtml}${gridOf(rest, lang)}`;
}

/** A card of the grid: a lesson leads with its cover, a story with its figure. */
function gridCard(s: Shown, { say }: Lang, wide = false): string {
  const fig = !s.a.art && s.lead ? `<div class="fig"><b>${esc(s.lead.value)}</b><span>${esc(s.lead.label)}</span></div>` : '';
  const art = s.a.art ? artImg(s, `(max-width: 640px) 100vw, ${wide ? 600 : 400}px`, false) : '';
  return `<a class="card${art ? ' with-art' : ''}" href="${esc(say.to(`/news/${s.a.slug}`))}"${inEnglish(s, say)}>${art}<div class="card-in">${kicker(s, say)}<h2 class="title">${esc(s.title)}</h2><p class="desc">${esc(s.description)}</p>${fig}</div></a>`;
}

/** The big card of a lesson: its cover beside its words. */
function leadOfArt(s: Shown, lang: Lang): string {
  const { say } = lang;
  return `<a class="lead with-art" href="${esc(say.to(`/news/${s.a.slug}`))}"${inEnglish(s, say)}><div>${kicker(s, say)}<h2 class="title">${esc(s.title)}</h2><p class="desc">${esc(s.description)}</p><p class="time">${esc(say.t('minRead', { n: String(minutesOf(s.a)) }))}</p></div>${artImg(s, '(max-width: 640px) 100vw, 560px', true)}</a>`;
}

/**
 * The lessons, first on the blog's page: what a reader came to learn, above the day's markets — each one rxn.gg/learn
 * lists too (`lessonOf`: its feature, level and screen said), so «Start here» and «All lessons» under it never disagree.
 */
const lessonsOf = (shown: readonly Article[]) => shown.filter((a) => lessonOf(a) !== null && a.art);

/**
 * «Start here»: never a row with a hole in it. One lesson — the big card; two or three — a row of them, halves or
 * thirds; four — the big card over a row of three.
 */
function startHere(lessons: readonly Article[], lang: Lang): string {
  if (!lessons.length) return '';
  const { say } = lang;
  const shown = lessons.slice(0, 4).map((a) => shownIn(a, lang));
  /* «Start here» leads on to every lesson in order: rxn.gg/learn. */
  const head = `<div class="rail-head"><h2 id="start-here">${esc(say.t('startHere'))}</h2><p>${esc(say.t('startHereLine'))}</p><a class="rail-all" href="${esc(say.to(LEARN_PATH))}">${esc(learnT(say.locale)('all'))}</a></div>`;
  const body = shown.length === 1 || shown.length === 4 ? `${leadOfArt(shown[0]!, lang)}${gridOf(shown.slice(1), lang)}` : gridOf(shown, lang);
  return `<section class="rail" aria-labelledby="start-here">${head}${body}</section>`;
}

/** rxn.gg/news. With nothing published, it says so in one line and stays out of search. */
export function listPage(articles: readonly Article[], cards: ReadonlyMap<string, CardSet>, ctx: Ctx, lang: Lang = ENGLISH): string {
  const { say } = lang;
  const shown = visible(articles, ctx);
  const page = { path: NEWS_PAGES.news.path, title: say.t('meta.list.title'), description: say.t('meta.list.description') };
  const desk = `<a href="${esc(say.to('/news/how-we-work'))}">${esc(say.t('howWeWork'))}</a><a href="${esc(say.to('/news/methodology'))}">${esc(say.t('methodology'))}</a>`;
  // How the desk works under the heading; with nothing published the empty card says it instead.
  const also = shown.length ? `<p class="also">${desk}<a href="/news/rss.xml">${esc(say.t('rss'))}</a></p>${sectionsNav(say, null)}` : '';
  const hero = `<div class="hero">${sky()}<div class="hero-in"><h1 class="h1">${esc(say.t('blog'))}</h1><p class="sub">${esc(say.t('sub'))}</p>${also}</div></div>`;
  if (!shown.length) {
    const main = `${hero}<div class="list"><div class="empty"><h2>${esc(say.t('empty.title'))}</h2><p>${esc(say.t('empty.text'))}</p><div class="row"><a class="quiet" href="${esc(say.to('/news/how-we-work'))}">${esc(say.t('howWeWork'))}</a><a class="quiet" href="${esc(say.to('/news/methodology'))}">${esc(say.t('methodology'))}</a></div></div></div>`;
    return doc({ lang, page, index: false, main });
  }
  /* The lessons first, then the day's stories under their own heading: a page of what to learn, not a wall of moves. */
  const lessons = lessonsOf(shown);
  /* A lesson with a cover is never one of the day's stories: the newest four stand in «Start here», every other is a tap
     away under «All lessons» (rxn.gg/learn) — so publishing a fifth never drops a lesson among the news. */
  const taught = new Set(lessons.map((a) => a.slug));
  const stories = shown.filter((a) => !taught.has(a.slug));
  const feed = stories.length ? `${lessons.length ? `<div class="rail-head"><h2>${esc(say.t('latest'))}</h2></div>` : ''}${cardsOf(stories, cards, lang)}` : '';
  const main = `${hero}<div class="list">${startHere(lessons, lang)}${feed}</div>`;
  return doc({ lang, page, index: listIndexed(articles, ctx), main });
}

/** Whether a section's page is for search: as the list, and with an article of its own (an empty one is thin). */
export function categoryIndexed(category: Category, articles: readonly Article[], ctx: Ctx): boolean {
  const mine = visible(articles, ctx).filter((a) => a.category === category);
  return !ctx.drafts && mine.some((a) => isLive(a, ctx.now)) && !mine.some((a) => a.fixture);
}

/** A section of the blog: its name and line, the sections, its articles newest first. */
export function categoryPage(category: Category, articles: readonly Article[], cards: ReadonlyMap<string, CardSet>, ctx: Ctx, lang: Lang = ENGLISH): string {
  const { say } = lang;
  const name = categoryLabel(category, say);
  const line = say.t(`category.${category}.line` as 'category.news.line');
  const path = `/news/category/${category}`;
  const mine = visible(articles, ctx).filter((a) => a.category === category);
  const crumbs = `<nav aria-label="${esc(say.t('breadcrumb'))}"><ol class="crumbs"><li><a href="${esc(say.to('/news'))}">${esc(say.t('blog'))}</a></li><li><span aria-current="page">${esc(name)}</span></li></ol></nav>`;
  const hero = `<div class="hero">${sky()}<div class="hero-in">${crumbs}<h1 class="h1">${esc(name)}</h1><p class="sub">${esc(line)}</p>${sectionsNav(say, category)}</div></div>`;
  const body = mine.length
    ? cardsOf(mine, cards, lang)
    : `<div class="empty"><h2>${esc(say.t('categoryEmpty.title'))}</h2><p>${esc(say.t('categoryEmpty.text'))}</p><div class="row"><a class="quiet" href="${esc(say.to('/news'))}">${esc(say.t('lost.all'))}</a></div></div>`;
  const page = { path, title: say.t('meta.category', { name }), description: line };
  const ld = breadcrumbLd([[say.t('blog'), '/news'], [name, path]], say.locale);
  const indexed = categoryIndexed(category, articles, ctx);
  return doc({ lang, page, index: indexed, follow: !indexed && !ctx.drafts, ld, main: `${hero}<div class="list">${body}</div>` });
}

/**
 * An article: its heading, its picture if it has one, its words, where its numbers come from, its corrections. `lang`
 * — the page's language and its translations; `languages` — every language the article is read in (`hreflang`).
 */
export function articlePage(a: Article, card: CardSet | null, ctx: Ctx, lang: Lang = ENGLISH, languages: readonly Locale[] = [DEFAULT_LOCALE]): string {
  const { say } = lang;
  const s = shownIn(a, lang);
  const english = say.locale !== DEFAULT_LOCALE && !s.t;
  const author = AUTHORS[a.author];
  const modified = modifiedOf(a);
  const live = isLive(a, ctx.now);
  const path = `/news/${a.slug}`;
  const by = [
    `<span class="who">${mark(24)}<a href="${esc(say.to(`/news/authors/${a.author}`))}">${esc(author.name)}</a></span>`,
    a.published ? `<span>${esc(say.t('published', { when: '\u0000' })).replace('\u0000', time(a.published, stampOf(a.published, say)))}</span>` : `<span>${esc(say.t('notPublished'))}</span>`,
    modified && a.published && modified !== a.published ? `<span>${esc(say.t('updated', { when: '\u0000' })).replace('\u0000', time(modified, stampOf(modified, say)))}</span>` : '',
    a.corrections.length ? `<a href="#corrections">${esc(say.t('seeCorrections'))}</a>` : '',
    /* A lesson, or any article with a cover of its own (a long read on real frames): how long it takes. */
    a.category === 'learn' || a.art ? `<span>${esc(say.t('minRead', { n: String(minutesOf(a)) }))}</span>` : '',
  ].join('');
  const sectionName = categoryLabel(a.category, say);
  const crumbs = `<nav aria-label="${esc(say.t('breadcrumb'))}"><ol class="crumbs"><li><a href="${esc(say.to('/news'))}">${esc(say.t('blog'))}</a></li><li><a href="${esc(say.to(`/news/category/${a.category}`))}">${esc(sectionName)}</a></li></ol></nav>`;
  const note =
    say.locale === DEFAULT_LOCALE
      ? ''
      : s.t
        ? `<p class="note">${esc(say.t('translated'))} <a href="${esc(path)}" hreflang="en" lang="en" data-locale="en">${esc(say.t('readEnglish'))}</a></p>`
        : `<p class="note">${esc(say.t('untranslated', { language: LOCALE_INFO[say.locale].name }))}</p>`;
  /* A lesson whose feature is switched off here: its address stays a page, and says so first. */
  const lt = learnT(say.locale);
  const isOff = featureOff(a, ctx.flags ?? {});
  const off = isOff ? `<aside class="callout warn off" role="note"><b>${esc(lt('off.title'))}</b><p>${esc(lt('off.text'))}</p></aside>` : '';
  const head = `<div class="head"><div class="wrap">${crumbs}${kicker(s, say, true)}<h1 class="title"${inEnglish(s, say)}>${esc(s.title)}</h1><p class="stand"${inEnglish(s, say)}>${esc(s.description)}</p>${note}${off}<div class="by">${by}</div></div></div>`;
  const own = `${ctx.preview ? ctx.preview.image : articleImagePath(a.slug)}?cover`;
  /* The cover: the card's picture; else the article's own (its words drawn in the site's Latin faces) — and in another
     language the same figure written by the page itself, in that language's words and the reader's own fonts. */
  const picture = a.art
    ? `<div class="picture">${artImg(s, '(max-width: 1152px) 100vw, 1120px', true)}</div>`
    : card && a.image
      ? `<div class="picture">${cardPicture(card, s.imageAlt ?? a.image.alt, '(max-width: 1152px) 100vw, 1120px', true)}</div>`
      : say.locale !== DEFAULT_LOCALE
        ? s.lead
          ? `<div class="picture"><div class="cover"${inEnglish(s, say)}><span class="cover-k">${esc(sectionName)}${a.published ? ` · ${esc(dayOf(a.published, say))}` : ''}</span><b${[...s.lead.value].length > 7 ? ' class="long"' : ''}>${esc(s.lead.value)}</b><span class="cover-l">${esc(s.lead.label)}</span></div></div>`
          : ''
        : `<div class="picture"><img class="shot" src="${esc(own)}" width="${COVER.width}" height="${COVER.height}" alt="${esc(s.lead ? `${s.lead.value} ${s.lead.label}` : s.title)}" fetchpriority="high" decoding="async"></div>`;
  const fixes = a.corrections.length
    ? `<section class="fixes" id="corrections" aria-labelledby="corrections-title"><h2 id="corrections-title">${esc(say.t('corrections'))}</h2>${a.corrections.map((c, i) => `<p>${time(c.at, stampOf(c.at, say))} — ${inline(s.corrections[i] ?? c.text)}</p>`).join('')}</section>`
    : '';
  // One action a window: the nav's «Launch terminal» everywhere, and beside the text the article's own market — or the
  // terminal, when the article is about many.
  /* A lesson's one action is its end's — Demo: the way into the terminal beside it stays quiet. */
  const goes = lessonOf(a) ? 'quiet' : 'go';
  const open = a.market ? terminalLink(goes, esc(say.t('trade', { ticker: tickerOf(a.market).slice(1) })), say.to(`${TERMINAL}?market=${a.market}`)) : terminalLink(goes, esc(say.t('tradeAny')), say.to(TERMINAL));
  // A guide's figures are RXN's own settings, as rxn.gg/docs states them; the rest are read from the data.
  const how = a.rubric === 'guides' ? say.t('made.guide') : say.t('made.data');
  const made = `${esc(how)} ${esc(a.status === 'published' ? say.t('made.approved') : say.t('made.notApproved'))}`;
  /* Its contents: a long article reads by its chapters. Beside the text on a wide screen, above it on a phone. */
  const chapters = chaptersOf(s.body);
  const links = chapters.map((c) => `<li><a href="#${esc(c.id)}">${inline(c.title, a.slug)}</a></li>`).join('');
  const toc = chapters.length >= 4 ? `<nav class="panel toc" aria-label="${esc(say.t('onThisPage'))}"><h2>${esc(say.t('onThisPage'))}</h2><ol>${links}</ol></nav>` : '';
  const tocPhone = chapters.length >= 4 ? `<details class="toc-phone"><summary>${esc(say.t('onThisPage'))}</summary><ol>${links}</ol></details>` : '';
  const aside = `<aside class="aside">${open}${toc}<div class="panel"><h2>${esc(say.t('sources'))}</h2><ul>${a.sources
    .map((src) => `<li lang="en"><a href="${esc(src.url)}" rel="noopener noreferrer" target="_blank">${esc(src.name)}</a></li>`)
    .join('')}</ul></div><p class="made">${made} <a href="${esc(say.to('/news/how-we-work'))}">${esc(say.t('howWeWork'))}</a></p></aside>`;
  /* The next lessons, under the last line of this one: a reader who came for one stays for the next. */
  const others = standing(ctx.related ?? [], ctx.flags ?? {}).filter((r) => r.slug !== a.slug && lessonOf(r) !== null).slice(0, 3).map((r) => shownIn(r, lang));
  const next = others.length ? `<section class="next" aria-labelledby="keep-learning"><h2 id="keep-learning">${esc(say.t('keepLearning'))}</h2>${gridOf(others, lang)}</section>` : '';
  /* A lesson ends where its reader goes next: Demo, and the next lesson in rxn.gg/learn's order. */
  const end = lessonEnd(a, ctx, lang);
  const frameWords = { phone: english ? learnT(DEFAULT_LOCALE)('frame.phone') : lt('frame.phone') };
  const body = `<div class="layout"><article class="prose"${english ? ' lang="en"' : ''}>${tocPhone}${renderMarkdown(s.body, a.slug, { locale: english ? DEFAULT_LOCALE : say.locale, words: frameWords })}${end}${fixes}</article>${aside}</div>${next}`;
  const artId = a.art && isArt(a.art.id) ? a.art.id : null;
  const image = artId
    ? { url: `${SITE_URL}${artShare(artId)}`, width: artSize(artId)[0], height: artSize(artId)[1], alt: s.imageAlt ?? s.title }
    : card && a.image
      ? { url: `${SITE_URL}${cardPath(card.id, '16x9')}`, width: card.files.find((f) => f.format === '16x9')!.width, height: card.files.find((f) => f.format === '16x9')!.height, alt: s.imageAlt ?? a.image.alt }
      : { url: `${SITE_URL}${articleImagePath(a.slug)}`, ...ARTICLE_IMAGE, alt: s.title };
  const meta: [string, string][] = [];
  if (a.published) meta.push(['article:published_time', a.published]);
  if (modified) meta.push(['article:modified_time', modified]);
  meta.push(['article:section', sectionName]);
  // «Title | RXN Blog» when it fits a result; the article's own words alone when they fill it.
  const page = { path, title: titleWith(say.t('meta.article', { title: s.title }), s.title), description: s.description };
  /* For search: a live article, no fixture, no preview — and never a lesson whose feature is off here: the
     reader who finds it can open it by its address, but no search leads to it, and it promises no steps (HowTo, FAQ). */
  const indexed = live && !a.fixture && !ctx.preview && !isOff;
  const lesson = indexed ? [howToLd(s.title, s.description, s.body, say.locale), faqLd(s.body)].filter((x) => x !== null) : [];
  const ld = indexed ? [articleLd(a, card, say.locale, s.t, languages, s.body), breadcrumbLd([[say.t('blog'), '/news'], [sectionName, `/news/category/${a.category}`], [s.title, path]], say.locale), ...lesson] : undefined;
  return doc({
    lang,
    preview: Boolean(ctx.preview),
    page,
    /* Not yet in this language: the English page is the one to find. */
    ...(english ? { canonicalUrl: newsUrl(path), wordsIn: DEFAULT_LOCALE } : {}),
    languages,
    headline: s.title,
    index: indexed,
    /* Off: out of search, its links followed — the blog and the lessons it links to stay found. */
    follow: !indexed && isOff && live && !a.fixture && !ctx.preview,
    type: 'article',
    image,
    meta,
    ld: english ? undefined : ld,
    main: `${head}${picture}${body}`,
  });
}

/**
 * The end of a lesson: «Try it in Demo» — the one way to do what it taught with no wallet — and the next lesson
 * of rxn.gg/learn, its level's next or the next level's first. Only for an article that is a lesson there; a lesson
 * whose feature is off has no next of its own, but still ends in Demo. A draft's preview shows the card it will have.
 */
function lessonEnd(a: Article, ctx: Ctx, lang: Lang): string {
  if (!lessonOf(a)) return '';
  const { say } = lang;
  const t = learnT(say.locale);
  /* The lessons it leads on to: the live ones (and drafts, on a deployment that shows them) — and the article itself in
     its place, so a draft's preview ends as it will once published: its next lesson is a live one. */
  const shownDrafts = ctx.drafts && !ctx.preview;
  const pool = (ctx.lessons ?? []).filter((x) => x.slug !== a.slug && ((isLive(x, ctx.now) && !x.fixture) || shownDrafts));
  const next = nextLesson(a, [...pool, a], ctx.flags ?? {});
  const shown = next ? shownIn(next.article, lang) : null;
  const card = shown
    ? `<a class="next-lesson" href="${esc(say.to(`/news/${shown.a.slug}`))}"${inEnglish(shown, say)}><span class="next-k">${esc(t('next'))}</span><b>${esc(shown.title)}</b><span class="next-m">${esc(t('minutes', { n: String(minutesOf(shown.a)) }))} · ${esc(t(`device.${next!.device}`))}</span></a>`
    : '';
  return `<section class="lesson-end" aria-labelledby="lesson-end-title"><div class="try"><div><h2 id="lesson-end-title">${esc(t('try.title'))}</h2><p>${esc(t('try.text'))}</p></div><a class="go" href="${esc(say.to('/trade?practice=1'))}" data-ref>${esc(t('try.button'))}</a></div>${card}</section>`;
}

/** Whether the author's page is for search: as the sitemap has it, once something of theirs is live; no draft, no fixture. */
export function authorIndexed(id: AuthorId, articles: readonly Article[], ctx: Ctx): boolean {
  const mine = visible(articles, ctx).filter((a) => a.author === id);
  return !ctx.drafts && mine.some((a) => isLive(a, ctx.now)) && !mine.some((a) => a.fixture);
}

/** The desk as an author: who it is, how it works, what it wrote. */
export function authorPage(id: AuthorId, articles: readonly Article[], ctx: Ctx, lang: Lang = ENGLISH): string {
  const { say } = lang;
  const author = AUTHORS[id];
  const mine = visible(articles, ctx)
    .filter((a) => a.author === id)
    .map((a) => shownIn(a, lang));
  const page = { path: NEWS_PAGES.author.path, title: say.t('meta.author.title'), description: say.t('meta.author.description') };
  const list = mine.length
    ? `<div class="grid">${mine.map((s) => `<a class="card" href="${esc(say.to(`/news/${s.a.slug}`))}"${inEnglish(s, say)}>${kicker(s, say)}<h2 class="title">${esc(s.title)}</h2><p class="desc">${esc(s.description)}</p></a>`).join('')}</div>`
    : `<div class="empty"><h2>${esc(say.t('author.none'))}</h2><p>${esc(say.t('author.noneText'))}</p></div>`;
  const main = `<div class="hero">${sky()}<div class="hero-in"><h1 class="h1">${esc(author.name)}</h1><p class="sub">${esc(say.t('author.line'))}</p></div></div>${steps(say)}<section class="section end" aria-labelledby="by-title"><h2 id="by-title">${esc(say.t('author.articles'))}</h2>${list}</section>`;
  return doc({ lang, page, index: authorIndexed(id, articles, ctx), type: 'profile', ld: profileLd(id, say.locale), main });
}

/** The four steps of the desk, the same on every page that names them. */
function steps(say: Say): string {
  const step = (k: 'read' | 'draft' | 'check' | 'approve') => `<li><b>${esc(say.t(`steps.${k}`))}</b><span>${esc(say.t(`steps.${k}Text`))}</span></li>`;
  return `<section class="section" aria-labelledby="steps-title"><h2 id="steps-title">${esc(say.t('steps.title'))}</h2><ol class="steps">${step('read')}${step('draft')}${step('check')}${step('approve')}</ol></section>`;
}

/** How the desk makes what it publishes: said plainly. */
export function howWeWorkPage(lang: Lang = ENGLISH): string {
  const { say } = lang;
  const t = say.t;
  const page = { path: NEWS_PAGES.howWeWork.path, title: t('meta.howWeWork.title'), description: t('meta.howWeWork.description') };
  const p = (text: string) => `<p>${esc(text)}</p>`;
  const main = `<div class="hero">${sky()}<div class="hero-in"><h1 class="h1">${esc(t('howWeWork'))}</h1><p class="sub">${esc(t('how.sub'))}</p></div></div>${steps(say)}<section class="section end" aria-labelledby="rules-title"><div class="narrow prose"><h2 id="rules-title">${esc(t('how.rules'))}</h2><ul>${(['rule1', 'rule2', 'rule3', 'rule4'] as const).map((k) => `<li>${esc(t(`how.${k}`))}</li>`).join('')}</ul>${detailsBlock(t('how.model'), p(t('how.model1')) + p(t('how.model2')))}${detailsBlock(t('how.languages'), p(t('how.languages1')))}${detailsBlock(t('how.mistakes'), p(t('how.mistakes1')))}</div></section>`;
  return doc({ lang, page, index: true, main });
}

/** How the numbers are read and written. */
export function methodologyPage(lang: Lang = ENGLISH): string {
  const { say } = lang;
  const t = say.t;
  const page = { path: NEWS_PAGES.methodology.path, title: t('meta.methodology.title'), description: t('meta.methodology.description') };
  const item = (k: 'source' | 'time' | 'volume' | 'rounding') => `<li><strong>${esc(t(`method.${k}`))}</strong> ${esc(t(`method.${k}Text`))}</li>`;
  const main = `<div class="hero">${sky()}<div class="hero-in"><h1 class="h1">${esc(t('methodology'))}</h1><p class="sub">${esc(t('method.sub'))}</p></div></div><section class="section end" aria-labelledby="data-title"><div class="narrow prose"><h2 id="data-title">${esc(t('method.data'))}</h2><ul>${item('source')}${item('time')}${item('volume')}${item('rounding')}</ul>${detailsBlock(t('method.weekend'), `<p>${esc(t('method.weekendText'))}</p>`)}${detailsBlock(t('method.dont'), `<p>${esc(t('method.dontText'))}</p>`)}</div></section>`;
  return doc({ lang, page, index: true, main });
}

function detailsBlock(title: string, html: string): string {
  return `<details class="details"><summary>${esc(title)}<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square"/></svg></summary><div class="details-in">${html}</div></details>`;
}

/** An address under /news that is no page. */
export function lostPage(lang: Lang = ENGLISH): string {
  const { say } = lang;
  const main = `<div class="lost"><div><h1 class="h1">${esc(say.t('lost.title'))}</h1><p>${esc(say.t('lost.text'))}</p><div class="row center"><a class="quiet" href="${esc(say.to('/news'))}">${esc(say.t('lost.all'))}</a></div></div></div>`;
  return doc({ lang, page: { path: '/news', title: say.t('meta.lost'), description: say.t('meta.lostText') }, canonical: false, index: false, main });
}

/** The store didn't answer: a short page, never kept by the CDN. */
export function unavailablePage(lang: Lang = ENGLISH): string {
  const { say } = lang;
  const main = `<div class="lost"><div><h1 class="h1">${esc(say.t('unavailable.title'))}</h1><p>${esc(say.t('unavailable.text'))}</p><div class="row center">${terminalLink('quiet', esc(say.t('unavailable.open')), say.to(TERMINAL))}</div></div></div>`;
  return doc({ lang, page: { path: '/news', title: say.t('meta.unavailable'), description: say.t('unavailable.text') }, canonical: false, index: false, main });
}
