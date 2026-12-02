/**
 * The account's day limit: one limit a day for the whole account, the same for a hand on the
 * ticket, RXN's algorithms (a chase, a scale, a TWAP, the grid), a bot and an agent through RXN's MCP server on this
 * device. The person says how much the account may lose in a day, how much it may trade, and the highest leverage an
 * order may open with; every action that adds risk asks this module first, whoever sends it, and none of them keeps a
 * limit of its own.
 *
 * - **One day, the whole account.** The day is the device's: from local midnight to the next real one (`dayBounds`: a day
 *   of 23 or 25 hours where the clocks change). What it came to is counted from the account's fills on every dex — closed
 *   results less Hyperliquid's fee and RXN's — and its funding (`dayTally`), so a loss made by hand counts for an agent
 *   and an agent's for the hand. A HIP-3 dex margined in another stablecoin (USDH, USDe, USD₮0) counts its fills at $1 a
 *   token (`DAY_STABLES`); a fill paid in any other token cannot be said in dollars, and the day is then not read
 *   (`parseDayFills`). An open position counts once it closes: what it may still lose is its stop's and Guard's to hold.
 * - **It only restrains.** A close, a cancel, a reduce-only order, a stop, the Guard and «Panic» never ask it
 *   (`DayAction.opens` false — always through). It opens nothing, cancels nothing, closes nothing by itself: an order
 *   already resting stays where the person left it.
 * - **Not read is not zero.** With a loss or volume limit set, an action that opens while the day's fills are not read —
 *   or were read on another day — is refused (`DAY_UNREAD`), never let through on a count of nothing.
 * - **RXN's rule, not Hyperliquid's.** It holds what RXN sends: an order placed in Hyperliquid's own app or another
 *   builder's with the same wallet never asks it (its fills still count toward the day).
 * - **Tomorrow.** A limit reached waits for the next local midnight (`resetsAt`); the leverage ceiling is not a day's and
 *   has none. A limit made stricter holds at once; one made looser, or turned off, from the next midnight
 *   (`tighterDayLimit`) — never the same day it stopped.
 *
 * Pure, no words. Relative imports only: `node --test` imports this module directly.
 */

import type { OwnFunding } from "./funding.ts";
import type { PerpFill } from "./info.ts";

/**
 * The tokens a fill's results and fees are counted in at $1 a token: USDC, and the stablecoins HIP-3 dexes margin in —
 * Hyperliquid's USDH, Ethena's USDe, Tether's USD₮0 (and USDT). A fill paid in any other token is not counted in dollars.
 */
export const DAY_STABLES: ReadonlySet<string> = new Set(["USDC", "USDH", "USDE", "USDT0", "USDT"]);

const HIP3_COIN = /^[a-z0-9]{1,16}:[^:/@\s]+$/;
const rec = (value: unknown): Record<string, unknown> | null => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null);
const fin = (value: unknown): number | null => {
  const n = typeof value === "string" && value.trim() !== "" ? Number(value) : typeof value === "number" ? value : Number.NaN;
  return Number.isFinite(n) ? n : null;
};

/** A page of `userFillsByTime` for the day: the fills it counts, the tokens it could not, and how many rows the page held. */
export type DayFillsPage = Readonly<{ fills: readonly PerpFill[]; foreign: readonly string[]; rows: number; newest: number | null }>;

/**
 * `userFillsByTime` read for the day: the fills of every perp dex — Hyperliquid's own and each HIP-3 dex («xyz:TSLA») —
 * and of outcome markets, their results and fees in a stablecoin of `DAY_STABLES` counted at $1; spot pairs («@107»,
 * «PURR/USDC») are not perps and are skipped. A perp fill paid in another token is named in `foreign`: the day it falls in
 * cannot be said in dollars. `rows` and `newest` — the page as Hyperliquid sent it, all rows, for its next page.
 */
