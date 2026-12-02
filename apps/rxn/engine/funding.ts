/**
 * Funding Radar: the one place where funding is read,
 * normalised, counted and turned into a holding cost — every block, the ticket
 * and the server's history collector use these numbers and never work them
 * out again on their own.
 *
 * Facts it stands on (hyperliquid.gitbook.io trading/funding; live calls of
 * 11.10 and 12.10):
 * - Hyperliquid pays every hour: `hourly = F_8h / 8`, `F_8h = P + clamp(I − P,
 *   ±0.0005)`, `I = 0.0001` per 8 h — so a quiet market sits exactly at
 *   0.00125 % an hour, 10.95 % a year simple. Positive — longs pay shorts, on
 *   the oracle notional.
 * - `fundingHistory` rows are settled hours, at most 500 a call, ascending,
 *   timed a few ms after the hour — so every row is put in its hour.
 * - `predictedFundings` gives Hyperliquid, Binance and Bybit each per its own
 *   interval (1 h, 4 h, 8 h — and Binance changes it without notice): a rate
 *   is always divided by the interval it came with, never by a fixed 8. Coins
 *   Hyperliquid has delisted, venues without the coin and Binance's «0.0»
 *   without an interval are no data — never a 0 % rate.
 * - Builder-deployed markets (HIP-3) are not read here: the terminal trades
 *   Hyperliquid's own markets (`info.ts`); they have their own formula per
 *   asset and no prediction.
 *
 * Every holding cost and every yearly figure is an estimate, not a forecast:
 * the page says so beside it, with the realised spread of past hours.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

export const HOUR_MS = 3_600_000;

/** The interest part alone, per hour: what a market pays when its price sits on the oracle. */
export const BASELINE_HOURLY = 0.0000125;
/** Hyperliquid's interest per 8 h and the clamp around it (validator-run markets). */
export const HL_INTEREST_8H = 0.0001;
export const HL_CLAMP_8H = 0.0005;
/** Hyperliquid's cap: 4 % an hour, every market. */
export const HL_CAP_HOURLY = 0.04;

/** The history the server keeps per market, and the windows the page counts. */
export const HISTORY_DAYS = 90;
export const HISTORY_HOURS = HISTORY_DAYS * 24;
export const WINDOWS = [24, 24 * 7, 24 * 30, 24 * 90] as const;
export type WindowHours = (typeof WINDOWS)[number];
/** Fewer settled hours than this, and the spread of a window is drawn faint: three days is the least it says anything. */
export const THIN_SAMPLE = 72;

const num = (value: unknown): number | null => {
  const n = typeof value === "string" ? Number(value) : typeof value === "number" ? value : Number.NaN;
  return Number.isFinite(n) ? n : null;
};
const record = (value: unknown): Record<string, unknown> | null => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null);

/** The hour a moment belongs to: its start, in ms. */
export const hourOf = (time: number): number => Math.floor(time / HOUR_MS) * HOUR_MS;

/** When Hyperliquid pays next: the next full hour (its own `nextFundingTime` lags an hour behind). */
export function nextHourly(now: number): number {
  return hourOf(now) + HOUR_MS;
}

/** Hyperliquid's hourly rate from an hour's averaged premium — the documented formula, for validator-run markets. */
export function fundingFromPremium(premium: number, interest8h = HL_INTEREST_8H, clamp8h = HL_CLAMP_8H): number {
  const pull = Math.min(clamp8h, Math.max(-clamp8h, interest8h - premium));
  const hourly = (premium + pull) / 8;
  return Math.min(HL_CAP_HOURLY, Math.max(-HL_CAP_HOURLY, hourly));
}

/* -------------------------------------------------------------- units -- */

/** One unit for every number on screen, chosen by the person: an hour, 8 h, a day, a year (simple — said so). */
export const UNITS = ["hour", "8h", "day", "year"] as const;
export type FundingUnit = (typeof UNITS)[number];
export const UNIT_HOURS: Readonly<Record<FundingUnit, number>> = { hour: 1, "8h": 8, day: 24, year: 8_760 };

export function isUnit(value: unknown): value is FundingUnit {
  return typeof value === "string" && (UNITS as readonly string[]).includes(value);
}

/** An hourly rate in the chosen unit, as a fraction. */
export function inUnit(hourly: number, unit: FundingUnit): number {
  return hourly * UNIT_HOURS[unit];
}

