/**
 * RXN Assistant's credits and limits: a journal kept only by adding to it, and the balances it
 * adds up to. Its home is its **own** Upstash database (`RXN_AI_REDIS_URL`, `RXN_AI_REDIS_TOKEN`): a break-in elsewhere
 * must not mint credits. Until a deployment names one, it lives in the site's project store under its own prefix
 * (`rxnai:`, `config.ts` `aiPrefixOf`) — every key it writes starts with that prefix, and no other feature's does.
 *
 * A person is known here only by an HMAC of their address with the server's secret (`RXN_AI_SECRET`): a public address
 * hashed plainly would not be anonymous. Credits are kept in tenths — whole numbers, no float drifts.
 *
 * Every action reserves the most it can cost before its first call and settles what it cost after, from Anthropic's
 * `usage`; reservation and settlement are one script each, so two tabs cannot spend the same credit. A reservation that
 * is never settled (a server gone mid-call) lapses by itself after `RESERVE_MS`. An error of Anthropic is charged
 * nothing (`refund` in the journal).
 *
 * Trials: one per wallet, at most `TRIAL_PER_IP` a day per caller's network, a day's ceiling for everyone and a month's
 * ceiling in dollars of what the trials can cost RXN (`RXN_AI_TRIAL_PER_DAY`, `RXN_AI_TRIAL_USD`).
 *
 * `memoryAiStore` is the same in memory: the tests' store, and with `RXN_AI_STORE=memory` a local one (refused on
 * Vercel's production).
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import type { RedisCall } from '../vendor/rxn-bot/src/redis-store.ts';

/**
 * How long a reservation holds. One that is never settled — a server gone mid-answer — is **spent** when it lapses, not
 * given back: the model was paid for, and a way to make an answer free by cutting it short is no way at all.
 */
export const RESERVE_MS = 3 * 60_000;
/** Trials a day from one caller's network (an IP, a /64 of IPv6). */
export const TRIAL_PER_IP = 3;

export type EntryKind = 'trial' | 'spend' | 'refund' | 'purchase';

/** One line of a person's journal: what came in, what an action took and on which model. */
export type Entry = Readonly<{
  at: number;
  kind: EntryKind;
  /** Tenths of a credit: added for a trial or a purchase, taken for a spend; 0 for a refund. */
  tenths: number;
  /** The action's id — the same as in the answer the person saw. */
  id?: string;
  /** What the action was: «quick», «ticket», «check», «deep». */
  action?: string;
  model?: string;
  tokens?: Readonly<{ input: number; cacheRead: number; cacheWrite: number; output: number }>;
  /** What it cost RXN, in micro-dollars. */
  costMicro?: number;
  /** A trial's end. */
  until?: number;
  /** A refund's reason, in a word. */
  reason?: string;
}>;

export type Balance = Readonly<{
  trial: number;
  trialUntil: number | null;
  bought: number;
  reserved: number;
  /** What may be spent now: a live trial, what was bought, less what is held for actions under way. In tenths. */
  available: number;
  trialHad: boolean;
}>;

/** What an answer holds of the day's dollars, in micro-dollars: of everyone's, and of the guests'. */
export type DayHold = { heldMicro?: number; guestHeldMicro?: number };

/** Whether the day's sums with a hold added stay under the ceilings — only the ceilings the hold touches are read. */
export function dayHolds(sums: Readonly<Record<string, number>>, fields: Readonly<DayHold>, caps: Readonly<{ dayMicro: number; guestMicro: number }>): boolean {
  if ((fields.heldMicro ?? 0) > 0 && (sums.costMicro ?? 0) + (sums.heldMicro ?? 0) > caps.dayMicro) return false;
  if ((fields.guestHeldMicro ?? 0) > 0 && (sums.guestCostMicro ?? 0) + (sums.guestHeldMicro ?? 0) > caps.guestMicro) return false;
  return true;
}

