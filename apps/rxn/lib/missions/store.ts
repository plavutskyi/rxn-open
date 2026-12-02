/**
 * Where missions live: each wallet's journal of XP, the keys browsers hold, invitations and who invited whom,
 * and which Telegram account stands for which wallet. On rxn.gg it is the project's Upstash Redis (`rxn-store`) under
 * `missions:` — a preview or a machine of one's own on the same database keeps apart under its own name
 * (`missions:<env>:`).
 *
 * Every key under the prefix:
 *
 *   j:<wallet> → list: the wallet's journal, oldest first (JSON entries, `engine/missions.ts`) — only ever pushed to
 *   h:<wallet> → the hash of its last entry, moved only from the one before (`CAS_SCRIPT`): two Verifies at once cannot
 *   both write after the same entry · e:<hash> → an entry by its hash, written before the head moves, so a journal whose
 *   last push was lost is mended from them on the next read · wallets → set of wallets with a journal
 *   k:<sha256 of a key> → the wallet a browser's key opens (PX)
 *   i:<code> → the wallet that invited (PX) · ic:<wallet> → its one live invitation (JSON: code and until; PX)
 *   f → hash: friend → the wallet that invited it and when (`<wallet>|<ms>`; `HSETNX`: a friend is invited once, by one
 *   wallet, for good)
 *   fr:<wallet> → set of its friends
 *   tg → hash: Telegram id → wallet (`HSETNX`: one account, one wallet)
 *   hit:<kind>:<caller> → a sliding window (`HIT_SCRIPT`) · once:<name> → taken once (PX)
 *
 * Only public addresses are kept; a browser's key is kept as its hash, a Telegram account as its number.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { randomBytes } from 'node:crypto';
import { GENESIS, parseXpEntry, type XpEntry } from '../../engine/missions.ts';
import { CAS_SCRIPT, HIT_SCRIPT, upstashTransport, type RedisCall } from '../vendor/rxn-bot/src/redis-store.ts';

type Env = Readonly<Record<string, string | undefined>>;

export const MISSIONS_PREFIX = 'missions:';

export interface MissionsStore {
  /** The wallet's journal, oldest first. */
  journal(wallet: string): Promise<XpEntry[]>;
  /** Every wallet with a journal, in order. */
  wallets(): Promise<readonly string[]>;
  /** Adds an entry after the journal's last: false when another entry came first (`entry.prev` is not the head). */
  append(wallet: string, entry: XpEntry): Promise<boolean>;
  owner(hash: string): Promise<string | null>;
  putKey(hash: string, wallet: string, ms: number): Promise<void>;
  inviteOf(wallet: string): Promise<Readonly<{ code: string; until: number }> | null>;
  putInvite(code: string, wallet: string, until: number, ms: number): Promise<void>;
  inviter(code: string): Promise<string | null>;
  /** The friend's inviter and when it was taken, written once: the one already there wins. */
  bindFriend(friend: string, inviter: string, at: number): Promise<Bound>;
  inviterOf(friend: string): Promise<Bound | null>;
  friends(inviter: string): Promise<readonly string[]>;
  /** The wallet a Telegram account stands for, written once: the one already there wins. */
  bindTelegram(id: string, wallet: string): Promise<string>;
  hit(key: string, limit: number, windowMs: number, now: number): Promise<boolean>;
  once(name: string, ms: number): Promise<boolean>;
}

/** Who invited a friend, and when the friend took it. */
export type Bound = Readonly<{ inviter: string; at: number }>;

const boundOf = (raw: unknown): Bound | null => {
  const m = typeof raw === 'string' ? /^(0x[0-9a-f]{40})\|(\d{1,15})$/.exec(raw) : null;
  return m ? { inviter: m[1]!, at: Number(m[2]) } : null;
};

const parse = (raw: unknown): unknown => {
  if (typeof raw !== 'string' || raw === '') return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
};

/** Entries walked back from the head to mend a journal's lost pushes, at most. */
const MEND_MOST = 32;

