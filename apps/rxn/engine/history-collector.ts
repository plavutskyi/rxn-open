/**
 * The funding collector: a long-lived process, outside the site's serverless
 * functions, that keeps every venue's settled funding of Hyperliquid's markets
 * in the database — read once back to the start of the history, then only
 * what settled since, a few minutes after each venue settles.
 *
 * - Where it got to is kept per venue and market (a checkpoint): a restart, a
 *   redeploy or a week offline goes on from there, and what settled meanwhile
 *   is read back from the venue — funding has no hole a venue still keeps.
 * - Every few minutes it reads every venue's rate for the period running now,
 *   and with it which of the venue's markets is Hyperliquid's (`matchMarkets`).
 * - Venues are read side by side, each within its own budget (`Pacer`); a venue
 *   that fails is asked again later and never holds back the others.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { HOUR_MS } from "./funding.ts";
import type { FundingSource } from "./history-sources.ts";
import type { Checkpoint, CurrentRow, HistoryStore, Observation } from "./history-store.ts";
import { matchMarkets, withIntervals, type FundingVenue, type VenueSymbol } from "./history-venues.ts";

export type CollectorLog = (event: string, detail?: Readonly<Record<string, unknown>>) => void;

export type FundingCollectorOptions = Readonly<{
  store: HistoryStore;
  sources: readonly FundingSource[];
  now?: () => number;
  /** How far back a market's history is read the first time. */
  backfillDays?: number;
  /** How often the venues' markets and current rates are read again. */
  refreshMs?: number;
  /** How long after a settlement it is asked for: venues publish it a little late. */
  settleDelayMs?: number;
  log?: CollectorLog;
}>;

type Market = VenueSymbol & Readonly<{ intervalHours: number }>;

const DAY_MS = 24 * HOUR_MS;
/** A market whose venue answered with nothing new is asked again no sooner than this. */
const RECHECK_MS = 5 * 60_000;
/** A failed read waits this long. */
const RETRY_MS = 10 * 60_000;
/** A market whose venue had no settled rate at all is asked again after this. */
const EMPTY_MS = 30 * 60_000;

export class FundingCollector {
  private readonly store: HistoryStore;
  private readonly sources: ReadonlyMap<FundingVenue, FundingSource>;
  private readonly now: () => number;
  private readonly backfillMs: number;
  private readonly refreshMs: number;
  private readonly settleDelayMs: number;
  private readonly log: CollectorLog;
  private readonly markets = new Map<FundingVenue, ReadonlyMap<string, Market>>();
  private readonly checkpoints = new Map<string, Checkpoint>();
  private refreshedAt = 0;
  private refreshing: Promise<void> | null = null;
  private loaded = false;
  private readonly running = new Set<FundingVenue>();

  constructor(options: FundingCollectorOptions) {
    this.store = options.store;
    this.sources = new Map(options.sources.map((source) => [source.venue, source]));
    this.now = options.now ?? Date.now;
    this.backfillMs = (options.backfillDays ?? 90) * DAY_MS;
    this.refreshMs = options.refreshMs ?? 5 * 60_000;
    this.settleDelayMs = options.settleDelayMs ?? 2 * 60_000;
    this.log = options.log ?? (() => undefined);
  }

  /** Hyperliquid's live markets, as last read. */
  coins(): readonly string[] {
    return [...(this.markets.get("hyperliquid")?.keys() ?? [])];
  }

  /** The markets each venue shares with Hyperliquid. */
  matched(): ReadonlyMap<FundingVenue, ReadonlyMap<string, Market>> {
    return this.markets;
  }

  /**
   * Every venue's markets and current rates. Hyperliquid's marks decide which
   * of a venue's markets are the same asset; a venue that can't be read keeps
   * what it had.
   */
  async refresh(): Promise<void> {
    const now = this.now();
    const hl = this.sources.get("hyperliquid");
    if (!hl) throw new Error("collector: Hyperliquid is the reference and must be read");
    const live = await hl.current(now);
    const marks = new Map(live.flatMap((row) => (row.price ? [[row.symbol, row.price] as const] : [])));
    this.markets.set("hyperliquid", new Map(live.map((row) => [row.symbol, { symbol: row.symbol, scale: 1, intervalHours: 1 }])));
    const rows: CurrentRow[] = live.map((row) => ({ venue: "hyperliquid", coin: row.symbol, symbol: row.symbol, rate: row.rate, intervalHours: 1, next: row.next, price: row.price, at: now }));
    await Promise.all(
      [...this.sources.values()]
        .filter((source) => source.venue !== "hyperliquid")
        .map(async (source) => {
          try {
            const listed = await source.current(now);
            const matches = matchMarkets(source.venue, marks, listed);
            const bySymbol = new Map(listed.map((row) => [row.symbol, row]));
            const markets = new Map<string, Market>();
            for (const [coin, match] of matches) {
              const row = bySymbol.get(match.symbol);
              if (!row) continue;
              markets.set(coin, { ...match, intervalHours: source.fixedInterval ?? row.intervalHours });
              rows.push({ venue: source.venue, coin, symbol: match.symbol, rate: row.rate, intervalHours: source.fixedInterval ?? row.intervalHours, next: row.next, price: row.price === null ? null : row.price * match.scale, at: now });
            }
            this.markets.set(source.venue, markets);
          } catch (error) {
            this.log("current-failed", { venue: source.venue, error: String(error) });
          }
        }),
    );
    await this.store.writeCurrent(rows);
    this.refreshedAt = now;
    this.log("refreshed", Object.fromEntries([...this.markets].map(([venue, markets]) => [venue, markets.size])));
  }