export type TrialAsk =Readonly<{ tenths: number; until: number; ipKey: string; costMicro: number; perDay: number; monthMicro: number; now: number }>;
export type TrialResult = 'granted' | 'had' | 'ip' | 'day' | 'month';

export interface AiStore {
  balance(who: string, now: number): Promise<Balance>;
  grantTrial(who: string, ask: TrialAsk): Promise<TrialResult>;
  /** Holds `tenths` for an action: its reservation id, or null when the balance does not cover it. */
  reserve(who: string, tenths: number, now: number): Promise<string | null>;
  /** The action done: the reservation released, what it cost taken (never more than was held), the line written. */
  settle(who: string, reservation: string, entry: Entry): Promise<number>;
  /** The action failed: nothing taken, the reservation released, the refund written. */
  release(who: string, reservation: string, entry: Entry | null): Promise<void>;
  journal(who: string, limit: number): Promise<readonly Entry[]>;
  /** One more of a kind in a window: false — over the limit, not counted. */
  hit(key: string, limit: number, windowMs: number, now: number): Promise<boolean>;
  /** How many of a kind were counted in the window, without counting one. */
  count(key: string, windowMs: number, now: number): Promise<number>;
  /** A pause on a person's tickets (distress, two Guards): until when, or null. */
  pausedUntil(who: string, now: number): Promise<number | null>;
  pause(who: string, until: number, now: number): Promise<void>;
  /** The day's sums for the operator's report: actions, credits taken, cost, trial credits granted, unverified answers. */
  tally(day: string, fields: Readonly<Record<string, number>>): Promise<void>;
  day(day: string): Promise<Readonly<Record<string, number>>>;
  /**
   * Holds an answer's most in the day's sums — `heldMicro`, and `guestHeldMicro` for a guest's or a free answer — only if
   * the day stays under its ceilings with it: the hold and the check are one step, so two answers cannot both take the
   * last of the day. False: over a ceiling, nothing held. A failure of the store holds nothing either. Given back by
   * `tally` with the same fields negated, once the answer is settled.
   */
  holdDay(day: string, fields: Readonly<DayHold>, caps: Readonly<{ dayMicro: number; guestMicro: number }>): Promise<boolean>;
  /** A ticket the Assistant proposed, kept twelve months: its id, time and the ticket's fields. */
  propose(who: string, record: Readonly<Record<string, unknown>>): Promise<void>;
  /** Keeps a one-time value (a sign-in's nonce) for `ttlMs`; false — it is already kept. */
  once(key: string, ttlMs: number, now: number): Promise<boolean>;
  /** Takes a one-time value back: true once, false ever after (or once it lapsed). */
  take(key: string, now: number): Promise<boolean>;
  /** A value kept for a while (a ticket card, for its recalculation), and read back. */
  put(key: string, value: string, ttlMs: number, now: number): Promise<void>;
  get(key: string, now: number): Promise<string | null>;
}

const monthOf = (now: number) => new Date(now).toISOString().slice(0, 7);
const dayOf = (now: number) => new Date(now).toISOString().slice(0, 10);

