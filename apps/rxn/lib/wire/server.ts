/**
 * The market wire's parts only rxn.gg's own server holds: the articles of rxn.gg/news about a market — live, a
 * person's «yes» behind each, in the page's language where a fresh translation exists — and the SEC filings RXN's editor
 * read for it (the editor's log). Read only: nothing here writes the news store or the editor's keys, and of a
 * log line only the fact is taken — its title, its link, its time — never a draft.
 *
 * Each is read once a minute per instance at most (`EXTRAS_KEEP_MS`): the news store's list and one Redis `GET` of the log.
 * Without the project's Redis or the bot's id there is no log: the deployment holds news only, and says so (`parts`) — so
 * the wire never counts as asked a source it cannot read, and a deployment whose every source failed says it read
 * nothing rather than «nothing new». A store or a Redis that fails is said (`unread`: `news`, `filings`) and asked again
 * after `EXTRAS_FAILED_MS` — never kept as an empty list, which would read as «nothing new».
 *
 * Server only: it reads the deployment's environment. Relative imports only.
 */

import { AUTHORS, isLive, type Article } from '../news/article.ts';
import { storeOf } from '../news/store.ts';
import { isFresh } from '../news/translation.ts';
import type { EditorEntry } from '../editor/log.ts';
import { projectRedisOf } from '../redis/quiet.ts';
import { botIdOf } from '../vendor/rxn-bot/src/runtime.ts';
import { filingItems, newsItems, type NewsArticle, type WireItem } from '../calendar/wire.ts';
import type { WireExtras } from '../reads/wire.ts';
import { LOCALES, type Locale } from '../../i18n/config.ts';

type Env = Readonly<Record<string, string | undefined>>;

/** How long one instance keeps the news list and the editor's log. */
export const EXTRAS_KEEP_MS = 60_000;
/** How long a failed read of either is kept before it is tried again: a store that is down is not asked on every page. */
export const EXTRAS_FAILED_MS = 15_000;

/** The bot whose editor's log it is: the token's own id first — the editor keys everything by it — else the id written out. */
export function editorBotOf(env: Env): string | null {
  const fromToken = botIdOf(env.TELEGRAM_BOT_TOKEN?.trim() ?? '');
  if (fromToken) return fromToken;
  const id = env.RXN_AUTOPILOT_BOT_ID?.trim() ?? '';
  return /^\d{3,20}$/.test(id) ? id : null;
}

type Kept<T> = { at: number; ok: boolean; value: Promise<T> } | null;

/**
 * A read kept `EXTRAS_KEEP_MS` once it answered, `EXTRAS_FAILED_MS` once it failed — and a failure stays a failure (a
 * rejected promise): the wire names it in `unread`, never as an empty list that reads as «nothing new».
 */
function keeper<T>(read: () => Promise<T>, now: () => number): () => Promise<T> {
  let kept: Kept<T> = null;
  return () => {
    if (kept && now() - kept.at < (kept.ok ? EXTRAS_KEEP_MS : EXTRAS_FAILED_MS)) return kept.value;
    const entry: NonNullable<Kept<T>> = { at: now(), ok: true, value: read() };
    entry.value.catch(() => {
      entry.ok = false;
    });
    kept = entry;
    return entry.value;
  };
}

/** A read's outcome, never thrown: its value, or that it failed. */
const settle = <T>(value: Promise<T>): Promise<{ ok: true; value: T } | { ok: false }> =>
  value.then(
    (v) => ({ ok: true as const, value: v }),
    () => ({ ok: false as const }),
  );

const isLocale = (value: string | undefined): value is Locale => value !== undefined && (LOCALES as readonly string[]).includes(value);

type Titles = ReadonlyMap<string, { title: string; fresh: boolean }>;

/**
 * Where the extras come from: the news store's articles and a language's titles, and the editor's log — `null` where the
 * deployment has none (no project Redis, or no bot's id): a source it does not hold, never one that answered empty.
 */
export type ExtrasSources = Readonly<{
  articles: () => Promise<readonly Article[]>;
  titles: (locale: Locale) => Promise<Titles>;
  log: (() => Promise<readonly EditorEntry[]>) | null;
}>;

/** The deployment's own sources: its news store and, where it runs the editor, the editor's log in the project's Redis. */
export function sourcesOf(env: Env): ExtrasSources {
  const redis = projectRedisOf(env, fetch, 3_000);
  const bot = editorBotOf(env);
  return {
    articles: async () => (await storeOf(env).articles()).filter((a) => !a.fixture && a.market !== null),
    titles: async (locale) => {
      const store = storeOf(env);
      const all = await store.articles();
      const mine = (await store.translations?.(locale)) ?? new Map();
      const bySlug = new Map(all.map((a) => [a.slug, a]));
      return new Map(
        [...mine].map(([slug, t]) => {
          const original = bySlug.get(slug);
          return [slug, { title: t.title, fresh: original ? isFresh(t, original) : false }] as const;
        }),
      );
    },
    /* No Redis or no bot: this deployment has no editor's log — a source it does not hold, not one that answered empty. */
    log:
      redis && bot
        ? async () => {
            /* The editor and its reader of the log are not in this copy of the code: here the filings are not read. */
            throw new Error('No editor in this copy of the code.');
          }
        : null,
  };
}

/**
 * The deployment's extras. `site` — the address an article's link names (`''` on the terminal's own route: its own
 * pages); `now` — the clock, and `sources` — where they are read, for a test.
 */
export function wireExtrasOf(env: Env = process.env, site = '', now: () => number = Date.now, sources: ExtrasSources = sourcesOf(env)): WireExtras {
  const articles = keeper(sources.articles, now);
  const log = sources.log ? keeper(sources.log, now) : null;
  const translated = new Map<Locale, () => Promise<Titles>>();
  const titlesIn = (locale: Locale) => {
    let read = translated.get(locale);
    if (!read) {
      read = keeper(() => sources.titles(locale), now);
      translated.set(locale, read);
    }
    return read();
  };
  const none: Titles = new Map();
  const nothing = Promise.resolve({ ok: true as const, value: [] as readonly EditorEntry[] });
  return {
    /* The parts this deployment reads: the news always; the filings only where it holds the editor's log. */
    parts: log ? ['news', 'filings'] : ['news'],
    async items(coin, at, locale) {
      const [list, entries, titles] = await Promise.all([
        settle(articles()),
        log ? settle(log()) : nothing,
        /* A translation that cannot be read is the original's title: the article is still the news. */
        isLocale(locale) && locale !== 'en' ? titlesIn(locale).catch(() => none) : Promise.resolve(none),
      ]);
      const unread: ('news' | 'filings')[] = [];
      if (!list.ok) unread.push('news');
      if (!entries.ok) unread.push('filings');
      const live: NewsArticle[] = (list.ok ? list.value : [])
        .filter((a) => a.market === coin && isLive(a, new Date(at)))
        .map((a) => {
          const own = titles.get(a.slug);
          return { slug: a.slug, title: own?.fresh ? own.title : a.title, published: a.published, market: a.market, author: AUTHORS[a.author]?.name ?? 'RXN' };
        });
      const items: WireItem[] = [...newsItems(live, coin, at, site), ...filingItems(entries.ok ? entries.value : [], coin, at)];
      return { items, unread };
    },
  };
}
