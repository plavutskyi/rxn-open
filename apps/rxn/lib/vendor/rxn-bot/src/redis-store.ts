/**
 * The store in Redis — the production store. Upstash Redis over its REST API (`upstashTransport`, from anywhere: a
 * container, a function, a laptop), or any Redis through a transport of the caller's (the tests use a local
 * `redis-server`). Every key under one prefix — `rxnbot:mainnet:` and `rxnbot:testnet:` never mix.
 *
 * - Codes, and the words a wallet signs (under their nonce): `SET … PX` and `GETDEL` — taken once. A settings key of
 *   rxn.gg's notifications screen: its hash, `SET … PX`, read with `GET` — the key itself is never kept.
 * - Chats: one JSON value each and a set of their ids; `updateChat` is a compare-and-set in Lua, tried again when another
 *   writer came first (so `change` may run more than once — the bot's are pure).
 * - Watches, the market record, the builder watch's state and its weekly ladder: JSON values. The queue: a list.
 * - Limits and locks decide by the bot's clock (the `now` it passes), Redis expiry only clears what is left: the same
 *   answers on a laptop, in a test with a clock of its own, and in production.
 *
 * Nothing secret is kept: addresses are public, chat ids are Telegram's numbers for conversations with the bot.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import type { Address } from './address.ts';
import type { SignedAsk } from './signed.ts';
import { COMMUNITY_JOURNAL, COMMUNITY_TALK, journalOf, type BotStore, type BuilderRecord, type ChatRecord, type KeyRecord, type CommunityNote, type CommunityRecord, type LadderRecord, type MarketRecord, type MarketSnapshot, type OutMessage, type WatchRecord } from './store.ts';

export type RedisArg = string | number;
/** One Redis command, its reply as Redis gives it (strings, numbers, arrays, null); a Redis error throws. */
export type RedisCall = (command: readonly RedisArg[]) => Promise<unknown>;

/**
 * Upstash Redis over REST: the database's REST URL and its token (the operator's — Upstash console, or the Vercel
 * integration's `KV_REST_API_URL` / `KV_REST_API_TOKEN`).
 */
