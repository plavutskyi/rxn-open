/**
 * One fill with RXN's builder code, as the report counts it, from either place it can be read:
 *
 * - **the builder's daily file** (`builder_fills/{builder}/{YYYYMMDD}.csv.lz4`) — every fill that carried the code, a
 *   post-only one with fee 0 included; Hyperliquid's files stop at about 12:10 UTC;
 * - **a trader's own fills** (`userFillsByTime`) — whole days, but a fill names no builder: only `builderFee` (absent
 *   when `f` = 0), so a fill there is RXN's by inference — a trader seen in RXN's file, after that file stops, at RXN's
 *   rate for the market (`inferred: true`).
 *
 * Pure. Addresses live only in memory here; nothing that leaves the report names a trader.
 */

import { createHash } from "node:crypto";
import { TIERS, type TierId } from "./config.ts";

export type Fill = Readonly<{
  at: number;
  /** Lower case. */
  user: string;
  /** As Hyperliquid writes it: «BTC», «xyz:SP500», «@107» (spot). */
  coin: string;
  px: number;
  sz: number;
  notional: number;
  /** The builder's fee, in the fill's settlement coin (a dollar coin on every market RXN trades). */
  builderFee: number;
  crossed: boolean | null;
  tif: string | null;
  /** Read from the builder's file, or a trader's own fills after the file stops. */
  from: "file" | "userFills";
  inferred: boolean;
  /** Hyperliquid's trade id — on a trader's own fill; the builder's file writes none. */
  tid: number | null;
}>;

export type MarketKind = "perp" | "hip3" | "spot" | "outcome";

/** Hyperliquid's perps, a HIP-3 dex's market (`dex:COIN`), spot (`@107`, `PURR/USDC`), or a HIP-4 outcome (`#258951`: never a name in a post). */
export function kindOf(coin: string): MarketKind {
  if (coin.startsWith("#")) return "outcome";
  if (coin.startsWith("@") || coin.includes("/")) return "spot";
  return coin.includes(":") ? "hip3" : "perp";
}

/** Basis points of the builder's fee on the fill's notional. */
export const bpsOf = (fill: Pick<Fill, "builderFee" | "notional">): number => (fill.notional > 0 ? (fill.builderFee / fill.notional) * 10_000 : 0);

/**
 * How near a fee must be to a rate to be that rate: Hyperliquid writes six decimals, so on a small fill the rounding
 * alone moves the rate — half a millionth of a dollar on the notional — and never less than 0.02 bps.
 */
export const toleranceBps = (notional: number): number => Math.max(0.02, notional > 0 ? (2 * 0.5e-6 * 10_000) / notional : Infinity);

/** Which of RXN's rates a fill paid: 2, 1, 0.5, 0 bps — or another (a rate RXN does not charge). */
export function tierOf(fill: Pick<Fill, "builderFee" | "notional">): TierId {
  if (fill.builderFee === 0) return "0";
  const bps = bpsOf(fill);
  const tol = toleranceBps(fill.notional);
  for (const tier of TIERS) if (tier.bps > 0 && Math.abs(bps - tier.bps) <= tol) return tier.id;
  return "other";
}

/**
 * A key for a trader that is not their address — what a cache keeps between runs to know who is new. Salted with the
 * cache's own secret (`SummaryCache.salt`, made once on the machine and never committed): without it a key cannot be
 * matched back to the public addresses of the builder's files. Pseudonymous, not anonymous — so it never leaves the
 * machine either: the report itself holds counts only.
 */
export const traderKey = (user: string, salt: string): string => createHash("sha256").update(`${salt}:${user.toLowerCase()}`).digest("hex").slice(0, 24);

/** One line of a CSV, quotes honoured. */
function csvLine(line: string): string[] {
  const out: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const c = line[i];
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      out.push(cell);
      cell = "";
    } else cell += c;
  }
  out.push(cell);
  return out;
}

/** A time as the file writes it: ISO with or without a zone (UTC then), or epoch seconds or ms. */
export function timeOf(value: string): number {
  const v = value.trim();
  if (/^\d{10}(?:\.\d+)?$/.test(v)) return Math.round(Number(v) * 1000);
  if (/^\d{13}$/.test(v)) return Number(v);
  const iso = v.includes("T") ? v : v.replace(" ", "T");
  const zoned = /(?:Z|[+-]\d{2}:?\d{2})$/.test(iso) ? iso : `${iso}Z`;
  return Date.parse(zoned);
}

/** The columns the report needs from a builder file (its header: time, user, coin, side, px, sz, crossed, …, builder_fee). */
const NEEDED = ["time", "user", "coin", "px", "sz", "builder_fee"] as const;

/**
 * A builder file's header as Hyperliquid wrote it on 2026-11-12, in its order. A column beyond these is new: the report
 * names it (`unknownColumns`) and reads nothing from it until its form is known — never a guess.
 */
export const FILE_COLUMNS = ["time", "user", "coin", "side", "px", "sz", "crossed", "special_trade_type", "tif", "is_trigger", "counterparty", "closed_pnl", "twap_id", "builder_fee"] as const;

/**
 * Whether a column's name is about sub-builders — the addresses an order may name to take a part of the
 * builder's fee (`builder.s` of the exchange endpoint). The file had no such column on 2026-11-12, and Hyperliquid's
 * docs say nothing of one: a share is **not visible** in a builder's file, and `builder_fee` does not say whether it is
 * the whole fee or what was left to the builder. Should a column come, its name is caught here.
 */
export const isSubBuilderColumn = (name: string): boolean => /sub[\s_-]?builder/.test(name.toLowerCase());

