/**
 * Hyperliquid as the public REST reads it: every read one fixed question, asked once and shared. Whatever a
 * caller asks — 3 candles or 500, one hour of funding or a week, a book of 1 level or 20 — the server asks Hyperliquid
 * the same thing for that market: the last 500 candles of the interval, the last 168 hours of funding, the whole book
 * (Hyperliquid sends 20 levels a side), each dex's list. The answer is cut to the caller's window here, so the shared
 * reads (`lib/reads/read.ts`) see exactly what Hyperliquid would have answered to their own question — the MCP server's
 * answers on the same data — while a loop of `hours=1…168`, `BTC` / `btc` / `Btc`, or every `count` costs one read.
 *
 * - **Kept** for the read's few seconds (`KEEP`) in this instance's memory and, with the project's Redis, for every
 *   instance (`cache.ts`): a cold instance reads the market lists from there, not from Hyperliquid. A book's and the
 *   trades' two seconds stay in the instance's memory (`SHARED_FROM_MS`): not worth Redis's commands.
 * - **In flight, shared:** the same fixed question while one is already on its way waits for that one.
 * - **Reserved:** a read that goes to Hyperliquid for one market's own data (`OWN`) first reserves its weight from the
 *   share of the caller whose miss it is (`reserve`, `serve.ts`) — atomically, before the read; refused, it is not made.
 *   A read the shared budget or Hyperliquid then refuses gives the weight back. The lists every route needs are
 *   nobody's own — nor any part's of the budget (`budget.ts`, `outsideParts`): read once for every caller.
 * - **Dated:** a list's answer carries when Hyperliquid gave it, for `asOf` — of the dexes a reading has, not of every
 *   list this instance ever read (`listsAt`) — and is kept its time from then: a copy the reader below already kept a
 *   moment is stamped with that moment, and leaves the store as much sooner.
 * - **Written down**: each read goes into the trail of the answer it serves (`lib/reads/trail.ts`) as the
 *   shared read asked it — the question that, sent to Hyperliquid now, answers the same — with when Hyperliquid gave
 *   the fixed answer and whether it was kept; the fixed question itself is not written twice.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { outsideParts, PartSpentError } from './budget.ts';
import type { AnswerCache } from './cache.ts';
import { weightOf, type HlReader, type Protective } from '../reads/hl.ts';
import { noteRead, traced, untraced, type ReadNote } from '../reads/trail.ts';

const HOUR = 3_600_000;
const PERIOD: Readonly<Record<string, number>> = { '1m': 60_000, '3m': 180_000, '5m': 300_000, '15m': 900_000, '30m': 1_800_000, '1h': 3_600_000, '2h': 7_200_000, '4h': 14_400_000, '8h': 28_800_000, '12h': 43_200_000, '1d': 86_400_000, '3d': 259_200_000, '1w': 604_800_000, '1M': 2_592_000_000 };

/** The fixed windows: as many candles as the REST serves at most, as many hours of funding. */
export const FIXED = { candles: 500, fundingHours: 168 } as const;

/**
 * How long each fixed answer is kept, by its read — from when Hyperliquid gave it. The list of dexes and the markets'
 * notes a minute, as the market lists: every answer about a market stands on them, and its receipt calls an answer stale
 * past two minutes (`lib/reads/receipt.ts`) — kept ten, they made answers with fresh prices stale. Two reads of 20 a
 * minute for every instance together, where they were two every ten minutes.
 */
export const KEEP: Readonly<Record<string, number>> = {
  perpDexs: 60_000,
  perpConciseAnnotations: 60_000,
  metaAndAssetCtxs: 60_000,
  spotMetaAndAssetCtxs: 10_000,
  predictedFundings: 30_000,
  l2Book: 2_000,
  recentTrades: 2_000,
  candleSnapshot: 10_000,
  fundingHistory: 60_000,
};

/**
 * What a read will weigh, as Hyperliquid counts it — the rows a long list adds included (one more for each 20: the week
 * of funding is 168 rows, trades a few dozen) — so a caller reserves what the read really costs.
 */
export function expectedWeight(body: unknown): number {
  const type = (body as Body | null)?.type;
  return weightOf(body) + (type === 'fundingHistory' ? Math.floor(FIXED.fundingHours / 20) : type === 'recentTrades' ? 2 : 0);
}