export function parseDayFills(body: unknown): DayFillsPage | null {
  if (!Array.isArray(body)) return null;
  const fills: PerpFill[] = [];
  const foreign = new Set<string>();
  let newest: number | null = null;
  for (const raw of body) {
    const f = rec(raw);
    const time = fin(f?.time);
    if (time !== null) newest = newest === null ? time : Math.max(newest, time);
    const coin = typeof f?.coin === "string" ? f.coin : null;
    const price = fin(f?.px);
    const size = fin(f?.sz);
    if (!f || !coin || time === null || price === null || size === null) continue;
    if (!(HIP3_COIN.test(coin) || !/[:/@]/.test(coin))) continue;
    const token = typeof f.feeToken === "string" ? f.feeToken.toUpperCase() : "USDC";
    if (!DAY_STABLES.has(token)) {
      foreign.add(token);
      continue;
    }
    fills.push({
      coin,
      time,
      price,
      size,
      side: f.side === "B" ? "buy" : "sell",
      direction: typeof f.dir === "string" ? f.dir : "",
      fee: (fin(f.fee) ?? 0) - (fin(f.builderFee) ?? 0),
      builderFee: fin(f.builderFee) ?? 0,
      closedPnl: fin(f.closedPnl) ?? 0,
      startPosition: fin(f.startPosition),
      hash: typeof f.hash === "string" ? f.hash : "",
      orderId: fin(f.oid) ?? 0,
      tradeId: fin(f.tid) ?? 0,
    });
  }
  return { fills, foreign: [...foreign], rows: body.length, newest };
}

/**
 * The start of the local day a moment falls in; `offsetMinutes` — the page's `Date#getTimezoneOffset()` at that moment.
 * Here, not with the scalper's tools, so what counts a day reaches nothing of an order.
 */
export function dayStart(now: number, offsetMinutes: number): number {
  const local = now - offsetMinutes * 60_000;
  return local - (((local % 86_400_000) + 86_400_000) % 86_400_000) + offsetMinutes * 60_000;
}

/** The device's offset from UTC: one for the whole day, or at each moment (`Date#getTimezoneOffset()` of that moment). */
export type DayOffset = number | ((at: number) => number);

/**
 * The day a moment falls in: from the first moment of its local date to the first of the next — 23 or 25 hours where the
 * clocks change, the offset read at each midnight.
 */
export function dayBounds(now: number, offset: DayOffset): Readonly<{ since: number; until: number }> {
  const at = (t: number) => (typeof offset === "function" ? offset(t) : offset);
  /* The local date of a moment, as a count of days. */
  const dateOf = (t: number) => Math.floor((t - at(t) * 60_000) / DAY_MS);
  /* The midnight of the day a moment falls in, by the offset of the moment; then moved by the hour the clocks moved
     between that midnight and the moment — never a midnight taken in the last hour of a day of 25. */
  const guessOf = (t: number) => {
    const guess = dayStart(t, at(t));
    return guess + (at(guess) - at(t)) * 60_000;
  };
  /* Where the clocks go back from 01:00 to 00:00 (the Azores, Havana), the date's first hour comes twice: the moment just
     before the second 00:00 is the same date, and the day began at the first. */
  const midnightOf = (t: number) => {
    let midnight = guessOf(t);
    for (let n = 0; n < 2 && dateOf(midnight - 1) === dateOf(t); n++) midnight = guessOf(midnight - 1);
    return midnight;
  };
  const since = midnightOf(now);
  /* 26 hours on is past the next midnight and before the one after, whatever the day's length. */
  return { since, until: midnightOf(since + DAY_MS + 2 * 3_600_000) };
}

export type DayLimit = Readonly<{
  /** The most the account may lose in a day, dollars: the day's closed results, both fees and funding; null — no limit. */
  lossUsd: number | null;
  /** The most it may trade in a day, dollars of the value of its fills; null — no limit. */
  volumeUsd: number | null;
  /** The highest leverage an order that opens may have; null — the market's own maximum. */
  leverage: number | null;
}>;

/** No limit: as before the day limit, and what a person who never set one has. */
export const DAY_LIMIT_NONE: DayLimit = { lossUsd: null, volumeUsd: null, leverage: null };

/** What a limit may be: a loss of $1 to $10 m, a volume of $10 (Hyperliquid's least order) to $10 bn, leverage 1–50×. */
export const DAY_LIMIT_BOUNDS = {
  lossMin: 1,
  lossMax: 10_000_000,
  volumeMin: 10,
  volumeMax: 10_000_000_000,
  leverageMin: 1,
  leverageMax: 50,
} as const;

/** One day, ms. */
export const DAY_MS = 86_400_000;