export type ParsedFile = Readonly<{
  fills: readonly Fill[];
  rows: number;
  skipped: number;
  firstAt: number | null;
  lastAt: number | null;
  /** The header as the file writes it, lower case, in its order. */
  columns: readonly string[];
  /** Columns the file has and the report does not know (`FILE_COLUMNS`): named, not read. */
  unknownColumns: readonly string[];
  /** Of those, the columns that name sub-builders, and how many rows carry a value in any of them: seen, not read. */
  subBuilderColumns: readonly string[];
  subBuilderRows: number;
}>;

/** A builder file's CSV: every row a fill; a row that cannot be read is counted, never guessed. */
export function parseBuilderCsv(text: string): ParsedFile {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (!lines.length) return { fills: [], rows: 0, skipped: 0, firstAt: null, lastAt: null, columns: [], unknownColumns: [], subBuilderColumns: [], subBuilderRows: 0 };
  const header = csvLine(lines[0]).map((h) => h.trim().toLowerCase());
  const col = Object.fromEntries(header.map((h, i) => [h, i])) as Record<string, number>;
  const missing = NEEDED.filter((name) => col[name] === undefined);
  if (missing.length) throw new Error(`builder file: no column ${missing.join(", ")} (header: ${header.join(",")})`);
  const unknownColumns = header.filter((name) => !(FILE_COLUMNS as readonly string[]).includes(name));
  const subBuilderColumns = unknownColumns.filter(isSubBuilderColumn);
  const subBuilderAt = header.flatMap((name, i) => (subBuilderColumns.includes(name) ? [i] : []));
  let subBuilderRows = 0;
  const fills: Fill[] = [];
  let skipped = 0;
  let firstAt: number | null = null;
  let lastAt: number | null = null;
  for (const line of lines.slice(1)) {
    const cells = csvLine(line);
    /* A value that says «nothing» in the file's own ways — empty, an empty list or map, null — is not a share. */
    if (subBuilderAt.some((i) => !["", "[]", "{}", "null", "none", "na"].includes((cells[i] ?? "").trim().toLowerCase()))) subBuilderRows += 1;
    const at = timeOf(cells[col.time] ?? "");
    const user = (cells[col.user] ?? "").trim().toLowerCase();
    const coin = (cells[col.coin] ?? "").trim();
    const px = Number(cells[col.px]);
    const sz = Number(cells[col.sz]);
    const fee = Number(cells[col.builder_fee]);
    if (!Number.isFinite(at) || !/^0x[0-9a-f]{40}$/.test(user) || !coin || !(px > 0) || !(sz > 0) || !Number.isFinite(fee) || fee < 0) {
      skipped += 1;
      continue;
    }
    const crossedRaw = col.crossed === undefined ? "" : (cells[col.crossed] ?? "").trim().toLowerCase();
    fills.push({
      at,
      user,
      coin,
      px,
      sz,
      notional: px * sz,
      builderFee: fee,
      crossed: crossedRaw === "true" ? true : crossedRaw === "false" ? false : null,
      tif: col.tif === undefined ? null : (cells[col.tif] ?? "").trim() || null,
      from: "file",
      inferred: false,
      tid: null,
    });
    if (lastAt === null || at > lastAt) lastAt = at;
    if (firstAt === null || at < firstAt) firstAt = at;
  }
  return { fills, rows: lines.length - 1, skipped, firstAt, lastAt, columns: header, unknownColumns, subBuilderColumns, subBuilderRows };
}

/** One fill as `userFills` / `userFillsByTime` answer. */
export type UserFillWire = Readonly<{
  coin?: unknown;
  px?: unknown;
  sz?: unknown;
  time?: unknown;
  builderFee?: unknown;
  crossed?: unknown;
  liquidation?: unknown;
  tid?: unknown;
}>;

/**
 * A trader's own fill as RXN's, when it can be: it paid a builder fee (`builderFee` is absent at `f` = 0, so post-only
 * fills are never seen this way) at the rate RXN charges on that market — 2 bps anywhere, 0.5 bps on a HIP-3 market.
 * Another frontend at the same rate would pass too: that is why such a fill is `inferred` and the indexer bounds it. Not
 * 1 bp: no order of RXN paid it before the passive rate of algorithms, and many frontends do — until then only the builder's file names such a fill.
 */
export function rxnFillOf(user: string, raw: UserFillWire): Fill | null {
  const coin = typeof raw.coin === "string" ? raw.coin : "";
  const px = Number(raw.px);
  const sz = Number(raw.sz);
  const at = Number(raw.time);
  const fee = raw.builderFee === undefined || raw.builderFee === null ? NaN : Number(raw.builderFee);
  if (!coin || !(px > 0) || !(sz > 0) || !Number.isFinite(at) || !(fee > 0)) return null;
  const fill: Fill = {
    at,
    user: user.toLowerCase(),
    coin,
    px,
    sz,
    notional: px * sz,
    builderFee: fee,
    crossed: typeof raw.crossed === "boolean" ? raw.crossed : null,
    tif: null,
    from: "userFills",
    inferred: true,
    tid: typeof raw.tid === "number" && Number.isSafeInteger(raw.tid) ? raw.tid : null,
  };
  const tier = tierOf(fill);
  if (tier === "2") return kindOf(coin) === "spot" ? null : fill;
  if (tier === "0.5") return kindOf(coin) === "hip3" ? fill : null;
  return null;
}

/**
 * A fill as both places can name it — the file has no trade id — to match a trader's fill against the file's at the edge
 * of the hours the file covers. Two equal fills in one second are two: matching consumes one file fill per trader fill.
 */
export const fillKey = (f: Pick<Fill, "user" | "coin" | "px" | "sz" | "at">): string => `${f.user}|${f.coin}|${f.px}|${f.sz}|${Math.floor(f.at / 1000)}`;