export function upstashTransport(url: string, token: string, fetchImpl: typeof fetch = fetch, timeoutMs = 8_000): RedisCall {
  const base = url.replace(/\/+$/, '');
  if (!/^https:\/\//.test(base)) throw new Error('Upstash REST URL must be https');
  return async (command) => {
    const response = await fetchImpl(base, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify(command.map(String)),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const body = (await response.json().catch(() => null)) as { result?: unknown; error?: string } | null;
    if (!response.ok || !body || typeof body.error === 'string') throw new Error(`redis ${String(command[0])}: ${body?.error ?? response.status}`);
    return body.result ?? null;
  };
}

/* The scripts — short, each says what it is on its first line. */

/** KEYS: chat, set of chats · ARGV: expected value ('' — none), new value ('' — delete), chat id. 1 — written, 0 — someone came first. */
export const CAS_SCRIPT = `-- rxnbot:cas
local cur = redis.call('GET', KEYS[1])
if cur == false then cur = '' end
if cur ~= ARGV[1] then return 0 end
if ARGV[2] == '' then
  redis.call('DEL', KEYS[1])
  redis.call('SREM', KEYS[2], ARGV[3])
else
  redis.call('SET', KEYS[1], ARGV[2])
  redis.call('SADD', KEYS[2], ARGV[3])
end
return 1`;

/** KEYS: lock · ARGV: token, now, ttl. The token when taken; nil when another holds it until after now. */
export const LOCK_SCRIPT = `-- rxnbot:lock
local held = redis.call('GET', KEYS[1])
if held then
  local untilAt = tonumber(string.match(held, '|(%d+)$'))
  if untilAt and untilAt > tonumber(ARGV[2]) then return false end
end
redis.call('SET', KEYS[1], ARGV[1] .. '|' .. (tonumber(ARGV[2]) + tonumber(ARGV[3])), 'PX', tonumber(ARGV[3]))
return ARGV[1]`;

/** KEYS: lock · ARGV: token. Deletes the lock only when it is still this token's. */
export const UNLOCK_SCRIPT = `-- rxnbot:unlock
local held = redis.call('GET', KEYS[1])
if held and string.match(held, '^(.-)|') == ARGV[1] then return redis.call('DEL', KEYS[1]) end
return 0`;

/** KEYS: window · ARGV: now, window ms, limit, cost, unique id. 1 — counted; 0 — over the limit, not counted. */
export const HIT_SCRIPT = `-- rxnbot:hit
local now = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', now - window)
local used = 0
for _, member in ipairs(redis.call('ZRANGE', KEYS[1], 0, -1)) do
  used = used + (tonumber(string.match(member, '^(%d+):')) or 0)
end
local cost = tonumber(ARGV[4])
if used + cost > tonumber(ARGV[3]) then return 0 end
redis.call('ZADD', KEYS[1], now, cost .. ':' .. ARGV[5])
redis.call('PEXPIRE', KEYS[1], window)
return 1`;

/** How many times `updateChat` tries before it gives up: another writer came first each time. */
const CAS_TRIES = 8;
/** Values read, and messages queued, in one request. */
const MGET_CHUNK = 200;
const PUSH_CHUNK = 100;
/** How long the chat remembers when a person was first seen: past it, nobody is a newcomer any more anyway. */
const SEEN_MS = 30 * 86_400_000;

const parse = <T>(raw: unknown): T | null => {
  if (typeof raw !== 'string' || raw === '') return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
};

export function redisStore(call: RedisCall, prefix: string, random: (size: number) => Uint8Array = (size) => globalThis.crypto.getRandomValues(new Uint8Array(size))): BotStore {
  const key = (name: string) => `${prefix}${name}`;
  const CHATS = key('chats');
  const chatKey = (chatId: number) => key(`chat:${chatId}`);
  // Hyperliquid's own under a name no dex can have (dex names are letters and digits).
  const snapshotKey = (dex: string) => key(dex ? `snapshot:dex:${dex}` : 'snapshot:_');
  const id = () => Array.from(random(8), (b) => b.toString(16).padStart(2, '0')).join('');

  return {
    async putCode(code, address, expiresAt, grant) {
      // Redis forgets it a minute after it expires; whether it still binds is the bot's clock's word. A zone has no «|».
      const zone = grant?.zone && !grant.zone.includes('|') ? grant.zone : '';
      const at = grant?.at !== undefined && Number.isFinite(grant.at) ? `|${Math.round(grant.at)}` : '';
      // A settings key's hash goes sixth — hex, no «|»; the fifth part is then written even when empty.
      const hash = grant?.key && /^[0-9a-f]{64}$/.test(grant.key) ? `${at || '|'}|${grant.key}` : at;
      await call(['SET', key(`code:${code}`), `${address}|${expiresAt}|${zone}|${grant?.signed ? 1 : 0}${hash}`, 'PX', Math.min(86_400_000, Math.max(60_000, expiresAt - Date.now() + 60_000))]);
    },
    async takeCode(code, now) {
      const raw = await call(['GETDEL', key(`code:${code}`)]);
      if (typeof raw !== 'string') return null;
      // A code written before the Monitor has the first two parts only; one before the revoke, four; one with a settings key, six.
      const [address, expiresAt, zone, signed, at, hash] = raw.split('|');
      if (!address || !(Number(expiresAt) > now)) return null;
      return { address: address as Address, zone: zone || null, signed: signed === '1', ...(at && Number.isFinite(Number(at)) ? { at: Number(at) } : {}), ...(hash && /^[0-9a-f]{64}$/.test(hash) ? { key: hash } : {}) };
    },

    async putKey(hash, record, expiresAt) {
      await call(['SET', key(`key:${hash}`), JSON.stringify({ record, expiresAt }), 'PX', Math.max(60_000, expiresAt - Date.now() + 60_000)]);
    },
    async getKey(hash, now) {
      const kept = parse<{ record: KeyRecord; expiresAt: number }>(await call(['GET', key(`key:${hash}`)]));
      return kept && kept.record && Number(kept.expiresAt) > now ? kept.record : null;
    },
    async deleteKey(hash) {
      await call(['DEL', key(`key:${hash}`)]);
    },

    async putAsk(ask, expiresAt) {
      await call(['SET', key(`ask:${ask.nonce}`), JSON.stringify({ ask, expiresAt }), 'PX', Math.min(86_400_000, Math.max(60_000, expiresAt - Date.now() + 60_000))]);
    },
    async takeAsk(nonce, now) {
      const kept = parse<{ ask: SignedAsk; expiresAt: number }>(await call(['GETDEL', key(`ask:${nonce}`)]));
      return kept && kept.ask && kept.ask.nonce === nonce && Number(kept.expiresAt) > now ? kept.ask : null;
    },
    async putRevoked(address, at) {
      await call(['SET', key(`revoked:${address}`), String(Math.round(at)), 'PX', 86_400_000]);
    },
    async revokedAt(address) {
      const raw = await call(['GET', key(`revoked:${address}`)]);
      const at = typeof raw === 'string' ? Number(raw) : Number.NaN;
      return Number.isFinite(at) ? at : null;
    },

    async getChat(chatId) {
      return parse<ChatRecord>(await call(['GET', chatKey(chatId)]));
    },
    async updateChat(chatId, change) {
      for (let attempt = 0; attempt < CAS_TRIES; attempt++) {
        const raw = await call(['GET', chatKey(chatId)]);
        const current = parse<ChatRecord>(raw);
        const next = change(current);
        if (next === current) return current;
        const written = await call(['EVAL', CAS_SCRIPT, 2, chatKey(chatId), CHATS, typeof raw === 'string' ? raw : '', next ? JSON.stringify(next) : '', String(chatId)]);
        if (Number(written) === 1) return next;
      }
      throw new Error(`chat ${chatId}: too many writers at once`);
    },
    async chats() {
      const ids = (await call(['SMEMBERS', CHATS])) as unknown;
      if (!Array.isArray(ids) || ids.length === 0) return [];
      const out: ChatRecord[] = [];
      for (let i = 0; i < ids.length; i += MGET_CHUNK) {
        const values = (await call(['MGET', ...ids.slice(i, i + MGET_CHUNK).map((chat) => chatKey(Number(chat)))])) as unknown;
        if (!Array.isArray(values)) continue;
        for (const value of values) {
          const chat = parse<ChatRecord>(value);
          if (chat) out.push(chat);
        }
      }
      return out;
    },

    async getWatch(address) {
      return parse<WatchRecord>(await call(['GET', key(`watch:${address}`)]));
    },
    async getWatches(addresses) {
      const out: (WatchRecord | null)[] = [];
      for (let i = 0; i < addresses.length; i += MGET_CHUNK) {
        const values = (await call(['MGET', ...addresses.slice(i, i + MGET_CHUNK).map((address) => key(`watch:${address}`))])) as unknown;
        const list = Array.isArray(values) ? values : [];
        for (let j = 0; j < Math.min(MGET_CHUNK, addresses.length - i); j++) out.push(parse<WatchRecord>(list[j]));
      }
      return out;
    },
    async putWatch(watch) {
      await call(['SET', key(`watch:${watch.address}`), JSON.stringify(watch)]);
    },
    async deleteWatch(address) {
      await call(['DEL', key(`watch:${address}`)]);
    },

    async getMarket() {
      return parse<MarketRecord>(await call(['GET', key('market')]));
    },
    async putMarket(market) {
      await call(['SET', key('market'), JSON.stringify(market)]);
    },
    async getSnapshot(dex) {
      return parse<MarketSnapshot>(await call(['GET', snapshotKey(dex)]));
    },
    async putSnapshot(dex, snapshot) {
      await call(['SET', snapshotKey(dex), JSON.stringify(snapshot)]);
    },

    async getBuilder() {
      return parse<BuilderRecord>(await call(['GET', key('builder')]));
    },
    async putBuilder(record) {
      await call(['SET', key('builder'), JSON.stringify(record)]);
    },
    async getLadder() {
      return parse<LadderRecord>(await call(['GET', key('ladder')]));
    },
    async putLadder(record) {
      // A week's read is done by the next Monday: kept eight days.
      await call(['SET', key('ladder'), JSON.stringify(record), 'PX', 8 * 86_400_000]);
    },

    async getCommunity() {
      return parse<CommunityRecord>(await call(['GET', key('community')]));
    },
    async putCommunity(record) {
      await call(['SET', key('community'), JSON.stringify(record)]);
    },
    async firstSeen(chatId, userId, now) {
      // The first time stays: a person who joined a month ago is no newcomer because the key was read again.
      const name = key(`seen:${chatId}:${userId}`);
      if ((await call(['SET', name, String(now), 'NX', 'PX', SEEN_MS])) === 'OK') return now;
      const at = Number(await call(['GET', name]));
      return Number.isFinite(at) && at > 0 ? at : now;
    },
    async note(line) {
      // Talk and moderation apart: a flood of answers or limits never pushes a ban out of the journal.
      const talk = journalOf(line.action) === 'talk';
      const list = key(talk ? 'community:talk' : 'community:journal');
      await call(['LPUSH', list, JSON.stringify(line)]);
      await call(['LTRIM', list, 0, (talk ? COMMUNITY_TALK : COMMUNITY_JOURNAL) - 1]);
    },
    async notes(limit, which) {
      if (limit <= 0) return [];
      const read = async (name: string) => {
        const raw = (await call(['LRANGE', key(name), 0, limit - 1])) as unknown;
        return Array.isArray(raw) ? raw.map((line) => parse<CommunityNote>(line)).filter((line): line is CommunityNote => line !== null) : [];
      };
      if (which === 'moderation') return read('community:journal');
      if (which === 'talk') return read('community:talk');
      const both = [...(await read('community:journal')), ...(await read('community:talk'))];
      return both.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0)).slice(0, limit);
    },

    async enqueue(messages) {
      // In requests of a hundred: a broadcast to every chat never becomes one request too big to send.
      for (let i = 0; i < messages.length; i += PUSH_CHUNK) await call(['RPUSH', key('outbox'), ...messages.slice(i, i + PUSH_CHUNK).map((m) => JSON.stringify(m))]);
    },
    async peek(limit) {
      const raw = (await call(['LRANGE', key('outbox'), 0, Math.max(1, limit) - 1])) as unknown;
      if (!Array.isArray(raw)) return [];
      // A value that is not a message stays one in the count: the drain drops it with the rest, never sends it.
      return raw.map((m) => parse<OutMessage>(m) ?? { chatId: 0, text: '', buttons: [] });
    },
    async drop(count) {
      if (count > 0) await call(['LTRIM', key('outbox'), count, -1]);
    },

    async hit(name, limit, windowMs, now, cost = 1) {
      return Number(await call(['EVAL', HIT_SCRIPT, 1, key(`hit:${name}`), now, windowMs, limit, cost, id()])) === 1;
    },
    async lock(name, ttlMs, now) {
      const token = id();
      const taken = await call(['EVAL', LOCK_SCRIPT, 1, key(`lock:${name}`), token, now, Math.max(1, Math.round(ttlMs))]);
      return taken === token ? token : null;
    },
    async unlock(name, token) {
      await call(['EVAL', UNLOCK_SCRIPT, 1, key(`lock:${name}`), token]);
    },
    async locked(name, now) {
      const held = await call(['GET', key(`lock:${name}`)]);
      const untilAt = typeof held === 'string' ? Number(held.slice(held.lastIndexOf('|') + 1)) : 0;
      return untilAt > now;
    },
  };
}
