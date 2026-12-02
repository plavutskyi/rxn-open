/**
 * rxn.gg/news in Upstash (`RXN_NEWS_STORE=upstash`): the autopilot's own database holds the editor's articles,
 * so one is published without a deploy — by the operator's «yes» in Telegram or rxn.gg/admin (`publish.ts`), never by the
 * editor itself. The repository's articles are read beside these. A draft of the repository is published by copying it
 * here: from then on this copy is the article at that address — live, or a draft again after «Unpublish» —
 * and the repository's draft under it is not read. A published article of the repository is never shadowed.
 *
 * Each article is kept as its file would be (`---` fields `---` body, `article.ts`), and checked again by
 * `checkArticle` on every read and every write: a broken one is left out of the pages, never shown.
 *
 * Keys: `rxnnews:article:<slug>` (the file), `rxnnews:slugs` (the set of slugs), and each language's translations
 * — `rxnnews:tr:<lang>`, a hash of slug → its file (`translation.ts`), checked against its original on every read.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import type { RedisCall } from '../vendor/rxn-bot/src/redis-store.ts';
import { type Approval, type Article, type Correction, checkArticle, newestFirst, parseArticle, withLessonFields } from './article.ts';
import type { NewsDesk, NewsStore } from './store.ts';
import type { Locale } from '../../i18n/config.ts';
import { checkTranslation, isFresh, parseTranslation, type Translation, translationFileOf } from './translation.ts';

export const NEWS_PREFIX = 'rxnnews:';
const fileKey = (slug: string) => `${NEWS_PREFIX}article:${slug}`;
const SLUGS = `${NEWS_PREFIX}slugs`;
const translationsKey = (locale: Locale) => `${NEWS_PREFIX}tr:${locale}`;

/** An article as its file: the fields as JSON between `---` lines, then the body. */
export function fileOf(a: Article): string {
  const { body, fixture: _, ...fields } = a;
  return `---\n${JSON.stringify(fields, null, 2)}\n---\n${body}\n`;
}

/** The articles kept in Upstash: every one that passes the rules, newest first. */
async function readAll(call: RedisCall, log: (line: string) => void): Promise<Article[]> {
  const slugs = ((await call(['SMEMBERS', SLUGS])) as string[] | null) ?? [];
  if (!slugs.length) return [];
  const files = ((await call(['MGET', ...slugs.map(fileKey)])) as (string | null)[] | null) ?? [];
  const out: Article[] = [];
  files.forEach((file, i) => {
    if (typeof file !== 'string') return;
    try {
      const a = parseArticle(file, `upstash:${slugs[i]}`);
      if (a.slug === slugs[i] && !a.fixture) out.push(a);
    } catch (error) {
      log(`news: ${slugs[i]} left out — ${error instanceof Error ? error.message : 'broken'}`);
    }
  });
  return out;
}

/** How long a language's translations as kept in Upstash are read once for: new ones come every ten minutes at most. */
export const TRANSLATIONS_KEEP_MS = 5 * 60_000;

/**
 * The pages' store: the repository's articles and the ones in Upstash, read anew at most every `keepMs` — each
 * language's translations as kept there at most every `translationsKeepMs`, checked against the articles as they are
 * read now. A store that does not answer (the plan's commands spent, its fuse open) is not a failed page: the
 * articles and translations last read stand until it answers again; only an instance that never read them fails.
 */
