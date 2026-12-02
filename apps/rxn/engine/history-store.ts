/**
 * Where recorded market history lives: settled funding of every venue, the
 * rate each venue states for the period running now, where the collector got
 * to, the stretches it has no data for, and Hyperliquid's trades with their
 * minutes. One shape for the collector that writes and the server that reads;
 * Postgres in production (`history-postgres.ts`), memory here for tests and a
 * dry run.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import type { FundingVenue, SettledRate } from "./history-venues.ts";

/** A settled rate of a market on a venue. `coin` — Hyperliquid's name for the market; `symbol` — the venue's. */
export type Observation = SettledRate & Readonly<{ venue: FundingVenue; coin: string; symbol: string }>;

/** A venue's rate for the period running now, as last read. */
export type CurrentRow = Readonly<{ venue: FundingVenue; coin: string; symbol: string; rate: number; intervalHours: number; next: number | null; price: number | null; at: number }>;

export type Stream = "funding" | "trades";

/**
 * Where the collector got to on one stream of one market: `coveredFrom` —
 * the earliest time it has data for; `lastTime` — the newest; `heartbeatAt` —
 * the last time it said it was alive there.
 */
export type Checkpoint = Readonly<{
  stream: Stream;
  venue: FundingVenue;
  coin: string;
  coveredFrom: number | null;
  lastTime: number | null;
  heartbeatAt: number;
  status: "ok" | "error";
  error: string | null;
}>;

/** A stretch the collector has no data for, and why. */
export type GapReason = "disconnected" | "stopped" | "unwritten" | "venue_missing";
export type RecordedGap = Readonly<{ stream: Stream; venue: FundingVenue; coin: string; from: number; to: number; reason: GapReason }>;

/** One trade of Hyperliquid: `side` — the side that took liquidity (`B` bought, `A` sold). */
export type Trade = Readonly<{ coin: string; time: number; tid: number; px: number; sz: number; side: "B" | "A"; hash: string }>;

/** A minute of a market's trades: prices, and what the buyers and the sellers who took liquidity traded. */
export type TradeMinute = Readonly<{
  coin: string;
  minute: number;
  open: number;
  high: number;
  low: number;
  close: number;
  buySize: number;
  sellSize: number;
  buyNotional: number;
  sellNotional: number;
  trades: number;
}>;

export type HistoryStore = Readonly<{
  /** Throws, saying so, when the tables are not there: nothing is created at run time. */
  ready(): Promise<void>;
  writeFunding(rows: readonly Observation[]): Promise<void>;
  /** A market's settled rates on a venue from `from`, ascending. */
  readFunding(venue: FundingVenue, coin: string, from: number): Promise<readonly Observation[]>;
  /** Every venue's latest rate of every market — replacing what was there per venue and market. */
  writeCurrent(rows: readonly CurrentRow[]): Promise<void>;
  readCurrent(): Promise<readonly CurrentRow[]>;
  readCheckpoint(stream: Stream, venue: FundingVenue, coin: string): Promise<Checkpoint | null>;
  writeCheckpoint(checkpoint: Checkpoint): Promise<void>;
  listCheckpoints(stream?: Stream): Promise<readonly Checkpoint[]>;
  /** Kept once per start: a second gap from the same moment is the same gap, the later end wins. */
  writeGap(gap: RecordedGap): Promise<void>;
  readGaps(stream: Stream, venue: FundingVenue, coin: string, from: number): Promise<readonly RecordedGap[]>;
  /** A trade read twice (after a reconnect Hyperliquid sends the recent ones again) is kept once. */
  writeTrades(trades: readonly Trade[]): Promise<void>;
  /** The minutes of `[from, to)` counted again from the trades kept — so a minute is the same however often it is counted. */
  aggregateMinutes(from: number, to: number): Promise<void>;
  readMinutes(coin: string, from: number, to: number): Promise<readonly TradeMinute[]>;
  /** Trades before `before` removed — only when the owner of the database has set how long trades are kept. */
  pruneTrades(before: number): Promise<number>;
  close(): Promise<void>;
}>;

export const MINUTE_MS = 60_000;

