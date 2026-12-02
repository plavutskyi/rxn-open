/**
 * The funding history collector: the server reads a market's
 * settled hours from Hyperliquid once, keeps them in the deployment's shared
 * cache, and afterwards asks only for the hours settled since — so a hundred
 * people looking at BTC cost Hyperliquid one read an hour, not a hundred.
 *
 * Where it lives: no new table. The
 * cache is Vercel's Runtime Cache (memory elsewhere), the same one Spot uses
 * (`spotSharedCache`), and 90 days of one market is ≈ 2 160 rows — a few tens
 * of KB. A market nobody opens is never read. Should the cache lose a market,
 * the next reader pays for it again: five pages of 500 rows. A longer
 * history (a year of it, a heatmap of every market) would need a table of
 * its own, which is not built.
 *
 * Within Hyperliquid's limits: an address of the internet has 1 200 weight a
 * minute; `fundingHistory` weighs 20 and more per page. One instance spends at
 * most `PAGES_PER_MINUTE` pages a minute; past that it answers with what it
 * has, or not at all — never by asking again.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { HISTORY_HOURS, HOUR_MS, hourOf, mergeHours, packHours, parseFundingHistory, unpackHours, type FundingHour, type PackedHour } from "./funding.ts";
import type { InfoFetch } from "./info.ts";

/** What the cache shares between instances: a value under a key, for a while. */
export type SharedCache = Readonly<{ get(key: string): Promise<unknown>; set(key: string, value: unknown, ttlSeconds: number): Promise<void> }>;

/** `complete` — the hours reach as far as Hyperliquid had them when last read in full; a first read cut short is not. */
export type FundingHistory = Readonly<{ coin: string; hours: readonly PackedHour[]; checkedAt: number; complete: boolean }>;

/** Hyperliquid's page: at most 500 rows a call (live, 11.10). */
export const PAGE_ROWS = 500;
/** Pages one instance reads a minute, all markets together: a full page weighs ≈ 20 + ≈ 25 for its 500 rows, so ≈ 540 of
    the 1 200 an address has (skill rule 16: ≤ 600). */
export const PAGES_PER_MINUTE = 12;
/** How long a market's history is kept when nobody reads it — long enough that a return costs one page, not five. */
const KEEP_SECONDS = 7 * 24 * 3_600;
/** The markets Hyperliquid lists now, read at most this often. */
const UNIVERSE_MS = 10 * 60_000;
/** A new hour settles a few ms after it strikes: not asked again sooner than this. */
const RECHECK_MS = 60_000;

const KEY_VERSION = "v1";

export class FundingHistorySource {
  private readonly info: InfoFetch;
  private readonly cache: SharedCache;
  private readonly now: () => number;
  private readonly inflight = new Map<string, Promise<FundingHistory | null>>();
  private universe: Readonly<{ at: number; coins: ReadonlySet<string> }> | null = null;
  private universeLoad: Promise<void> | null = null;
  private spent: { minute: number; pages: number } = { minute: 0, pages: 0 };

  constructor(info: InfoFetch, cache: SharedCache, now: () => number = Date.now) {
    this.info = info;
    this.cache = cache;
    this.now = now;
  }

  /**
   * A market's settled hours, the last 90 days — or null when Hyperliquid has
   * no such market. Throws only when nothing is known and Hyperliquid can't be
   * asked now.
   */
  read(coin: string): Promise<FundingHistory | null> {
    const pending = this.inflight.get(coin);
    if (pending) return pending;
    const task = this.load(coin).finally(() => this.inflight.delete(coin));
    this.inflight.set(coin, task);
    return task;
  }

  private async load(coin: string): Promise<FundingHistory | null> {
    const key = `history:${KEY_VERSION}:${coin}`;
    const kept = readKept(await this.cache.get(key), coin);
    /* A market kept here was listed when it was read: with the list out of reach, what is kept is answered. */
    let listed: boolean;
    try {
      listed = await this.listed(coin);
    } catch (error) {
      if (kept) return kept;
      throw error;
    }
    if (!listed) return null;
    const now = this.now();
    /* The newest settled hour is the one that just struck: nothing newer to ask for. */
    if (kept && (latestHour(kept) >= hourOf(now) || now - kept.checkedAt < RECHECK_MS)) return kept;

    const rows = kept ? (unpackHours(kept.hours) ?? []) : [];
    const from = rows.length ? (rows.at(-1) as FundingHour).hour + HOUR_MS : now - HISTORY_HOURS * HOUR_MS;
    const read = await this.pages(coin, from);
    /* Nothing new and nothing kept: the reason, as it was. */
    if (!read.rows.length && read.error) {
      if (kept) return kept;
      throw read.error;
    }
    /* Pages read before the budget ran out are kept — the next reader goes on from the last of them. */
    const merged = mergeHours(rows, read.rows);
    /* Complete once a read went to the end; a history once complete stays so, only older — never shown as cut short. */
    const next: FundingHistory = { coin, hours: packHours(merged), checkedAt: read.error ? now - RECHECK_MS : now, complete: !read.error || Boolean(kept?.complete) };
    await this.cache.set(key, next, KEEP_SECONDS);
    return next;
  }