/** The store in memory — the tests', and a local one. */
export function memoryAiStore(): AiStore & { readonly state: unknown } {
  const accts = new Map<string, { trial: number; trialUntil: number; bought: number; had: boolean; res: Map<string, { tenths: number; until: number }> }>();
  const logs = new Map<string, Entry[]>();
  const counters = new Map<string, number>();
  const hits = new Map<string, number[]>();
  const pauses = new Map<string, number>();
  const days = new Map<string, Record<string, number>>();
  const proposals = new Map<string, Record<string, unknown>[]>();
  const onces = new Map<string, number>();
  const kept = new Map<string, { value: string; until: number }>();
  let n = 0;
  const acct = (who: string) => {
    let a = accts.get(who);
    if (!a) accts.set(who, (a = { trial: 0, trialUntil: 0, bought: 0, had: false, res: new Map() }));
    return a;
  };
  const held = (a: ReturnType<typeof acct>, now: number, who = '') => {
    let sum = 0;
    for (const [id, r] of a.res) {
      if (r.until <= now) {
        a.res.delete(id);
        take(a, r.tenths, now);
        if (who) log(who, { at: now, kind: 'spend', tenths: r.tenths, reason: 'lapsed' });
      } else sum += r.tenths;
    }
    return sum;
  };
  const balanceOf = (a: ReturnType<typeof acct>, now: number, who = ''): Balance => {
    const reserved = held(a, now, who);
    const trial = a.trialUntil > now ? a.trial : 0;
    return { trial, trialUntil: a.had ? a.trialUntil : null, bought: a.bought, reserved, available: Math.max(0, trial + a.bought - reserved), trialHad: a.had };
  };
  function log(who: string, e: Entry) {
    const list = logs.get(who) ?? [];
    list.unshift(e);
    logs.set(who, list);
  }
  function take(a: { trial: number; trialUntil: number; bought: number }, tenths: number, now: number) {
    const fromTrial = a.trialUntil > now ? Math.min(a.trial, tenths) : 0;
    a.trial -= fromTrial;
    a.bought = Math.max(0, a.bought - (tenths - fromTrial));
  }
  return {
    state: { accts, logs },
    async balance(who, now) {
      return balanceOf(acct(who), now, who);
    },
    async grantTrial(who, ask) {
      const a = acct(who);
      if (a.had) return 'had';
      const ipKey = `ip:${ask.ipKey}:${dayOf(ask.now)}`;
      const dayKey = `day:${dayOf(ask.now)}`;
      const monthKey = `month:${monthOf(ask.now)}`;
      if ((counters.get(ipKey) ?? 0) >= TRIAL_PER_IP) return 'ip';
      if ((counters.get(dayKey) ?? 0) >= ask.perDay) return 'day';
      if ((counters.get(monthKey) ?? 0) + ask.costMicro > ask.monthMicro) return 'month';
      counters.set(ipKey, (counters.get(ipKey) ?? 0) + 1);
      counters.set(dayKey, (counters.get(dayKey) ?? 0) + 1);
      counters.set(monthKey, (counters.get(monthKey) ?? 0) + ask.costMicro);
      Object.assign(a, { trial: ask.tenths, trialUntil: ask.until, had: true });
      log(who, { at: ask.now, kind: 'trial', tenths: ask.tenths, until: ask.until });
      return 'granted';
    },
    async reserve(who, tenths, now) {
      const a = acct(who);
      if (balanceOf(a, now, who).available < tenths) return null;
      const id = `r${++n}`;
      a.res.set(id, { tenths, until: now + RESERVE_MS });
      return id;
    },
    async settle(who, reservation, entry) {
      const a = acct(who);
      const r = a.res.get(reservation);
      a.res.delete(reservation);
      const tenths = Math.min(entry.tenths, r?.tenths ?? 0);
      take(a, tenths, entry.at);
      log(who, { ...entry, tenths });
      return tenths;
    },
    async release(who, reservation, entry) {
      acct(who).res.delete(reservation);
      if (entry) log(who, { ...entry, tenths: 0 });
    },
    async journal(who, limit) {
      return (logs.get(who) ?? []).slice(0, limit);
    },
    async hit(key, limit, windowMs, now) {
      const list = (hits.get(key) ?? []).filter((t) => t > now - windowMs);
      if (list.length >= limit) {
        hits.set(key, list);
        return false;
      }
      list.push(now);
      hits.set(key, list);
      return true;
    },
    async count(key, windowMs, now) {
      return (hits.get(key) ?? []).filter((t) => t > now - windowMs).length;
    },
    async pausedUntil(who, now) {
      const until = pauses.get(who) ?? 0;
      return until > now ? until : null;
    },
    async pause(who, until) {
      pauses.set(who, Math.max(until, pauses.get(who) ?? 0));
    },
    async tally(day, fields) {
      const d = days.get(day) ?? {};
      for (const [k, v] of Object.entries(fields)) d[k] = (d[k] ?? 0) + v;
      days.set(day, d);
    },
    async day(day) {
      return { ...(days.get(day) ?? {}) };
    },
    async holdDay(day, fields, caps) {
      const d = days.get(day) ?? {};
      const next = { ...d };
      for (const [k, v] of Object.entries(fields)) if (v) next[k] = (next[k] ?? 0) + Math.round(v);
      if (!dayHolds(next, fields, caps)) return false;
      days.set(day, next);
      return true;
    },
    async propose(who, record) {
      const list = proposals.get(who) ?? [];
      list.unshift(record);
      proposals.set(who, list);
    },
    async once(key, ttlMs, now) {
      const until = onces.get(key) ?? 0;
      if (until > now) return false;
      onces.set(key, now + ttlMs);
      return true;
    },
    async take(key, now) {
      const until = onces.get(key) ?? 0;
      onces.delete(key);
      return until > now;
    },
    async put(key, value, ttlMs, now) {
      kept.set(key, { value, until: now + ttlMs });
    },
    async get(key, now) {
      const v = kept.get(key);
      return v && v.until > now ? v.value : null;
    },
  };
}