/** A rate per its own interval, per hour. Null without a usable interval. */
export function perHour(rate: number, intervalHours: number): number | null {
  return Number.isFinite(rate) && Number.isFinite(intervalHours) && intervalHours > 0 && intervalHours <= 24 ? rate / intervalHours : null;
}

/** Exactly the interest part — nothing else moved the rate this hour. */
export function atBaseline(hourly: number): boolean {
  return Math.abs(hourly - BASELINE_HOURLY) < 1e-10;
}

/* ------------------------------------------------------------ history -- */

/** One settled hour of a market: its start, the rate paid per hour, the hour's averaged premium. */
export type FundingHour = Readonly<{ hour: number; rate: number; premium: number | null }>;

/** `fundingHistory`: the settled hours, each in its hour, ascending; null when the answer is not a list. */
export function parseFundingHistory(body: unknown, coin?: string): readonly FundingHour[] | null {
  if (!Array.isArray(body)) return null;
  const out: FundingHour[] = [];
  for (const raw of body) {
    const row = record(raw);
    const time = num(row?.time);
    const rate = num(row?.fundingRate);
    if (!row || time === null || rate === null || (coin && row.coin !== coin)) continue;
    out.push({ hour: hourOf(time), rate, premium: num(row.premium) });
  }
  return out.sort((a, b) => a.hour - b.hour);
}

/** Hours read twice counted once (the newer reading wins), ascending, only the last `keepHours` before the newest. */
export function mergeHours(kept: readonly FundingHour[], incoming: readonly FundingHour[], keepHours = HISTORY_HOURS): readonly FundingHour[] {
  const byHour = new Map<number, FundingHour>();
  for (const row of kept) byHour.set(row.hour, row);
  for (const row of incoming) byHour.set(row.hour, row);
  const rows = [...byHour.values()].sort((a, b) => a.hour - b.hour);
  const newest = rows.at(-1)?.hour;
  if (newest === undefined) return rows;
  const from = newest - (keepHours - 1) * HOUR_MS;
  return rows.filter((row) => row.hour >= from);
}

/** The history as the server sends it: `[hour index, rate, premium]` — a third of the bytes of the venue's rows. */
export type PackedHour = readonly [number, number, number | null];

export function packHours(rows: readonly FundingHour[]): PackedHour[] {
  return rows.map((row) => [row.hour / HOUR_MS, row.rate, row.premium]);
}

export function unpackHours(raw: unknown): readonly FundingHour[] | null {
  if (!Array.isArray(raw)) return null;
  const out: FundingHour[] = [];
  for (const entry of raw) {
    if (!Array.isArray(entry)) continue;
    const index = num(entry[0]);
    const rate = num(entry[1]);
    if (index === null || rate === null || !Number.isInteger(index) || index <= 0) continue;
    out.push({ hour: index * HOUR_MS, rate, premium: num(entry[2]) });
  }
  return out.sort((a, b) => a.hour - b.hour);
}

/* -------------------------------------------------------- percentiles -- */

/** A percentile of sorted values, linearly between neighbours (the usual «type 7»). */
export function percentile(sorted: readonly number[], p: number): number | null {
  if (!sorted.length) return null;
  const at = Math.min(1, Math.max(0, p)) * (sorted.length - 1);
  const low = Math.floor(at);
  const high = Math.ceil(at);
  return sorted[low] + (sorted[high] - sorted[low]) * (at - low);
}

export type FundingStats = Readonly<{
  window: number;
  /** Settled hours in the window — what the spread stands on. */
  hours: number;
  mean: number;
  p10: number;
  p50: number;
  p90: number;
  min: number;
  max: number;
  /** Hours longs paid, of all. */
  positiveShare: number;
  /** Hours the rate was not the interest part alone: most hours of a quiet market sit exactly at the baseline. */
  offBaselineShare: number;
  /** Fewer hours than `THIN_SAMPLE`: drawn faint. */
  thin: boolean;
}>;