  /** Every settled hour from `from`, page after page — and, when a page could not be read, what came before it. */
  private async pages(coin: string, from: number): Promise<Readonly<{ rows: readonly FundingHour[]; error: unknown }>> {
    const out: FundingHour[] = [];
    let start = from;
    try {
      for (let page = 0; page < Math.ceil(HISTORY_HOURS / PAGE_ROWS) + 1; page += 1) {
        this.spend();
        const body = await this.info({ type: "fundingHistory", coin, startTime: start });
        const rows = parseFundingHistory(body, coin);
        if (!rows) throw new Error("hyperliquid fundingHistory: not a list");
        out.push(...rows);
        /* A short page is the last; a full one may have more after its last row. */
        if (!Array.isArray(body) || body.length < PAGE_ROWS || !rows.length) break;
        const lastTime = Number((body.at(-1) as { time?: unknown }).time);
        if (!Number.isFinite(lastTime) || lastTime < start) break;
        start = lastTime + 1;
      }
    } catch (error) {
      return { rows: out, error };
    }
    return { rows: out, error: null };
  }

  /** Whether Hyperliquid lists the market now — so no name of anyone's choosing becomes a read or a cache row. */
  private async listed(coin: string): Promise<boolean> {
    if (!this.universe || this.now() - this.universe.at > UNIVERSE_MS) {
      /* One read of the list at a time, whichever market asked. */
      this.universeLoad ??= this.loadUniverse().finally(() => {
        this.universeLoad = null;
      });
      await this.universeLoad;
    }
    return Boolean(this.universe?.coins.has(coin));
  }

  private async loadUniverse(): Promise<void> {
    const now = this.now();
    const shared = await this.cache.get(`universe:${KEY_VERSION}`);
    const sharedCoins = Array.isArray(shared) && shared.every((name) => typeof name === "string") ? (shared as string[]) : null;
    if (sharedCoins?.length) {
      this.universe = { at: now, coins: new Set(sharedCoins) };
      return;
    }
    this.spend();
    const coins = parseUniverse(await this.info({ type: "meta" }));
    if (!coins) throw new Error("hyperliquid meta: unreadable");
    this.universe = { at: now, coins: new Set(coins) };
    await this.cache.set(`universe:${KEY_VERSION}`, coins, UNIVERSE_MS / 1000);
  }

  private spend(): void {
    const minute = Math.floor(this.now() / 60_000);
    if (this.spent.minute !== minute) this.spent = { minute, pages: 0 };
    if (this.spent.pages >= PAGES_PER_MINUTE) throw Object.assign(new Error("funding history: budget spent"), { code: "BUSY" });
    this.spent.pages += 1;
  }
}

/** `meta`: the names of the markets Hyperliquid trades now — delisted ones left out. */
export function parseUniverse(body: unknown): readonly string[] | null {
  const universe = (body && typeof body === "object" ? (body as { universe?: unknown }).universe : null) ?? null;
  if (!Array.isArray(universe)) return null;
  return universe
    .filter((item): item is { name: string; isDelisted?: unknown } => Boolean(item) && typeof item === "object" && typeof (item as { name?: unknown }).name === "string")
    .filter((item) => item.isDelisted !== true)
    .map((item) => item.name);
}

function readKept(raw: unknown, coin: string): FundingHistory | null {
  if (!raw || typeof raw !== "object") return null;
  const value = raw as { coin?: unknown; hours?: unknown; checkedAt?: unknown };
  if (value.coin !== coin || !Array.isArray(value.hours) || typeof value.checkedAt !== "number") return null;
  return { coin, hours: value.hours as PackedHour[], checkedAt: value.checkedAt, complete: (value as { complete?: unknown }).complete !== false };
}

function latestHour(history: FundingHistory): number {
  const last = history.hours.at(-1);
  return last ? last[0] * HOUR_MS : 0;
}
