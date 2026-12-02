/**
 * Where the Demo league keeps its own history: the agent market's Redis — the project's Upstash, the same
 * database and the same `rxn:agents:` keys as `store.ts` — one sorted set a series, scored by the row's time, and one
 * hash of what each series covers (`engine/league-history.ts` `Span`):
 *
 *   league:<coin>:<frame> → candles, each `t,o,h,l,c` · league:<coin>:funding → funding, each `t,rate`
 *   league:spans → `<series>:from`, `<series>:to`, `<series>:lost` (ms after 1970)
 *   league:run → the hourly job's last word for the admin (`noteRun`), the only key here that expires
 *
 * - A row is written once: the first answer kept for a time stands (`KEEP_FIRST_SCRIPT`), so two runs at once, or one
 *   run again, change nothing, and a candle once kept never moves.
 * - A span only widens (`WIDEN_SCRIPT`): its start only earlier, its end only later, a lost stretch only later — a run
 *   that read less never narrows what another kept, nor clears a stretch found lost.
 * - Rows are kept before their span is widened over them (`lib/agents/league-history.ts`): every time before a span's
 *   end is in the store.
 *
 * Numbers are kept as JavaScript writes them (`String`), which reads back to the very same number. The store keeps no
 * secret: it is Hyperliquid's public market data. Server only. Relative imports only: `node --test` imports it directly.
 */

import type { Bar, FundingRow } from '../../engine/backtest.ts';
import type { Span } from '../../engine/league-history.ts';
import type { RedisCall } from '../vendor/rxn-bot/src/redis-store.ts';
import { partnerRedisOf } from '../partners/store.ts';
import { AGENTS_PREFIX } from './store.ts';

/** A series the league reads: one market's candles of one frame, or one market's funding. */
export type SeriesKind = 'candles' | 'funding';

export type RowOf<K extends SeriesKind> = K extends 'candles' ? Bar : FundingRow;

export interface LeagueStore {
  /** What each series covers, by its name (`BTC:1h`, `BTC:funding`); a series with nothing kept is left out. */
  spans(): Promise<ReadonlyMap<string, Span>>;
  /** A series' rows with a time from `from` (included) to `to` (not), oldest first. */
  rows<K extends SeriesKind>(series: string, kind: K, from: number, to: number): Promise<readonly RowOf<K>[]>;
  /** Keeps rows of a series, each time once: a time kept already keeps its first row. The rows it added. */
  keep(series: string, kind: SeriesKind, rows: readonly (Bar | FundingRow)[]): Promise<number>;
  /** Widens what a series covers: start only earlier, end only later, a lost stretch only later. */
  widen(series: string, span: Span): Promise<void>;
  /** Keeps the job's last word for the admin's list of jobs: one note, replaced by the next. */
  noteRun(note: LeagueRunNote): Promise<void>;
  /** The job's last word, or null: never kept, or older than `RUN_NOTE_DAYS`. */
  lastRun(): Promise<LeagueRunNote | null>;
}

/** The hourly job's last word: when it ran, whether every series was kept, and what it added. */
export type LeagueRunNote = Readonly<{ at: number; ok: boolean; said: string }>;

/** How long the job's last word is kept. The history itself has no expiry: a row kept stands for good. */
export const RUN_NOTE_DAYS = 30;

/** A note read back from the store: whole fields, or null. */
export function runNoteOf(raw: unknown): LeagueRunNote | null {
  if (typeof raw !== 'string') return null;
  try {
    const v = JSON.parse(raw) as Record<string, unknown>;
    return typeof v.at === 'number' && Number.isFinite(v.at) && typeof v.ok === 'boolean' && typeof v.said === 'string' ? { at: v.at, ok: v.ok, said: v.said } : null;
  } catch {
    return null;
  }
}

/** Keeps each `score member` pair of `ARGV` whose score the set does not hold yet (`KEYS[1]`): the rows it added. */
export const KEEP_FIRST_SCRIPT = `-- rxn:agents:league-keep-first
local added = 0
for i = 1, #ARGV, 2 do
  if redis.call('ZCOUNT', KEYS[1], ARGV[i], ARGV[i]) == 0 then
    redis.call('ZADD', KEYS[1], ARGV[i], ARGV[i + 1])
    added = added + 1
  end
end
return added`;

/** Widens a series' span in the hash (`KEYS[1]`; `ARGV`: the series, from, to, lost or ''): in one step on the server. */
export const WIDEN_SCRIPT = `-- rxn:agents:league-widen
local function keep(field, value, later)
  if value == '' then return end
  local kept = tonumber(redis.call('HGET', KEYS[1], field) or '')
  local v = tonumber(value)
  if kept == nil or (later and v > kept) or ((not later) and v < kept) then
    redis.call('HSET', KEYS[1], field, value)
  end
end
keep(ARGV[1] .. ':from', ARGV[2], false)
keep(ARGV[1] .. ':to', ARGV[3], true)
keep(ARGV[1] .. ':lost', ARGV[4], true)
return 1`;

/** Rows sent in one command at most: a first read of a series is a little over a thousand. */
const KEEP_BATCH = 1_000;
/** Rows read in one command at most. */
const READ_PAGE = 5_000;

const encode = (kind: SeriesKind, r: Bar | FundingRow): string => (kind === 'candles' ? [r.t, (r as Bar).o, (r as Bar).h, (r as Bar).l, (r as Bar).c] : [r.t, (r as FundingRow).rate]).map(String).join(',');

function decode<K extends SeriesKind>(kind: K, raw: unknown): RowOf<K> | null {
  if (typeof raw !== 'string') return null;
  const v = raw.split(',').map(Number);
  if (!v.every(Number.isFinite)) return null;
  if (kind === 'candles') return v.length === 5 ? ({ t: v[0]!, o: v[1]!, h: v[2]!, l: v[3]!, c: v[4]! } as RowOf<K>) : null;
  return v.length === 2 ? ({ t: v[0]!, rate: v[1]! } as RowOf<K>) : null;
}

