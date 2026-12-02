/**
 * Where rxn.gg/news reads its articles. One interface, so that the editor and the admin plug in
 * without a page changing: the pages ask a `NewsStore` for articles and cards, and never know what holds them.
 *
 * **Without a store** the articles are files in the repository (`content/news/*.md`, cards beside them in
 * `content/news/cards/`), read by `folderStore`. A new article or a change is a commit and a deploy; the pages are drawn
 * per request and cached on the CDN for a minute (`serve.ts`). This stays the fallback.
 *
 * **With a store — publication without a deploy.** A store is one more `NewsStore` (`RXN_NEWS_STORE=<kind>`, its own
 * keys in the environment), and a `NewsDesk` beside it for the editor and the admin to write through. Publishing is
 * `approve`: the article becomes `published` with its time and its approver, and the next read of the page shows it —
 * within the five minutes of the CDN, sooner if the admin purges the paths `pathsOf` names. The repository files stay
 * as the fallback a store can be seeded from. A name the build doesn't know answers 503 rather than show something else.
 *
 * **`RXN_NEWS_STORE=upstash`** — the autopilot's Upstash (`KV_REST_API_URL`, `KV_REST_API_TOKEN`)
 * beside the repository's files (`redis-store.ts`): the editor keeps its drafts there, and the operator's «yes» — in Telegram
 * or rxn.gg/admin — publishes one, a draft of the repository's files too (`publish.ts`). Chosen over Blob: a write is
 * read back at once and a small article is one key, where Blob's files are cached by its CDN after an overwrite.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { type Approval, type Article, type Correction, newestFirst, parseArticle } from './article.ts';
import { type CardSet, CARD_FORMATS, type CardFormat, parseCardManifest } from './cards.ts';
import { upstashTransport } from '../vendor/rxn-bot/src/redis-store.ts';
import { fuseNameOf, quietRedis } from '../redis/quiet.ts';
import { redisNewsStore } from './redis-store.ts';
import { LOCALES, type Locale } from '../../i18n/config.ts';
import { parseTranslation, slugOfFile, type Translation } from './translation.ts';

export interface NewsStore {
  /** What holds the articles: `repo`, `fixtures`, or the operator's store. */
  readonly kind: string;
  /** Whether it may serve on rxn.gg: a store of test fixtures never does. */
  readonly production: boolean;
  /** Every article it holds, drafts too, newest first. Each one has passed `checkArticle`. */
  articles(): Promise<readonly Article[]>;
  /** One article by its address, or null. */
  article(slug: string): Promise<Article | null>;
  /** A card set by its manifest's id, or null. */
  card(id: string): Promise<CardSet | null>;
  /** One picture of a card set, or null. */
  cardFile(id: string, format: CardFormat): Promise<Uint8Array | null>;
  /** Every article as it stands this moment, past any keeping — for the admin, right after a choice is made. */
  latest?(): Promise<readonly Article[]>;
  /**
   * The articles in another language, by slug: each checked against its English original. One may be stale —
   * made from words the original has changed since (`isFresh`); the pages show only a fresh one. None: no translations.
   */
  translations?(locale: Locale): Promise<ReadonlyMap<string, Translation>>;
}

/**
 * What the editor and the admin write through: Upstash's (`redisNewsDesk`, `redis-store.ts`). Every
 * method returns the article as it now stands, checked again (`checkArticle`).
 */
export interface NewsDesk {
  /** A new draft or a change to one: never live. */
  saveDraft(fields: Record<string, unknown>, body: string): Promise<Article>;
  /** A person approves: the draft becomes `published` at `at` (now or ahead: scheduled) with its approver. */
  approve(slug: string, approval: Approval, at: string): Promise<Article>;
  /** A visible correction of a published article: the words change, the correction stands on the page. */
  correct(slug: string, correction: Correction, fields: Record<string, unknown>, body: string): Promise<Article>;
  /** Back to a draft: the page answers 404 from the next read. */
  withdraw(slug: string): Promise<Article>;
  /** A translation of a live article, checked against it as it stands: the page in that language from the next read. */
  saveTranslation?(fields: Record<string, unknown>, body: string): Promise<Translation>;
}

