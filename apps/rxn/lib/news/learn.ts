/**
 * rxn.gg/learn: the blog's lessons in the order a newcomer climbs them — look around with no wallet, Demo, a
 * first trade with a stop, a plan, bots and agents — each as a card that says what you get (its description), how long it
 * takes and on which screen. The page holds no lesson of its own: it puts the blog's «Learn» articles in order
 * (`lessons.ts` `rungsOf`), and each card opens the article at its own address in the page's language.
 *
 * A level with no lesson is left out, the levels left are numbered in order, and a lesson whose feature is switched off
 * here is not on the page at all: no empty step, no hole. Written whole by the server like the blog's pages (`pages.ts`:
 * the same style, script and policy, `serve.ts`), so a lesson published in the store shows here without a deploy.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { LOCALE_INFO } from '../../i18n/config.ts';
import { getT } from '../../i18n/server.ts';
import type { Article, Device, Level } from './article.ts';
import { esc } from './markdown.ts';
import { type Lesson, rungsOf, type Rung } from './lessons.ts';
import { artImg, type Ctx, doc, ENGLISH_LANG, inEnglish, type Lang, learnT, minutesOf, type Shown, shownIn, sky, visible } from './pages.ts';
import { newsUrl } from './seo.ts';
import { LEARN_PATH } from '../places.ts';

/** The way into Demo: the terminal on practice money, no wallet. */
export const DEMO_PATH = '/trade?practice=1';

/** The levels of the page as they stand: the lessons a reader may open whose feature stands here. */
export function learnRungs(articles: readonly Article[], ctx: Ctx): readonly Rung[] {
  return rungsOf(
    visible(articles, ctx).filter((a) => !a.fixture || ctx.drafts),
    ctx.flags ?? {},
  );
}

/** Whether the page is for search: a live lesson on it, no draft and no test fixture. */
export function learnIndexed(rungs: readonly Rung[], ctx: Ctx): boolean {
  const all = rungs.flatMap((r) => r.lessons.map((l) => l.article));
  return !ctx.drafts && all.length > 0 && !all.some((a) => a.fixture || a.status !== 'published');
}

const DEVICE_GLYPH: Readonly<Record<Device, string>> = {
  both: '<rect x="2.5" y="4" width="13" height="9" rx="1.5"/><path d="M6 16h6"/><rect x="16.5" y="8" width="5" height="10" rx="1.2"/>',
  desktop: '<rect x="3" y="4.5" width="18" height="11" rx="1.5"/><path d="M8.5 19.5h7M12 15.5v4"/>',
  phone: '<rect x="7.5" y="3" width="9" height="18" rx="2"/><path d="M11 18h2"/>',
};
const CLOCK = '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>';
const glyph = (paths: string) => `<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${paths}</g></svg>`;

/**
 * The lead figure's size on a drawn cover, by its length: a figure stays on one line and inside the cover at every width,
 * down to a phone's card (`style.ts` `.drawn b`, sized by the cover's own width) — up to five characters at full size,
 * up to eight a step down, the longest a lead may be (twelve) another.
 */
export function leadSize(value: string): '' | ' class="mid"' | ' class="long"' {
  const n = [...value].length;
  return n <= 5 ? '' : n <= 8 ? ' class="mid"' : ' class="long"';
}

/**
 * The cover of a lesson that has no picture of its own: drawn by the page in the cover's place and size, in the page's
 * language — its lead figure and what it means, as the article's own cover shows it, else its level's name — so a card
 * without a picture never stands empty beside one with.
 */
function drawnCover(s: Shown, level: string): string {
  const inner = s.lead ? `<b${leadSize(s.lead.value)}>${esc(s.lead.value)}</b><span>${esc(s.lead.label)}</span>` : `<b class="word">${esc(level)}</b>`;
  return `<div class="art drawn" aria-hidden="true">${inner}</div>`;
}

/** A lesson's card: its cover, its title, what you get, then how long and on which screen. */
function lessonCard(l: Lesson, lang: Lang, wide: boolean): string {
  const { say } = lang;
  const t = learnT(say.locale);
  const s = shownIn(l.article, lang);
  const art = l.article.art ? artImg(s, wide ? '(max-width: 980px) 100vw, 560px' : '(max-width: 640px) 100vw, (max-width: 980px) 50vw, 400px', false) : drawnCover(s, t(`level.${l.level}.name`));
  const meta = `<p class="meta"><span>${glyph(CLOCK)}${esc(t('minutes', { n: String(minutesOf(l.article)) }))}</span><span>${glyph(DEVICE_GLYPH[l.device])}${esc(t(`device.${l.device}`))}</span></p>`;
  const words = `<div class="card-in"><h3 class="title">${esc(s.title)}</h3><p class="desc">${esc(s.description)}</p>${meta}</div>`;
  return `<a class="card lesson${art ? ' with-art' : ''}${wide ? ' wide' : ''}" href="${esc(say.to(`/news/${l.article.slug}`))}"${inEnglish(s, say)}>${wide ? `${words}${art}` : `${art}${words}`}</a>`;
}