/** A moment kept in Redis: whole milliseconds, or null. */
const momentOf = (raw: unknown): number | null => {
  const at = typeof raw === 'string' || typeof raw === 'number' ? Number(raw) : Number.NaN;
  return Number.isSafeInteger(at) ? at : null;
};

/** The spans in the hash's fields (`BTC:1h:from` → …), whole ones only. */
export function spansOf(fields: ReadonlyMap<string, unknown>): ReadonlyMap<string, Span> {
  const names = new Set([...fields.keys()].map((f) => f.replace(/:(from|to|lost)$/, '')));
  const out = new Map<string, Span>();
  for (const name of names) {
    const from = momentOf(fields.get(`${name}:from`));
    const to = momentOf(fields.get(`${name}:to`));
    if (from === null || to === null || to <= from) continue;
    out.set(name, { from, to, lost: momentOf(fields.get(`${name}:lost`)) });
  }
  return out;
}

export function redisLeagueStore(call: RedisCall, prefix: string = AGENTS_PREFIX): LeagueStore {
  const key = (name: string) => `${prefix}league:${name}`;
  return {
    async spans() {
      const raw = await call(['HGETALL', key('spans')]);
      const fields = new Map<string, unknown>();
      if (Array.isArray(raw)) for (let i = 0; i + 1 < raw.length; i += 2) fields.set(String(raw[i]), raw[i + 1]);
      else if (raw && typeof raw === 'object') for (const [f, v] of Object.entries(raw)) fields.set(f, v);
      return spansOf(fields);
    },
    async rows(series, kind, from, to) {
      const out: RowOf<typeof kind>[] = [];
      let lo = from;
      for (;;) {
        if (lo >= to) break;
        const raw = await call(['ZRANGEBYSCORE', key(series), lo, `(${to}`, 'LIMIT', 0, READ_PAGE]);
        const page = (Array.isArray(raw) ? raw : []).map((m) => decode(kind, m)).filter((r): r is RowOf<typeof kind> => r !== null);
        out.push(...page);
        if (!Array.isArray(raw) || raw.length < READ_PAGE || !page.length) break;
        lo = page.at(-1)!.t + 1;
      }
      return out;
    },
    async keep(series, kind, rows) {
      let added = 0;
      for (let i = 0; i < rows.length; i += KEEP_BATCH) {
        const batch = rows.slice(i, i + KEEP_BATCH).flatMap((r) => [String(r.t), encode(kind, r)]);
        added += Number(await call(['EVAL', KEEP_FIRST_SCRIPT, 1, key(series), ...batch])) || 0;
      }
      return added;
    },
    async widen(series, span) {
      await call(['EVAL', WIDEN_SCRIPT, 1, key('spans'), series, String(span.from), String(span.to), span.lost === null ? '' : String(span.lost)]);
    },
    async noteRun(note) {
      await call(['SET', key('run'), JSON.stringify(note), 'EX', RUN_NOTE_DAYS * 86_400]);
    },
    async lastRun() {
      return runNoteOf(await call(['GET', key('run')]));
    },
  };
}

/** The league's history in memory: for tests, and for a machine of one's own with no Redis. */
export function memoryLeagueStore(): LeagueStore & Readonly<{ dump: () => ReadonlyMap<string, readonly (Bar | FundingRow)[]> }> {
  const sets = new Map<string, Map<number, Bar | FundingRow>>();
  const spans = new Map<string, Span>();
  let run: LeagueRunNote | null = null;
  return {
    async spans() {
      return new Map(spans);
    },
    async rows(series, _kind, from, to) {
      return [...(sets.get(series)?.values() ?? [])].filter((r) => r.t >= from && r.t < to).sort((a, b) => a.t - b.t) as never;
    },
    async keep(series, _kind, rows) {
      const set = sets.get(series) ?? sets.set(series, new Map()).get(series)!;
      let added = 0;
      for (const r of rows) if (!set.has(r.t)) (set.set(r.t, r), (added += 1));
      return added;
    },
    async widen(series, span) {
      const kept = spans.get(series);
      const later = (a: number | null, b: number | null) => (a === null ? b : b === null ? a : Math.max(a, b));
      spans.set(series, kept ? { from: Math.min(kept.from, span.from), to: Math.max(kept.to, span.to), lost: later(kept.lost, span.lost) } : span);
    },
    async noteRun(note) {
      run = note;
    },
    async lastRun() {
      return run;
    },
    dump: () => new Map([...sets].map(([k, v]) => [k, [...v.values()].sort((a, b) => a.t - b.t)])),
  };
}

type Env = Readonly<Record<string, string | undefined>>;

/** The stores this instance made, by database and prefix. */
const made = new Map<string, LeagueStore>();

/**
 * The league's history store: the project's Redis under the agent market's keys — rxn.gg's own on Production, a
 * preview's or a machine's own apart from them, as the market's (`store.ts` `agentStoreOf`) — or none.
 */
export function leagueStoreOf(env: Env = process.env): LeagueStore | null {
  const prefix = env.VERCEL_ENV === 'production' ? AGENTS_PREFIX : `${AGENTS_PREFIX}${env.VERCEL_ENV?.trim() || 'local'}:`;
  const name = `${env.KV_REST_API_URL ?? ''}|${env.UPSTASH_REDIS_REST_URL ?? ''}|${prefix}`;
  const known = made.get(name);
  if (known) return known;
  const redis = partnerRedisOf(env);
  if (!redis) return null;
  const store = redisLeagueStore(redis, prefix);
  made.set(name, store);
  return store;
}
