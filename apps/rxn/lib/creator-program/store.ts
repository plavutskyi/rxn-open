/**
 * The creator programme's applications: one per partner, signed by the partner link's wallet in the cabinet,
 * in review until RXN lets the creator in or sends the application back with a reason. On rxn.gg it is the project's
 * Upstash Redis under `creator-program:` (a preview or a machine of one's own: `creator-program:<env>:`):
 *
 *   a:<address> → the application (JSON, `Application`), written only over the very value read (`PUT_SCRIPT`): an
 *   application sent while RXN decides, or a decision while the creator sends a new one, never overwrites the other
 *   all → set of the addresses that applied
 *
 * What it keeps is what the creator typed and signed: their channel, country and contact, for RXN alone — no page
 * shows another creator's.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { hashOf } from '../../engine/giveaway.ts';
import { memoryRedis } from '../memory-redis.ts';
import { upstashTransport, type RedisCall } from '../vendor/rxn-bot/src/redis-store.ts';
import { COUNTRIES, type ChannelKind } from './rules.ts';

type Env = Readonly<Record<string, string | undefined>>;

export const CREATOR_PREFIX = 'creator-program:';

export type CreatorState = 'review' | 'in' | 'returned';

export type Application = Readonly<{
  v: 1;
  /** The partner's wallet, lower case. */
  partner: string;
  /** The partner link's word, as it was when they applied. */
  code: string;
  channel: string;
  kind: ChannelKind;
  country: string;
  contact: string;
  at: number;
  /** When the wallet signed it: an older signature never replaces a newer application. */
  signedAt: number;
  state: CreatorState;
  /** Why it was sent back: RXN's own words to the creator. */
  reason: string | null;
  decidedAt: number | null;
}>;

const KINDS: readonly ChannelKind[] = ['x', 'youtube', 'tiktok', 'instagram', 'telegram'];
const STATES: readonly CreatorState[] = ['review', 'in', 'returned'];

export function parseApplication(v: unknown): Application | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const a = v as Record<string, unknown>;
  const int = (x: unknown) => typeof x === 'number' && Number.isInteger(x) && x >= 0;
  if (a.v !== 1 || typeof a.partner !== 'string' || !/^0x[0-9a-f]{40}$/.test(a.partner) || typeof a.code !== 'string' || typeof a.channel !== 'string') return null;
  if (!KINDS.includes(a.kind as ChannelKind) || typeof a.country !== 'string' || !COUNTRIES.includes(a.country) || typeof a.contact !== 'string') return null;
  if (!int(a.at) || !int(a.signedAt) || !STATES.includes(a.state as CreatorState)) return null;
  if (a.reason !== null && typeof a.reason !== 'string') return null;
  if (a.decidedAt !== null && !int(a.decidedAt)) return null;
  return a as unknown as Application;
}

/** An application's print: the console's buttons carry it, so a decision is about the very words RXN looked at. */
export const printOf = (a: Application): string => hashOf(`${a.partner}|${a.signedAt}|${a.channel}|${a.country}|${a.contact}`).slice(0, 16);

export const REASON_MIN = 3;
export const REASON_MAX = 280;

/** A reason as RXN may send it: words, 3–280 characters, nothing that hides or turns text around. */
export function reasonOf(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const text = raw.replace(/\s+/g, ' ').trim();
  if (text.length < REASON_MIN || text.length > REASON_MAX) return null;
  return /[\u0000-\u001f\u007f​-‏‪-‮⁦-⁩﻿<>]/.test(text) ? null : text;
}

export interface CreatorStore {
  of(address: string): Promise<Application | null>;
  list(): Promise<Application[]>;
  /** Keeps an application in review — never over one already in the programme; `busy` when it kept changing under it. */
  ask(app: Application): Promise<'ok' | 'in' | 'busy'>;
  /** Lets the creator in or sends the application back — only the application RXN looked at (`printOf`). */
  decide(address: string, print: string, state: 'in' | 'returned', reason: string | null, at: number): Promise<'ok' | 'changed' | 'none'>;
}

const parse = (raw: unknown): unknown => {
  if (typeof raw !== 'string' || raw === '') return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
};

/**
 * KEYS: the application, the set of all · ARGV: the value read ('' — none), the new value, the address. 1 — written;
 * 0 — it changed since it was read, nothing written.
 */
