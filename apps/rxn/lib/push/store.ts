/**
 * Where RXN's push keeps what browsers asked it to watch: one row a browser — its push subscription, the
 * account, the price alerts, the device's zone and language — and one record an account of what the watch last read of
 * it. On rxn.gg it is the project's Upstash Redis (`rxn-store`, the partners' own) under `rxn:push:` — a preview or a
 * machine of one's own under its own prefix — as the site's other stores are (`lib/partners/store.ts`).
 *
 * - **A row** — `row:<id>`, the id a hash of the endpoint; every id in the hash `seats` with its seat (`seatOf`: when it
 *   goes, its account, its network), written with the row in the same script every time. A row goes by itself
 *   `PUSH_LIMITS.rowTtlDays` after its last renewal (`lifeOf`), in Redis and in memory alike: `seen`, the browser's last
 *   word — a page renews its row on each visit with notifications on, push saying one of its alerts does not (`said`) —
 *   or `held`, the watch's last read of a position of its account (`hold`, once a day at most), up to
 *   `PUSH_LIMITS.heldRowDays` after the browser's last word: a person who keeps a position and RXN closed is not dropped
 *   for not visiting. One whose push service says it is done for (`GONE` of `webpush.ts`), whose key no message can be
 *   encrypted for (`UNSEALABLE`), or whose push service refuses it 400, 401 or 413 (`REFUSED`) while not refusing most
 *   of the people with an account a run reached (`watch.ts`), the watch removes (`remove`); notifications off on the
 *   device removes it. A row is written only as it was read (`SWAP_SCRIPT`, `KEEP_SCRIPT`): a browser's word and the
 *   watch's never undo each other.
 * - **Room** — what the watch can really read a minute (`limits.ts`): at most `accounts` accounts, `rows` in all,
 *   `rowsPerAccount` browsers of one account from one line (`by`, the salted hash of `/api/push` `callerOf` `seat`: a
 *   stranger's network fills only its own room for an account, never the person's), and no new account while the
 *   last run could not read an account's own perps due or one HIP-3 venue of every account holding one (`load`).
 *   What an account holds costs no room: each has the same share of a minute. Past any of them a new browser or a new
 *   account is refused, never an old one dropped; a row already kept always renews. The room is counted over the seats
 *   and the row kept in one script (`KEEP_SCRIPT`, with the network's day of new browsers; in memory, with nothing
 *   awaited between): asks made at once never pass the ceiling between them, and none waits on another — no lock. A
 *   save is two requests to Redis however full push is. `/api/push` also counts each caller (`hit`, by a hash of the
 *   internet address).
 * - **What the watch read** — `account:<address>`: the positions, when each HIP-3 venue was last read, which armed
 *   rule is spent, what was told, the fills still owed, what the last fills answer weighed, the Guard's notes read and
 *   not delivered yet (`GuardNote`) and, for every note out, the browsers it reached (`reached`): each browser of an
 *   account gets its own. Only the watch writes it, under its own lock; it goes `rowTtlDays` after the last read, in
 *   memory too.
 *
 * The store keeps no secret: a push endpoint and its keys are what the browser hands any site it subscribes to, an
 * address and its prices are public. What it keeps, for how long and how it goes is in RXN's privacy policy
 * (`lib/legal/text/*.ts`, «Push notifications»).
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { createHash, randomBytes } from 'node:crypto';
import { HIT_SCRIPT, type RedisCall } from '../vendor/rxn-bot/src/redis-store.ts';
import type { PriceAlert } from '../pwa/notes.ts';
import { HELD_ROW_MS, PUSH_LIMITS, ROW_TTL_MS } from './limits.ts';
import type { PushSubscriptionData, PushWatch } from './subscription.ts';
import type { PushLang } from './words.ts';

/** Price alerts a row remembers as said by push, for its browser to drop when it next tells the server. */
const SAID_KEEP = 40;
/** What the watch remembers it told an account: Guard orders, calendar events. */
const TOLD_KEEP = 200;
/** Values read in one request. */
const CHUNK = 100;
/** A row's renewal by the watch (`hold`) is written once a day at most. */
const HOLD_EVERY_MS = 86_400_000;

