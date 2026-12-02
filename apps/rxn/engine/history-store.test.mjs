import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { HOUR_MS } from "./funding.ts";
import { historyPoolConfig, postgresHistoryStore } from "./history-postgres.ts";
import { MINUTE_MS, memoryHistoryStore, minutesOf } from "./history-store.ts";

const H = HOUR_MS;
const T0 = 1_792_051_200_000;

/**
 * One contract for every store: what the collector writes reads back the same,
 * twice written is once kept, a gap's later end wins, minutes are counted from
 * the trades kept.
 */
async function contract(store) {
  await store.ready();
  const obs = (venue, coin, hours, rate, intervalHours = 8) => ({ venue, coin, symbol: `${coin}USDT`, time: T0 + hours * H, rate, intervalHours });
  await store.writeFunding([obs("binance", "BTC", 0, 0.0001), obs("binance", "BTC", 8, 0.00005), obs("binance", "ETH", 0, -0.0002)]);
  /* The same settlement again, corrected: one row, the newer reading. */
  await store.writeFunding([obs("binance", "BTC", 8, 0.00006)]);
  assert.deepEqual(await store.readFunding("binance", "BTC", T0), [obs("binance", "BTC", 0, 0.0001), obs("binance", "BTC", 8, 0.00006)]);
  assert.deepEqual(await store.readFunding("binance", "BTC", T0 + 1), [obs("binance", "BTC", 8, 0.00006)]);
  assert.deepEqual(await store.readFunding("okx", "BTC", 0), []);

  const current = { venue: "okx", coin: "BTC", symbol: "BTC-USDT-SWAP", rate: 0.0001, intervalHours: 8, next: T0 + 8 * H, price: 81000.5, at: T0 + 60_000 };
  await store.writeCurrent([current, { ...current, venue: "dydx", symbol: "BTC-USD", intervalHours: 1, next: null, price: null }]);
  await store.writeCurrent([{ ...current, rate: 0.0002 }]);
  const rows = (await store.readCurrent()).sort((a, b) => a.venue.localeCompare(b.venue));
  assert.deepEqual(rows, [{ ...current, venue: "dydx", symbol: "BTC-USD", intervalHours: 1, next: null, price: null }, { ...current, rate: 0.0002 }]);

  const checkpoint = { stream: "funding", venue: "binance", coin: "BTC", coveredFrom: T0 - 8 * H, lastTime: T0 + 8 * H, heartbeatAt: T0 + 9 * H, status: "ok", error: null };
  await store.writeCheckpoint(checkpoint);
  await store.writeCheckpoint({ ...checkpoint, status: "error", error: "502 from fapi.binance.com" });
  assert.deepEqual(await store.readCheckpoint("funding", "binance", "BTC"), { ...checkpoint, status: "error", error: "502 from fapi.binance.com" });
  assert.equal(await store.readCheckpoint("trades", "binance", "BTC"), null);
  assert.equal((await store.listCheckpoints("funding")).length, 1);
  assert.equal((await store.listCheckpoints("trades")).length, 0);

  await store.writeGap({ stream: "trades", venue: "hyperliquid", coin: "BTC", from: T0, to: T0 + 5_000, reason: "disconnected" });
  await store.writeGap({ stream: "trades", venue: "hyperliquid", coin: "BTC", from: T0, to: T0 + 9_000, reason: "disconnected" });
  await store.writeGap({ stream: "trades", venue: "hyperliquid", coin: "BTC", from: T0, to: T0 + 1_000, reason: "disconnected" });
  assert.deepEqual(await store.readGaps("trades", "hyperliquid", "BTC", 0), [{ stream: "trades", venue: "hyperliquid", coin: "BTC", from: T0, to: T0 + 9_000, reason: "disconnected" }]);
  assert.deepEqual(await store.readGaps("trades", "hyperliquid", "BTC", T0 + 9_000), []);

  const trade = (time, tid, side, px, sz) => ({ coin: "BTC", time, tid, px, sz, side, hash: `0x${tid}` });
  const trades = [trade(T0 + 1_000, 1_103_209_137_452_651, "B", 100, 2), trade(T0 + 1_000, 1_103_209_137_452_652, "A", 99, 1), trade(T0 + 59_000, 3, "B", 102, 0.5), trade(T0 + 61_000, 4, "A", 101, 1)];
  await store.writeTrades(trades);
  await store.writeTrades([trades[0]]);
  await store.aggregateMinutes(T0, T0 + 2 * MINUTE_MS);
  await store.aggregateMinutes(T0, T0 + 2 * MINUTE_MS);
  assert.deepEqual(await store.readMinutes("BTC", T0, T0 + 2 * MINUTE_MS), minutesOf(trades));
  assert.deepEqual((await store.readMinutes("BTC", T0, T0 + MINUTE_MS))[0], { coin: "BTC", minute: T0, open: 100, high: 102, low: 99, close: 102, buySize: 2.5, sellSize: 1, buyNotional: 251, sellNotional: 99, trades: 3 });
  assert.equal(await store.pruneTrades(T0 + 60_000), 3);
  assert.equal(await store.pruneTrades(T0 + 60_000), 0);
  await store.close();
}

test("the store in memory keeps the contract", async () => {
  await contract(memoryHistoryStore());
});

/*
 * Postgres: run with PERPS_HISTORY_TEST_DATABASE_URL pointing at an empty scratch database — never the production one; the
 * test applies history-schema.sql to it.
 */
test("the Postgres store keeps the same contract", { skip: !process.env.PERPS_HISTORY_TEST_DATABASE_URL && "PERPS_HISTORY_TEST_DATABASE_URL is not set" }, async () => {
  const url = process.env.PERPS_HISTORY_TEST_DATABASE_URL;
  const pg = (await import("pg")).default;
  const admin = new pg.Client({ connectionString: url });
  await admin.connect();
  await admin.query("DROP TABLE IF EXISTS perp_funding_observations, perp_funding_current, perp_collector_checkpoints, perp_data_gaps, perp_trades, perp_trade_minutes");
  const store = postgresHistoryStore(url);
  /* Before the schema is applied the store says so and writes nothing. */
  await assert.rejects(store.ready(), /history-schema\.sql/);
  await admin.query(await readFile(new URL("./history-schema.sql", import.meta.url), "utf8"));
  await admin.end();
  await contract(store);
});

test("remote connections keep verified TLS whatever the connection string asks", () => {
  const remote = historyPoolConfig("postgres://reader@db.example.com:5432/h?sslmode=disable&application_name=c", 2);
  assert.deepEqual(remote.ssl, { rejectUnauthorized: true });
  assert.equal(remote.connectionString, "postgres://reader@db.example.com:5432/h?application_name=c");
  assert.equal(historyPoolConfig("postgres://u@localhost:5433/h", 2).ssl, undefined);
  assert.throws(() => historyPoolConfig("mysql://u@h/db", 2), /postgres/);
});

test("the site's role is checked only on the tables it may read — raw trades are the collector's", async () => {
  const { READER_TABLES } = await import("./history-postgres.ts");
  assert.ok(!READER_TABLES.includes("perp_trades"));
  const schema = await readFile(new URL("./history-schema.sql", import.meta.url), "utf8");
  const grant = schema.match(/GRANT SELECT ON ([^;]+?) TO perp_reader/s)[1].replace(/--/g, "").split(",").map((name) => name.trim());
  assert.deepEqual([...READER_TABLES].sort(), grant.sort());
});
