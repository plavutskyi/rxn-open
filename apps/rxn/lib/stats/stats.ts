/**
 * The trading behind the overview: what Hyperliquid itself publishes of RXN's builder code, read by a cron and
 * kept as one small summary a day in the project's Upstash — so the admin's page reads a few keys, never the venue.
 *
 * - **The builder's daily file** (`stats-data.hyperliquid.xyz/Mainnet/builder_fills/<builder>/<YYYYMMDD>.csv.lz4`) —
 *   every fill that carried RXN's code: who, which market, how much, the builder's fee. It comes out the night after
 *   its day (≈ 01:30–02:00 UTC, read on 3.11.2026) and answers 403 until then; a day with no fill never gets one. The
 *   decoder and the reader of a fill are the weekly report's own (`apps/rxn-report`, vendored byte for byte).
 * - **DefiLlama's indexer** (`hl-indexer.llama.rip`) — the same builder's whole UTC day: volume and fees by perps, spot
 *   and outcomes, with how many of the day's 24 hours it holds. It knows today, the file does not; it names no trader.
 *
 * A trader is a wallet in the file. Addresses are public there and stay on the server: the page shows them shortened.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import type { RedisCall } from '../vendor/rxn-bot/src/redis-store.ts';
import { lz4Decode } from '../vendor/rxn-report/src/lz4.ts';
import { kindOf, parseBuilderCsv, type MarketKind } from '../vendor/rxn-report/src/fills.ts';

/** RXN's builder address on Hyperliquid (`apps/rxn-report/src/config.ts` `BUILDER`; `/docs` names it). */
export const BUILDER = '0x4480dcf81d177a4295b4ff32393ebeda35bb02e2';
/** RXN's first day on mainnet: no file before it. */
export const LAUNCH_DAY = '2026-11-01';

export const FILE_URL = 'https://stats-data.hyperliquid.xyz/Mainnet/builder_fills';
export const INDEXER_URL = 'https://hl-indexer.llama.rip';

export const DAY_MS = 86_400_000;
export const dayOf = (ms: number): string => new Date(ms).toISOString().slice(0, 10);
export const dayMs = (day: string): number => Date.parse(`${day}T00:00:00Z`);
const compact = (day: string) => day.replaceAll('-', '');

/** The days from `from` to `to`, both in. */
export function daysBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let t = dayMs(from); t <= dayMs(to); t += DAY_MS) out.push(dayOf(t));
  return out;
}

/** Volume in dollars, the builder's fee in dollars (USDC, or a HIP-3 dex's dollar coin at par), fills. */
export type Tally = readonly [volume: number, fees: number, fills: number];

export type FileDay = Readonly<{
  v: 1;
  day: string;
  /** ok — read; none — no file (yet, or ever); error — the read failed. */
  status: 'ok' | 'none' | 'error';
  readAt: number;
  /** Each wallet's day, lower case. */
  traders: Readonly<Record<string, Tally>>;
  /**
   * Each wallet's first fill of the day, ms — only in summaries read since it was added; an older one has none, and a
   * reader takes the wallet's first fill as anywhere in its day.
   */
  firsts?: Readonly<Record<string, number>>;
  kinds: Readonly<Partial<Record<MarketKind, Tally>>>;
  rows: number;
  skipped: number;
  lastAt: number | null;
}>;

export type IndexerDay = Readonly<{ v: 1; day: string; readAt: number; hours: number; volume: number; fees: number; perps: number; spot: number; outcomes: number }>;

export type SyncNote = Readonly<{ at: number; ok: boolean; files: number; indexer: number; said: string }>;

const add = (t: Tally | undefined, volume: number, fee: number): Tally => [(t?.[0] ?? 0) + volume, (t?.[1] ?? 0) + fee, (t?.[2] ?? 0) + 1];

/** A builder file's text as the day's summary. */
export function fileDayOf(day: string, csv: string, readAt: number): FileDay {
  const parsed = parseBuilderCsv(csv);
  const traders: Record<string, Tally> = {};
  const firsts: Record<string, number> = {};
  const kinds: Partial<Record<MarketKind, Tally>> = {};
  for (const f of parsed.fills) {
    if (dayOf(f.at) !== day) continue;
    traders[f.user] = add(traders[f.user], f.notional, f.builderFee);
    if (!(f.user in firsts) || f.at < firsts[f.user]!) firsts[f.user] = f.at;
    const kind = kindOf(f.coin);
    kinds[kind] = add(kinds[kind], f.notional, f.builderFee);
  }
  return { v: 1, day, status: 'ok', readAt, traders, firsts, kinds, rows: parsed.rows, skipped: parsed.skipped, lastAt: parsed.lastAt };
}

const emptyFile = (day: string, status: FileDay['status'], readAt: number): FileDay => ({ v: 1, day, status, readAt, traders: {}, kinds: {}, rows: 0, skipped: 0, lastAt: null });

/** The builder's file of a day, read and summed. */
export async function readFileDay(fetchImpl: typeof fetch, day: string, now: number, builder = BUILDER): Promise<FileDay> {
  try {
    const response = await fetchImpl(`${FILE_URL}/${builder.toLowerCase()}/${compact(day)}.csv.lz4`, { cache: 'no-store', signal: AbortSignal.timeout(20_000) });
    /* The bucket answers 403 for a file it does not hold. */
    if (response.status === 403 || response.status === 404) return emptyFile(day, 'none', now);
    if (!response.ok) return emptyFile(day, 'error', now);
    const bytes = new Uint8Array(await response.arrayBuffer());
    return fileDayOf(day, new TextDecoder().decode(lz4Decode(bytes)), now);
  } catch {
    return emptyFile(day, 'error', now);
  }
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && Number.isFinite(Number(v)) ? Number(v) : 0);
/** Fees by token, the dollar coins summed at par. */
const dollars = (raw: unknown) => (raw && typeof raw === 'object' ? Object.values(raw as Record<string, unknown>).reduce<number>((s, v) => s + num(v), 0) : 0);

