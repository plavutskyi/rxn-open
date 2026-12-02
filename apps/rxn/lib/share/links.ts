/**
 * Where a card's link is kept: its record — the facts the page writes, the picture's type, a hash of its delete
 * key, the day it was made — in the project's Upstash Redis under `rxn:share:`, and its picture in the project's Blob
 * store at `share/<id>.png` (or `.jpg`). The page and its picture are served by rxn.gg itself (`serve.ts`), so the Blob's
 * address is never in a link. Without both stores there are no links: «Post on X» goes as it did before (the post with the
 * site's link, the picture copied). `memoryLinkStore` is the tests' store and, on a person's machine with neither, the
 * page's (`RXN_SHARE_STORE=memory`, refused on production).
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { BlobNotFoundError, del, get, list, put } from '@vercel/blob';
import { HIT_SCRIPT, upstashTransport, type RedisCall } from '../vendor/rxn-bot/src/redis-store.ts';
import { parseFacts, type LinkFacts, type LinkImage } from './link.ts';
import { parsePostFacts, type PostFacts } from './post.ts';
import { isResultFacts, parseResultFacts } from './results-link.ts';
import type { ResultFacts } from './results.ts';

export const SHARE_PREFIX = 'rxn:share:';

/** A link lives a year from the day it was made; then its record goes, and the day's sweep takes its picture (`sweep`). */
export const LINK_DAYS = 365;

export type TradeRecord = Readonly<{
  v: 1;
  facts: LinkFacts;
  type: LinkImage;
  /** sha256 of the delete key, hex. */
  keyHash: string;
  /** `YYYY-MM-DD`: the day it was made. */
  day: string;
}>;

/** A post of RXN's own on X (the autopilot, `post.ts`): its facts in place of a trade's; no browser holds a delete key. */
export type PostRecord = Readonly<{ v: 1; post: PostFacts; type: LinkImage; keyHash: string; day: string }>;

/** A results card (`results.ts`): its facts in place of a trade's; the delete key is the browser's, as a trade's. */
export type ResultsRecord = Readonly<{ v: 1; results: ResultFacts; type: LinkImage; keyHash: string; day: string }>;

export type LinkRecord = TradeRecord | PostRecord | ResultsRecord;

export interface LinkStore {
  /** Keeps a link: the picture first, then the record that makes the page answer. */
  put(id: string, record: LinkRecord, image: Uint8Array): Promise<void>;
  /** The record, or null when there is none (never made, or taken back). */
  get(id: string): Promise<LinkRecord | null>;
  /** The picture's bytes, or null. */
  image(id: string, type: LinkImage): Promise<Uint8Array | null>;
  /** The record and the picture gone. */
  drop(id: string, type: LinkImage): Promise<void>;
  /** Whether a caller may make one more request of this kind now (`limit` in `windowMs`). */
  hit(key: string, limit: number, windowMs: number, now: number): Promise<boolean>;
  /** The pictures whose record is gone (a year passed, or a put that failed half-way), a day after they came: how many went. */
  sweep(now: number): Promise<number>;
}