export type PushRow = Readonly<{
  id: string;
  subscription: PushSubscriptionData;
  /** The account whose Guard, positions and funding are watched; null — prices only. */
  address: string | null;
  prices: readonly PriceAlert[];
  /** The device's zone, for the Monitor's quiet hours; null — UTC. */
  zone: string | null;
  /** The page's language, for the words of each notification; null (a row from before) — English. */
  lang?: PushLang | null;
  /** The kinds this browser takes by push (the notifications screen); null or absent — every kind. */
  kinds?: readonly string[] | null;
  /** Price alerts push has said: the browser drops them (`/api/push` answers with them). */
  said: readonly string[];
  /** First kept, last told by the browser: the row lives `rowTtlDays` from `seen` — or from `held`, when later. */
  at: number;
  seen: number;
  /** The watch's last read of a position of the account for this row (`hold`); null or absent — none yet. */
  held?: number | null;
  /**
   * The network that last told it (`/api/push` `callerOf`: a salted hash, never the address): the browsers of one account
   * are counted per network. Null — a row from before, or one kept with no caller (a test, the probe).
   */
  by?: string | null;
}>;

/** A position as the watch compares one read with the next. */
export type Held = Readonly<{ coin: string; side: 'long' | 'short'; size: number }>;

/**
 * Fills the watch still has to read: positions that shrank between two reads, and the time between them — `from` the
 * earlier read, `to` the moment the later one answered. Kept until read, for an hour at most (`watch.ts`).
 */
export type Owed = Readonly<{ held: readonly Held[]; from: number; to: number }>;

export type AccountWatch = Readonly<{
  address: string;
  /** When the watch last read the account; null — never. */
  readAt: number | null;
  /** When every dex was last looked at for a position (the dexes it holds are read every time). */
  sweptAt: number | null;
  /** The HIP-3 dexes it held a position on at the last read. */
  dexes: readonly string[];
  /** When each of them was last read (step 1 reads them in turn); absent (a record from before) — at `readAt`. */
  venues?: Readonly<Record<string, number>>;
  /** Its positions as last read — on a venue not read this minute, as that venue was last read. */
  positions: readonly Held[];
  /** `coin:side` → armed: a rule says once per crossing, again after it is back under its line. */
  risk: Readonly<Record<string, boolean>>;
  funding: Readonly<Record<string, boolean>>;
  /** What was told already: `guard:<oid>`, `event:<key>`. */
  told: readonly string[];
  /** Fills not read yet where a position shrank; none (or absent, a record from before) — nothing owed. */
  owed?: Owed | null;
  /** What the account's last fills answer weighed. */
  fillsCost?: number;
  /**
   * When its last fills answer came; absent — never. An account waits for its next answer from this or from when its
   * fills were first owed, whichever is later (`limits.ts`, step 2): answered, it goes behind every account waiting longer
   * — whether or not the Guard it brought reached anyone.
   */
  fillsAt?: number;
  /** The Guard's notes read from its fills and not delivered yet to every browser (`GuardNote`); none (or absent) — none waiting. */
  guards?: readonly GuardNote[];
  /**
   * A note out and not delivered yet to every browser of the account → the rows it reached: `guard:<oid>`,
   * `event:<key>`, `risk:<coin>:<side>`, `funding:<coin>:<side>`. Each browser gets its own — a stranger's browser on the
   * same public address that took a note never counts for the person's that did not; a row reached is not sent it again.
   * None (or absent, a record from before) — nothing out.
   */
  reached?: Readonly<Record<string, readonly string[]>>;
}>;

/**
 * A Guard's note read from its fills that has not reached every browser of the account yet (`watch.ts`, `reached`): sent
 * again every run to those it did not reach, from what was read — its fills never read again, so it takes no place in
 * the fills' queue — for an hour from the read (`FILLS_BACK_MS`), then dropped and logged (`guard-dropped`).
 */
export type GuardNote = Readonly<{ oid: number; coin: string; side: 'long' | 'short'; size: number; price: number; pnl: number; at: number }>;

/**
 * What the last run of the watch could do: what `save` measures room by, and the admin's signal. `heldWaiting` —
 * accounts whose own perps were due and not read; `roundsWaiting` — accounts holding a HIP-3 position none of whose
 * venues was read that minute (each has room for one a minute: `limits.ts`); `venuesWaiting` — HIP-3 venues not read
 * that minute, read in turn (a sign, not a refusal).
 */
export type Load = Readonly<{ at: number; held: number; heldWaiting: number; roundsWaiting?: number; venuesWaiting?: number }>;

/** What a run did, in figures: browsers kept and accounts among them, those holding a position, accounts read, the weight spent, messages sent and not delivered, rows removed, notes left for the next run. */
export type PushCounts = Readonly<{ rows: number; accounts: number; held: number; read: number; weight: number; sent: number; failed: number; gone: number; deferred: number }>;