/**
 * A level's cards in rows with no hole, as the blog's grid: one lesson — a wide card; else rows of three, and what is
 * left over as halves (one left over takes the last row of three with it, as two rows of two).
 */
function cardsOf(lessons: readonly Lesson[], lang: Lang): string {
  if (lessons.length === 1) return `<div class="lessons one">${lessonCard(lessons[0]!, lang, true)}</div>`;
  const n = lessons.length;
  const threes = n % 3 === 1 ? Math.max(0, n - 4) : n - (n % 3);
  const row = (part: readonly Lesson[], two: boolean) => (part.length ? `<div class="lessons${two ? ' two' : ''}">${part.map((l) => lessonCard(l, lang, false)).join('')}</div>` : '');
  return `${row(lessons.slice(0, threes), false)}${row(lessons.slice(threes), true)}`;
}

const levelId = (level: Level) => `level-${level}`;

/** The page's search words, its structured data: a collection of the lessons, in the order the page lists them. */
function learnLd(rungs: readonly Rung[], lang: Lang, title: string, description: string): Record<string, unknown> {
  const { say } = lang;
  const lessons = rungs.flatMap((r) => r.lessons);
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: title,
    description,
    url: newsUrl(say.to(LEARN_PATH)),
    inLanguage: LOCALE_INFO[say.locale].tag,
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: lessons.length,
      itemListElement: lessons.map((l, i) => ({ '@type': 'ListItem', position: i + 1, url: newsUrl(say.to(`/news/${l.article.slug}`)), name: shownIn(l.article, lang).title })),
    },
  };
}

/** rxn.gg/learn in `lang`. With no lesson to show, it says so in one line, offers Demo, and stays out of search. */
export function learnPage(articles: readonly Article[], ctx: Ctx, lang: Lang = ENGLISH_LANG): string {
  const { say } = lang;
  const t = learnT(say.locale);
  const rungs = learnRungs(articles, ctx);
  const page = { path: LEARN_PATH, title: t('meta.title'), description: t('meta.description') };
  const ladder = rungs.length
    ? `<nav aria-label="${esc(t('levels'))}"><ol class="ladder">${rungs.map((r, i) => `<li><a href="#${levelId(r.level)}"><b>${i + 1}</b>${esc(t(`level.${r.level}.name`))}</a></li>`).join('')}</ol></nav>`
    : '';
  const hero = `<div class="hero">${sky()}<div class="hero-in"><h1 class="h1">${esc(t('title'))}</h1><p class="sub">${esc(t('sub'))}</p>${ladder}</div></div>`;
  const levels = rungs
    .map((r, i) => {
      const id = levelId(r.level);
      const head = `<div class="level-head"><b aria-hidden="true">${i + 1}</b><div><p class="level-n">${esc(t('step', { n: String(i + 1) }))}</p><h2 id="${id}-title">${esc(t(`level.${r.level}.name`))}</h2><p class="level-line">${esc(t(`level.${r.level}.line`))}</p></div></div>`;
      return `<section class="level" id="${id}" aria-labelledby="${id}-title">${head}${cardsOf(r.lessons, lang)}</section>`;
    })
    .join('');
  const empty = rungs.length ? '' : `<div class="empty"><h2>${esc(t('empty.title'))}</h2><p>${esc(t('empty.text'))}</p></div>`;
  /* One action on the page: Demo. The blog and the docs stay one quiet line under it. */
  const tryIt = `<section class="try" aria-labelledby="try-title"><div><h2 id="try-title">${esc(t('try.title'))}</h2><p>${esc(t('try.text'))}</p></div><a class="go" href="${esc(say.to(DEMO_PATH))}" data-ref>${esc(t('try.button'))}</a></section>`;
  const also = `<p class="also learn-also"><a href="${esc(say.to('/news'))}">${esc(t('blog'))}</a><a href="${esc(say.to('/docs'))}">${esc(getT(say.locale, 'chrome')('nav.docs'))}</a></p>`;
  const indexed = learnIndexed(rungs, ctx);
  return doc({
    lang,
    here: 'learn',
    page,
    index: indexed,
    follow: !indexed && !ctx.drafts,
    ld: rungs.length ? learnLd(rungs, lang, page.title, page.description) : undefined,
    main: `${hero}<div class="list learn">${levels}${empty}${tryIt}${also}</div>`,
  });
}
