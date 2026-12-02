/**
 * «One sentence → a bot» as this deployment runs it: the switch `RXN_SENTENCE` as `next.config.ts` wrote it, the
 * owner's key for the model (`ANTHROPIC_API_KEY`) — when the deployment has one — and the project's Upstash Redis for the
 * callers' limits, so every instance counts together. On Vercel — production and every preview — that is the only way
 * the limits are a ceiling on what the model costs: without the Redis, or while it does not answer, the route is shut
 * (503) and the model is not asked — an instance counting alone would let every other instance spend the day's budget
 * again. Only a machine of one's own counts in its memory.
 *
 * Server only: it reads the deployment's environment. Relative imports only.
 */

import { createHash } from 'node:crypto';
import { upstashTransport, type RedisCall } from '../vendor/rxn-bot/src/redis-store.ts';
import { SENTENCE } from '../network.ts';
import { memoryWindow, redisWindow, type Window } from '../v1/window.ts';
import { parserOf } from './model.ts';
import { EVERYONE_KEYS, type DraftDeps } from './serve.ts';

type Env = Readonly<Record<string, string | undefined>>;

/** rxn.gg's own keys; a preview or a machine of one's own keeps apart under its own. */
export const SENTENCE_PREFIX = 'rxn:sentence:';

/** The project's Redis — the Vercel integration's names or Upstash's own; null without them. */
function redisOf(env: Env): RedisCall | null {
  const url = (env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL)?.trim();
  const token = (env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN)?.trim();
  if (!url || !token) return null;
  try {
    return upstashTransport(url, token, fetch, 2_000);
  } catch {
    return null;
  }
}

/** The address the limits count: on Vercel the edge's `x-real-ip`; anywhere else a header proves nothing, and every caller is one. */
function addressOf(request: Request, onVercel: boolean): string {
  return ((onVercel ? request.headers.get('x-real-ip')?.trim() : '') || 'here').toLowerCase().replace(/^\[|\]$/g, '').split('%')[0]!;
}

/** An IPv6 address's first `groups` groups, written whole — its /64 (4) or /48 (3); null for anything else. */
function v6Net(ip: string, groups: number): string | null {
  if (!ip.includes(':') || /^::ffff:\d+\.\d+\.\d+\.\d+$/.test(ip)) return null;
  const [head = '', tail] = ip.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const all = tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right];
  return all.slice(0, groups).map((g) => g.padStart(4, '0')).join(':');
}

const hashed = (salt: string, scope: string, value: string) => createHash('sha256').update(`${salt}|rxn:sentence${scope}|${value}`).digest('hex').slice(0, 32);

/**
 * A caller as the limits count them: an IPv6 address by its /64, so one person's many addresses are one caller. Hashed
 * with a secret of the deployment's own: the key names no address.
 */
export function callerKeyOf(request: Request, onVercel: boolean, salt: string): string {
  const ip = addressOf(request, onVercel);
  return hashed(salt, '', v6Net(ip, 4) ?? ip);
}

/**
 * A caller's network, for the limit above a person's: an IPv6 /48 — what one host is given, 65 536 /64s — and an IPv4
 * /24. Null off Vercel, where there is no address to tell a network by.
 */
export function netKeyOf(request: Request, onVercel: boolean, salt: string): string | null {
  if (!onVercel) return null;
  const ip = addressOf(request, onVercel);
  const v4 = /^(?:::ffff:)?(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.\d{1,3}$/.exec(ip);
  const net = v4 ? `${Number(v4[1])}.${Number(v4[2])}.${Number(v4[3])}.0/24` : v6Net(ip, 3);
  return net ? hashed(salt, ':net', net) : null;
}

/**
 * Whether the limits must be counted by every instance together: on Vercel — production, a preview, any deployment with
 * the switch and the key — an instance counting alone would give each instance a day's budget of its own. Only a machine
 * of one's own counts in its memory.
 */
export const strictOf = (env: Env): boolean => Boolean(env.VERCEL?.trim());

/**
 * The limits as this deployment counts them. `strict` — a deployment on Vercel (`strictOf`): the shared window or nothing (`ready` false
 * without one; a failing one throws, and the route is shut for that call). Otherwise the shared window with the
 * instance's own behind it, or the instance's own alone.
 */
export function windowOf(shared: Window | null, local: Window, strict: boolean): Readonly<{ window: Window; ready: boolean }> {
  if (strict) return { window: shared ?? local, ready: shared !== null };
  if (!shared) return { window: local, ready: true };
  return {
    ready: true,
    window: {
      take: (key, cost, limit, windowMs, now, force) => shared.take(key, cost, limit, windowMs, now, force).catch(() => local.take(key, cost, limit, windowMs, now, force)),
      give: async (key, id) => {
        await shared.give(key, id).catch(() => undefined);
        await local.give(key, id);
      },
    },
  };
}

/** Everyone's budgets (`serve.ts`): the hour's and the day's for all callers together. */
const EVERYONE = new Set<string>(Object.values(EVERYONE_KEYS));

/**
 * The limits in the project's Redis: a person's and a network's under the deployment's own prefix — rxn.gg's
 * `rxn:sentence:`, a preview's `rxn:sentence:preview:` — so one person testing a preview is not held by production; and
 * everyone's hour and day under one key for every environment, so production and every preview on the store spend one
 * ceiling, not one each — the worst day there can be is counted once.
 */
export function limitsWindowOf(call: RedisCall, env: Env): Window {
  const own = redisWindow(call, env.VERCEL_ENV === 'production' ? SENTENCE_PREFIX : `${SENTENCE_PREFIX}${env.VERCEL_ENV?.trim() || 'local'}:`);
  const everyone = redisWindow(call, SENTENCE_PREFIX);
  const of = (key: string) => (EVERYONE.has(key) ? everyone : own);
  return {
    take: (key, cost, limit, windowMs, now, force) => of(key).take(key, cost, limit, windowMs, now, force),
    give: (key, id) => of(key).give(key, id),
  };
}

let deps: DraftDeps | null = null;

/** This instance's route, made once. */
export function draftDeps(env: Env = process.env): DraftDeps {
  if (deps) return deps;
  const redis = SENTENCE ? redisOf(env) : null;
  const shared = redis ? limitsWindowOf(redis, env) : null;
  const { window, ready } = windowOf(shared, memoryWindow(), strictOf(env));
  const onVercel = Boolean(env.VERCEL);
  const salt = createHash('sha256').update(`rxn-sentence|${env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN || 'here'}`).digest('hex');
  deps = { on: SENTENCE, parser: SENTENCE ? parserOf(env) : null, window, ready, callerOf: (request) => callerKeyOf(request, onVercel, salt), netOf: (request) => netKeyOf(request, onVercel, salt), now: () => Date.now() };
  return deps;
}
