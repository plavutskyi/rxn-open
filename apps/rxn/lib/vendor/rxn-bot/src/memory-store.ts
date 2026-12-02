/**
 * The store in memory — for tests and a trial run of one process. A restart forgets every link: production needs an
 * adapter over a real store (the deployment chooses it, `store.ts`).
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import type { Address } from './address.ts';
import type { SignedAsk } from './signed.ts';
import { COMMUNITY_JOURNAL, COMMUNITY_TALK, journalOf, type BotStore, type BuilderRecord, type ChatRecord, type KeyRecord, type CommunityNote, type CommunityRecord, type LadderRecord, type MarketRecord, type MarketSnapshot, type OutMessage, type WatchRecord } from './store.ts';

export function memoryStore(): BotStore & { readonly size: () => Readonly<{ codes: number; chats: number; watches: number; queued: number }> } {
  const codes = new Map<string, Readonly<{ address: Address; expiresAt: number; zone: string | null; signed: boolean; at?: number; key?: string }>>();
  const keys = new Map<string, Readonly<{ record: KeyRecord; expiresAt: number }>>();
  const asks = new Map<string, Readonly<{ ask: SignedAsk; expiresAt: number }>>();
  const revoked = new Map<Address, number>();
  const chats = new Map<number, ChatRecord>();
  const watches = new Map<Address, WatchRecord>();
  let market: MarketRecord | null = null;
  const snapshots = new Map<string, MarketSnapshot>();
  let builder: BuilderRecord | null = null;
  let ladder: LadderRecord | null = null;
  let community: CommunityRecord | null = null;
  const seen = new Map<string, number>();
  let journal: CommunityNote[] = [];
  let talk: CommunityNote[] = [];
  let queue: OutMessage[] = [];
  const hits = new Map<string, Array<Readonly<{ at: number; cost: number }>>>();
  const locks = new Map<string, Readonly<{ until: number; token: string }>>();
  let tokens = 0;

  return {
    size: () => ({ codes: codes.size, chats: chats.size, watches: watches.size, queued: queue.length }),

    async putCode(code, address, expiresAt, grant) {
      codes.set(code, { address, expiresAt, zone: grant?.zone ?? null, signed: grant?.signed === true, ...(grant?.at !== undefined ? { at: grant.at } : {}), ...(grant?.key ? { key: grant.key } : {}) });
      // A code lives minutes: past a hundred thousand, the oldest go first.
      for (const key of codes.keys()) {
        if (codes.size <= 100_000) break;
        codes.delete(key);
      }
    },
    async takeCode(code, now) {
      const kept = codes.get(code);
      codes.delete(code);
      return kept && kept.expiresAt > now ? { address: kept.address, zone: kept.zone, signed: kept.signed, ...(kept.at !== undefined ? { at: kept.at } : {}), ...(kept.key ? { key: kept.key } : {}) } : null;
    },

    async putKey(hash, record, expiresAt) {
      keys.delete(hash);
      keys.set(hash, { record, expiresAt });
      // A trial run's keys: past a hundred thousand, the oldest go first.
      for (const key of keys.keys()) {
        if (keys.size <= 100_000) break;
        keys.delete(key);
      }
    },
    async getKey(hash, now) {
      const kept = keys.get(hash);
      return kept && kept.expiresAt > now ? kept.record : null;
    },
    async deleteKey(hash) {
      keys.delete(hash);
    },

    async putAsk(ask, expiresAt) {
      asks.set(ask.nonce, { ask, expiresAt });
      // Words live minutes: past a hundred thousand, the oldest go first.
      for (const key of asks.keys()) {
        if (asks.size <= 100_000) break;
        asks.delete(key);
      }
    },
    async takeAsk(nonce, now) {
      const kept = asks.get(nonce);
      asks.delete(nonce);
      return kept && kept.expiresAt > now ? kept.ask : null;
    },
    async putRevoked(address, at) {
      revoked.set(address, at);
    },
    async revokedAt(address) {
      return revoked.get(address) ?? null;
    },

    async getChat(chatId) {
      return chats.get(chatId) ?? null;
    },
    async updateChat(chatId, change) {
      const next = change(chats.get(chatId) ?? null);
      if (next) chats.set(chatId, next);
      else chats.delete(chatId);
      return next;
    },
    async chats() {
      return [...chats.values()];
    },

    async getWatch(address) {
      return watches.get(address) ?? null;
    },
    async getWatches(addresses) {
      return addresses.map((address) => watches.get(address) ?? null);
    },
    async putWatch(watch) {
      watches.set(watch.address, watch);
    },
    async deleteWatch(address) {
      watches.delete(address);
    },

    async getMarket() {
      return market;
    },
    async putMarket(next) {
      market = next;
    },
    async getSnapshot(dex) {
      return snapshots.get(dex) ?? null;
    },
    async putSnapshot(dex, snapshot) {
      snapshots.set(dex, snapshot);
    },

    async getBuilder() {
      return builder;
    },
    async putBuilder(record) {
      builder = record;
    },
    async getLadder() {
      return ladder;
    },
    async putLadder(record) {
      ladder = record;
    },

    async getCommunity() {
      return community;
    },
    async putCommunity(record) {
      community = record;
    },
    async firstSeen(chatId, userId, now) {
      const at = seen.get(`${chatId}:${userId}`);
      if (at !== undefined) return at;
      seen.set(`${chatId}:${userId}`, now);
      return now;
    },
    async note(line) {
      if (journalOf(line.action) === 'talk') talk = [line, ...talk].slice(0, COMMUNITY_TALK);
      else journal = [line, ...journal].slice(0, COMMUNITY_JOURNAL);
    },
    async notes(limit, which) {
      const lines = which === 'moderation' ? journal : which === 'talk' ? talk : [...journal, ...talk].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
      return lines.slice(0, Math.max(0, limit));
    },

    async enqueue(messages) {
      queue.push(...messages);
    },
    async peek(limit) {
      return queue.slice(0, limit);
    },
    async drop(count) {
      queue = queue.slice(count);
    },

    async hit(key, limit, windowMs, now, cost = 1) {
      const recent = (hits.get(key) ?? []).filter((h) => h.at > now - windowMs);
      const used = recent.reduce((sum, h) => sum + h.cost, 0);
      if (used + cost > limit) {
        hits.set(key, recent);
        return false;
      }
      recent.push({ at: now, cost });
      hits.set(key, recent);
      if (hits.size > 10_000) for (const [k, v] of hits) if (!v.some((h) => h.at > now - windowMs)) hits.delete(k);
      return true;
    },
    async lock(name, ttlMs, now) {
      const held = locks.get(name);
      if (held && held.until > now) return null;
      const token = `${name}:${++tokens}`;
      locks.set(name, { until: now + ttlMs, token });
      return token;
    },
    async unlock(name, token) {
      if (locks.get(name)?.token === token) locks.delete(name);
    },
    async locked(name, now) {
      const held = locks.get(name);
      return held !== undefined && held.until > now;
    },
  };
}