export function redisMissionsStore(call: RedisCall, prefix = MISSIONS_PREFIX): MissionsStore {
  const key = (name: string) => `${prefix}${name}`;
  /**
   * The list once per entry: a writer that was only slow pushes its entry after the one who mended its loss pushed it
   * too (`append`), so the same entry may stand twice — the first stands, the copy counts nothing.
   */
  const listed = async (wallet: string): Promise<XpEntry[]> => {
    const raw = await call(['LRANGE', key(`j:${wallet}`), 0, -1]);
    const seen = new Set<string>();
    return (Array.isArray(raw) ? raw : [])
      .map((r) => parseXpEntry(parse(r)))
      .filter((e): e is XpEntry => e !== null && !seen.has(e.hash) && Boolean(seen.add(e.hash)));
  };
  /** The journal as listed, its tail mended from the entries by hash when a push was lost after the head moved. */
  const journal = async (wallet: string): Promise<{ entries: XpEntry[]; missing: XpEntry[] }> => {
    const [entries, head] = await Promise.all([listed(wallet), call(['GET', key(`h:${wallet}`)])]);
    const last = entries.at(-1)?.hash ?? GENESIS;
    if (typeof head !== 'string' || head === '' || head === last) return { entries, missing: [] };
    const missing: XpEntry[] = [];
    let at: string = head;
    for (let i = 0; i < MEND_MOST && at !== last && at !== GENESIS; i++) {
      const e = parseXpEntry(parse(await call(['GET', key(`e:${at}`)])));
      if (!e || e.wallet !== wallet) break;
      missing.unshift(e);
      at = e.prev;
    }
    return at === last ? { entries: [...entries, ...missing], missing } : { entries, missing: [] };
  };
  return {
    async journal(wallet) {
      return (await journal(wallet)).entries;
    },
    async wallets() {
      const v = await call(['SMEMBERS', key('wallets')]);
      return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').sort() : [];
    },
    async append(wallet, entry) {
      const { entries, missing } = await journal(wallet);
      if ((entries.at(-1)?.hash ?? GENESIS) !== entry.prev) return false;
      await call(['SET', key(`e:${entry.hash}`), JSON.stringify(entry), 'NX']);
      const moved = Number(await call(['EVAL', CAS_SCRIPT, 2, key(`h:${wallet}`), key('wallets'), entry.prev === GENESIS ? '' : entry.prev, entry.hash, wallet])) === 1;
      if (!moved) return false;
      // Whoever moves the head pushes what was lost before it, then its own: the list stays the chain's order.
      for (const e of [...missing, entry]) await call(['RPUSH', key(`j:${wallet}`), JSON.stringify(e)]);
      return true;
    },
    async owner(hash) {
      const v = await call(['GET', key(`k:${hash}`)]);
      return typeof v === 'string' && v ? v : null;
    },
    async putKey(hash, wallet, ms) {
      await call(['SET', key(`k:${hash}`), wallet, 'PX', ms]);
    },
    async inviteOf(wallet) {
      const r = parse(await call(['GET', key(`ic:${wallet}`)])) as { code?: unknown; until?: unknown } | null;
      return r && typeof r.code === 'string' && typeof r.until === 'number' ? { code: r.code, until: r.until } : null;
    },
    async putInvite(code, wallet, until, ms) {
      await call(['SET', key(`i:${code}`), wallet, 'PX', ms]);
      await call(['SET', key(`ic:${wallet}`), JSON.stringify({ code, until }), 'PX', ms]);
    },
    async inviter(code) {
      const v = await call(['GET', key(`i:${code}`)]);
      return typeof v === 'string' && v ? v : null;
    },
    async bindFriend(friend, inviter, at) {
      await call(['HSETNX', key('f'), friend, `${inviter}|${Math.floor(at)}`]);
      const bound = boundOf(await call(['HGET', key('f'), friend])) ?? { inviter, at };
      if (bound.inviter === inviter) await call(['SADD', key(`fr:${inviter}`), friend]);
      return bound;
    },
    async inviterOf(friend) {
      return boundOf(await call(['HGET', key('f'), friend]));
    },
    async friends(inviter) {
      const v = await call(['SMEMBERS', key(`fr:${inviter}`)]);
      return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').sort() : [];
    },
    async bindTelegram(id, wallet) {
      await call(['HSETNX', key('tg'), id, wallet]);
      const now = await call(['HGET', key('tg'), id]);
      return typeof now === 'string' && now ? now : wallet;
    },
    async hit(name, limit, windowMs, now) {
      return Number(await call(['EVAL', HIT_SCRIPT, 1, key(`hit:${name}`), now, windowMs, limit, 1, randomBytes(8).toString('hex')])) === 1;
    },
    async once(name, ms) {
      return (await call(['SET', key(`once:${name}`), '1', 'NX', 'PX', ms])) === 'OK';
    },
  };
}

const redisOf = (env: Env, fetchImpl: typeof fetch = fetch): RedisCall | null => {
  const url = (env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL)?.trim();
  const token = (env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN)?.trim();
  if (!url || !token) return null;
  try {
    return upstashTransport(url, token, fetchImpl);
  } catch {
    return null;
  }
};

/** The store of a deployment: the project's Redis, apart for each environment but production; null without one. */
export function redisMissionsStoreOf(env: Env = process.env): MissionsStore | null {
  const redis = redisOf(env);
  return redis ? redisMissionsStore(redis, env.VERCEL_ENV === 'production' ? MISSIONS_PREFIX : `${MISSIONS_PREFIX}${env.VERCEL_ENV?.trim() || 'local'}:`) : null;
}