/** A number within its range: past an end, that end — a limit set too strict is kept strict, never dropped to «none». */
const bounded = (value: unknown, min: number, max: number, whole = false): number | null => {
  const n = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  if (typeof n !== "number" || !Number.isFinite(n) || n <= 0) return null;
  const kept = Math.min(max, Math.max(min, n));
  return whole ? Math.round(kept) : Math.round(kept * 100) / 100;
};

/** A limit as the device kept it, or as a form typed it: an empty, zero or unreadable field is «no limit». */
export function sanitizeDayLimit(raw: unknown): DayLimit {
  const value = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const b = DAY_LIMIT_BOUNDS;
  return {
    lossUsd: bounded(value.lossUsd, b.lossMin, b.lossMax),
    volumeUsd: bounded(value.volumeUsd, b.volumeMin, b.volumeMax),
    leverage: bounded(value.leverage, b.leverageMin, b.leverageMax, true),
  };
}

/** Whether any part of the limit is set. */
export function dayLimitSet(limit: DayLimit | null | undefined): limit is DayLimit {
  return !!limit && (limit.lossUsd !== null || limit.volumeUsd !== null || limit.leverage !== null);
}

/** Whether the limit needs the day's fills: a loss or a volume, not leverage alone. */
export function dayLimitCounts(limit: DayLimit | null | undefined): boolean {
  return !!limit && (limit.lossUsd !== null || limit.volumeUsd !== null);
}

/** The stricter of two parts: a number under none, the smaller of two numbers. */
const stricter = (a: number | null, b: number | null): number | null => (a === null ? b : b === null ? a : Math.min(a, b));

/**
 * What holds today when a person changes the limit: each part the stricter of the old and the new. A stricter limit
 * holds at once; a looser one — or none — only from the next local midnight: the limit restrains, and a day it stopped is
 * never opened again by turning it down that same day.
 */
export function tighterDayLimit(a: DayLimit, b: DayLimit): DayLimit {
  return { lossUsd: stricter(a.lossUsd, b.lossUsd), volumeUsd: stricter(a.volumeUsd, b.volumeUsd), leverage: stricter(a.leverage, b.leverage) };
}

export function sameDayLimit(a: DayLimit, b: DayLimit): boolean {
  return a.lossUsd === b.lossUsd && a.volumeUsd === b.volumeUsd && a.leverage === b.leverage;
}

const KEYS = { loss: "lossUsd", volume: "volumeUsd", leverage: "leverage" } as const;

/**
 * The limit in one line, as an agent's configuration carries it (`RXN_MCP_DAY_LIMIT`) and rxn.gg writes it for the person
 * to copy: «loss=100,volume=50000,leverage=5»; «off» for none.
 */
export function dayLimitText(limit: DayLimit): string {
  const parts = (Object.entries(KEYS) as [keyof typeof KEYS, keyof DayLimit][]).flatMap(([word, key]) => (limit[key] === null ? [] : [`${word}=${limit[key]}`]));
  return parts.length ? parts.join(",") : "off";
}

/**
 * The line back: «loss=100», «volume=50000,leverage=5», «off» or nothing — no limit. Null for anything else (an unknown
 * word, a value that is not a number above zero, a word twice): a limit the person meant must never be read as none.
 */
export function parseDayLimitText(text: string | null | undefined): DayLimit | null {
  const line = (text ?? "").trim().toLowerCase();
  if (line === "" || line === "off" || line === "none") return DAY_LIMIT_NONE;
  const out: Record<string, number> = {};
  for (const part of line.split(",")) {
    const match = /^\s*(loss|volume|leverage)\s*[=:]\s*([0-9]+(?:\.[0-9]+)?)\s*$/.exec(part);
    if (!match) return null;
    const key = KEYS[match[1] as keyof typeof KEYS];
    if (key in out || !(Number(match[2]) > 0)) return null;
    out[key] = Number(match[2]);
  }
  return sanitizeDayLimit(out);
}

/** What the account's day came to, from local midnight. */
export type DayTally = Readonly<{
  /** Local midnight that began the day, and the next. */
  since: number;
  until: number;
  /** Closed results, less both fees, plus funding: above zero — made. */
  result: number;
  /** Closed results alone, both fees, and the funding (below zero — paid). */
  closed: number;
  fees: number;
  funding: number;
  /** The value of every fill of the day, dollars: what Hyperliquid counts as volume. */
  volume: number;
  /** Orders that filled, each counted once. */
  orders: number;
}>;

