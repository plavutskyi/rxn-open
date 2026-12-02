/**
 * RXN's push server: the VAPID key from the server's environment, the store of subscriptions and the
 * watch that sends. The key is a secret of the deployment and the switch is set on purpose, so until all three are there —
 * `RXN_PUSH=on`, the VAPID pair, the project's Redis, and `CRON_SECRET` for the watch's minute — `/api/push` answers
 * 404, the watch does nothing, rxn.gg/docs does not call push «Early access», and the open tab says every notification
 * itself: a browser is never kept for a watch that cannot run. Server only. Relative imports only: `node --test` imports this module directly.
 *
 * The operator's steps, then this is live:
 * 1. a VAPID pair, made on the operator's own machine (`node scripts/vapid-keys.mjs` prints a fresh one and keeps
 *    nothing): `NEXT_PUBLIC_RXN_VAPID_KEY` — the public half, built into the page — `RXN_VAPID_PRIVATE_KEY` and
 *    `RXN_VAPID_SUBJECT` (`mailto:` an address of RXN's) on the Vercel project `rxn`, Production; halves of two
 *    different pairs are no pair (`vapidFrom`), and push stays off;
 * 2. the store — `pushStore()` below: the project's Upstash (`rxn-store`, `KV_REST_API_URL` / `KV_REST_API_TOKEN`) under
 *    `rxn:push:` (`store.ts`), one row a browser, room only for what the watch reads a minute (`limits.ts`), limits per
 *    caller on `/api/push` — a script can claim to be a page, and Hyperliquid's data is public, so the cost of volume is
 *    the only harm;
 * 3. the watch on a schedule (`watch.ts`, `/api/cron/push` every minute, Vercel Cron with the project's `CRON_SECRET`):
 *    for each stored address the same reads and the
 *    same rules as the open tab (`lib/pwa/notes.ts`) and, with `RXN_MONITOR=on`, the Monitor's — the message
 *    `pushPayload(note)` sent with `sendPush` (`webpush.ts`), `urgency: 'high'` and the note's tag as the topic for the
 *    Guard and the liquidation; a `gone` answer removes the row;
 * 4. `RXN_PUSH=on` and a new build: the page subscribes once the person allows notifications.
 */

import { createECDH } from 'node:crypto';
import { upstashTransport, type RedisCall } from '../vendor/rxn-bot/src/redis-store.ts';
import { pushOf } from '../network.ts';
import { redisPushStore, type PushRun, type PushStore } from './store.ts';
import type { Vapid } from './webpush.ts';

export type { PushStore } from './store.ts';

export type Env = Readonly<Record<string, string | undefined>>;

/** rxn.gg's own keys; a preview or a machine of one's own keeps apart under its own. */
export const PUSH_PREFIX = 'rxn:push:';

/** The project's Redis — the Vercel integration's names (`rxn-store`) or Upstash's own; null without them. */
export function pushRedisOf(env: Env, fetchImpl: typeof fetch = fetch): RedisCall | null {
  const url = (env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL)?.trim();
  const token = (env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN)?.trim();
  if (!url || !token) return null;
  try {
    return upstashTransport(url, token, fetchImpl);
  } catch {
    return null;
  }
}

/**
 * The store of subscriptions — only while push is live: the switch on, the VAPID pair well formed, the project's Redis.
 * Anything missing, and null: nothing is kept, nothing sent.
 */
export function pushStore(env: Env = process.env, fetchImpl: typeof fetch = fetch, call: RedisCall | null = pushRedisOf(env, fetchImpl)): PushStore | null {
  // Without the cron's secret the watch never runs: no browser is kept for it.
  if (!pushOf(env.RXN_PUSH) || !vapidFrom(env) || !env.CRON_SECRET?.trim() || !call) return null;
  return redisPushStore(call, env.VERCEL_ENV?.trim() === 'production' ? PUSH_PREFIX : `${PUSH_PREFIX}${env.VERCEL_ENV?.trim() || 'local'}:`);
}

/**
 * The watch's last run for rxn.gg/admin — when, what it did, why it is behind; null without push or a run. A run kept
 * before the watch wrote its state as data carries its words instead (`said`, `behind` as text): the admin reads both.
 */
export async function pushRunOf(env: Env = process.env, fetchImpl: typeof fetch = fetch): Promise<PushRun | null> {
  const store = pushStore(env, fetchImpl);
  if (!store) return null;
  const raw = await store.get('run');
  if (!raw) return null;
  try {
    return JSON.parse(raw) as PushRun;
  } catch {
    return null;
  }
}

const KEY = /^[A-Za-z0-9_-]+$/;

/** Whether the private half makes the public one: two halves of different keys sign what no push service verifies. */
export function vapidPairs(publicKey: string, privateKey: string): boolean {
  try {
    const key = createECDH('prime256v1');
    key.setPrivateKey(Buffer.from(privateKey, 'base64url'));
    return key.getPublicKey().equals(Buffer.from(publicKey, 'base64url'));
  } catch {
    // Not a point of the curve, or not a key of it.
    return false;
  }
}

/**
 * The VAPID pair from the environment, when all three are there, well formed, and the two halves one key — a pair of
 * halves of different keys would have every push service refuse every message (401), so push stays off with it.
 */
export function vapidFrom(env: Readonly<Record<string, string | undefined>>): Vapid | null {
  const publicKey = env.NEXT_PUBLIC_RXN_VAPID_KEY?.trim() ?? '';
  const privateKey = env.RXN_VAPID_PRIVATE_KEY?.trim() ?? '';
  const subject = env.RXN_VAPID_SUBJECT?.trim() ?? '';
  if (!KEY.test(publicKey) || Buffer.from(publicKey, 'base64url').length !== 65) return null;
  if (!KEY.test(privateKey) || Buffer.from(privateKey, 'base64url').length !== 32) return null;
  if (!/^(?:mailto:[^\s@]+@[^\s@]+|https:\/\/\S+)$/.test(subject)) return null;
  if (!vapidPairs(publicKey, privateKey)) return null;
  return { publicKey, privateKey, subject };
}