/** What the settled hours of the last `window` hours say — counted from the newest settled hour. Null with none. */
export function fundingStats(rows: readonly FundingHour[], window: number, now: number): FundingStats | null {
  /* A row is timed at the hour it settles: at 14:30 the newest is 14:00's, and a day is 15:00 yesterday … 14:00. */
  const from = hourOf(now) - window * HOUR_MS;
  const rates = rows.filter((row) => row.hour > from && row.hour <= hourOf(now)).map((row) => row.rate);
  if (!rates.length) return null;
  const sorted = [...rates].sort((a, b) => a - b);
  const sum = rates.reduce((total, rate) => total + rate, 0);
  return {
    window,
    hours: rates.length,
    mean: sum / rates.length,
    p10: percentile(sorted, 0.1) as number,
    p50: percentile(sorted, 0.5) as number,
    p90: percentile(sorted, 0.9) as number,
    min: sorted[0],
    max: sorted[sorted.length - 1],
    positiveShare: rates.filter((rate) => rate > 0).length / rates.length,
    offBaselineShare: rates.filter((rate) => !atBaseline(rate)).length / rates.length,
    thin: rates.length < THIN_SAMPLE,
  };
}

/** Asked again: after a failure — in half a minute; while the hour that just struck is not in yet — every minute (the
    server's edge keeps an answer for a minute); otherwise once the next hour has struck. */
export function historyDue(kept: Readonly<{ newest: number | null; triedAt: number; failed: boolean }> | null, now: number): boolean {
  if (!kept) return true;
  if (kept.failed) return now - kept.triedAt >= 30_000;
  if ((kept.newest ?? 0) < hourOf(now)) return now - kept.triedAt >= 60_000;
  return now >= nextHourly(kept.triedAt);
}

/** The last settled hour: what was paid, and when. */
export function lastPaid(rows: readonly FundingHour[]): FundingHour | null {
  return rows.at(-1) ?? null;
}

/* ------------------------------------------------------- holding cost -- */

export type Side = "long" | "short";

/**
 * What holding a position costs over `hours` at a rate per hour, in dollars:
 * above zero the position pays, below zero it receives. Hyperliquid pays on
 * the oracle notional — `notional` is the size times the oracle price.
 */
export function holdingCost(side: Side, notional: number, hourly: number, hours: number): number {
  const cost = (side === "long" ? 1 : -1) * Math.abs(notional) * hourly * hours;
  return cost === 0 ? 0 : cost;
}

export type HoldingBand = Readonly<{
  /** At the rate of this hour, as if it stayed. */
  now: number | null;
  /** As the past hours ran: the cheaper tenth, the middle, the dearer tenth (for this side); null without history. */
  low: number | null;
  mid: number | null;
  high: number | null;
  /** The window the band comes from and how many settled hours stand behind it (0 — none read yet). */
  window: number;
  hours: number;
  /** Fewer hours than `THIN_SAMPLE`: the range is not said — only this hour's rate. */
  thin: boolean;
}>;

/**
 * The cost of holding as an estimate, never a forecast: the rate of this hour
 * held for `hours`, and the band past hours give — for a short the dear end of
 * the rates is its cheap end.
 */
export function holdingBand(side: Side, notional: number, hours: number, stats: FundingStats | null, nowHourly: number | null): HoldingBand | null {
  if (!(Math.abs(notional) > 0) || !(hours > 0) || (!stats && nowHourly === null)) return null;
  const at = (hourly: number) => holdingCost(side, notional, hourly, hours);
  const now = nowHourly === null ? null : at(nowHourly);
  /* Too few settled hours to say what is usual: this hour's rate alone (skill rule 10). */
  if (!stats || stats.thin) return { now, low: null, mid: null, high: null, window: stats?.window ?? 0, hours: stats?.hours ?? 0, thin: true };
  const [low, high] = side === "long" ? [at(stats.p10), at(stats.p90)] : [at(stats.p90), at(stats.p10)];
  return { now, low, mid: at(stats.p50), high, window: stats.window, hours: stats.hours, thin: false };
}

/**
 * A sum as a person types it, in either language: «1 000,50», «1,000.50»,
 * «1000.5». A comma with exactly three digits after it (and no point) groups
 * thousands — «1,000» is a thousand, never one. Null when it is not a sum.
 */