/** The addresses a change of an article touches, for the admin to purge from the CDN after it. */
export function pathsOf(slug: string, author: string, category?: string): string[] {
  return ['/news', `/news/${slug}`, `/news/authors/${author}`, ...(category ? [`/news/category/${category}`] : []), '/news/rss.xml', '/news/sitemap.xml', '/sitemap.xml'];
}

/**
 * A store of article files in a folder, cards in its `cards/`. Read once a process: files change only with a deploy. The
 * folder itself must be there — a store whose folder is missing fails its read, as a store that is down does.
 */
export function folderStore(dir: string, { kind = 'repo', production = true, also = [] as readonly string[] } = {}): NewsStore {
  let read: Promise<readonly Article[]> | null = null;
  const dirs = [dir, ...also];
  const load = async (): Promise<readonly Article[]> => {
    const all: Article[] = [];
    for (const d of dirs) {
      let names: string[];
      try {
        names = (await readdir(d)).filter((n) => n.endsWith('.md') && n !== 'README.md');
      } catch (error) {
        /*
         * A folder `also` names may be absent (the fixtures are not in a deploy). The store's own folder never is: missing,
         * the deployment's files lost it (its tracing broke) — a failed read, never an empty list that says «no news».
         */
        if ((error as NodeJS.ErrnoException).code === 'ENOENT' && d !== dir) continue;
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') throw new Error(`${dir}: the articles' folder is not among this deployment's files`, { cause: error });
        throw error;
      }
      for (const name of names.sort()) {
        const article = parseArticle(await readFile(join(d, name), 'utf8'), `${d}/${name}`);
        if (`${article.slug}.md` !== name) throw new Error(`${d}/${name}: the file is named by its slug (${article.slug}.md)`);
        if (all.some((a) => a.slug === article.slug)) throw new Error(`${article.slug}: two articles at one address`);
        if (article.fixture && production) throw new Error(`${article.slug}: a test fixture in a store that serves rxn.gg`);
        all.push(article);
      }
    }
    // A picture is a card set that is there and drawn from the market, never a sample of the stand.
    for (const a of all) if (a.image && !(await findCard(a.image.card))) throw new Error(`${a.slug}: no card set «${a.image.card}» in cards/`);
    return all.sort(newestFirst);
  };
  const articles = () => {
    read ??= load().catch((error) => {
      read = null; // a failed read is tried again on the next request
      throw error;
    });
    return read;
  };
  /* Each language's folder beside the articles (`content/news/uk/<slug>.md`), checked against its original. */
  let translated: Promise<ReadonlyMap<Locale, ReadonlyMap<string, Translation>>> | null = null;
  const loadTranslations = async (): Promise<ReadonlyMap<Locale, ReadonlyMap<string, Translation>>> => {
    const originals = new Map((await articles()).map((a) => [a.slug, a]));
    const out = new Map<Locale, Map<string, Translation>>();
    for (const locale of LOCALES) {
      if (locale === 'en') continue;
      const mine = new Map<string, Translation>();
      for (const d of dirs) {
        let names: string[];
        try {
          names = (await readdir(join(d, locale))).filter((n) => n.endsWith('.md'));
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code === 'ENOENT') continue;
          throw error;
        }
        for (const name of names.sort()) {
          const where = `${d}/${locale}/${name}`;
          const file = await readFile(join(d, locale, name), 'utf8');
          const slug = slugOfFile(file);
          const original = slug ? originals.get(slug) : undefined;
          if (!original) throw new Error(`${where}: no article «${slug ?? '?'}» to be the translation of`);
          const t = parseTranslation(original, file, where);
          if (t.locale !== locale) throw new Error(`${where}: says it is in «${t.locale}»`);
          if (`${t.slug}.md` !== name) throw new Error(`${where}: the file is named by its slug (${t.slug}.md)`);
          mine.set(t.slug, t);
        }
      }
      out.set(locale, mine);
    }
    return out;
  };
  const translations = async (locale: Locale): Promise<ReadonlyMap<string, Translation>> => {
    translated ??= loadTranslations().catch((error) => {
      translated = null;
      throw error;
    });
    return (await translated).get(locale) ?? new Map();
  };
  const cardDirs = dirs.map((d) => join(d, 'cards'));
  const findCard = async (id: string): Promise<{ dir: string; set: CardSet } | null> => {
    if (!/^[a-z0-9]+(?:[_-][a-z0-9]+)*$/.test(id)) return null;
    for (const d of cardDirs) {
      try {
        return { dir: d, set: parseCardManifest(JSON.parse(await readFile(join(d, `${id}.json`), 'utf8')), id) };
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') continue;
        throw error;
      }
    }
    return null;
  };
  return {
    kind,
    production,
    articles,
    article: async (slug) => (await articles()).find((a) => a.slug === slug) ?? null,
    translations,
    card: async (id) => (await findCard(id))?.set ?? null,
    cardFile: async (id, format) => {
      if (!CARD_FORMATS.includes(format)) return null;
      const found = await findCard(id);
      if (!found) return null;
      try {
        return new Uint8Array(await readFile(join(found.dir, `${id}-${format}.png`)));
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
        throw error;
      }
    },
  };
}