/** Minutes from trades, the same way the database counts them: first and last by time, then by id. */
export function minutesOf(trades: readonly Trade[]): readonly TradeMinute[] {
  const groups = new Map<string, Trade[]>();
  for (const trade of trades) {
    const key = `${trade.coin}\u0000${Math.floor(trade.time / MINUTE_MS)}`;
    const list = groups.get(key);
    if (list) list.push(trade);
    else groups.set(key, [trade]);
  }
  const out: TradeMinute[] = [];
  for (const list of groups.values()) {
    list.sort((a, b) => a.time - b.time || a.tid - b.tid);
    let buySize = 0;
    let sellSize = 0;
    let buyNotional = 0;
    let sellNotional = 0;
    for (const trade of list) {
      if (trade.side === "B") {
        buySize += trade.sz;
        buyNotional += trade.sz * trade.px;
      } else {
        sellSize += trade.sz;
        sellNotional += trade.sz * trade.px;
      }
    }
    out.push({
      coin: list[0].coin,
      minute: Math.floor(list[0].time / MINUTE_MS) * MINUTE_MS,
      open: list[0].px,
      high: Math.max(...list.map((trade) => trade.px)),
      low: Math.min(...list.map((trade) => trade.px)),
      close: (list.at(-1) as Trade).px,
      buySize,
      sellSize,
      buyNotional,
      sellNotional,
      trades: list.length,
    });
  }
  return out.sort((a, b) => a.coin.localeCompare(b.coin) || a.minute - b.minute);
}

/** Everything in memory: for tests, and for a run of the collector that keeps nothing. */
export function memoryHistoryStore(): HistoryStore {
  const funding = new Map<string, Observation>();
  const current = new Map<string, CurrentRow>();
  const checkpoints = new Map<string, Checkpoint>();
  const gaps = new Map<string, RecordedGap>();
  const trades = new Map<string, Trade>();
  const minutes = new Map<string, TradeMinute>();
  const key = (...parts: readonly (string | number)[]) => parts.join("\u0000");
  return {
    async ready() {},
    async writeFunding(rows) {
      for (const row of rows) funding.set(key(row.venue, row.coin, row.time), row);
    },
    async readFunding(venue, coin, from) {
      return [...funding.values()].filter((row) => row.venue === venue && row.coin === coin && row.time >= from).sort((a, b) => a.time - b.time);
    },
    async writeCurrent(rows) {
      for (const row of rows) current.set(key(row.venue, row.coin), row);
    },
    async readCurrent() {
      return [...current.values()];
    },
    async readCheckpoint(stream, venue, coin) {
      return checkpoints.get(key(stream, venue, coin)) ?? null;
    },
    async writeCheckpoint(checkpoint) {
      checkpoints.set(key(checkpoint.stream, checkpoint.venue, checkpoint.coin), checkpoint);
    },
    async listCheckpoints(stream) {
      return [...checkpoints.values()].filter((checkpoint) => !stream || checkpoint.stream === stream);
    },
    async writeGap(gap) {
      const id = key(gap.stream, gap.venue, gap.coin, gap.from);
      const kept = gaps.get(id);
      gaps.set(id, kept && kept.to >= gap.to ? kept : gap);
    },
    async readGaps(stream, venue, coin, from) {
      return [...gaps.values()].filter((gap) => gap.stream === stream && gap.venue === venue && gap.coin === coin && gap.to > from).sort((a, b) => a.from - b.from);
    },
    async writeTrades(rows) {
      for (const row of rows) {
        const id = key(row.coin, row.time, row.tid);
        if (!trades.has(id)) trades.set(id, row);
      }
    },
    async aggregateMinutes(from, to) {
      const within = [...trades.values()].filter((trade) => trade.time >= from && trade.time < to);
      for (const minute of minutesOf(within)) minutes.set(key(minute.coin, minute.minute), minute);
    },
    async readMinutes(coin, from, to) {
      return [...minutes.values()].filter((minute) => minute.coin === coin && minute.minute >= from && minute.minute < to).sort((a, b) => a.minute - b.minute);
    },
    async pruneTrades(before) {
      let removed = 0;
      for (const [id, trade] of trades) {
        if (trade.time < before) {
          trades.delete(id);
          removed += 1;
        }
      }
      return removed;
    },
    async close() {},
  };
}