/** The indexer's answer for a day, or null when it has none or answered another day or builder. */
export function indexerDayOf(day: string, body: unknown, readAt: number, builder = BUILDER): IndexerDay | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  if (typeof b.date === 'string' && b.date !== compact(day)) return null;
  if (typeof b.builder === 'string' && b.builder.toLowerCase() !== builder.toLowerCase()) return null;
  return {
    v: 1,
    day,
    readAt,
    hours: Math.max(0, Math.min(24, num(b.hours))),
    volume: num(b.builderVolumeUsd),
    fees: dollars(b.builderFees),
    perps: num(b.builderPerpsVolumeUsd),
    spot: num(b.builderSpotVolumeUsd),
    outcomes: num(b.builderOutcomeVolumeUsd),
  };
}

export async function readIndexerDay(fetchImpl: typeof fetch, day: string, now: number, builder = BUILDER): Promise<IndexerDay | null> {
  try {
    const response = await fetchImpl(`${INDEXER_URL}/v2/data/builder/${builder.toLowerCase()}/daily/${day}`, { cache: 'no-store', signal: AbortSignal.timeout(15_000) });
    if (!response.ok) return null;
    return indexerDayOf(day, await response.json(), now, builder);
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------- the store */

export interface StatsStore {
  files(days: readonly string[]): Promise<readonly (FileDay | null)[]>;
  putFile(day: FileDay): Promise<void>;
  indexer(days: readonly string[]): Promise<readonly (IndexerDay | null)[]>;
  putIndexer(day: IndexerDay): Promise<void>;
  sync(): Promise<SyncNote | null>;
  putSync(note: SyncNote): Promise<void>;
}

const parse = <T>(raw: unknown, ok: (v: Record<string, unknown>) => boolean): T | null => {
  if (typeof raw !== 'string') return null;
  try {
    const v = JSON.parse(raw) as Record<string, unknown>;
    return v && typeof v === 'object' && ok(v) ? (v as T) : null;
  } catch {
    return null;
  }
};

export const STATS_PREFIX = 'rxn:stats:';

/** The summaries in the project's Redis: `file:<day>`, `ix:<day>`, `sync`. */
export function redisStatsStore(call: RedisCall, prefix = STATS_PREFIX): StatsStore {
  const many = async <T>(kind: string, days: readonly string[], ok: (v: Record<string, unknown>) => boolean): Promise<(T | null)[]> => {
    if (!days.length) return [];
    const raw = (await call(['MGET', ...days.map((d) => `${prefix}${kind}:${d}`)])) as unknown[];
    return days.map((_, i) => parse<T>(Array.isArray(raw) ? raw[i] : null, ok));
  };
  return {
    files: (days) => many<FileDay>('file', days, (v) => v.v === 1 && typeof v.day === 'string'),
    putFile: async (day) => void (await call(['SET', `${prefix}file:${day.day}`, JSON.stringify(day)])),
    indexer: (days) => many<IndexerDay>('ix', days, (v) => v.v === 1 && typeof v.day === 'string'),
    putIndexer: async (day) => void (await call(['SET', `${prefix}ix:${day.day}`, JSON.stringify(day)])),
    sync: async () => parse<SyncNote>(await call(['GET', `${prefix}sync`]), (v) => typeof v.at === 'number'),
    putSync: async (note) => void (await call(['SET', `${prefix}sync`, JSON.stringify(note)])),
  };
}

/* ------------------------------------------------------------- the cron */

/** A file is read again while it may still come: until two days after its day. A day read in full is never read again. */
export const FILE_FINAL_MS = 2 * DAY_MS;
/** At most this many files a run: a first run after a long pause catches up over a few hours. */
export const FILES_PER_RUN = 14;

/**
 * One run: every day since the launch whose file is not final yet, the oldest first; the indexer for today, yesterday
 * and any of the last 30 days it has not answered whole. What it read, in words for the admin.
 */
export async function syncStats(store: StatsStore, fetchImpl: typeof fetch, now: number, launch = LAUNCH_DAY): Promise<SyncNote> {
  const yesterday = dayOf(now - DAY_MS);
  const days = dayMs(yesterday) >= dayMs(launch) ? daysBetween(launch, yesterday) : [];
  const kept = await store.files(days);
  const due = days.filter((d, i) => {
    const f = kept[i];
    if (!f) return true;
    if (f.status === 'ok') return false;
    return now - dayMs(d) < DAY_MS + FILE_FINAL_MS;
  });
  let files = 0;
  for (const day of due.slice(0, FILES_PER_RUN)) {
    const read = await readFileDay(fetchImpl, day, now);
    /* A failed read never overwrites a day read in full. */
    await store.putFile(read);
    if (read.status === 'ok') files += 1;
  }
  const recent = daysBetween(dayOf(Math.max(dayMs(launch), now - 29 * DAY_MS)), dayOf(now));
  const ix = await store.indexer(recent);
  const ixDue = recent.filter((d, i) => d === dayOf(now) || d === yesterday || !ix[i] || ix[i]!.hours < 24).slice(-10);
  let indexer = 0;
  for (const day of ixDue) {
    const read = await readIndexerDay(fetchImpl, day, now);
    if (read) {
      await store.putIndexer(read);
      indexer += 1;
    }
  }
  const note: SyncNote = { at: now, ok: true, files, indexer, said: `files ${files} of ${due.length} due, indexer ${indexer} of ${ixDue.length}` };
  await store.putSync(note);
  return note;
}