/* ------------------------------------------------------------- Upstash -- */

export const AI_PREFIX = 'rxnai:';

/** KEYS: account, reservations, journal · ARGV: now. The balance, as {trial, trialUntil, bought, reserved, had} in a list. */
const BALANCE_LUA = `-- rxnai:balance
local function lapse(now, keys)
  local res = redis.call('HGETALL', keys[2])
  local held, gone = 0, 0
  for i = 1, #res, 2 do
    local t, u = string.match(res[i + 1], '^(%d+):(%d+)$')
    if tonumber(u) <= now then
      redis.call('HDEL', keys[2], res[i])
      gone = gone + tonumber(t)
    else held = held + tonumber(t) end
  end
  if gone > 0 then
    local a = redis.call('HMGET', keys[1], 'trial', 'trialUntil', 'bought')
    local trial = tonumber(a[1]) or 0
    local fromTrial = 0
    if (tonumber(a[2]) or 0) > now then fromTrial = math.min(trial, gone) end
    redis.call('HSET', keys[1], 'trial', trial - fromTrial, 'bought', math.max(0, (tonumber(a[3]) or 0) - (gone - fromTrial)))
    redis.call('LPUSH', keys[3], '{"at":' .. now .. ',"kind":"spend","tenths":' .. gone .. ',"reason":"lapsed"}')
    redis.call('LTRIM', keys[3], 0, 999)
    redis.call('PEXPIRE', keys[3], 63072000000)
  end
  return held
end
local now = tonumber(ARGV[1])
local held = lapse(now, KEYS)
local a = redis.call('HMGET', KEYS[1], 'trial', 'trialUntil', 'bought', 'had')
return { tonumber(a[1]) or 0, tonumber(a[2]) or 0, tonumber(a[3]) or 0, held, tonumber(a[4]) or 0 }`;

