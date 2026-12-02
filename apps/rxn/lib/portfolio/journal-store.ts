/**
 * Where the trader journal keeps an account's trades and notes on RXN's side, so they are on every device the
 * person opens it on: the project's Upstash Redis, under `rxn:journal:` —
 *
 * - `key:<hash>` — the account a device's key opens: the key's own hash, never the key, for `KEY_DAYS`;
 * - `t:<account>` — the kept trades whole, one field each by the trade's id (`journal-kept.ts`), read one at a time;
 * - `l:<account>` — the same trades without their bars, and whether they have them: what the list and the daily keeping read;
 * - `n:<account>` — the person's notes, by the same id, at most `NOTES_MOST`;
 * - `x:<account>` — companion journal state (daily/weekly diary, playbooks, per-trade emotions and compressed screenshots);
 * - `accounts` — the accounts with a journal, which the daily keeping reads (`journal-serve.ts` `keepRun`), and `turn` —
 *   where its next run starts;
 * - `hit:<name>` — the windows that hold a device to its pace.
 *
 * An account keeps at most `KEPT_TRADES` trades: past it, the oldest opened go. `memoryJournalStore` is the tests' store and,
 * on a person's machine without Redis, the page's (`RXN_JOURNAL_STORE=memory`, refused on production).
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { HIT_SCRIPT, upstashTransport, type RedisCall } from '../vendor/rxn-bot/src/redis-store.ts';
import { parseCloudExtra, type CloudExtra } from './journal-extra-wire.ts';
import { hasBars, KEY_DAYS, lightKept, mergeKept, parseKept, parseNote, type JournalKept, type JournalNote } from './journal-kept.ts';

export const JOURNAL_PREFIX = 'rxn:journal:';
/** The most trades one account keeps. */
export const KEPT_TRADES = 3_000;
/** The most notes one account keeps: one a trade. */
export const NOTES_MOST = KEPT_TRADES;

/** An account's kept trades as the list reads them: without their bars, and the ids of those that have them. */
export type JournalList = Readonly<{ kept: readonly JournalKept[]; barred: ReadonlySet<string>; notes: Readonly<Record<string, JournalNote>> }>;

/** A trade whole and in the light list, written together: one step, never one without the other. */
const KEEP_BOTH = "redis.call('HSET', KEYS[1], ARGV[1], ARGV[2]); redis.call('HSET', KEYS[2], ARGV[1], ARGV[3]); return 1";
/** Trades dropped from both, together. */
const DROP_BOTH = "for i = 1, #ARGV do redis.call('HDEL', KEYS[1], ARGV[i]); redis.call('HDEL', KEYS[2], ARGV[i]) end; return #ARGV";

/** A trade in the light list: without its bars, and whether it has them. */
const lightOf = (k: JournalKept) => JSON.stringify({ k: lightKept(k), b: hasBars(k) ? 1 : 0 });
const readLight = (text: string): Readonly<{ kept: JournalKept; bars: boolean }> | null => {
  const raw = json(text) as { k?: unknown; b?: unknown } | null;
  const kept = parseKept(raw?.k);
  return kept ? { kept, bars: raw?.b === 1 } : null;
};

export interface JournalStore {
  /** The account a device's key (by its hash) opens; null — none, or long ago. */
  owner(keyHash: string): Promise<string | null>;
  /** A device's key opens the account from now on. */
  open(keyHash: string, account: string): Promise<void>;
  /** Every kept trade of an account without its bars, which have them, and every note. */
  all(account: string): Promise<JournalList>;
  /** One kept trade. */
  one(account: string, id: string): Promise<JournalKept | null>;
  /** Trades kept or kept again: each merged with what was there (`mergeKept`). */
  keep(account: string, kept: readonly JournalKept[]): Promise<void>;
  /** A note written, changed, or — null — taken away; false — a new note past `NOTES_MOST`, not written. */
  note(account: string, id: string, note: JournalNote | null): Promise<boolean>;
  /** Companion state (diary, playbooks, emotions, screenshots) kept for the account; null — none yet. */
  extra(account: string): Promise<CloudExtra | null>;
  /** Persist sanitized companion state for the account. */
  saveExtra(account: string, extra: CloudExtra): Promise<void>;
  /** The accounts with a journal. */
  accounts(): Promise<readonly string[]>;
  /** Where the daily keeping's next run starts among the accounts, and where it starts after this one. */
  turn(): Promise<number>;
  setTurn(next: number): Promise<void>;
  /** One more within `limit` a window of `windowMs`; false — the window is full. */
  hit(name: string, limit: number, windowMs: number, now: number): Promise<boolean>;
}

