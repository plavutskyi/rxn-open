/**
 * The collector as a process: `node lib/arc/perps/history-main.ts` on a
 * long-lived server outside the site's serverless functions (Node 22.18 or
 * newer reads TypeScript as is). It never stops on its own: funding every few
 * minutes, trades on one socket, a health answer for the host.
 *
 * Settings — environment variables, set by the owner of the server:
 * - `PERPS_HISTORY_DATABASE_URL` — the database with the tables of
 *   `history-schema.sql`, a role that may write them. Without it — `--dry-run`
 *   only: everything kept in memory, nothing written anywhere.
 * - `PERPS_HISTORY_BACKFILL_DAYS` — how far back funding is read the first time (90).
 * - `PERPS_HISTORY_TRADES` — `off` stops recording trades (on by default).
 * - `PERPS_HISTORY_TRADE_COINS` — markets whose trades are recorded: `all`
 *   (default) or a list, `BTC,ETH,SOL`.
 * - `PERPS_HISTORY_TRADES_KEEP_DAYS` — trades older than this are removed;
 *   unset keeps every trade (the database grows ≈ 3–4 GB a day with every market).
 * - `PORT` — the health answer, `GET /health` (8080).
 */

import { createServer } from "node:http";
import { pathToFileURL } from "node:url";

import { FundingCollector, type CollectorLog } from "./history-collector.ts";
import { postgresHistoryStore } from "./history-postgres.ts";
import { allSources } from "./history-sources.ts";
import { memoryHistoryStore } from "./history-store.ts";
import { TradeRecorder } from "./history-trades.ts";

const TICK_MS = 30_000;
/** The health answer turns 503 when the venues' markets were not read for this long. */
const STALE_MS = 15 * 60_000;

export type CollectorSettings = Readonly<{
  databaseUrl: string | null;
  dryRun: boolean;
  backfillDays: number;
  trades: boolean;
  tradeCoins: "all" | readonly string[];
  keepDays: number | null;
  port: number;
}>;

/** The environment read strictly: a value that is not what it should be stops the start, saying which. */
export function readSettings(env: Readonly<Record<string, string | undefined>>, argv: readonly string[]): CollectorSettings {
  const dryRun = argv.includes("--dry-run");
  const databaseUrl = env.PERPS_HISTORY_DATABASE_URL?.trim() || null;
  if (!databaseUrl && !dryRun) throw new Error("PERPS_HISTORY_DATABASE_URL is not set (or start with --dry-run to keep everything in memory)");
  const whole = (name: string, fallback: number | null, min: number, max: number): number | null => {
    const raw = env[name]?.trim();
    if (!raw) return fallback;
    const value = Number(raw);
    if (!Number.isInteger(value) || value < min || value > max) throw new Error(`${name} must be a whole number from ${min} to ${max}`);
    return value;
  };
  const coins = env.PERPS_HISTORY_TRADE_COINS?.trim();
  const list = coins && coins !== "all" ? coins.split(",").map((coin) => coin.trim()).filter(Boolean) : null;
  if (list?.some((coin) => !/^[A-Za-z0-9]{1,16}$/.test(coin))) throw new Error("PERPS_HISTORY_TRADE_COINS: market names, comma-separated, or all");
  const trades = (env.PERPS_HISTORY_TRADES?.trim() ?? "on") !== "off";
  return {
    databaseUrl,
    dryRun,
    backfillDays: whole("PERPS_HISTORY_BACKFILL_DAYS", 90, 1, 3650) as number,
    trades,
    tradeCoins: list ?? "all",
    keepDays: whole("PERPS_HISTORY_TRADES_KEEP_DAYS", null, 1, 3650),
    port: whole("PORT", 8080, 1, 65535) as number,
  };
}

const log: CollectorLog = (event, detail) => {
  process.stdout.write(`${JSON.stringify({ at: new Date().toISOString(), event, ...detail })}\n`);
};

export async function main(settings: CollectorSettings): Promise<() => Promise<void>> {
  const store = settings.databaseUrl && !settings.dryRun ? postgresHistoryStore(settings.databaseUrl) : memoryHistoryStore();
  await store.ready();
  const collector = new FundingCollector({ store, sources: allSources(), backfillDays: settings.backfillDays, log });
  /* The markets first — the recorder subscribes to them; the first read of a long history then runs on its own, venue by
     venue, while trades are already recorded and the health answer is up. */
  await collector.refreshNow();
  const round = () =>
    collector.tick().then(
      (written) => written && log("funding-written", { rows: written }),
      (error: unknown) => log("round-failed", { error: String(error) }),
    );
  void round();

  const recorder = settings.trades
    ? new TradeRecorder({ store, coins: () => (settings.tradeCoins === "all" ? collector.coins() : settings.tradeCoins), keepDays: settings.keepDays, log })
    : null;
  await recorder?.start();

  /* A round on a venue still reading is not doubled: each round starts only the venues that are idle. */
  const timer = setInterval(() => {
    void round();
    recorder?.refresh();
  }, TICK_MS);

  const server = createServer((request, response) => {
    if (request.method !== "GET" || request.url !== "/health") {
      response.writeHead(404).end();
      return;
    }
    const fresh = Date.now() - collector.health().refreshedAt < STALE_MS;
    response.writeHead(fresh ? 200 : 503, { "content-type": "application/json", "cache-control": "no-store" });
    response.end(JSON.stringify({ ok: fresh, dryRun: settings.dryRun, trades: settings.trades, ...collector.health() }));
  });
  server.listen(settings.port);
  log("started", { dryRun: settings.dryRun, trades: settings.trades, port: settings.port, backfillDays: settings.backfillDays });

  return async () => {
    clearInterval(timer);
    server.close();
    await recorder?.stop();
    await store.close();
    log("stopped");
  };
}

/* Run as a program, not when a test imports it. */
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const settings = readSettings(process.env, process.argv.slice(2));
  const stop = await main(settings);
  let stopping = false;
  for (const signal of ["SIGTERM", "SIGINT"] as const) {
    process.on(signal, () => {
      if (stopping) return;
      stopping = true;
      void stop().finally(() => process.exit(0));
    });
  }
}