/**
 * Why a run is behind, as data: the admin says it in its own words. A part with nothing to say is zero, null or empty;
 * a run with nothing to say at all has no `behind`.
 *
 * - `limited` — Hyperliquid answered «too many» (429): accounts of step 1 and accounts holding HIP-3 left unread. Then
 *   the three below are zero: the run stopped reading, and that one reason says why.
 * - `heldWaiting`, `firstWaiting`, `roundsWaiting` — the weight spent: accounts with a position that waited a minute,
 *   new accounts not read yet, accounts holding HIP-3 with none of their venues read this minute. While any of these
 *   or `limited` holds, no new account is taken.
 * - `full` — as many accounts as push takes: no new one.
 * - `venuesWaiting` — HIP-3 venues waiting their turn, one an account a minute; `fillsWaiting` — accounts whose fills
 *   wait their turn, the Guard saying so within `guardMinutes` of the fill (on HIP-3, after its venue's turn).
 * - `dropped` — accounts whose owed fills were dropped unread, older than an hour; `guardsDropped` — accounts whose
 *   Guard's note reached not every browser within the hour, dropped.
 * - `refused` — push services that refused the request for most of the people with an account, by status: every row
 *   stays (`refusalOf`).
 * - `late` — notes that did not go within the minute: the next run's.
 */
export type PushBehind = Readonly<{
  limited: Readonly<{ accounts: number; hip3: number }> | null;
  heldWaiting: number;
  firstWaiting: number;
  roundsWaiting: number;
  full: Readonly<{ accounts: number; of: number }> | null;
  venuesWaiting: number;
  fillsWaiting: number;
  guardMinutes: number;
  dropped: number;
  guardsDropped: number;
  refused: readonly Readonly<{ status: number; people: number; of: number }>[];
  late: number;
}>;

/** The last run, as rxn.gg/admin shows it beside the other jobs: what it did, why it is behind — or why it failed. */
export type PushRun = Readonly<{ at: number; ok: boolean; counts: PushCounts | null; behind: PushBehind | null; failed?: string }>;

/** Why a browser is not kept: no room for another browser or account; too many browsers of this account from this network; its network's day is spent. */
export type Refusal = 'full' | 'account' | 'busy';

export type Saved = Readonly<{ ok: true; said: readonly string[] } | { ok: false; why: Refusal }>;

/**
 * Who asks, for `save`: `caller` — the network (`/api/push` `callerOf`, a salted hash) the browsers of an account are
 * counted by; `day` — the network's new browsers a day (`hit` under `name`): a new browser takes one only once it has
 * room, in the same step that keeps it, so a browser refused for room never spends its network's day.
 */
export type SaveFrom = Readonly<{ caller?: string | null; day?: Readonly<{ name: string; limit: number; windowMs: number }> | null }>;

/** A row the watch read a position for: it lives on from `now` (`hold`) — written once a day at most. */
export const holdOf = (row: PushRow, now: number): PushRow | null => (row.held != null && now - row.held < HOLD_EVERY_MS ? null : { ...row, held: now });

export interface PushStore {
  /**
   * Keeps one browser's subscription and what it watches. An address left out keeps the one kept — a page that knows no
   * account does not forget it; notifications off (`remove`) does. Price alerts push said already are not taken back;
   * the answer names them, so the browser drops them too. With `previous` — the browser renewed its subscription (the
   * worker sends only the two endpoints): the new row takes the old row's account, alerts, zone and language, and the
   * old row goes. A new browser, or a new account for one, only while there is room (`roomFor`), counted with `from` and
   * kept in one step (`KEEP_SCRIPT`; in memory, with nothing awaited between): asks made at once never pass the ceiling
   * between them, and none waits on another.
   */
  save(watch: PushWatch, now: number, from?: SaveFrom): Promise<Saved>;
  /** Forgets one browser. */
  remove(endpoint: string): Promise<void>;
  /** Every browser kept. */
  rows(): Promise<readonly PushRow[]>;
  /** Push said these price alerts of a row: they leave its alerts and join `said` — the row's life as it was. */
  said(id: string, alerts: readonly string[], now: number): Promise<void>;
  /** The watch read a position of these rows' account: each lives on from `now` (`holdOf`, once a day at most). */
  hold(ids: readonly string[], now: number): Promise<void>;
  /** What the watch read of these accounts, in the order asked — a few requests, not one an account. */
  accounts(addresses: readonly string[]): Promise<readonly (AccountWatch | null)[]>;
  putAccount(watch: AccountWatch): Promise<void>;
  /** A small value with a lifetime (the list of dexes, the load, the last run). */
  get(name: string): Promise<string | null>;
  set(name: string, value: string, ttlMs: number): Promise<void>;
  /** False once `limit` were taken under `name` within the window. */
  hit(name: string, limit: number, windowMs: number, now: number): Promise<boolean>;
  /** One watch at a time: a token, or null while another holds it. */
  lock(ttlMs: number): Promise<string | null>;
  unlock(token: string): Promise<void>;
}