/** KEYS: account, reservations, journal · ARGV: now, tenths, id, until. 1 — held; 0 — short. */
const RESERVE_LUA = `-- rxnai:reserve
local function lapse(now, keys)
  local res = redis.call('HGETALL', keys[2])
  local held, gone = 0, 0
  for i = 1, #res, 2 do
    local t, u = string.match(res[i + 1], '^(%d+):(%d+)$')
    if tonumber(u) <= now then
      redis.call('HDEL', keys[2], res[i])
      gone = gone + tonumber(t)
    else held = held + tonumber(t) end
  end
  if gone > 0 then
    local a = redis.call('HMGET', keys[1], 'trial', 'trialUntil', 'bought')
    local trial = tonumber(a[1]) or 0
    local fromTrial = 0
    if (tonumber(a[2]) or 0) > now then fromTrial = math.min(trial, gone) end
    redis.call('HSET', keys[1], 'trial', trial - fromTrial, 'bought', math.max(0, (tonumber(a[3]) or 0) - (gone - fromTrial)))
    redis.call('LPUSH', keys[3], '{"at":' .. now .. ',"kind":"spend","tenths":' .. gone .. ',"reason":"lapsed"}')
    redis.call('LTRIM', keys[3], 0, 999)
    redis.call('PEXPIRE', keys[3], 63072000000)
  end
  return held
end
local now = tonumber(ARGV[1])
local held = lapse(now, KEYS)
local a = redis.call('HMGET', KEYS[1], 'trial', 'trialUntil', 'bought')
local trial = 0
if (tonumber(a[2]) or 0) > now then trial = tonumber(a[1]) or 0 end
if trial + (tonumber(a[3]) or 0) - held < tonumber(ARGV[2]) then return 0 end
redis.call('HSET', KEYS[2], ARGV[3], ARGV[2] .. ':' .. ARGV[4])
redis.call('PEXPIRE', KEYS[2], 604800000)
return 1`;

/** KEYS: account, reservations, journal · ARGV: now, id, tenths, entry JSON (with «TENTHS» for what was taken). Takes the trial first. */
const SETTLE_LUA = `-- rxnai:settle
local now = tonumber(ARGV[1])
local r = redis.call('HGET', KEYS[2], ARGV[2])
redis.call('HDEL', KEYS[2], ARGV[2])
local heldT = 0
if r then heldT = tonumber(string.match(r, '^(%d+):')) or 0 end
local want = math.min(tonumber(ARGV[3]), heldT)
local a = redis.call('HMGET', KEYS[1], 'trial', 'trialUntil', 'bought')
local trial = tonumber(a[1]) or 0
local fromTrial = 0
if (tonumber(a[2]) or 0) > now then fromTrial = math.min(trial, want) end
local bought = math.max(0, (tonumber(a[3]) or 0) - (want - fromTrial))
redis.call('HSET', KEYS[1], 'trial', trial - fromTrial, 'bought', bought)
redis.call('LPUSH', KEYS[3], (string.gsub(ARGV[4], '"TENTHS"', tostring(want))))
redis.call('LTRIM', KEYS[3], 0, 999)
redis.call('PEXPIRE', KEYS[3], 63072000000)
return want`;

/** KEYS: account, journal, ip, day, month · ARGV: now, tenths, until, perIp, perDay, costMicro, monthMicro, entry JSON. */
const TRIAL_LUA = `-- rxnai:trial
if redis.call('HGET', KEYS[1], 'had') == '1' then return 'had' end
if (tonumber(redis.call('GET', KEYS[3])) or 0) >= tonumber(ARGV[4]) then return 'ip' end
if (tonumber(redis.call('GET', KEYS[4])) or 0) >= tonumber(ARGV[5]) then return 'day' end
if (tonumber(redis.call('GET', KEYS[5])) or 0) + tonumber(ARGV[6]) > tonumber(ARGV[7]) then return 'month' end
redis.call('INCR', KEYS[3]); redis.call('PEXPIRE', KEYS[3], 172800000)
redis.call('INCR', KEYS[4]); redis.call('PEXPIRE', KEYS[4], 172800000)
redis.call('INCRBY', KEYS[5], tonumber(ARGV[6])); redis.call('PEXPIRE', KEYS[5], 5356800000)
redis.call('HSET', KEYS[1], 'trial', ARGV[2], 'trialUntil', ARGV[3], 'had', '1')
redis.call('LPUSH', KEYS[2], ARGV[8])
redis.call('LTRIM', KEYS[2], 0, 999)
redis.call('PEXPIRE', KEYS[2], 63072000000)
return 'granted'`;

