/**
 * Event ids shared by every process that receives RXN's webhooks — a Redis, through any client or Upstash's REST from a
 * serverless function — so a second delivery of one id finds it in hand or handled whichever process took it, a cold start
 * included. `recentIds()` lives in one process's memory: enough for one long-running server, never for serverless, where
 * a request may land on any of several instances and a cold one remembers nothing.
 *
 * One key per id, `<prefix><id>`:
 *
 * - `reserve` — `SET key handling:<token> NX PX <handlingMs>`: taken in one atomic step, or not; then `GET` says whether
 *   another delivery has it (`handling:…`) or it was handled (`done`). A reservation lapses after `handlingMs`, so an
 *   instance that dies holding one does not keep the event from RXN's next try.
 * - `done` — `SET key done PX <doneMs>`: from now on a delivery of the id is a repeat.
 * - `release` — deletes the key only while it is still this reservation (one script, compare and delete), so one that
 *   lapsed and was taken by another delivery is left to it.
 *
 * What it does not do: tell two events apart by what they say. RXN sends one event under one id, on every try; but a
 * minute RXN runs twice can fire the same market event again under a new id (README, «Each delivery once»).
 *
 * WebCrypto and `fetch` only: Node, Deno, Bun, an edge function alike. No dependency.
 */

import type { SeenIds } from './webhooks.ts';

/** One Redis command — `['SET', key, value, 'NX', 'PX', '60000']` — and its reply: node-redis' `sendCommand`, ioredis' `call(...args)`, `upstashCommand()`. */
export type RedisCommand = (args: readonly string[]) => Promise<unknown>;

export type RedisIdsOptions = Readonly<{
  /** Before every key: `rxn:webhook:` unless said. */
  prefix?: string;
  /** How long a reservation holds if its instance dies holding it: a minute — RXN's first retry comes a minute after. */
  handlingMs?: number;
  /** How long a handled id is remembered: a day — RXN gives up on an event after about four hours of tries. */
  doneMs?: number;
}>;

/** Deletes KEYS[1] only while it holds ARGV[1]: this reservation, not another's. */
export const RELEASE_SCRIPT = "if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end return 0";

const whole = (n: number, name: string) => {
  if (!Number.isInteger(n) || n < 1) throw new RangeError(`${name} is a whole number of milliseconds, 1 or more`);
  return String(n);
};

/** Webhook ids kept in a Redis that every instance shares: give it to `webhookHandler` as `seen`. */
export function redisIds(command: RedisCommand, options: RedisIdsOptions = {}): SeenIds {
  const prefix = options.prefix ?? 'rxn:webhook:';
  const handlingMs = whole(options.handlingMs ?? 60_000, 'handlingMs');
  const doneMs = whole(options.doneMs ?? 86_400_000, 'doneMs');
  const key = (id: string) => `${prefix}${id}`;
  /** This instance's own reservations, to release only what is its own. */
  const mine = new Map<string, string>();
  const take = async (id: string) => {
    const token = `handling:${globalThis.crypto.randomUUID()}`;
    if ((await command(['SET', key(id), token, 'NX', 'PX', handlingMs])) !== 'OK') return false;
    mine.set(id, token);
    return true;
  };
  return {
    reserve: async (id) => {
      if (await take(id)) return 'reserved';
      const now = await command(['GET', key(id)]);
      if (now === 'done') return 'done';
      // Lapsed between the two: take it now, or another just did.
      if (now === null || now === undefined) return (await take(id)) ? 'reserved' : 'handling';
      return 'handling';
    },
    done: async (id) => {
      mine.delete(id);
      await command(['SET', key(id), 'done', 'PX', doneMs]);
    },
    release: async (id) => {
      const token = mine.get(id);
      mine.delete(id);
      if (token) await command(['EVAL', RELEASE_SCRIPT, '1', key(id), token]);
    },
  };
}

export type UpstashOptions = Readonly<{
  /** The database's REST URL — `UPSTASH_REDIS_REST_URL`. */
  url: string;
  /** Its REST token — `UPSTASH_REDIS_REST_TOKEN`. Kept in this function, sent to `url` only. */
  token: string;
  fetch?: typeof fetch;
}>;

/** Upstash's REST as a `RedisCommand`: each command one POST of its words as JSON, no client to install. */
export function upstashCommand(options: UpstashOptions): RedisCommand {
  const url = options.url.replace(/\/+$/, '');
  if (!/^https:\/\//.test(url)) throw new TypeError('url is the database’s https:// REST URL (UPSTASH_REDIS_REST_URL)');
  if (!options.token) throw new TypeError('token is the database’s REST token (UPSTASH_REDIS_REST_TOKEN)');
  const send = options.fetch ?? globalThis.fetch;
  return async (args) => {
    const response = await send(url, { method: 'POST', headers: { authorization: `Bearer ${options.token}`, 'content-type': 'application/json' }, body: JSON.stringify(args) });
    const body = (await response.json().catch(() => null)) as { result?: unknown; error?: unknown } | null;
    if (!response.ok || !body || body.error !== undefined) throw new Error(`Upstash answered ${response.status}${body && typeof body.error === 'string' ? `: ${body.error}` : ''}`);
    return body.result ?? null;
  };
}