/** A row's id: the endpoint's hash, so the key never carries the endpoint. */
export const rowId = (endpoint: string): string => createHash('sha256').update(endpoint).digest('base64url').slice(0, 22);

/**
 * When a row goes by itself: `rowTtlDays` after the browser's last word, or after the watch's last read of a position
 * for it — that up to `heldRowDays` after the browser's last word.
 */
export const lifeOf = (row: PushRow): number => Math.max(row.seen + ROW_TTL_MS, Math.min((row.held ?? 0) + ROW_TTL_MS, row.seen + HELD_ROW_MS));

/**
 * A row's seat in `seats` (the hash the room is counted from): `<life>|<address>|<by>` — when it goes by itself
 * (`lifeOf`), its account ('' — prices only) and its network ('' — none). Written with the row, in the same script,
 * every time: the seats are what the rows are.
 */
export const seatOf = (row: PushRow): string => `${lifeOf(row)}|${row.address ?? ''}|${row.by ?? ''}`;

/**
 * KEYS: the row, the seats · ARGV: what it was when read ('' — none), what it is now, its life left in milliseconds,
 * its id, its seat. 1 — written; 0 — someone wrote it since: read it again.
 */
export const SWAP_SCRIPT = `-- rxnpush:swap
local cur = redis.call('GET', KEYS[1])
if cur == false then cur = '' end
if cur ~= ARGV[1] then return 0 end
redis.call('SET', KEYS[1], ARGV[2], 'PX', ARGV[3])
redis.call('HSET', KEYS[2], ARGV[4], ARGV[5])
return 1`;

/**
 * Counts the room and keeps the row in one step — Redis runs a script whole, so asks made at once never pass the
 * ceiling between them and none waits on another (no lock). `roomFor` in Lua, over the seats, every key declared.
 *
 * KEYS: the row, the row it renews (the row again when none), the seats, the load, the network's day (only when counted).
 * ARGV: 1 the row as read ('' — none), 2 the renewed row as read, 3 the row now, 4 its id, 5 the renewed id ('' — none),
 * 6 its life left in ms, 7 its seat, 8 now, 9 the room it takes ('' — none, `new` — a new browser, `room` — a new
 * account or a renewed one), 10 its account, 11 the account it was kept for, 12 its network, 13 `rows`,
 * 14 `rowsPerAccount`, 15 `accounts`, 16 the day's limit ('' — not counted), 17 the day's window in ms, 18 a mark.
 * `ok`; `again` — someone wrote either row since it was read; `full`, `account`, `busy` — refused, nothing written.
 */
