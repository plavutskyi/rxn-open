/**
 * The report's settings — the one place to change them. Nothing here is a secret: the bot's token and the operator's chat
 * come from the environment of the machine that sends (`cli.ts`, only with `--send`), never from this file or the repo.
 * Pure.
 */

/** RXN's builder address on Hyperliquid (the same address takes Arc's swap fees). */
export const BUILDER = "0x4480dcf81d177a4295b4ff32393ebeda35bb02e2";

/** The first day RXN traded on mainnet: weeks before it hold nothing to read. */
export const LAUNCH_DAY = "2026-11-01";

/** Public reads only. */
export const URLS = {
  info: "https://api.hyperliquid.xyz/info",
  /** `{builder lower case}/{YYYYMMDD}.csv.lz4` — Hyperliquid's daily file of a builder's fills (cut at about 12:10 UTC). */
  builderFills: "https://stats-data.hyperliquid.xyz/Mainnet/builder_fills",
  /** DefiLlama's indexer: `/v2/data/builder/{builder}/daily/{YYYY-MM-DD}` and `/v1/data/hourly?date=…&builder=…`. */
  indexer: "https://hl-indexer.llama.rip",
} as const;

/**
 * RXN's rates as the engine charges them (`apps/rxn/engine/ticket.ts`, `intent.ts`) — read here, never set:
 * 2 bps on crypto and standard markets (`f` = 20), 0.5 bps on a HIP-3 market in growth mode (`f` = 5), 0 on post-only
 * (`f` = 0, the order still carries the builder, so the fill is in the builder's file with fee 0). A further rate adds 1 bp on
 * the passive orders of the algorithms (`f` = 10 — not in the engine yet): a fill at it is named from the day it
 * comes, never «a rate RXN does not charge».
 */
export const TIERS = [
  { id: "2", bps: 2, label: "2 bps" },
  { id: "1", bps: 1, label: "1 bp" },
  { id: "0.5", bps: 0.5, label: "0.5 bps" },
  { id: "0", bps: 0, label: "0 bps" },
] as const;
export type TierId = (typeof TIERS)[number]["id"] | "other";

/**
 * Stablecoins a fee can be paid in, counted one to one with the dollar: Hyperliquid's own perps and trade[XYZ] settle in
 * USDC; other HIP-3 dexes may post another dollar coin as collateral. Any other token is reported as it is, unpriced.
 */
export const DOLLAR_TOKENS = ["USDC", "USDH", "USDT0", "USDE", "USDT", "USDHL"] as const;

export type ReportConfig = Readonly<{
  builder: string;
  launchDay: string;
  /** Markets listed in the top. */
  topMarkets: number;
  /**
   * The traders seen in the week's builder files whose own fills fill the hours after a file stops (`userFillsByTime`):
   * at most this many a week, so the reads stay small.
   */
  gapTraders: number;
  /**
   * The least pause between two reads of Hyperliquid's `info`, ms; the pause also grows with each read's weight so the
   * report spends at most 600 a minute (`sources.ts`, `paceMs`) — half of the 1 200 one address is allowed.
   */
  infoPauseMs: number;
  /**
   * Until this hour UTC a day's builder file is whole, whenever its last fill is: Hyperliquid's files stopped between
   * 12:08 and 12:17 on most days read in October 2026. A fill before it that the file does not
   * hold is not RXN's; the last fill, when later, moves the line on. A file can also start late (12.10: 12…20 h) —
   * seen where the indexer's hours have volume before the file's first fill (`collect.ts`, `fileWindow`).
   */
  fileWholeUntilHour: number;
  x: Readonly<{
    /**
     * Whether the post for X may say the builder's revenue. Off until switched on (after the register of payouts).
     */
    revenue: boolean;
    /** No post below this week's volume: a small week is told to the operator, not to X. */
    minVolumeUsd: number;
    /** A draft not approved in this many hours leaves the queue (a sweep takes it out): the week's numbers age. */
    ttlHours: number;
  }>;
}>;

export const DEFAULT_CONFIG: ReportConfig = {
  builder: BUILDER,
  launchDay: LAUNCH_DAY,
  topMarkets: 5,
  gapTraders: 200,
  infoPauseMs: 2_000,
  fileWholeUntilHour: 12,
  x: { revenue: false, minVolumeUsd: 50_000, ttlHours: 24 },
};

/** A config file over the defaults: only known keys, each of the right kind; anything else is an error naming it. */
export function mergeConfig(base: ReportConfig, raw: unknown): ReportConfig {
  if (raw === undefined || raw === null) return base;
  if (typeof raw !== "object" || Array.isArray(raw)) throw new Error("config: not an object");
  const r = raw as Record<string, unknown>;
  const known = new Set(["builder", "launchDay", "topMarkets", "gapTraders", "infoPauseMs", "fileWholeUntilHour", "x"]);
  for (const key of Object.keys(r)) if (!known.has(key)) throw new Error(`config: unknown key «${key}»`);
  const out: { -readonly [K in keyof ReportConfig]: ReportConfig[K] } = { ...base };
  if (r.builder !== undefined) {
    if (typeof r.builder !== "string" || !/^0x[0-9a-fA-F]{40}$/.test(r.builder)) throw new Error("config: builder is not an address");
    out.builder = r.builder.toLowerCase();
  }
  if (r.launchDay !== undefined) {
    if (typeof r.launchDay !== "string" || !isDay(r.launchDay)) throw new Error("config: launchDay is not a day (YYYY-MM-DD)");
    out.launchDay = r.launchDay;
  }
  for (const key of ["topMarkets", "gapTraders", "infoPauseMs", "fileWholeUntilHour"] as const) {
    const v = r[key];
    if (v === undefined) continue;
    const max = key === "fileWholeUntilHour" ? 24 : 10_000;
    if (typeof v !== "number" || !Number.isInteger(v) || v < 0 || v > max) throw new Error(`config: ${key} is not a whole number 0…${max}`);
    out[key] = v;
  }
  if (r.x !== undefined) {
    if (!r.x || typeof r.x !== "object" || Array.isArray(r.x)) throw new Error("config: x is not an object");
    const x = r.x as Record<string, unknown>;
    for (const key of Object.keys(x)) if (!["revenue", "minVolumeUsd", "ttlHours"].includes(key)) throw new Error(`config: unknown key «x.${key}»`);
    const next = { ...base.x };
    if (x.revenue !== undefined) {
      if (typeof x.revenue !== "boolean") throw new Error("config: x.revenue is not true or false");
      next.revenue = x.revenue;
    }
    if (x.minVolumeUsd !== undefined) {
      if (typeof x.minVolumeUsd !== "number" || !(x.minVolumeUsd >= 0)) throw new Error("config: x.minVolumeUsd is not a number ≥ 0");
      next.minVolumeUsd = x.minVolumeUsd;
    }
    if (x.ttlHours !== undefined) {
      if (typeof x.ttlHours !== "number" || !(x.ttlHours > 0 && x.ttlHours <= 168)) throw new Error("config: x.ttlHours is not 0…168");
      next.ttlHours = x.ttlHours;
    }
    out.x = next;
  }
  return out;
}

/** «2026-11-02», a real day of the calendar. */
export function isDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const ms = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === value;
}