/** KEYS: window · ARGV: now, window, limit, id. 1 — counted; 0 — over. */
const HIT_LUA = `-- rxnai:hit
local now = tonumber(ARGV[1])
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', now - tonumber(ARGV[2]))
if redis.call('ZCARD', KEYS[1]) >= tonumber(ARGV[3]) then return 0 end
redis.call('ZADD', KEYS[1], now, ARGV[4])
redis.call('PEXPIRE', KEYS[1], tonumber(ARGV[2]))
return 1`;

/**
 * KEYS: the day's sums · ARGV: dayMicro, guestMicro, then field, by pairs (heldMicro, guestHeldMicro). 1 — held; 0 — a
 * ceiling it touches would be passed, and nothing is held. The same rule as `dayHolds`.
 */
const HOLD_LUA = `-- rxnai:hold
local add = {}
for i = 3, #ARGV, 2 do add[ARGV[i]] = tonumber(ARGV[i + 1]) end
local s = redis.call('HMGET', KEYS[1], 'costMicro', 'heldMicro', 'guestCostMicro', 'guestHeldMicro')
local cost, held, gcost, gheld = tonumber(s[1]) or 0, tonumber(s[2]) or 0, tonumber(s[3]) or 0, tonumber(s[4]) or 0
local h, g = add['heldMicro'] or 0, add['guestHeldMicro'] or 0
if h > 0 and cost + held + h > tonumber(ARGV[1]) then return 0 end
if g > 0 and gcost + gheld + g > tonumber(ARGV[2]) then return 0 end
for f, by in pairs(add) do redis.call('HINCRBY', KEYS[1], f, by) end
redis.call('PEXPIRE', KEYS[1], 34560000000)
return 1`;