export function redisNewsStore(call: RedisCall, repo: NewsStore, { keepMs = 30_000, translationsKeepMs = TRANSLATIONS_KEEP_MS, log = (line: string) => console.warn(line) } = {}): NewsStore {
  let kept: { at: number; value: Promise<readonly Article[]> } | null = null;
  let lastGood: readonly Article[] | null = null;
  const read = () =>
    Promise.all([repo.articles(), readAll(call, log)]).then(([own, stored]) => {
      /* The repository's published articles stand; its drafts give way to a copy kept here. */
      const fixed = new Set(own.filter((a) => a.status === 'published').map((a) => a.slug));
      /* A copy of a repository's draft takes the lesson's fields its file says: the file is where they are said. */
      const files = new Map(own.map((a) => [a.slug, a]));
      const mine = stored.filter((a) => !fixed.has(a.slug)).map((a) => withLessonFields(a, files.get(a.slug)));
      const here = new Set(mine.map((a) => a.slug));
      return (lastGood = [...own.filter((a) => !here.has(a.slug)), ...mine].sort(newestFirst));
    });
  const articles = () => {
    if (kept && Date.now() - kept.at < keepMs) return kept.value;
    const value = read().catch((error: unknown) => {
      /* The last read stands while the store does not answer; asked again after `keepMs`. */
      if (lastGood) return lastGood;
      throw error;
    });
    kept = { at: Date.now(), value };
    value.catch(() => {
      if (kept?.value === value) kept = null;
    });
    return value;
  };
  /* Each language's translations as kept in Upstash — its hash, read at most every `translationsKeepMs`; the last read stands while the store does not answer. */
  const rawTr = new Map<Locale, { at: number; value: Promise<unknown> }>();
  const lastRaw = new Map<Locale, unknown>();
  const rawOf = (locale: Locale): Promise<unknown> => {
    const k = rawTr.get(locale);
    if (k && Date.now() - k.at < translationsKeepMs) return k.value;
    const value = call(['HGETALL', translationsKey(locale)]).then(
      (raw) => (lastRaw.set(locale, raw), raw),
      (error: unknown) => {
        if (lastRaw.has(locale)) return lastRaw.get(locale);
        throw error;
      },
    );
    rawTr.set(locale, { at: Date.now(), value });
    value.catch(() => {
      if (rawTr.get(locale)?.value === value) rawTr.delete(locale);
    });
    return value;
  };
  /* Each language's translations: the repository's, and over them the ones kept here — each against its original. */
  const keptTr = new Map<Locale, { at: number; value: Promise<ReadonlyMap<string, Translation>> }>();
  const readTranslations = async (locale: Locale): Promise<ReadonlyMap<string, Translation>> => {
    const [all, own, raw] = await Promise.all([articles(), repo.translations ? repo.translations(locale) : new Map<string, Translation>(), rawOf(locale)]);
    const originals = new Map(all.map((a) => [a.slug, a]));
    const out = new Map(own);
    const pairs = Array.isArray(raw) ? (raw as string[]) : raw && typeof raw === 'object' ? Object.entries(raw as Record<string, string>).flat() : [];
    for (let i = 0; i + 1 < pairs.length; i += 2) {
      const slug = String(pairs[i]);
      const original = originals.get(slug);
      if (!original) continue;
      try {
        const t = parseTranslation(original, String(pairs[i + 1]), `upstash:${locale}:${slug}`);
        /* One kept here stands over the repository's — unless it is stale and the repository's is not. */
        if (t.locale === locale && (isFresh(t, original) || !out.has(slug) || !isFresh(out.get(slug)!, original))) out.set(slug, t);
      } catch (error) {
        log(`news: ${locale}/${slug} left out — ${error instanceof Error ? error.message : 'broken'}`);
      }
    }
    return out;
  };
  const translations = (locale: Locale) => {
    const k = keptTr.get(locale);
    if (k && Date.now() - k.at < keepMs) return k.value;
    const value = readTranslations(locale);
    keptTr.set(locale, { at: Date.now(), value });
    value.catch(() => {
      if (keptTr.get(locale)?.value === value) keptTr.delete(locale);
    });
    return value;
  };
  return {
    kind: 'upstash',
    production: true,
    articles,
    translations,
    article: async (slug) => (await articles()).find((a) => a.slug === slug) ?? null,
    card: (id) => repo.card(id),
    cardFile: (id, format) => repo.cardFile(id, format),
    latest: () => {
      kept = null;
      keptTr.clear();
      rawTr.clear();
      return articles();
    },
  };
}

export class DeskError extends Error {
  constructor(why: string) {
    super(why);
    this.name = 'DeskError';
  }
}

/**
 * The editor's and the operator's way to write, through the rules every time. `repoSlugs` — addresses taken by the
 * repository's files; `repoArticle` — one of them, so that its draft can be published (copied here first).
 */
