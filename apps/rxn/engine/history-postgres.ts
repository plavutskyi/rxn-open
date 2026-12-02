/**
 * Recorded market history in Postgres — the tables of `history-schema.sql`,
 * applied by hand once. Any Postgres reachable by a connection string works;
 * nothing here names a provider. The collector writes through it, the site
 * only reads (its own connection string, a role that can only read).
 *
 * Nothing creates a table at run time: a missing table is said once, plainly,
 * and every call fails until the schema is applied.
 *
 * Remote connections use verified TLS against the system's trust store; TLS
 * switches in the connection string are dropped so they cannot loosen it.
 */

import pg from "pg";
import type { PoolConfig } from "pg";

import type { FundingVenue } from "./history-venues.ts";
import type { Checkpoint, CurrentRow, HistoryStore, Observation, RecordedGap, Stream, Trade, TradeMinute } from "./history-store.ts";

const TABLES = ["perp_funding_observations", "perp_funding_current", "perp_collector_checkpoints", "perp_data_gaps", "perp_trades", "perp_trade_minutes"] as const;
/** What the site's role may read — raw trades are the collector's own. */
export const READER_TABLES = ["perp_funding_observations", "perp_funding_current", "perp_collector_checkpoints", "perp_data_gaps", "perp_trade_minutes"] as const;
const TLS_PARAMETERS = new Set(["ssl", "sslmode", "sslcert", "sslkey", "sslrootcert", "uselibpqcompat"]);
const LOCAL = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

export function historyPoolConfig(connectionString: string, max: number): PoolConfig {
  let url: URL;
  try {
    url = new URL(connectionString.trim());
  } catch {
    throw new Error("history store: the connection string is not a URL");
  }
  if (url.protocol !== "postgres:" && url.protocol !== "postgresql:") throw new Error("history store: a postgres:// connection string is needed");
  /* A host named in the query wins over the URL's own in the driver: such a string is never taken as local. */
  const local = LOCAL.has(url.hostname) && !url.searchParams.has("host") && !url.searchParams.has("hostaddr");
  if (!local) for (const name of [...url.searchParams.keys()]) if (TLS_PARAMETERS.has(name.toLowerCase())) url.searchParams.delete(name);
  return { connectionString: url.toString(), max, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 10_000, ssl: local ? undefined : { rejectUnauthorized: true } };
}

const iso = (ms: number) => new Date(ms).toISOString();
const ms = (value: unknown): number | null => (value instanceof Date ? value.getTime() : value === null || value === undefined ? null : Date.parse(String(value)));
const n = (value: unknown): number => Number(value);

/** A batch per statement: well under Postgres's 65 535 parameters, since every column travels as one array. */
const BATCH = 5_000;