export function redisAiStore(call: RedisCall, random: (n: number) => Uint8Array = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n)), prefix = AI_PREFIX): AiStore {
  const k = (name: string) => `${prefix}${name}`;
  const acctKey = (who: string) => k(`acct:${who}`);
  const resKey = (who: string) => k(`res:${who}`);
  const logKey = (who: string) => k(`log:${who}`);
  const idOf = () => Array.from(random(8), (b) => b.toString(16).padStart(2, '0')).join('');
  const eval_ = (script: string, keys: readonly string[], args: readonly (string | number)[]) => call(['EVAL', script, keys.length, ...keys, ...args]);
  return {
    async balance(who, now) {
      const [trial, trialUntil, bought, reserved, had] = ((await eval_(BALANCE_LUA, [acctKey(who), resKey(who), logKey(who)], [now])) as number[]).map(Number);
      const live = trialUntil! > now ? trial! : 0;
      return { trial: live, trialUntil: had ? trialUntil! : null, bought: bought!, reserved: reserved!, available: Math.max(0, live + bought! - reserved!), trialHad: had === 1 };
    },
    async grantTrial(who, ask) {
      const entry: Entry = { at: ask.now, kind: 'trial', tenths: ask.tenths, until: ask.until };
      const out = await eval_(TRIAL_LUA, [acctKey(who), logKey(who), k(`trial:ip:${ask.ipKey}:${dayOf(ask.now)}`), k(`trial:day:${dayOf(ask.now)}`), k(`trial:month:${monthOf(ask.now)}`)], [ask.now, ask.tenths, ask.until, TRIAL_PER_IP, ask.perDay, ask.costMicro, ask.monthMicro, JSON.stringify(entry)]);
      return (['granted', 'had', 'ip', 'day', 'month'].includes(String(out)) ? String(out) : 'day') as TrialResult;
    },
    async reserve(who, tenths, now) {
      const id = idOf();
      const ok = Number(await eval_(RESERVE_LUA, [acctKey(who), resKey(who), logKey(who)], [now, Math.ceil(tenths), id, now + RESERVE_MS]));
      return ok === 1 ? id : null;
    },
    async settle(who, reservation, entry) {
      return Number(await eval_(SETTLE_LUA, [acctKey(who), resKey(who), logKey(who)], [entry.at, reservation, Math.ceil(entry.tenths), JSON.stringify({ ...entry, tenths: 'TENTHS' })])) || 0;
    },
    async release(who, reservation, entry) {
      await call(['HDEL', resKey(who), reservation]);
      if (entry) await call(['LPUSH', logKey(who), JSON.stringify({ ...entry, tenths: 0 })]);
      if (entry) await call(['LTRIM', logKey(who), '0', '999']);
      if (entry) await call(['PEXPIRE', logKey(who), '63072000000']);
    },
    async journal(who, limit) {
      const raw = ((await call(['LRANGE', logKey(who), 0, Math.max(0, limit - 1)])) as string[] | null) ?? [];
      return raw.flatMap((line) => {
        try {
          return [JSON.parse(line) as Entry];
        } catch {
          return [];
        }
      });
    },
    async hit(key, limit, windowMs, now) {
      return Number(await eval_(HIT_LUA, [k(`hit:${key}`)], [now, windowMs, limit, `${now}:${idOf()}`])) === 1;
    },
    async count(key, windowMs, now) {
      return Number(await call(['ZCOUNT', k(`hit:${key}`), now - windowMs + 1, '+inf'])) || 0;
    },
    async pausedUntil(who, now) {
      const until = Number(await call(['GET', k(`pause:${who}`)])) || 0;
      return until > now ? until : null;
    },
    async pause(who, until, now) {
      const current = Number(await call(['GET', k(`pause:${who}`)])) || 0;
      if (until > current) await call(['SET', k(`pause:${who}`), until, 'PX', Math.max(1, until - now)]);
    },
    async tally(day, fields) {
      for (const [field, by] of Object.entries(fields)) if (by) await call(['HINCRBY', k(`day:${day}`), field, Math.round(by)]);
      await call(['PEXPIRE', k(`day:${day}`), 400 * 86_400_000]);
    },
    async day(day) {
      const raw = await call(['HGETALL', k(`day:${day}`)]);
      const pairs = Array.isArray(raw) ? (raw as string[]) : raw && typeof raw === 'object' ? Object.entries(raw as Record<string, string>).flat() : [];
      const out: Record<string, number> = {};
      for (let i = 0; i + 1 < pairs.length; i += 2) out[String(pairs[i])] = Number(pairs[i + 1]) || 0;
      return out;
    },
    async holdDay(day, fields, caps) {
      const pairs = Object.entries(fields).filter(([, v]) => v).flatMap(([k, v]) => [k, Math.round(v!)]);
      if (!pairs.length) return true;
      return Number(await eval_(HOLD_LUA, [k(`day:${day}`)], [caps.dayMicro, caps.guestMicro, ...pairs])) === 1;
    },
    async propose(who, record) {
      /* One key a month: a month's proposals lapse together, twelve months after it. */
      const month = new Date(Number(record.at) || Date.now()).toISOString().slice(0, 7);
      await call(['LPUSH', k(`prop:${who}:${month}`), JSON.stringify(record)]);
      /* Fixed at the month's end plus twelve months — the same moment for every push, never pushed further. */
      const at = new Date(`${month}-01T00:00:00Z`);
      at.setUTCMonth(at.getUTCMonth() + 13);
      await call(['PEXPIREAT', k(`prop:${who}:${month}`), at.getTime()]);
    },
    async once(key, ttlMs) {
      return (await call(['SET', k(`once:${key}`), '1', 'NX', 'PX', Math.max(1, Math.round(ttlMs))])) === 'OK';
    },
    async take(key) {
      return (await call(['GETDEL', k(`once:${key}`)])) !== null;
    },
    async put(key, value, ttlMs) {
      await call(['SET', k(`kept:${key}`), value, 'PX', Math.max(1, Math.round(ttlMs))]);
    },
    async get(key) {
      const v = await call(['GET', k(`kept:${key}`)]);
      return typeof v === 'string' ? v : null;
    },
  };
}