/** A fill as the day knows it: read twice — the same order, trade, hash and moment — it is one fill (`dayTally`). */
export function dayFillKey(fill: PerpFill): string {
  return `${fill.orderId}:${fill.tradeId}:${fill.hash}:${fill.time}`;
}

/** A row of funding as the day knows it: one coin's payment at one moment. */
export function dayFundingKey(row: OwnFunding): string {
  return `${row.time}:${row.coin}`;
}

/**
 * The day so far: fills and funding from local midnight (`offset` — the device's `Date#getTimezoneOffset()`, or a
 * function of the moment), on every dex. A fill read twice — the same order and trade id — counts once (`dayFillKey`), as
 * does a row of funding (`dayFundingKey`): a read that goes on from the newest row it had may bring it again.
 */
export function dayTally(fills: readonly PerpFill[], funding: readonly OwnFunding[], now: number, offset: DayOffset): DayTally {
  const { since, until } = dayBounds(now, offset);
  return tallyBetween(fills, funding, since, until);
}

/**
 * What the account came to from `since` to `until` — the day's count over any span (a plan's week, `plan.ts`): closed
 * results less both fees, plus funding, on every dex; a fill or a row of funding read twice counts once.
 */
export function tallyBetween(fills: readonly PerpFill[], funding: readonly OwnFunding[], since: number, until: number): DayTally {
  const seen = new Set<string>();
  const orders = new Set<number>();
  let closed = 0;
  let fees = 0;
  let volume = 0;
  for (const fill of fills) {
    if (fill.time < since || fill.time >= until) continue;
    const key = dayFillKey(fill);
    if (seen.has(key)) continue;
    seen.add(key);
    orders.add(fill.orderId);
    closed += fill.closedPnl;
    fees += fill.fee + fill.builderFee;
    volume += Math.abs(fill.price * fill.size);
  }
  let paid = 0;
  const hours = new Set<string>();
  for (const row of funding) {
    if (row.time < since || row.time >= until) continue;
    const key = dayFundingKey(row);
    if (hours.has(key)) continue;
    hours.add(key);
    paid += row.usdc;
  }
  return { since, until, result: closed - fees + paid, closed, fees, funding: paid, volume, orders: orders.size };
}

/** An action that asks the limit, as the tool that sends it says it. */
export type DayAction = Readonly<{
  /**
   * Whether it adds risk: an order that may open or add to a position, shares bought, more leverage. A close, a cancel, a
   * reduce-only order, a stop or a take-profit, the Guard and «Panic» do not — and always go.
   */
  opens: boolean;
  /** The dollars of value it may trade, when known: what it would add to the day's volume. */
  valueUsd?: number | null;
  /** The leverage it opens with, when it has one (not an outcome share). */
  leverage?: number | null;
}>;

export type DayLimitProblem =
  /** The day's loss reached the limit. */
  | "DAY_LOSS"
  /** The day's volume reached the limit. */
  | "DAY_VOLUME"
  /** This order would take the day's volume past the limit: a smaller one may still go. */
  | "DAY_VOLUME_ORDER"
  /** The order opens with more leverage than the limit allows. */
  | "DAY_LEVERAGE"
  /** A loss or volume limit is set and the day's fills are not read. */
  | "DAY_UNREAD";

export const DAY_LIMIT_PROBLEMS: readonly DayLimitProblem[] = ["DAY_LOSS", "DAY_VOLUME", "DAY_VOLUME_ORDER", "DAY_LEVERAGE", "DAY_UNREAD"];

export function isDayLimitProblem(code: unknown): code is DayLimitProblem {
  return (DAY_LIMIT_PROBLEMS as readonly unknown[]).includes(code);
}

export type DayVerdict = Readonly<{
  ok: boolean;
  problem: DayLimitProblem | null;
  /** When a day's limit lets new orders through again: the next local midnight; null — not a day's (leverage, unread). */
  resetsAt: number | null;
}>;

const PASS: DayVerdict = { ok: true, problem: null, resetsAt: null };
const EPS = 1e-9;

/** Whether a tally is today's: read on another day, it says nothing of this one. */
export function tallyIsToday(tally: DayTally | null | undefined, now: number): tally is DayTally {
  return !!tally && now >= tally.since && now < tally.until;
}