export function postgresHistoryStore(connectionString: string, options: Readonly<{ max?: number; tables?: readonly string[] }> = {}): HistoryStore {
  const pool = new pg.Pool(historyPoolConfig(connectionString, options.max ?? 4));
  /* An idle client that the database dropped must not take the process down. */
  pool.on("error", () => undefined);
  let ready: Promise<void> | null = null;

  async function check(): Promise<void> {
    ready ??= Promise.all((options.tables ?? TABLES).map((table) => pool.query(`SELECT 1 FROM ${table} LIMIT 0`)))
      .then(() => undefined)
      .catch((error: unknown) => {
        ready = null;
        throw new Error("history store: the tables of history-schema.sql are not there — they are applied by hand, once", { cause: error });
      });
    return ready;
  }

  async function chunks<T>(rows: readonly T[], write: (part: readonly T[]) => Promise<unknown>): Promise<void> {
    for (let i = 0; i < rows.length; i += BATCH) await write(rows.slice(i, i + BATCH));
  }

  return {
    ready: check,

    async writeFunding(rows) {
      await check();
      await chunks(rows, (part) =>
        pool.query(
          `INSERT INTO perp_funding_observations (venue, coin, settled_at, symbol, rate, interval_hours)
           SELECT * FROM unnest($1::text[], $2::text[], $3::timestamptz[], $4::text[], $5::float8[], $6::int2[])
           ON CONFLICT (venue, coin, settled_at) DO UPDATE SET symbol = EXCLUDED.symbol, rate = EXCLUDED.rate, interval_hours = EXCLUDED.interval_hours
           WHERE (perp_funding_observations.symbol, perp_funding_observations.rate, perp_funding_observations.interval_hours)
             IS DISTINCT FROM (EXCLUDED.symbol, EXCLUDED.rate, EXCLUDED.interval_hours)`,
          [part.map((r) => r.venue), part.map((r) => r.coin), part.map((r) => iso(r.time)), part.map((r) => r.symbol), part.map((r) => r.rate), part.map((r) => r.intervalHours)],
        ),
      );
    },

    async readFunding(venue, coin, from) {
      await check();
      const result = await pool.query(
        `SELECT venue, coin, settled_at, symbol, rate, interval_hours FROM perp_funding_observations
         WHERE venue = $1 AND coin = $2 AND settled_at >= $3 ORDER BY settled_at`,
        [venue, coin, iso(from)],
      );
      return result.rows.map((row): Observation => ({ venue: row.venue as FundingVenue, coin: row.coin, symbol: row.symbol, time: ms(row.settled_at) as number, rate: n(row.rate), intervalHours: n(row.interval_hours) }));
    },

    async writeCurrent(rows) {
      await check();
      await chunks(rows, (part) =>
        pool.query(
          `INSERT INTO perp_funding_current (venue, coin, symbol, rate, interval_hours, next_at, price, read_at)
           SELECT * FROM unnest($1::text[], $2::text[], $3::text[], $4::float8[], $5::int2[], $6::timestamptz[], $7::float8[], $8::timestamptz[])
           ON CONFLICT (venue, coin) DO UPDATE SET symbol = EXCLUDED.symbol, rate = EXCLUDED.rate, interval_hours = EXCLUDED.interval_hours,
             next_at = EXCLUDED.next_at, price = EXCLUDED.price, read_at = EXCLUDED.read_at`,
          [
            part.map((r) => r.venue),
            part.map((r) => r.coin),
            part.map((r) => r.symbol),
            part.map((r) => r.rate),
            part.map((r) => r.intervalHours),
            part.map((r) => (r.next === null ? null : iso(r.next))),
            part.map((r) => r.price),
            part.map((r) => iso(r.at)),
          ],
        ),
      );
    },

    async readCurrent() {
      await check();
      const result = await pool.query(`SELECT venue, coin, symbol, rate, interval_hours, next_at, price, read_at FROM perp_funding_current`);
      return result.rows.map((row): CurrentRow => ({ venue: row.venue, coin: row.coin, symbol: row.symbol, rate: n(row.rate), intervalHours: n(row.interval_hours), next: ms(row.next_at), price: row.price === null ? null : n(row.price), at: ms(row.read_at) as number }));
    },

    async readCheckpoint(stream, venue, coin) {
      await check();
      const result = await pool.query(`SELECT * FROM perp_collector_checkpoints WHERE stream = $1 AND venue = $2 AND coin = $3`, [stream, venue, coin]);
      return result.rows[0] ? checkpointOf(result.rows[0]) : null;
    },

    async writeCheckpoint(c) {
      await check();
      await pool.query(
        `INSERT INTO perp_collector_checkpoints (stream, venue, coin, covered_from, last_at, heartbeat_at, status, error)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (stream, venue, coin) DO UPDATE SET covered_from = EXCLUDED.covered_from, last_at = EXCLUDED.last_at,
           heartbeat_at = EXCLUDED.heartbeat_at, status = EXCLUDED.status, error = EXCLUDED.error`,
        [c.stream, c.venue, c.coin, c.coveredFrom === null ? null : iso(c.coveredFrom), c.lastTime === null ? null : iso(c.lastTime), iso(c.heartbeatAt), c.status, c.error?.slice(0, 300) ?? null],
      );
    },

    async listCheckpoints(stream) {
      await check();
      const result = stream ? await pool.query(`SELECT * FROM perp_collector_checkpoints WHERE stream = $1`, [stream]) : await pool.query(`SELECT * FROM perp_collector_checkpoints`);
      return result.rows.map(checkpointOf);
    },

    async writeGap(gap) {
      await check();
      await pool.query(
        `INSERT INTO perp_data_gaps (stream, venue, coin, gap_from, gap_to, reason) VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (stream, venue, coin, gap_from) DO UPDATE SET gap_to = GREATEST(perp_data_gaps.gap_to, EXCLUDED.gap_to)`,
        [gap.stream, gap.venue, gap.coin, iso(gap.from), iso(gap.to), gap.reason],
      );
    },

    async readGaps(stream, venue, coin, from) {
      await check();
      const result = await pool.query(
        `SELECT stream, venue, coin, gap_from, gap_to, reason FROM perp_data_gaps
         WHERE stream = $1 AND venue = $2 AND coin = $3 AND gap_to > $4 ORDER BY gap_from`,
        [stream, venue, coin, iso(from)],
      );
      return result.rows.map((row): RecordedGap => ({ stream: row.stream as Stream, venue: row.venue, coin: row.coin, from: ms(row.gap_from) as number, to: ms(row.gap_to) as number, reason: row.reason }));
    },

    async writeTrades(trades) {
      await check();
      await chunks(trades, (part) =>
        pool.query(
          `INSERT INTO perp_trades (coin, traded_at, tid, px, sz, side, hash)
           SELECT * FROM unnest($1::text[], $2::timestamptz[], $3::int8[], $4::float8[], $5::float8[], $6::bpchar[], $7::text[])
           ON CONFLICT (coin, traded_at, tid) DO NOTHING`,
          [part.map((t: Trade) => t.coin), part.map((t) => iso(t.time)), part.map((t) => String(t.tid)), part.map((t) => t.px), part.map((t) => t.sz), part.map((t) => t.side), part.map((t) => t.hash)],
        ),
      );
    },

    async aggregateMinutes(from, to) {
      await check();
      await pool.query(
        `INSERT INTO perp_trade_minutes (coin, minute, open, high, low, close, buy_size, sell_size, buy_notional, sell_notional, trades)
         SELECT coin, date_trunc('minute', traded_at) AS minute,
           (array_agg(px ORDER BY traded_at, tid))[1], max(px), min(px), (array_agg(px ORDER BY traded_at DESC, tid DESC))[1],
           coalesce(sum(sz) FILTER (WHERE side = 'B'), 0), coalesce(sum(sz) FILTER (WHERE side = 'A'), 0),
           coalesce(sum(sz * px) FILTER (WHERE side = 'B'), 0), coalesce(sum(sz * px) FILTER (WHERE side = 'A'), 0), count(*)
         FROM perp_trades WHERE traded_at >= $1 AND traded_at < $2
         GROUP BY coin, date_trunc('minute', traded_at)
         ON CONFLICT (coin, minute) DO UPDATE SET open = EXCLUDED.open, high = EXCLUDED.high, low = EXCLUDED.low, close = EXCLUDED.close,
           buy_size = EXCLUDED.buy_size, sell_size = EXCLUDED.sell_size, buy_notional = EXCLUDED.buy_notional,
           sell_notional = EXCLUDED.sell_notional, trades = EXCLUDED.trades`,
        [iso(from), iso(to)],
      );
    },

    async readMinutes(coin, from, to) {
      await check();
      const result = await pool.query(`SELECT * FROM perp_trade_minutes WHERE coin = $1 AND minute >= $2 AND minute < $3 ORDER BY minute`, [coin, iso(from), iso(to)]);
      return result.rows.map((row): TradeMinute => ({
        coin: row.coin,
        minute: ms(row.minute) as number,
        open: n(row.open),
        high: n(row.high),
        low: n(row.low),
        close: n(row.close),
        buySize: n(row.buy_size),
        sellSize: n(row.sell_size),
        buyNotional: n(row.buy_notional),
        sellNotional: n(row.sell_notional),
        trades: n(row.trades),
      }));
    },

    async pruneTrades(before) {
      await check();
      const result = await pool.query(`DELETE FROM perp_trades WHERE traded_at < $1`, [iso(before)]);
      return result.rowCount ?? 0;
    },

    async close() {
      await pool.end();
    },
  };
}

function checkpointOf(row: Record<string, unknown>): Checkpoint {
  return {
    stream: row.stream as Stream,
    venue: row.venue as FundingVenue,
    coin: String(row.coin),
    coveredFrom: ms(row.covered_from),
    lastTime: ms(row.last_at),
    heartbeatAt: ms(row.heartbeat_at) as number,
    status: row.status === "error" ? "error" : "ok",
    error: typeof row.error === "string" ? row.error : null,
  };
}