export const KEEP_SCRIPT = `-- rxnpush:keep
local cur = redis.call('GET', KEYS[1])
if cur == false then cur = '' end
if cur ~= ARGV[1] then return 'again' end
local renewed = ARGV[5]
if renewed ~= '' and cur == '' then
  local was = redis.call('GET', KEYS[2])
  if was == false then was = '' end
  if was ~= ARGV[2] then return 'again' end
end
local now = tonumber(ARGV[8])
if ARGV[9] ~= '' then
  local id, address, network = ARGV[4], ARGV[10], ARGV[12]
  local others, mine, count, accounts = 0, 0, 0, {}
  local seats = redis.call('HGETALL', KEYS[3])
  for i = 1, #seats, 2 do
    local sid = seats[i]
    local life, a, by = string.match(seats[i + 1], '^(%d+)|([^|]*)|(.*)$')
    if life ~= nil and tonumber(life) > now and sid ~= id and sid ~= renewed then
      others = others + 1
      if a ~= '' then
        if accounts[a] == nil then
          accounts[a] = true
          count = count + 1
        end
        if a == address and by == network then mine = mine + 1 end
      end
    end
  end
  if ARGV[9] == 'new' and others >= tonumber(ARGV[13]) then return 'full' end
  if address ~= '' and address ~= ARGV[11] then
    if mine >= tonumber(ARGV[14]) then return 'account' end
    if accounts[address] == nil then
      if count >= tonumber(ARGV[15]) then return 'full' end
      local load = redis.call('GET', KEYS[4])
      if load then
        local held = tonumber(string.match(load, '"heldWaiting":(%d+)') or '0')
        local rounds = tonumber(string.match(load, '"roundsWaiting":(%d+)') or '0')
        if held > 0 or rounds > 0 then return 'full' end
      end
    end
  end
end
if ARGV[16] ~= '' then
  local window = tonumber(ARGV[17])
  redis.call('ZREMRANGEBYSCORE', KEYS[5], '-inf', now - window)
  local used = 0
  for _, member in ipairs(redis.call('ZRANGE', KEYS[5], 0, -1)) do
    used = used + (tonumber(string.match(member, '^(%d+):')) or 0)
  end
  if used + 1 > tonumber(ARGV[16]) then return 'busy' end
  redis.call('ZADD', KEYS[5], now, '1:' .. ARGV[18])
  redis.call('PEXPIRE', KEYS[5], window)
end
redis.call('SET', KEYS[1], ARGV[3], 'PX', ARGV[6])
redis.call('HSET', KEYS[3], ARGV[4], ARGV[7])
if renewed ~= '' then
  redis.call('DEL', KEYS[2])
  redis.call('HDEL', KEYS[3], renewed)
end
return 'ok'`;

/** KEYS: the row, the seats · ARGV: its id. A browser forgotten: its row and its seat at once. */
export const REMOVE_SCRIPT = `-- rxnpush:remove
redis.call('DEL', KEYS[1])
redis.call('HDEL', KEYS[2], ARGV[1])
return 1`;

/** KEYS: the seats, then rows · ARGV: their ids, in the same order. The seat of a row that went by itself — only if it is still gone. */
export const LAPSED_SCRIPT = `-- rxnpush:lapsed
for i = 2, #KEYS do
  if redis.call('EXISTS', KEYS[i]) == 0 then redis.call('HDEL', KEYS[1], ARGV[i - 1]) end
end
return 1`;

/** Writers of one row at once, past which a write gives up: a browser asks a few times a minute at most. */
const SWAP_TRIES = 4;

/**
 * KEYS: the lock · ARGV: the token it was taken with. Removes the lock only for whoever took it: one that outlived its
 * time and was taken by another is never removed by the first.
 */
export const UNLOCK_SCRIPT = `-- rxnpush:unlock
if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end
return 0`;

/** Whether keeping this row takes room: a row of a new id (a new browser, or one that renewed its subscription), or a new account for one kept. */
const takesRoom = (row: PushRow, own: PushRow | null, kept: PushRow | null): boolean => own === null || (row.address !== null && row.address !== kept?.address);

const REFUSALS: ReadonlySet<string> = new Set<Refusal>(['full', 'account', 'busy']);

/** A row as one browser asks for it, over what was kept of it (or of the subscription it renewed); `by` — the network asking. */
export function rowOf(watch: PushWatch, kept: PushRow | null, now: number, by: string | null = null): PushRow {
  const said = kept?.said ?? [];
  const named = watch.previous !== null && watch.prices.length === 0 && watch.address === null && watch.zone === null;
  return {
    id: rowId(watch.subscription.endpoint),
    subscription: watch.subscription,
    address: watch.address ?? kept?.address ?? null,
    prices: named ? (kept?.prices ?? []) : watch.prices.filter((p) => !said.includes(p.id)),
    zone: watch.zone ?? kept?.zone ?? null,
    lang: watch.lang ?? kept?.lang ?? null,
    // A renewal names only the subscription it replaced: the kinds stay. Any other ask says them, or says none — every kind.
    kinds: named ? (kept?.kinds ?? null) : (watch.kinds ?? null),
    said,
    at: kept?.at ?? now,
    seen: now,
    // The watch's renewal stays with the account it was for.
    held: kept && kept.address === (watch.address ?? kept.address) ? (kept.held ?? null) : null,
    by: by ?? kept?.by ?? null,
  };
}