/**
 * The one check before any action that adds risk, from any input: it goes, or why not. A way out (`opens` false) always
 * goes; no limit — everything goes, as before.
 */
export function dayLimitCheck(limit: DayLimit | null | undefined, tally: DayTally | null | undefined, action: DayAction, now: number): DayVerdict {
  if (!action.opens || !dayLimitSet(limit)) return PASS;
  const leverage = action.leverage ?? null;
  if (limit.leverage !== null && leverage !== null && leverage > limit.leverage + EPS) return { ok: false, problem: "DAY_LEVERAGE", resetsAt: null };
  if (!dayLimitCounts(limit)) return PASS;
  if (!tallyIsToday(tally, now)) return { ok: false, problem: "DAY_UNREAD", resetsAt: null };
  if (limit.lossUsd !== null && tally.result <= -limit.lossUsd + EPS) return { ok: false, problem: "DAY_LOSS", resetsAt: tally.until };
  if (limit.volumeUsd !== null) {
    if (tally.volume >= limit.volumeUsd - EPS) return { ok: false, problem: "DAY_VOLUME", resetsAt: tally.until };
    const value = action.valueUsd ?? null;
    if (value !== null && Number.isFinite(value) && value > 0 && tally.volume + value > limit.volumeUsd + EPS) return { ok: false, problem: "DAY_VOLUME_ORDER", resetsAt: tally.until };
  }
  return PASS;
}

/** The limit as a person reads it: what is left today, what was reached, and when it lifts. */
export type DayStanding = Readonly<{
  set: boolean;
  /** Whether the day's fills are read for today (always true with no loss or volume limit). */
  read: boolean;
  /** A limit reached: new orders wait until `resetsAt`. */
  reached: "DAY_LOSS" | "DAY_VOLUME" | null;
  /** Dollars the account may still lose today before new orders stop; null — no loss limit or not read. */
  lossLeft: number | null;
  /** Dollars it may still trade today; null — no volume limit or not read. */
  volumeLeft: number | null;
  /** The day's result and volume so far; null — not read. */
  result: number | null;
  volume: number | null;
  /** The next local midnight. */
  resetsAt: number | null;
}>;

export function dayStanding(limit: DayLimit | null | undefined, tally: DayTally | null | undefined, now: number): DayStanding {
  const set = dayLimitSet(limit);
  const counts = dayLimitCounts(limit);
  const today = tallyIsToday(tally, now) ? tally : null;
  if (!set || !today) return { set, read: !counts || today !== null, reached: null, lossLeft: null, volumeLeft: null, result: today?.result ?? null, volume: today?.volume ?? null, resetsAt: today?.until ?? null };
  const lossLeft = limit.lossUsd === null ? null : Math.max(0, limit.lossUsd + today.result);
  const volumeLeft = limit.volumeUsd === null ? null : Math.max(0, limit.volumeUsd - today.volume);
  const verdict = dayLimitCheck(limit, today, { opens: true }, now);
  const reached = verdict.problem === "DAY_LOSS" || verdict.problem === "DAY_VOLUME" ? verdict.problem : null;
  return { set, read: true, reached, lossLeft, volumeLeft, result: today.result, volume: today.volume, resetsAt: today.until };
}

/** Hyperliquid gives at most this many fills a read; the day reads this many pages at most (`DAY_FILL_PAGES`). */
export const DAY_FILL_PAGE = 2_000;
export const DAY_FILL_PAGES = 10;
/** …and at most this many rows of funding a read, the day as many pages. */
export const DAY_FUNDING_PAGE = 500;
export const DAY_FUNDING_PAGES = 10;

/**
 * Where the next page of a day's read starts, or null when the read is whole: a page shorter than Hyperliquid's most is
 * the last; a full one goes on from its newest row (the same moment again — a row read twice counts once).
 */
export function nextPageFrom(rows: readonly Readonly<{ time: number }>[] | Readonly<{ rows: number; newest: number | null }>, pageSize: number): number | null {
  if (!Array.isArray(rows)) {
    const page = rows as Readonly<{ rows: number; newest: number | null }>;
    return page.rows < pageSize ? null : page.newest;
  }
  if (rows.length < pageSize) return null;
  let newest = -Infinity;
  for (const row of rows as readonly Readonly<{ time: number }>[]) newest = Math.max(newest, row.time);
  return Number.isFinite(newest) ? newest : null;
}