  /** The markets read now — once, however many ask at the same time. */
  refreshNow(): Promise<void> {
    this.refreshing ??= this.refresh().finally(() => {
      this.refreshing = null;
    });
    return this.refreshing;
  }

  /** Whether a market's settled rates are due to be read. */
  due(checkpoint: Checkpoint | null, intervalHours: number, now: number): boolean {
    if (!checkpoint) return true;
    /* Read before and nothing there (a market just listed, or one the venue keeps no history of): asked again within the hour. */
    if (checkpoint.lastTime === null) return now - checkpoint.heartbeatAt >= (checkpoint.status === "error" ? RETRY_MS : EMPTY_MS);
    if (checkpoint.status === "error") return now - checkpoint.heartbeatAt >= RETRY_MS;
    if (now < checkpoint.lastTime + intervalHours * HOUR_MS + this.settleDelayMs) return false;
    return now - checkpoint.heartbeatAt >= RECHECK_MS || checkpoint.heartbeatAt < checkpoint.lastTime + intervalHours * HOUR_MS + this.settleDelayMs;
  }

  /** One market on one venue: what settled since the checkpoint, written, and the checkpoint moved on. */
  async sync(venue: FundingVenue, coin: string): Promise<number> {
    const source = this.sources.get(venue);
    const market = this.markets.get(venue)?.get(coin);
    if (!source || !market) return 0;
    const key = `${venue}\u0000${coin}`;
    const kept = this.checkpoints.get(key) ?? null;
    const now = this.now();
    const after = kept?.lastTime ?? now - this.backfillMs;
    try {
      const raw = await source.settled(market.symbol, after, now);
      /* The last kept settlement goes first, so the first new one knows the interval before it. */
      const before = kept?.lastTime && raw.length && source.fixedInterval === null ? ((await this.store.readFunding(venue, coin, kept.lastTime))[0] ?? null) : null;
      const rates = withIntervals(raw, market.intervalHours, source.fixedInterval !== null, before);
      const rows: Observation[] = rates.map((rate) => ({ ...rate, venue, coin, symbol: market.symbol }));
      if (rows.length) await this.store.writeFunding(rows);
      const first = rows[0];
      const last = rows.at(-1);
      const next: Checkpoint = {
        stream: "funding",
        venue,
        coin,
        coveredFrom: kept?.coveredFrom ?? (first ? first.time - first.intervalHours * HOUR_MS : null),
        lastTime: last?.time ?? kept?.lastTime ?? null,
        heartbeatAt: this.now(),
        status: "ok",
        error: null,
      };
      await this.store.writeCheckpoint(next);
      this.checkpoints.set(key, next);
      return rows.length;
    } catch (error) {
      const next: Checkpoint = { stream: "funding", venue, coin, coveredFrom: kept?.coveredFrom ?? null, lastTime: kept?.lastTime ?? null, heartbeatAt: this.now(), status: "error", error: String(error).slice(0, 300) };
      this.checkpoints.set(key, next);
      try {
        await this.store.writeCheckpoint(next);
      } catch {
        /* The database is away too: the checkpoint in memory is what the next round goes by. */
      }
      this.log("settled-failed", { venue, coin, error: String(error) });
      return 0;
    }
  }

  /** Every market of one venue that is due, one after another within the venue's budget. */
  private async syncVenue(venue: FundingVenue): Promise<number> {
    if (this.running.has(venue)) return 0;
    this.running.add(venue);
    let written = 0;
    try {
      for (const [coin, market] of this.markets.get(venue) ?? []) {
        if (!this.due(this.checkpoints.get(`${venue}\u0000${coin}`) ?? null, market.intervalHours, this.now())) continue;
        written += await this.sync(venue, coin);
      }
    } finally {
      this.running.delete(venue);
    }
    return written;
  }

  /**
   * One round: the markets read again when it is time, then every venue's due
   * markets, side by side. A round already running on a venue is not doubled.
   */
  async tick(): Promise<number> {
    if (!this.loaded) {
      for (const checkpoint of await this.store.listCheckpoints("funding")) this.checkpoints.set(`${checkpoint.venue}\u0000${checkpoint.coin}`, checkpoint);
      this.loaded = true;
    }
    if (!this.refreshedAt || this.now() - this.refreshedAt >= this.refreshMs) {
      try {
        await this.refreshNow();
      } catch (error) {
        this.log("refresh-failed", { error: String(error) });
        if (!this.refreshedAt) return 0;
      }
    }
    const counts = await Promise.all([...this.markets.keys()].map((venue) => this.syncVenue(venue)));
    return counts.reduce((sum, count) => sum + count, 0);
  }

  /** What the health check says: per venue, markets matched, behind and failing. */
  health(now = this.now()): Readonly<{ refreshedAt: number; venues: Readonly<Record<string, { markets: number; behind: number; failing: number }>> }> {
    const venues: Record<string, { markets: number; behind: number; failing: number }> = {};
    for (const [venue, markets] of this.markets) {
      let behind = 0;
      let failing = 0;
      for (const [coin, market] of markets) {
        const checkpoint = this.checkpoints.get(`${venue}\u0000${coin}`);
        if (checkpoint?.status === "error") failing += 1;
        if (!checkpoint?.lastTime || now - checkpoint.lastTime > (market.intervalHours + 1) * HOUR_MS) behind += 1;
      }
      venues[venue] = { markets: markets.size, behind, failing };
    }
    return { refreshedAt: this.refreshedAt, venues };
  }
}