/**
 * Whether a row may be kept, against every row kept now and the last run's load: a row already kept with the same
 * account always renews; a new browser needs room for a row, and for one more of its account from its line (`by`:
 * what a stranger's network keeps of an account never takes the person's own room); a new account needs room among the
 * accounts, and the last run to have read every account's own perps due and one HIP-3 venue of every account holding
 * one. What an account holds costs no room: each has its share of a minute, its own perps and one venue
 * (`limits.ts`), so an address holding on every venue closes nothing for anyone. `KEEP_SCRIPT` is this in Lua, over the
 * seats; `keep.test.mjs` holds the two to the same answers.
 */
export function roomFor(row: PushRow, kept: PushRow | null, rows: readonly PushRow[], load: Load | null): Refusal | null {
  const others = rows.filter((r) => r.id !== row.id && r.id !== kept?.id);
  const isNew = kept === null;
  if (isNew && others.length >= PUSH_LIMITS.rows) return 'full';
  if (row.address === null || row.address === kept?.address) return null;
  const network = row.by ?? null;
  if (others.filter((r) => r.address === row.address && (r.by ?? null) === network).length >= PUSH_LIMITS.rowsPerAccount) return 'account';
  const accounts = new Set(others.flatMap((r) => (r.address ? [r.address] : [])));
  if (accounts.has(row.address)) return null;
  if (accounts.size >= PUSH_LIMITS.accounts) return 'full';
  if (!load) return null;
  // The last run could not give every account its share: no new account until it does.
  if (load.heldWaiting > 0 || (load.roundsWaiting ?? 0) > 0) return 'full';
  return null;
}

/** A row with the alerts push said moved over to `said`. */
export function withSaid(row: PushRow, alerts: readonly string[]): PushRow {
  return { ...row, prices: row.prices.filter((p) => !alerts.includes(p.id)), said: [...row.said.filter((id) => !alerts.includes(id)), ...alerts].slice(-SAID_KEEP) };
}

/** What was told, the newest kept. */
export const toldOf = (before: readonly string[], told: readonly string[]): readonly string[] => [...before.filter((t) => !told.includes(t)), ...told].slice(-TOLD_KEEP);

const json = <T>(raw: unknown): T | null => {
  if (typeof raw !== 'string') return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
};

const LOAD = 'load';
/** Every row's seat (`seatOf`), by id: what the room is counted from and the rows are listed by. */
const SEATS = 'seats';

