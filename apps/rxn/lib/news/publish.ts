/**
 * One «yes» and one «take it down» for an article of rxn.gg/news — the same two steps from rxn.gg/admin and
 * from the operator's chat with @rxn_gg_bot, and from the editor's post approved in Telegram (`lib/editor/articles.ts`).
 *
 * Both write through the desk in Upstash (`redis-store.ts`), so the article is live — or a 404 again — without a commit
 * or a deploy: the pages read the store anew every 30 seconds and the CDN keeps a page a minute (`serve.ts`). A draft of
 * the repository is published by copying it to the store first; a published article of the repository is taken down
 * only by a commit. Without `RXN_NEWS_STORE=upstash` the pages do not read the store, and nothing here pretends they do.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import type { RedisCall } from '../vendor/rxn-bot/src/redis-store.ts';
import type { Article } from './article.ts';
import { DeskError, redisNewsDesk } from './redis-store.ts';
import type { NewsStore } from './store.ts';

type Env = Readonly<Record<string, string | undefined>>;

/** Who approves, as the article says it. */
export const APPROVER = 'the operator (Approve in Telegram or rxn.gg/admin)';

/** Whether rxn.gg reads its articles from Upstash: only then does a «yes» publish without a deploy. */
export const newsInStore = (env: Env): boolean => env.RXN_NEWS_STORE?.trim() === 'upstash';

/** What the switch needs, said to the operator when it is not there. */
export const NO_NEWS_STORE = 'Publishing without a deploy needs RXN_NEWS_STORE=upstash';

export type FullDesk = ReturnType<typeof redisNewsDesk>;

/** The desk in Upstash beside the repository's articles: never over an address the repository publishes. */
export function newsDeskOver(call: RedisCall, repo: NewsStore): FullDesk {
  return redisNewsDesk(
    call,
    async () => new Set((await repo.articles()).map((a) => a.slug)),
    (slug) => repo.article(slug),
  );
}

export type Outcome = Readonly<{ ok: true; article: Article; changed: boolean }> | Readonly<{ ok: false; why: string }>;

const isoSeconds = (ms: number) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');

const failed = (error: unknown): Outcome => ({ ok: false, why: error instanceof DeskError ? error.message : error instanceof Error ? `the article did not pass: ${error.message}` : 'the store did not answer' });

/** The operator's «yes»: the draft is live now, with the operator as its approver. `changed` — false if it was live already. */
export async function publishArticle(desk: FullDesk, slug: string, now: number, by = APPROVER): Promise<Outcome> {
  try {
    const before = await desk.get(slug);
    const at = isoSeconds(now);
    const article = await desk.approve(slug, { by, at }, at);
    /* This «yes» made it live: not live in the store before, and published at this very second (a repository's
       published article comes back as it was). */
    return { ok: true, article, changed: before?.status !== 'published' && article.published === at };
  } catch (error) {
    return failed(error);
  }
}

/** «Unpublish»: the article is a draft again and its address a 404 from the next read. */
export async function unpublishArticle(desk: FullDesk, slug: string): Promise<Outcome> {
  try {
    const before = await desk.get(slug);
    const article = await desk.withdraw(slug);
    return { ok: true, article, changed: before?.status === 'published' };
  } catch (error) {
    return failed(error);
  }
}