export function redisNewsDesk(
  call: RedisCall,
  repoSlugs: () => Promise<ReadonlySet<string>> = async () => new Set(),
  repoArticle: (slug: string) => Promise<Article | null> = async () => null,
): NewsDesk & Readonly<{ get(slug: string): Promise<Article | null>; getMany(slugs: readonly string[]): Promise<ReadonlyMap<string, Article | Error>> }> {
  const get = async (slug: string): Promise<Article | null> => {
    const file = await call(['GET', fileKey(slug)]);
    return typeof file === 'string' ? parseArticle(file, `upstash:${slug}`) : null;
  };
  /* Many in one command: each kept one, or why it does not read; one not kept is not in the answer. */
  const getMany = async (slugs: readonly string[]): Promise<ReadonlyMap<string, Article | Error>> => {
    const out = new Map<string, Article | Error>();
    const unique = [...new Set(slugs)];
    if (!unique.length) return out;
    const files = (await call(['MGET', ...unique.map(fileKey)])) as unknown;
    unique.forEach((slug, i) => {
      const file = Array.isArray(files) ? files[i] : null;
      if (typeof file !== 'string') return;
      try {
        out.set(slug, parseArticle(file, `upstash:${slug}`));
      } catch (error) {
        out.set(slug, error instanceof Error ? error : new Error('broken'));
      }
    });
    return out;
  };
  /* The article as the pages read it: the copy here, else the repository's. */
  const found = async (slug: string): Promise<Article | null> => (await get(slug)) ?? (await repoArticle(slug));
  const put = async (a: Article): Promise<Article> => {
    await call(['SET', fileKey(a.slug), fileOf(a)]);
    await call(['SADD', SLUGS, a.slug]);
    return a;
  };
  const fieldsOf = (a: Article): Record<string, unknown> => {
    const { body: _, ...fields } = a;
    return fields;
  };
  return {
    get,
    getMany,
    /** A translation of a published article, made from it as it stands now. */
    async saveTranslation(fields: Record<string, unknown>, body: string) {
      const slug = String(fields.slug ?? '');
      const original = await found(slug);
      if (!original || original.status !== 'published') throw new DeskError(`${slug}: only a published article is translated`);
      const t = checkTranslation(original, fields, body, { fresh: true });
      await call(['HSET', translationsKey(t.locale), t.slug, translationFileOf(t)]);
      return t;
    },
    async saveDraft(fields, body) {
      const draft = checkArticle({ ...fields, status: 'draft', published: null, approved: null, updated: null, corrections: [] }, body);
      if ((await repoSlugs()).has(draft.slug)) throw new DeskError(`${draft.slug}: an article of the repository has this address`);
      const kept = await get(draft.slug);
      if (kept?.status === 'published') throw new DeskError(`${draft.slug}: published already — a change is a correction`);
      return put(draft);
    },
    async approve(slug: string, approval: Approval, at: string) {
      const kept = await found(slug);
      if (!kept) throw new DeskError(`${slug}: no such article`);
      if (kept.status === 'published') return kept;
      return put(checkArticle({ ...fieldsOf(kept), status: 'published', published: at, approved: approval }, kept.body));
    },
    async correct(slug: string, correction: Correction, fields: Record<string, unknown>, body: string) {
      const kept = await get(slug);
      if (!kept || kept.status !== 'published') throw new DeskError(`${slug}: only a published article is corrected`);
      return put(checkArticle({ ...fieldsOf(kept), ...fields, slug, status: 'published', published: kept.published, approved: kept.approved, updated: correction.at, corrections: [...kept.corrections, correction] }, body));
    },
    async withdraw(slug: string) {
      const kept = await get(slug);
      const file = await repoArticle(slug);
      if (file?.status === 'published') throw new DeskError(`${slug}: published by the repository — taking it down is a commit`);
      if (!kept) throw new DeskError(`${slug}: no such article`);
      /* A copy of the repository's draft goes: the file is read again, so a fix committed since is what a later «yes»
         publishes — never the old copy. */
      if (file) {
        await call(['DEL', fileKey(slug)]);
        await call(['SREM', SLUGS, slug]);
        return file;
      }
      if (kept.status === 'draft') return kept;
      return put(checkArticle({ ...fieldsOf(kept), status: 'draft', published: null, approved: null, updated: null, corrections: [] }, kept.body));
    },
  };
}