/** The store over the project's Redis (Upstash REST), every key under `prefix`. */
export function redisPushStore(call: RedisCall, prefix: string): PushStore {
  const key = (name: string) => `${prefix}${name}`;
  const rowKey = (id: string) => key(`row:${id}`);
  const rawOf = async (id: string): Promise<string | null> => {
    const raw = await call(['GET', rowKey(id)]);
    return typeof raw === 'string' ? raw : null;
  };
  /**
   * Writes a row only as it was read (`was`, null — none): 1 — written; 0 — another writer came first. A row lives
   * `lifeOf` — the browser's last word, or the watch's last read of a position for it — whoever writes it and when.
   */
  const swap = async (row: PushRow, was: string | null, now: number): Promise<boolean> =>
    Number(await call(['EVAL', SWAP_SCRIPT, 2, rowKey(row.id), key(SEATS), was ?? '', JSON.stringify(row), Math.max(1, lifeOf(row) - now), row.id, seatOf(row)])) === 1;
  /** Changes a row kept, read again while another writer comes first; a row gone or past its life is not written back. */
  const change = async (id: string, now: number, next: (row: PushRow) => PushRow | null): Promise<void> => {
    for (let i = 0; i < SWAP_TRIES; i++) {
      const raw = await rawOf(id);
      const row = json<PushRow>(raw);
      if (!row || now >= lifeOf(row)) return;
      const changed = next(row);
      if (!changed || (await swap(changed, raw, now))) return;
    }
  };
  const previousOf = (watch: PushWatch) => (watch.previous && watch.previous !== watch.subscription.endpoint ? rowId(watch.previous) : null);
  const store: PushStore = {
    async save(watch, now, from = {}) {
      const id = rowId(watch.subscription.endpoint);
      const previous = previousOf(watch);
      for (let i = 0; i < SWAP_TRIES; i++) {
        // One read of both rows, one script that counts and keeps: two requests, however full push is.
        const [raw = null, previousRaw = null] = ((await call(['MGET', rowKey(id), ...(previous ? [rowKey(previous)] : [])])) as (string | null)[] | null) ?? [];
        const own = json<PushRow>(raw);
        const kept = own ?? json<PushRow>(previousRaw);
        const row = rowOf(watch, kept, now, from.caller ?? null);
        const room = takesRoom(row, own, kept) ? (kept === null ? 'new' : 'room') : '';
        // Only a new browser spends its network's day, and only once it has room.
        const day = kept === null && from.day ? from.day : null;
        const answer = await call([
          'EVAL',
          KEEP_SCRIPT,
          day ? 5 : 4,
          rowKey(id),
          rowKey(previous ?? id),
          key(SEATS),
          key(`k:${LOAD}`),
          ...(day ? [key(`hit:${day.name}`)] : []),
          typeof raw === 'string' ? raw : '',
          typeof previousRaw === 'string' ? previousRaw : '',
          JSON.stringify(row),
          id,
          previous ?? '',
          Math.max(1, lifeOf(row) - now),
          seatOf(row),
          now,
          room,
          row.address ?? '',
          kept?.address ?? '',
          row.by ?? '',
          PUSH_LIMITS.rows,
          PUSH_LIMITS.rowsPerAccount,
          PUSH_LIMITS.accounts,
          day ? day.limit : '',
          day ? day.windowMs : '',
          randomBytes(6).toString('hex'),
        ]);
        if (answer === 'ok') return { ok: true, said: row.said };
        // Written over exactly what was read — the watch saying an alert meanwhile is read again, never undone.
        if (answer === 'again') continue;
        if (typeof answer === 'string' && REFUSALS.has(answer)) return { ok: false, why: answer as Refusal };
        throw new Error(`push row: the store answered ${String(answer).slice(0, 40)}`);
      }
      throw new Error('push row: too many writers at once');
    },
    async remove(endpoint) {
      const id = rowId(endpoint);
      await call(['EVAL', REMOVE_SCRIPT, 2, rowKey(id), key(SEATS), id]);
    },
    async rows() {
      const ids = ((await call(['HKEYS', key(SEATS)])) as string[] | null) ?? [];
      if (ids.length === 0) return [];
      const out: PushRow[] = [];
      for (let i = 0; i < ids.length; i += CHUNK) {
        const batch = ids.slice(i, i + CHUNK);
        const values = ((await call(['MGET', ...batch.map(rowKey)])) as unknown[] | null) ?? [];
        batch.forEach((id, j) => {
          const row = json<PushRow>(values[j]);
          if (row) out.push(row);
        });
        // Rows that went by themselves leave the seats too — each only if it is still gone.
        const lapsed = batch.filter((_, j) => values[j] === null || values[j] === undefined);
        if (lapsed.length) await call(['EVAL', LAPSED_SCRIPT, 1 + lapsed.length, key(SEATS), ...lapsed.map(rowKey), ...lapsed]);
      }
      return out;
    },
    async said(id, alerts, now) {
      if (alerts.length === 0) return;
      // Its life stays as it was; a browser's word meanwhile is read again and kept, never undone.
      await change(id, now, (row) => withSaid(row, alerts));
    },
    async hold(ids, now) {
      for (const id of ids) await change(id, now, (row) => holdOf(row, now));
    },
    async accounts(addresses) {
      const out: (AccountWatch | null)[] = [];
      for (let i = 0; i < addresses.length; i += CHUNK) {
        const batch = addresses.slice(i, i + CHUNK);
        const values = ((await call(['MGET', ...batch.map((a) => key(`account:${a}`))])) as unknown[] | null) ?? [];
        batch.forEach((_, j) => out.push(json<AccountWatch>(values[j])));
      }
      return out;
    },
    async putAccount(watch) {
      await call(['SET', key(`account:${watch.address}`), JSON.stringify(watch), 'PX', ROW_TTL_MS]);
    },
    async get(name) {
      const value = await call(['GET', key(`k:${name}`)]);
      return typeof value === 'string' ? value : null;
    },
    async set(name, value, ttlMs) {
      await call(['SET', key(`k:${name}`), value, 'PX', Math.max(1, Math.round(ttlMs))]);
    },
    async hit(name, limit, windowMs, now) {
      return Number(await call(['EVAL', HIT_SCRIPT, 1, key(`hit:${name}`), now, windowMs, limit, 1, randomBytes(6).toString('hex')])) === 1;
    },
    async lock(ttlMs) {
      const token = randomBytes(9).toString('base64url');
      return (await call(['SET', key('lock'), token, 'NX', 'PX', Math.max(1, Math.round(ttlMs))])) === 'OK' ? token : null;
    },
    async unlock(token) {
      await call(['EVAL', UNLOCK_SCRIPT, 1, key('lock'), token]);
    },
  };
  return store;
}