/** One market's own reads — reserved from the share of the caller whose miss they are. */
export const OWN = new Set(['l2Book', 'recentTrades', 'candleSnapshot', 'fundingHistory']);

type Body = Readonly<Record<string, unknown>>;
type Fixed = Readonly<{ key: string; body: Body; cut: (answer: unknown) => unknown }>;

const rowsBetween = (answer: unknown, from: number, to: number, time: (row: Record<string, unknown>) => number) =>
  Array.isArray(answer) ? answer.filter((row) => row && typeof row === 'object' && time(row as Record<string, unknown>) >= from && time(row as Record<string, unknown>) <= to) : answer;

/** The fixed question behind a read, and how to cut its answer back to the read's own; null — asked as it is. */
export function fixedOf(body: unknown, now: number): Fixed | null {
  const b = (body && typeof body === 'object' ? body : {}) as Body;
  switch (b.type) {
    case 'perpDexs':
    case 'perpConciseAnnotations':
    case 'spotMetaAndAssetCtxs':
    case 'predictedFundings':
      return Object.keys(b).length === 1 ? { key: String(b.type), body: b, cut: (a) => a } : null;
    case 'metaAndAssetCtxs':
      return { key: `meta:${typeof b.dex === 'string' ? b.dex : ''}`, body: b, cut: (a) => a };
    case 'l2Book':
      return typeof b.coin === 'string' && Object.keys(b).length === 2 ? { key: `book:${b.coin}`, body: b, cut: (a) => a } : null;
    case 'recentTrades':
      return typeof b.coin === 'string' && Object.keys(b).length === 2 ? { key: `trades:${b.coin}`, body: b, cut: (a) => a } : null;
    case 'candleSnapshot': {
      const req = (b.req ?? {}) as Body;
      const period = PERIOD[String(req.interval)];
      const start = Number(req.startTime);
      const end = Number(req.endTime);
      if (typeof req.coin !== 'string' || !period || !Number.isFinite(start) || !Number.isFinite(end) || end - start > FIXED.candles * period) return null;
      /* Hyperliquid answers the candle that holds `startTime` too: the cut keeps it, as its own answer would. */
      const from = Math.floor(start / period) * period;
      return { key: `candles:${req.coin}:${req.interval}`, body: { type: 'candleSnapshot', req: { coin: req.coin, interval: req.interval, startTime: now - FIXED.candles * period, endTime: now } }, cut: (a) => rowsBetween(a, from, end, (row) => Number(row.t)) };
    }
    case 'fundingHistory': {
      const start = Number(b.startTime);
      const end = b.endTime === undefined ? now : Number(b.endTime);
      if (typeof b.coin !== 'string' || !Number.isFinite(start) || !Number.isFinite(end) || end - start > FIXED.fundingHours * HOUR) return null;
      return { key: `funding:${b.coin}`, body: { type: 'fundingHistory', coin: b.coin, startTime: now - FIXED.fundingHours * HOUR, endTime: now }, cut: (a) => rowsBetween(a, start, end, (row) => Number(row.time)) };
    }
    default:
      return null;
  }
}

/** The caller's share of Hyperliquid's weight would be spent by this read: it is not made (`serve.ts` answers 429). */
export class ShareSpentError extends Error {
  readonly code = 'SHARE_SPENT';
  readonly retryInMs: number;
  constructor(retryInMs: number) {
    super('This address has asked Hyperliquid for its share of the weight this minute.');
    this.retryInMs = retryInMs;
  }
}

export type SharedReaderOptions = Readonly<{
  /** The reader that goes to Hyperliquid, with its budget (`lib/reads/hl.ts`). */
  base: HlReader;
  cache: AnswerCache;
  now: () => number;
  /**
   * A market's own read is about to go to Hyperliquid, with its weight: the caller whose miss it is reserves it from its
   * share first — atomically, so many misses at once cannot all pass a check — or the read is not made
   * (`ShareSpentError`). It answers how to give the weight back, should the read not be made after all.
   */
  reserve?: (weight: number) => Promise<() => Promise<void>>;
}>;

/**
 * The shared reader, and when the lists of these dexes (`''` — Hyperliquid's own) were read from Hyperliquid: the
 * oldest of them, or null when none was.
 */