export const PUT_SCRIPT = `-- rxncreator:put
local cur = redis.call('GET', KEYS[1])
if cur == false then cur = '' end
if cur ~= ARGV[1] then return 0 end
redis.call('SET', KEYS[1], ARGV[2])
redis.call('SADD', KEYS[2], ARGV[3])
return 1`;

/** Reads before a write that keeps losing the race: past them `ask` says busy. */
const PUT_TRIES = 5;

export function redisCreatorStore(call: RedisCall, prefix = CREATOR_PREFIX): CreatorStore {
  const key = (name: string) => `${prefix}${name}`;
  const raw = async (address: string): Promise<string> => {
    const v = await call(['GET', key(`a:${address.toLowerCase()}`)]);
    return typeof v === 'string' ? v : '';
  };
  const of = async (address: string) => parseApplication(parse(await raw(address)));
  /** Writes `next` only if the application is still exactly `read`. */
  const put = async (address: string, read: string, next: Application): Promise<boolean> =>
    Number(await call(['EVAL', PUT_SCRIPT, 2, key(`a:${address}`), key('all'), read, JSON.stringify(next), address])) === 1;
  return {
    of,
    async list() {
      const v = await call(['SMEMBERS', key('all')]);
      const all = await Promise.all((Array.isArray(v) ? v : []).filter((x): x is string => typeof x === 'string').map(of));
      return all.filter((a): a is Application => a !== null).sort((x, y) => y.at - x.at);
    },
    async ask(app) {
      for (let i = 0; i < PUT_TRIES; i += 1) {
        const read = await raw(app.partner);
        if (parseApplication(parse(read))?.state === 'in') return 'in';
        if (await put(app.partner, read, app)) return 'ok';
      }
      return 'busy';
    },
    async decide(address, print, state, reason, at) {
      const read = await raw(address);
      const held = parseApplication(parse(read));
      if (!held) return 'none';
      if (printOf(held) !== print || held.state !== 'review') return 'changed';
      return (await put(held.partner, read, { ...held, state, reason: state === 'returned' ? reason : null, decidedAt: at })) ? 'ok' : 'changed';
    },
  };
}

const redisOf = (env: Env): RedisCall | null => {
  const url = (env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL)?.trim();
  const token = (env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN)?.trim();
  if (!url || !token) return null;
  try {
    return upstashTransport(url, token);
  } catch {
    return null;
  }
};

export function redisCreatorStoreOf(env: Env = process.env): CreatorStore | null {
  const redis = redisOf(env);
  return redis ? redisCreatorStore(redis, env.VERCEL_ENV === 'production' ? CREATOR_PREFIX : `${CREATOR_PREFIX}${env.VERCEL_ENV?.trim() || 'local'}:`) : null;
}

let fixtures: CreatorStore | null = null;

/** Made-up applications in memory: one in review, one in the programme, one sent back. Addresses — one digit forty times. */
export function fixtureCreatorStore(now: number = Date.now()): CreatorStore {
  if (fixtures) return fixtures;
  const store = redisCreatorStore(memoryRedis().call, 'creator-program:fixtures:');
  const day = 86_400_000;
  const made: Application[] = [
    { v: 1, partner: `0x${'4'.repeat(40)}`, code: 'demo-desk', channel: 'https://youtube.com/@demo_creator', kind: 'youtube', country: 'BR', contact: '@demo_creator', at: now - 2 * day, signedAt: now - 2 * day, state: 'review', reason: null, decidedAt: null },
    { v: 1, partner: `0x${'5'.repeat(40)}`, code: 'demo-tape', channel: 'https://x.com/demo_tape', kind: 'x', country: 'UA', contact: 'tape@example.com', at: now - 20 * day, signedAt: now - 20 * day, state: 'in', reason: null, decidedAt: now - 18 * day },
    { v: 1, partner: `0x${'6'.repeat(40)}`, code: 'demo-clips', channel: 'https://tiktok.com/@demo_clips', kind: 'tiktok', country: 'ID', contact: '@demo_clips', at: now - 9 * day, signedAt: now - 9 * day, state: 'returned', reason: 'Clips of other people’s videos: own videos only.', decidedAt: now - 8 * day },
  ];
  for (const a of made) void store.ask(a);
  fixtures = store;
  return store;
}