/** The same in memory: the tests, and a machine of one's own. Rows past their time go as Redis lets them go. */
export function memoryPushStore(clock: () => number = Date.now): PushStore & Readonly<{ dump(): Readonly<{ rows: readonly PushRow[]; accounts: readonly AccountWatch[] }> }> {
  const rows = new Map<string, PushRow>();
  const accounts = new Map<string, Readonly<{ watch: AccountWatch; until: number }>>();
  const values = new Map<string, Readonly<{ value: string; until: number }>>();
  const hits = new Map<string, number[]>();
  let locked: string | null = null;
  const alive = (row: PushRow) => clock() < lifeOf(row);
  const live = () => [...rows.values()].filter(alive);
  const previousOf = (watch: PushWatch) => (watch.previous && watch.previous !== watch.subscription.endpoint ? rowId(watch.previous) : null);
  const keptOf = (id: string) => {
    const row = rows.get(id);
    return row && alive(row) ? row : null;
  };
  /** The network's day, as `hit` takes it: false once `limit` were taken within the window. */
  const take = (name: string, limit: number, windowMs: number, now: number): boolean => {
    const recent = (hits.get(name) ?? []).filter((t) => now - t < windowMs);
    if (recent.length >= limit) return false;
    hits.set(name, [...recent, now]);
    return true;
  };
  const valueOf = (name: string): string | null => {
    const kept = values.get(name);
    return kept && kept.until > clock() ? kept.value : null;
  };
  const store = {
    async save(watch: PushWatch, now: number, from: SaveFrom = {}): Promise<Saved> {
      // As Redis runs `KEEP_SCRIPT`: counted and kept with nothing awaited between, so asks made at once never pass the
      // ceiling between them, and none waits on another.
      const id = rowId(watch.subscription.endpoint);
      const previous = previousOf(watch);
      const own = keptOf(id);
      const kept = own ?? (previous ? keptOf(previous) : null);
      const row = rowOf(watch, kept, now, from.caller ?? null);
      if (takesRoom(row, own, kept)) {
        const refused = roomFor(row, kept, live().filter((r) => r.id !== previous), json<Load>(valueOf(LOAD)));
        if (refused) return { ok: false, why: refused };
      }
      // Only a new browser spends its network's day, and only once it has room.
      if (kept === null && from.day && !take(from.day.name, from.day.limit, from.day.windowMs, now)) return { ok: false, why: 'busy' };
      rows.set(id, row);
      if (previous) rows.delete(previous);
      return { ok: true, said: row.said };
    },
    async remove(endpoint: string) {
      rows.delete(rowId(endpoint));
    },
    async rows() {
      for (const [id, row] of rows) if (!alive(row)) rows.delete(id);
      return [...rows.values()];
    },
    async said(id: string, alerts: readonly string[], now: number) {
      const row = rows.get(id);
      // Its life stays as it was, as in Redis.
      if (row && alerts.length && now < lifeOf(row)) rows.set(id, withSaid(row, alerts));
    },
    async hold(ids: readonly string[], now: number) {
      for (const id of ids) {
        const row = rows.get(id);
        const held = row && now < lifeOf(row) ? holdOf(row, now) : null;
        if (held) rows.set(id, held);
      }
    },
    async accounts(addresses: readonly string[]) {
      const now = clock();
      return addresses.map((a) => {
        const kept = accounts.get(a);
        return kept && kept.until > now ? kept.watch : null;
      });
    },
    async putAccount(watch: AccountWatch) {
      // As Redis keeps it: `rowTtlDays` after it was written — the watch writes it as it reads.
      accounts.set(watch.address, { watch, until: clock() + ROW_TTL_MS });
    },
    async get(name: string) {
      return valueOf(name);
    },
    async set(name: string, value: string, ttlMs: number) {
      values.set(name, { value, until: clock() + ttlMs });
    },
    async hit(name: string, limit: number, windowMs: number, now: number) {
      return take(name, limit, windowMs, now);
    },
    async lock() {
      if (locked) return null;
      locked = randomBytes(6).toString('hex');
      return locked;
    },
    async unlock(token: string) {
      if (locked === token) locked = null;
    },
    dump: () => ({ rows: [...rows.values()], accounts: [...accounts.values()].map((a) => a.watch) }),
  };
  return store;
}

/** The last run's load, as `save` reads it — the watch writes it (`watch.ts`). */
export const LOAD_KEY = LOAD;
