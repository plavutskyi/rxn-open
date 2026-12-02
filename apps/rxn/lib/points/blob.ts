/**
 * Where rxn.gg keeps the season's published files (`publish.ts`): the project's Vercel Blob store (`BLOB_READ_WRITE_TOKEN`,
 * which the store gives the project), a public store, at the same paths the pages read — `points/latest.json`,
 * `leaderboard/latest.json`. On a person's machine `RXN_POINTS_DIR` names a folder instead (a store folder of
 * `apps/rxn-points` published by hand), so the pages can be looked at with a real file. Neither — no store, and the pages
 * say the season counts from its start.
 */

import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { BlobNotFoundError, get, put } from '@vercel/blob';
import type { PublishedStore } from './publish.ts';

function blobStore(token: string): PublishedStore {
  return {
    async read(path) {
      try {
        // A public blob's own CDN copy lives a minute (`cacheControlMaxAge`); the route's answer is what rxn.gg's edge keeps.
        const got = await get(path, { access: 'public', token });
        return got && got.statusCode === 200 ? await new Response(got.stream).text() : null;
      } catch (e) {
        if (e instanceof BlobNotFoundError) return null;
        throw e;
      }
    },
    async write(path, body) {
      await put(path, body, { access: 'public', token, addRandomSuffix: false, allowOverwrite: true, contentType: 'application/json', cacheControlMaxAge: 60 });
    },
  };
}

function folderStore(dir: string): PublishedStore {
  return {
    async read(path) {
      return readFile(join(dir, ...path.split('/')), 'utf8').catch(() => null);
    },
    async write(path, body) {
      const file = join(dir, ...path.split('/'));
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, body);
    },
  };
}

export function publishedStore(env: Readonly<Record<string, string | undefined>> = process.env): PublishedStore | null {
  const token = env.BLOB_READ_WRITE_TOKEN?.trim();
  if (token) return blobStore(token);
  const dir = env.RXN_POINTS_DIR?.trim();
  return dir && !env.VERCEL ? folderStore(dir) : null;
}