export function parseAmount(text: string): number | null {
  const clean = text.replace(/[\s $]/g, "");
  if (!clean) return null;
  let normal: string;
  if (clean.includes(",") && clean.includes(".")) normal = clean.lastIndexOf(",") > clean.lastIndexOf(".") ? clean.replace(/\./g, "").replace(",", ".") : clean.replace(/,/g, "");
  else if (/^\d{1,3}(,\d{3})+$/.test(clean)) normal = clean.replace(/,/g, "");
  else normal = clean.replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(normal)) return null;
  const value = Number(normal);
  return Number.isFinite(value) ? value : null;
}

/* --------------------------------------------------------------- basis -- */

/** How far the mark stands from the oracle, as a fraction: above zero the perp trades rich, and longs tend to pay. */
export function basis(mark: number | null, oracle: number | null): number | null {
  return mark !== null && oracle !== null && oracle > 0 && mark > 0 ? mark / oracle - 1 : null;
}

/* ---------------------------------------------------------- predicted -- */

export const VENUES = ["hyperliquid", "binance", "bybit"] as const;
export type Venue = (typeof VENUES)[number];
const VENUE_NAMES: Readonly<Record<string, Venue>> = { HlPerp: "hyperliquid", BinPerp: "binance", BybitPerp: "bybit" };

export type VenueRate = Readonly<{
  /** The rate per hour, from the venue's own interval. */
  hourly: number;
  /** The rate as the venue states it, per its interval. */
  rate: number;
  intervalHours: number;
  /** When it is paid next; for Hyperliquid — the next full hour; null when the venue's time has passed (it may lag). */
  next: number | null;
}>;

export type PredictedRow = Readonly<{ coin: string; venues: Readonly<Record<Venue, VenueRate | null>> }>;

/**
 * `predictedFundings`: each coin's next rate on Hyperliquid, Binance and Bybit.
 * Only coins in `live` (Hyperliquid's markets now — the answer still lists
 * delisted ones); a venue without the coin, or Binance's «0.0» without an
 * interval, is null — no data, never 0 %.
 */
export function parsePredicted(body: unknown, live: ReadonlySet<string> | null, now: number): ReadonlyMap<string, PredictedRow> | null {
  if (!Array.isArray(body)) return null;
  const out = new Map<string, PredictedRow>();
  for (const entry of body) {
    if (!Array.isArray(entry) || typeof entry[0] !== "string" || !Array.isArray(entry[1])) continue;
    const coin = entry[0];
    if (live && !live.has(coin)) continue;
    const venues: Record<Venue, VenueRate | null> = { hyperliquid: null, binance: null, bybit: null };
    for (const pair of entry[1] as unknown[]) {
      if (!Array.isArray(pair) || typeof pair[0] !== "string") continue;
      const venue = VENUE_NAMES[pair[0]];
      const value = record(pair[1]);
      if (!venue || !value) continue;
      const rate = num(value.fundingRate);
      const interval = num(value.fundingIntervalHours);
      if (rate === null || interval === null) continue;
      const hourly = perHour(rate, interval);
      if (hourly === null) continue;
      const stated = num(value.nextFundingTime);
      /* A venue's next time may lag like Hyperliquid's own: a past one is not shown, the rate still is. */
      const next = venue === "hyperliquid" ? nextHourly(now) : stated !== null && stated > now ? stated : null;
      venues[venue] = { hourly, rate, intervalHours: interval, next };
    }
    out.set(coin, { coin, venues });
  }
  return out;
}

export type Spread = Readonly<{
  /** The largest gap per hour between Hyperliquid and another venue — never above two legs' worth of risk, never «profit». */
  hourly: number;
  /** The venue paying the most per hour (a short there receives) and the one paying the least (a long there pays least). */
  high: Venue;
  low: Venue;
}>;

/** Hyperliquid against the other venues: the widest gap, with which side is which. Null without Hyperliquid and one more. */
export function spreadOf(row: PredictedRow): Spread | null {
  const hl = row.venues.hyperliquid;
  if (!hl) return null;
  let best: Spread | null = null;
  for (const venue of ["binance", "bybit"] as const) {
    const other = row.venues[venue];
    if (!other) continue;
    const gap = Math.abs(other.hourly - hl.hourly);
    if (best && gap <= best.hourly) continue;
    best = other.hourly >= hl.hourly ? { hourly: gap, high: venue, low: "hyperliquid" } : { hourly: gap, high: "hyperliquid", low: venue };
  }
  return best;
}

/* -------------------------------------------------------- own funding -- */

