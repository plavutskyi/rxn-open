/**
 * Where an author's word on their bot's page is kept: the last consent and the last takedown, each as the author signed
 * it (`consent.ts`). On a deployment it is the project's Redis under `rxn:follow:arena:` (a preview under its own keys); with
 * `RXN_ARENA_STORE=memory`, off production, this machine's memory. No store — no word can be taken, and only a consent
 * written in a listing makes a page public.
 *
 * It keeps no secret: an address, a moment, a signature over public words.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import type { RedisCall } from '../vendor/rxn-bot/src/redis-store.ts';
import { projectRedisOf } from '../redis/quiet.ts';
import { isSignature, isSignedAt, type AuthorWord, type Signed } from './consent.ts';
import type { BotNetwork } from './bots.ts';

type Env = Readonly<Record<string, string | undefined>>;

export interface AuthorStore {
  word(network: BotNetwork, id: string): Promise<AuthorWord>;
  /** Keeps a word that recovered the author: it replaces the one before it of its kind. */
  keep(network: BotNetwork, id: string, kind: 'consent' | 'withdrawn', signed: Signed): Promise<void>;
}

const NONE: AuthorWord = { consent: null, withdrawn: null };

const signedOf = (raw: unknown): Signed | null => {
  try {
    const v = typeof raw === 'string' ? (JSON.parse(raw) as Partial<Signed>) : null;
    return v && isSignedAt(v.signedAt) && isSignature(v.signature) ? { signedAt: v.signedAt, signature: v.signature } : null;
  } catch {
    return null;
  }
};

export function memoryAuthorStore(): AuthorStore {
  const kept = new Map<string, AuthorWord>();
  return {
    async word(network, id) {
      return kept.get(`${network}:${id}`) ?? NONE;
    },
    async keep(network, id, kind, signed) {
      const at = `${network}:${id}`;
      kept.set(at, { ...(kept.get(at) ?? NONE), [kind]: signed });
    },
  };
}

export const ARENA_PREFIX = 'rxn:follow:arena:';

export function redisAuthorStore(call: RedisCall, prefix = ARENA_PREFIX): AuthorStore {
  return {
    async word(network, id) {
      const field = `${network}:${id}`;
      const [consent, withdrawn] = await Promise.all([call(['HGET', `${prefix}consent`, field]), call(['HGET', `${prefix}withdrawn`, field])]);
      return { consent: signedOf(consent), withdrawn: signedOf(withdrawn) };
    },
    async keep(network, id, kind, signed) {
      await call(['HSET', `${prefix}${kind}`, `${network}:${id}`, JSON.stringify({ signedAt: signed.signedAt, signature: signed.signature })]);
    },
  };
}

let memory: AuthorStore | null = null;

/** The arena's Redis on this deployment: the project's, under `rxn:follow:arena:` (a preview or this machine under its own keys); null — none, or the store is off or in memory. */
export function arenaRedisOf(env: Env = process.env): Readonly<{ call: RedisCall; prefix: string }> | null {
  const choice = env.RXN_ARENA_STORE?.trim();
  if (choice === 'off' || choice === 'memory') return null;
  const call = projectRedisOf(env, fetch, 3_000);
  if (!call) return null;
  const where = env.VERCEL_ENV === 'production' ? null : env.VERCEL_ENV?.trim() || 'local';
  return { call, prefix: where ? `${ARENA_PREFIX}${where}:` : ARENA_PREFIX };
}

/** This deployment's store of authors' words, or none. */
export function authorStoreOf(env: Env = process.env): AuthorStore | null {
  const choice = env.RXN_ARENA_STORE?.trim();
  if (choice === 'off') return null;
  if (choice === 'memory') return env.VERCEL_ENV === 'production' ? null : (memory ??= memoryAuthorStore());
  const redis = arenaRedisOf(env);
  return redis ? redisAuthorStore(redis.call, redis.prefix) : null;
}