/**
 * The repository's articles: `content/news` of the app, traced into the server's files (`next.config.ts`). `RXN_NEWS_DIR`
 * names another folder — only tests set it (`lib/news/drafts-dir.mjs`: the articles as drafts, the way each stood before
 * the operator's «yes»); no deployment does.
 */
export const REPO_DIR = process.env.RXN_NEWS_DIR?.trim() || join(process.cwd(), 'content', 'news');
/** Test fixtures: never on rxn.gg — not traced into the deploy, and refused there (`storeOf`). */
export const FIXTURES_DIR = join(process.cwd(), 'lib', 'news', 'fixtures');

type Env = Readonly<Record<string, string | undefined>>;

const stores = new Map<string, NewsStore>();

export class NoStore extends Error {
  constructor(why: string) {
    super(why);
    this.name = 'NoStore';
  }
}

/**
 * The store this deployment reads. No `RXN_NEWS_STORE` (today, on rxn.gg) — the repository's files. `fixtures` — the
 * repository's and the test fixtures, on this machine only (they are not traced into a deploy, and refused on production). Any other name is a store this build doesn't
 * have: `NoStore`, which the pages answer with 503 — never with something they weren't asked to show.
 */
export function storeOf(env: Env = process.env): NewsStore {
  const kind = env.RXN_NEWS_STORE?.trim() || 'repo';
  if (kind === 'fixtures' && env.VERCEL_ENV === 'production') throw new NoStore('test fixtures never serve rxn.gg');
  const known = stores.get(kind);
  if (known) return known;
  let store: NewsStore;
  if (kind === 'repo') store = folderStore(REPO_DIR);
  else if (kind === 'upstash') {
    const url = (env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL)?.trim();
    const token = (env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN)?.trim();
    if (!url || !token) throw new NoStore('the news store is Upstash, and KV_REST_API_URL and KV_REST_API_TOKEN are not set');
    /* Behind the project's fuse: a store that is down costs a page no wait; the last read stands. */
    store = redisNewsStore(quietRedis(upstashTransport(url, token), { name: fuseNameOf(url) }), stores.get('repo') ?? folderStore(REPO_DIR));
  } else if (kind === 'fixtures') {
    store = folderStore(REPO_DIR, { kind, production: false, also: [FIXTURES_DIR] });
  } else throw new NoStore(`no news store «${kind}» in this build`);
  stores.set(kind, store);
  return store;
}

/**
 * Whether drafts are shown — marked, out of search, never cached: `RXN_NEWS_DRAFTS=1` on this machine or a preview,
 * never on rxn.gg. Without it a draft's address is a 404 like any other.
 */
export function draftsShown(env: Env = process.env): boolean {
  return env.RXN_NEWS_DRAFTS === '1' && env.VERCEL_ENV !== 'production';
}

export type { CardSet, CardFormat };
export { CARD_FORMATS };
