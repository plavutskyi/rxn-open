/**
 * The lessons of rxn.gg: which article teaches which feature, at which level and on which screen — and the one
 * rule the pages keep about them: **a lesson stands only while its feature does.** A lesson whose feature is switched off
 * on this deployment (`lib/docs/facts.ts` `lessonFlagsOf`) leaves every list — rxn.gg/learn, the blog's «Start here» and its
 * feed, a section, «Keep learning», the landing's newest — and leaves no hole: the lists close up around it. It leaves
 * search too: out of the site's sitemap in every language, the Google News sitemap and RSS (`seo.ts`), its page
 * `noindex, follow` in its meta and its `X-Robots-Tag`, with no HowTo or FAQ data (`pages.ts`, `serve.ts`). Its own
 * address stays a page, marked «not switched on yet», so a link already shared never turns into a 404; once its switch is
 * on, all of it comes back. A pause is not a switch-off: while trading is paused (`RXN_PAUSED`), a lesson about it or
 * about a feature that stands beside it keeps every list, search and its page without the mark (`lessonFlagsOf`).
 *
 * Where it is said: the article's own fields (`flag`, `level`, `device`, `article.ts`) — a file of `content/news` says
 * them, and a copy kept in the store takes them from its file (`withLessonFields`); a lesson the editor wrote from a
 * subject of its plan (`guide-<subject>`, `lib/editor/verify.ts` `slugOf`) before it wrote them itself takes what its
 * subject says (`plan-lessons.ts`, held to `lib/editor/built.ts` by a test). rxn.gg/learn lists only a lesson whose
 * feature, level and screen are all said (`lessonOf`): none stands there on a guess — and the blog's «Start here» and
 * «Keep learning», which lead on to it, hold the same rule: an article of «Learn» without its fields is a plain article
 * of the feed there.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { type Article, type Device, isLive, type Level, LEVELS, NO_FLAG } from './article.ts';
import { PLAN_LESSONS, type PlanLesson } from './plan-lessons.ts';

/** Which features stand on this deployment, by their switch's name (`flagsOf`). */
export type Flags = Readonly<Partial<Record<string, boolean>>>;

/** The address the editor gives a lesson it wrote from a subject of its plan. */
export const GUIDE_PREFIX = 'guide-';

/** The plan's lessons by subject: `PLAN_LESSONS`, or another list a test hands. */
export type Plan = Readonly<Record<string, PlanLesson>>;

const subjectOf = (slug: string, plan: Plan): PlanLesson | undefined => (slug.startsWith(GUIDE_PREFIX) && Object.hasOwn(plan, slug.slice(GUIDE_PREFIX.length)) ? plan[slug.slice(GUIDE_PREFIX.length)] : undefined);

/** The feature an article teaches: its own word, else its subject's, else null — unsaid. */
export function flagOf(a: Article, plan: Plan = PLAN_LESSONS): string | null {
  if (a.flag !== null) return a.flag;
  const s = subjectOf(a.slug, plan);
  return s ? (s.flag ?? NO_FLAG) : null;
}

/** Whether the feature an article teaches is switched off here: then it leaves every list, and its page says so. */
export function featureOff(a: Article, flags: Flags, plan: Plan = PLAN_LESSONS): boolean {
  const flag = flagOf(a, plan);
  return flag !== null && flag !== NO_FLAG && flags[flag] !== true;
}

/**
 * The one filter every reader of the article store keeps: the articles whose feature stands here — a lesson
 * whose feature is switched off is left out. The blog's lists, the sitemaps and RSS (`seo.ts`), RXN Assistant's news
 * (`lib/ai/server.ts`), the autopilot's post about a new article (`lib/autopilot/live.ts`) and the journal's headlines
 * (`lib/portfolio/headlines.ts`) all read through it: none leads a reader to a page about a feature they cannot use.
 */
export const standing = (articles: readonly Article[], flags: Flags, plan: Plan = PLAN_LESSONS): Article[] => articles.filter((a) => !featureOff(a, flags, plan));

export type Lesson = Readonly<{ article: Article; flag: string; level: Level; device: Device }>;

/** A lesson as rxn.gg/learn places it — a «Learn» article whose feature, level and screen are all said — or null. */
export function lessonOf(a: Article, plan: Plan = PLAN_LESSONS): Lesson | null {
  if (a.category !== 'learn') return null;
  const s = subjectOf(a.slug, plan);
  const flag = flagOf(a, plan);
  const level = a.level ?? s?.level ?? null;
  const device = a.device ?? s?.device ?? null;
  return flag !== null && level !== null && device !== null ? { article: a, flag, level, device } : null;
}

export type Rung = Readonly<{ level: Level; lessons: readonly Lesson[] }>;

/**
 * rxn.gg/learn's levels, in order, each with its lessons whose feature stands — oldest first, so a level reads from its
 * foundation up and a new lesson joins at its end. A level with no such lesson is left out: no empty step.
 */
export function rungsOf(articles: readonly Article[], flags: Flags, plan: Plan = PLAN_LESSONS): readonly Rung[] {
  const lessons = standing(articles, flags, plan)
    .map((a) => lessonOf(a, plan))
    .filter((l): l is Lesson => l !== null);
  const oldestFirst = (x: Lesson, y: Lesson) => (x.article.published ?? '9999').localeCompare(y.article.published ?? '9999') || x.article.slug.localeCompare(y.article.slug);
  return LEVELS.map((level) => ({ level, lessons: lessons.filter((l) => l.level === level).sort(oldestFirst) })).filter((r) => r.lessons.length > 0);
}

/**
 * The lesson a reader goes on to after `a`: the next of its level, else the first of the next level that has
 * one — in rxn.gg/learn's own order, among the lessons whose feature stands. None after the last, or for an article that
 * is not on rxn.gg/learn.
 */
export function nextLesson(a: Article, articles: readonly Article[], flags: Flags, plan: Plan = PLAN_LESSONS): Lesson | null {
  const order = rungsOf(articles, flags, plan).flatMap((r) => r.lessons);
  const at = order.findIndex((l) => l.article.slug === a.slug);
  return at >= 0 ? (order[at + 1] ?? null) : null;
}

/** The live lessons of rxn.gg/learn at `now`: what a reader may open, never a test fixture. */
export const liveLessons = (articles: readonly Article[], now: Date): Article[] => articles.filter((a) => isLive(a, now) && !a.fixture);