/** A record as the store holds it, checked; anything else is none. */
export function parseRecord(raw: unknown): LinkRecord | null {
  let r: unknown = raw;
  if (typeof raw === 'string') {
    try {
      r = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!r || typeof r !== 'object') return null;
  const o = r as Record<string, unknown>;
  if (o.post !== undefined) {
    const post = parsePostFacts(o.post);
    if (o.v !== 1 || !post || (o.type !== 'image/png' && o.type !== 'image/jpeg') || typeof o.keyHash !== 'string' || !/^[0-9a-f]{64}$/.test(o.keyHash) || typeof o.day !== 'string') return null;
    return { v: 1, post, type: o.type, keyHash: o.keyHash, day: o.day };
  }
  if (o.results !== undefined) {
    const results = isResultFacts(o.results) ? parseResultFacts(o.results, Number.MAX_SAFE_INTEGER) : null;
    if (o.v !== 1 || !results || (o.type !== 'image/png' && o.type !== 'image/jpeg') || typeof o.keyHash !== 'string' || !/^[0-9a-f]{64}$/.test(o.keyHash) || typeof o.day !== 'string') return null;
    return { v: 1, results, type: o.type, keyHash: o.keyHash, day: o.day };
  }
  const facts = parseFacts(o.facts, Number.MAX_SAFE_INTEGER);
  if (o.v !== 1 || !facts || (o.type !== 'image/png' && o.type !== 'image/jpeg') || typeof o.keyHash !== 'string' || !/^[0-9a-f]{64}$/.test(o.keyHash) || typeof o.day !== 'string') return null;
  return { v: 1, facts, type: o.type, keyHash: o.keyHash, day: o.day };
}

const file = (id: string, type: LinkImage) => `${id}.${type === 'image/png' ? 'png' : 'jpg'}`;
const blobPath = (id: string, type: LinkImage, folder = 'share/') => `${folder}${file(id, type)}`;
const SWEEP_AFTER_MS = 86_400_000;

/** `folder`: where the pictures go — `share/` on production, a folder of its own elsewhere, so no sweep takes another's. */
export function storeOf(call: RedisCall, token: string, prefix = SHARE_PREFIX, folder = 'share/'): LinkStore {
  const key = (name: string) => `${prefix}${name}`;
  const blobPath = (id: string, type: LinkImage) => `${folder}${file(id, type)}`;
  const rand = () => Array.from(globalThis.crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');
  return {
    async put(id, record, image) {
      await put(blobPath(id, record.type), Buffer.from(image), { access: 'public', token, addRandomSuffix: false, allowOverwrite: false, contentType: record.type, cacheControlMaxAge: 60 });
      await call(['SET', key(`link:${id}`), JSON.stringify(record), 'EX', LINK_DAYS * 86_400]);
    },
    async get(id) {
      return parseRecord(await call(['GET', key(`link:${id}`)]));
    },
    async image(id, type) {
      try {
        const got = await get(blobPath(id, type), { access: 'public', token });
        return got && got.statusCode === 200 ? new Uint8Array(await new Response(got.stream).arrayBuffer()) : null;
      } catch (e) {
        if (e instanceof BlobNotFoundError) return null;
        throw e;
      }
    },
    async drop(id, type) {
      // The record first: the page stops answering at once; the picture follows.
      await call(['DEL', key(`link:${id}`)]);
      await del(blobPath(id, type), { token }).catch(() => undefined);
    },
    async hit(name, limit, windowMs, now) {
      return Number(await call(['EVAL', HIT_SCRIPT, 1, key(`hit:${name}`), now, windowMs, limit, 1, rand()])) === 1;
    },
    async sweep(now) {
      let gone = 0;
      let cursor: string | undefined;
      do {
        const page = await list({ prefix: folder, cursor, limit: 500, token });
        const old = page.blobs.filter((b) => now - new Date(b.uploadedAt).getTime() > SWEEP_AFTER_MS);
        const ids = old.map((b) => b.pathname.slice(folder.length).replace(/[.](png|jpg)$/, ''));
        if (ids.length) {
          const kept = (await call(['MGET', ...ids.map((id) => key(`link:${id}`))])) as unknown[];
          const stray = old.filter((_, i) => kept[i] === null || kept[i] === undefined).map((b) => b.url);
          if (stray.length) await del(stray, { token });
          gone += stray.length;
        }
        cursor = page.hasMore ? page.cursor : undefined;
      } while (cursor);
      return gone;
    },
  };
}

export function memoryLinkStore(): LinkStore {
  const records = new Map<string, LinkRecord>();
  const images = new Map<string, Uint8Array>();
  const hits = new Map<string, number[]>();
  return {
    async put(id, record, image) {
      images.set(blobPath(id, record.type), image);
      records.set(id, record);
    },
    async get(id) {
      return records.get(id) ?? null;
    },
    async image(id, type) {
      return images.get(blobPath(id, type)) ?? null;
    },
    async drop(id, type) {
      records.delete(id);
      images.delete(blobPath(id, type));
    },
    async sweep() {
      let gone = 0;
      for (const path of images.keys()) {
        const id = path.slice('share/'.length).replace(/[.](png|jpg)$/, '');
        if (!records.has(id)) {
          images.delete(path);
          gone += 1;
        }
      }
      return gone;
    },
    async hit(name, limit, windowMs, now) {
      const kept = (hits.get(name) ?? []).filter((t) => t > now - windowMs);
      if (kept.length >= limit) {
        hits.set(name, kept);
        return false;
      }
      hits.set(name, [...kept, now]);
      return true;
    },
  };
}

type Env = Readonly<Record<string, string | undefined>>;

let memory: LinkStore | null = null;

/**
 * The links' store: the project's Redis and Blob together, or none. `RXN_SHARE_STORE=memory` only off production (a
 * person's machine); `off` keeps links off on a deployment that has both. A preview keeps its own keys apart, as the
 * partner programme's do, and its pictures in a folder of its own (`share-preview/`): the day's sweep takes only its own.
 */
export function linkStoreOf(env: Env = process.env): LinkStore | null {
  const choice = env.RXN_SHARE_STORE?.trim();
  if (choice === 'off') return null;
  if (choice === 'memory') return env.VERCEL_ENV === 'production' ? null : (memory ??= memoryLinkStore());
  const url = (env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL)?.trim();
  const token = (env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN)?.trim();
  const blob = env.BLOB_READ_WRITE_TOKEN?.trim();
  if (!url || !token || !blob) return null;
  try {
    const where = env.VERCEL_ENV === 'production' ? null : env.VERCEL_ENV?.trim() || 'local';
    return storeOf(upstashTransport(url, token), blob, where ? `${SHARE_PREFIX}${where}:` : SHARE_PREFIX, where ? `share-${where}/` : 'share/');
  } catch {
    return null;
  }
}