export type SharedReader = HlReader & Readonly<{ listsAt(dexes: readonly string[]): number | null }>;

export function sharedReader(options: SharedReaderOptions): SharedReader {
  const { base, cache, now } = options;
  const flying = new Map<string, Promise<Readonly<{ answer: unknown; at: number }>>>();
  /** When each list this reader last answered with was read from Hyperliquid — kept here or by another instance. */
  const readAt = new Map<string, number>();

  /** A market's own read under its caller's share: reserved first, given back when it is then refused. */
  async function reserved<T>(type: string, body: unknown, read: () => Promise<T>): Promise<T> {
    const back = OWN.has(type) ? await options.reserve?.(expectedWeight(body)) : undefined;
    try {
      return await read();
    } catch (error) {
      await back?.().catch(() => undefined);
      throw error;
    }
  }

  /** A fixed answer, when Hyperliquid gave it, and whether it was kept (or another caller's read in flight) rather than read for this call. */
  type Got = Readonly<{ answer: unknown; at: number; cached: boolean }>;

  async function fixedRead(fixed: Fixed, type: string, signal: AbortSignal | undefined, protective: Protective): Promise<Got> {
    for (;;) {
      const kept = await cache.get(`hl:${fixed.key}`, now(), KEEP[type] ?? 2_000).catch(() => null);
      const copy = kept === null ? null : (JSON.parse(kept) as { at: number; answer: unknown });
      /* A copy past its time from Hyperliquid's answer — one an earlier build kept longer, a clock ahead — is no copy. */
      if (copy && now() - copy.at < (KEEP[type] ?? 2_000)) {
        readAt.set(fixed.key, copy.at);
        return { answer: copy.answer, at: copy.at, cached: true };
      }
      let on = flying.get(fixed.key);
      let mine = false;
      if (!on) {
        mine = true;
        on = (async () => {
          /*
           * A market's own read is its caller's, in the caller's part; a list everyone needs is nobody's (`budget.ts`). The
           * reader below keeps a list a few seconds itself: its own note says when Hyperliquid gave this one, and the copy
           * here is kept its time from then — never a fresh time stamped on an answer that was not.
           */
          const below: ReadNote[] = [];
          const answer = await reserved(type, fixed.body, () => traced(below, () => (OWN.has(type) ? base.info(fixed.body, signal, protective) : outsideParts(() => base.info(fixed.body, signal, protective)))));
          const at = Math.min(now(), ...below.map((n) => n.readAt));
          readAt.set(fixed.key, at);
          /* Kept its time from Hyperliquid's answer; shared by that time, not by what is left of it (`cache.ts`). */
          if (answer !== null && answer !== undefined) await cache.set(`hl:${fixed.key}`, JSON.stringify({ at, answer }), KEEP[type] ?? 2_000, now(), at).catch(() => undefined);
          return { answer, at };
        })();
        flying.set(fixed.key, on);
        const done = on;
        done.finally(() => flying.get(fixed.key) === done && flying.delete(fixed.key)).catch(() => undefined);
      }
      try {
        const got = await on;
        return { answer: got.answer, at: got.at, cached: !mine };
      } catch (error) {
        /* Another caller's read was refused its share, or its part of the budget (`budget.ts`): this caller asks again, under its own. */
        if (!mine && (error instanceof ShareSpentError || error instanceof PartSpentError)) continue;
        throw error;
      }
    }
  }

  return {
    network: base.network,
    api: base.api,
    spent: base.spent,
    last: base.last,
    listsAt(dexes) {
      const lists = dexes.flatMap((dex) => {
        const at = readAt.get(`meta:${dex}`);
        return at === undefined ? [] : [at];
      });
      return lists.length > 0 ? Math.min(...lists) : null;
    },
    async info(body, signal, protective = false) {
      const fixed = fixedOf(body, now());
      if (!fixed) {
        const type = String((body as Body | null)?.type);
        return reserved(type, body, () => base.info(body, signal, protective));
      }
      const got = await untraced(() => fixedRead(fixed, String((body as Body).type), signal, protective));
      const answer = fixed.cut(got.answer);
      noteRead(body, got.at, got.cached, answer);
      return answer;
    },
  };
}