export type OwnFunding = Readonly<{ time: number; coin: string; usdc: number; size: number; rate: number | null }>;

/** `userFunding`: what the account paid (below zero) or received each hour, per market, oldest first. */
export function parseUserFunding(body: unknown): readonly OwnFunding[] | null {
  if (!Array.isArray(body)) return null;
  const out: OwnFunding[] = [];
  for (const raw of body) {
    const row = record(raw);
    const delta = record(row?.delta);
    const time = num(row?.time);
    const usdc = num(delta?.usdc);
    if (!delta || delta.type !== "funding" || typeof delta.coin !== "string" || time === null || usdc === null) continue;
    out.push({ time, coin: delta.coin, usdc, size: num(delta.szi) ?? 0, rate: num(delta.fundingRate) });
  }
  return out.sort((a, b) => a.time - b.time);
}

/** Rows read twice (one page ends where the next starts) counted once. */
export function mergeOwnFunding(kept: readonly OwnFunding[], incoming: readonly OwnFunding[]): readonly OwnFunding[] {
  const seen = new Map<string, OwnFunding>();
  for (const row of [...kept, ...incoming]) seen.set(`${row.time}:${row.coin}`, row);
  return [...seen.values()].sort((a, b) => a.time - b.time);
}

/** `payments` — how many hourly payments (one a market an hour). */
export type OwnTotal = Readonly<{ paid: number; received: number; net: number; payments: number }>;

/** The account's funding since `from`, on one market or all: paid and received as positive dollars, the net signed. */
export function ownTotal(rows: readonly OwnFunding[], from: number, coin: string | null = null): OwnTotal {
  let paid = 0;
  let received = 0;
  let payments = 0;
  for (const row of rows) {
    if (row.time < from || (coin && row.coin !== coin)) continue;
    payments += 1;
    if (row.usdc < 0) paid -= row.usdc;
    else received += row.usdc;
  }
  return { paid, received, net: received - paid, payments };
}

/* ------------------------------------------------------------- alerts -- */

/**
 * «Tell me when»: one condition on a market's funding or basis, checked in
 * this browser while the terminal is open, said once and then put away
 * (rules that live on the server are not here yet). It never trades.
 */
export type FundingAlert = Readonly<{
  id: string;
  coin: string;
  metric: "funding" | "basis";
  op: "above" | "below";
  /** Funding: a rate per hour; basis: a fraction. */
  value: number;
  /** The unit the person wrote it in, to show it back the same way. */
  unit: FundingUnit;
  createdAt: number;
}>;

export const ALERT_LIMIT = 20;
const ALERT_ID = /^[a-z0-9]{4,24}$/;
const ALERT_COIN = /^[A-Za-z0-9]{1,16}$/;

export function sanitizeAlerts(raw: unknown): readonly FundingAlert[] {
  if (!Array.isArray(raw)) return [];
  const out: FundingAlert[] = [];
  for (const entry of raw) {
    const alert = record(entry);
    if (!alert || out.length >= ALERT_LIMIT) continue;
    const value = num(alert.value);
    const createdAt = num(alert.createdAt);
    if (
      typeof alert.id !== "string" ||
      !ALERT_ID.test(alert.id) ||
      typeof alert.coin !== "string" ||
      !ALERT_COIN.test(alert.coin) ||
      (alert.metric !== "funding" && alert.metric !== "basis") ||
      (alert.op !== "above" && alert.op !== "below") ||
      value === null ||
      Math.abs(value) > 1 ||
      createdAt === null ||
      out.some((kept) => kept.id === alert.id)
    )
      continue;
    out.push({ id: alert.id, coin: alert.coin, metric: alert.metric, op: alert.op, value, unit: isUnit(alert.unit) ? alert.unit : "hour", createdAt });
  }
  return out;
}

/** Whether a condition holds now; never on a number that is not known. */
export function alertHolds(alert: FundingAlert, now: Readonly<{ fundingHourly: number | null; basis: number | null }>): boolean {
  const value = alert.metric === "funding" ? now.fundingHourly : now.basis;
  if (value === null || !Number.isFinite(value)) return false;
  return alert.op === "above" ? value > alert.value : value < alert.value;
}

export function alertId(random: () => number = Math.random): string {
  return `${Math.floor(random() * 36 ** 6).toString(36)}${Date.now().toString(36)}`.slice(0, 24);
}