const json = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

const openedOf = (id: string) => Number(id.slice(id.lastIndexOf(':') + 1));

/** The ids past the account's room: the oldest opened. */
const pastRoom = (ids: readonly string[], room: number): readonly string[] => (ids.length <= room ? [] : [...ids].sort((a, b) => openedOf(a) - openedOf(b)).slice(0, ids.length - room));

const pairs = (raw: unknown): readonly (readonly [string, string])[] => {
  if (Array.isArray(raw)) {
    const out: [string, string][] = [];
    for (let i = 0; i + 1 < raw.length; i += 2) if (typeof raw[i] === 'string' && typeof raw[i + 1] === 'string') out.push([raw[i] as string, raw[i + 1] as string]);
    return out;
  }
  if (raw && typeof raw === 'object') return Object.entries(raw as Record<string, unknown>).filter((e): e is [string, string] => typeof e[1] === 'string');
  return [];
};


export function redisJournalStore(call: RedisCall, prefix = JOURNAL_PREFIX, room = KEPT_TRADES): JournalStore {
  const key = (name: string) => `${prefix}${name}`;
  const rand = () => Array.from(globalThis.crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');
  const one = async (account: string, id: string) => {
    const raw = await call(['HGET', key(`t:${account}`), id]);
    return typeof raw === 'string' ? parseKept(json(raw)) : null;
  };
  return {
    async owner(keyHash) {
      const raw = await call(['GET', key(`key:${keyHash}`)]);
      return typeof raw === 'string' && /^0x[0-9a-f]{40}$/.test(raw) ? raw : null;
    },
    async open(keyHash, account) {
      await call(['SET', key(`key:${keyHash}`), account, 'EX', KEY_DAYS * 86_400]);
      await call(['SADD', key('accounts'), account]);
    },
    async all(account) {
      const [light, notes] = await Promise.all([call(['HGETALL', key(`l:${account}`)]), call(['HGETALL', key(`n:${account}`)])]);
      const kept: JournalKept[] = [];
      const barred = new Set<string>();
      for (const [, text] of pairs(light)) {
        const one = readLight(text);
        if (!one) continue;
        kept.push(one.kept);
        if (one.bars) barred.add(one.kept.id);
      }
      const out: Record<string, JournalNote> = {};
      for (const [id, text] of pairs(notes)) {
        const note = parseNote(json(text));
        if (note) out[id] = note;
      }
      return { kept, barred, notes: out };
    },
    one,
    async keep(account, kept) {
      for (const next of kept) {
        const merged = mergeKept(await one(account, next.id), next);
        await call(['EVAL', KEEP_BOTH, 2, key(`t:${account}`), key(`l:${account}`), next.id, JSON.stringify(merged), lightOf(merged)]);
      }
      const count = Number(await call(['HLEN', key(`t:${account}`)]));
      if (count > room) {
        const ids = await call(['HKEYS', key(`t:${account}`)]);
        const drop = pastRoom(Array.isArray(ids) ? ids.filter((i): i is string => typeof i === 'string') : [], room);
        if (drop.length) await call(['EVAL', DROP_BOTH, 2, key(`t:${account}`), key(`l:${account}`), ...drop]);
      }
    },
    async note(account, id, note) {
      if (!note) {
        await call(['HDEL', key(`n:${account}`), id]);
        return true;
      }
      const there = Number(await call(['HEXISTS', key(`n:${account}`), id])) === 1;
      if (!there && Number(await call(['HLEN', key(`n:${account}`)])) >= NOTES_MOST) return false;
      await call(['HSET', key(`n:${account}`), id, JSON.stringify(note)]);
      return true;
    },
    async extra(account) {
      const raw = await call(['GET', key(`x:${account}`)]);
      return typeof raw === 'string' ? parseCloudExtra(json(raw)) : null;
    },
    async saveExtra(account, data) {
      await call(['SET', key(`x:${account}`), JSON.stringify(data)]);
    },
    async accounts() {
      const raw = await call(['SMEMBERS', key('accounts')]);
      return Array.isArray(raw) ? raw.filter((a): a is string => typeof a === 'string' && /^0x[0-9a-f]{40}$/.test(a)).sort() : [];
    },
    async turn() {
      const raw = Number(await call(['GET', key('turn')]));
      return Number.isSafeInteger(raw) && raw >= 0 ? raw : 0;
    },
    async setTurn(next) {
      await call(['SET', key('turn'), String(Math.max(0, Math.floor(next)))]);
    },
    async hit(name, limit, windowMs, now) {
      return Number(await call(['EVAL', HIT_SCRIPT, 1, key(`hit:${name}`), now, windowMs, limit, 1, rand()])) === 1;
    },
  };
}

export function memoryJournalStore(room = KEPT_TRADES): JournalStore {
  const keys = new Map<string, string>();
  const trades = new Map<string, Map<string, string>>();
  const notes = new Map<string, Map<string, string>>();
  const extras = new Map<string, string>();
  const hits = new Map<string, number[]>();
  let turn = 0;
  const of = (m: Map<string, Map<string, string>>, account: string) => {
    let got = m.get(account);
    if (!got) m.set(account, (got = new Map()));
    return got;
  };
  const one = async (account: string, id: string) => {
    const raw = trades.get(account)?.get(id);
    return raw === undefined ? null : parseKept(json(raw));
  };
  return {
    async owner(keyHash) {
      return keys.get(keyHash) ?? null;
    },
    async open(keyHash, account) {
      keys.set(keyHash, account);
      of(trades, account);
    },
    async all(account) {
      const whole = [...(trades.get(account)?.values() ?? [])].map((t) => parseKept(json(t))).filter((k): k is JournalKept => k !== null);
      const out: Record<string, JournalNote> = {};
      for (const [id, text] of notes.get(account) ?? []) {
        const note = parseNote(json(text));
        if (note) out[id] = note;
      }
      return { kept: whole.map(lightKept), barred: new Set(whole.filter(hasBars).map((k) => k.id)), notes: out };
    },
    one,
    async keep(account, kept) {
      const mine = of(trades, account);
      for (const next of kept) mine.set(next.id, JSON.stringify(mergeKept(await one(account, next.id), next)));
      for (const id of pastRoom([...mine.keys()], room)) mine.delete(id);
    },
    async note(account, id, note) {
      if (!note) {
        notes.get(account)?.delete(id);
        return true;
      }
      const mine = of(notes, account);
      if (!mine.has(id) && mine.size >= NOTES_MOST) return false;
      mine.set(id, JSON.stringify(note));
      return true;
    },
    async extra(account) {
      const raw = extras.get(account);
      return raw === undefined ? null : parseCloudExtra(json(raw));
    },
    async saveExtra(account, data) {
      extras.set(account, JSON.stringify(data));
    },
    async accounts() {
      return [...trades.keys()].sort();
    },
    async turn() {
      return turn;
    },
    async setTurn(next) {
      turn = Math.max(0, Math.floor(next));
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

let memory: JournalStore | null = null;

/**
 * The journal's store, only where a deployment names it (`lib/network.ts` `journalStoreSwitchOf`): `RXN_JOURNAL_STORE=on`
 * — the project's Redis; `memory` — this process's memory, off production only (a person's machine). Anything else, and
 * none: the page asks for no signature and the keeping does not run. A preview keeps its own keys apart.
 */
export function journalStoreOf(env: Env = process.env): JournalStore | null {
  const choice = env.RXN_JOURNAL_STORE?.trim().toLowerCase();
  if (choice === 'memory') return env.VERCEL_ENV === 'production' ? null : (memory ??= memoryJournalStore());
  /* Only where a deployment names it: the page may be on without it, and then keeps nothing on RXN's side. */
  if (choice !== 'on') return null;
  const url = (env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL)?.trim();
  const token = (env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN)?.trim();
  if (!url || !token) return null;
  try {
    const where = env.VERCEL_ENV === 'production' ? null : env.VERCEL_ENV?.trim() || 'local';
    return redisJournalStore(upstashTransport(url, token), where ? `${JOURNAL_PREFIX}${where}:` : JOURNAL_PREFIX);
  } catch {
    return null;
  }
}
