/**
 * A community's competition: one table of the wallets that joined it, over the dates it runs, from public data
 * only — the same reading as rxn.gg/leaderboard (`apps/rxn-points/src/boards.ts`), cut to one period and the people who
 * signed up for it. Each wallet counts from the later of the competition's start and the moment it joined
 * (`countsFrom`): who joins on the last day brings no month of results with them, and the account's own PnL is read from
 * its first sample at or after that moment. A wallet with no trade in its period and under `minCapitalUsd` now is not
 * counted (`thin`): the same $100 sent on from wallet to wallet makes no row; a wallet with a fill always does.
 *
 * - **Volume on RXN** — what the wallet traded through RXN's builder code in its whole counted UTC days (`volumeFromDay`:
 *   the first day, or the day after it joined), as Hyperliquid's daily file of RXN's fills says (`rxnVolumeOf`; a day's
 *   file comes out the next night, so until then a wallet is «counting»).
 * - **PnL after fees** — the whole perp account's closed results − fees (Hyperliquid's and the builder's) + funding, over
 *   the period, and never more than the account's own PnL over it as Hyperliquid's `portfolio` shows it: a loss kept open
 *   does not hide. The fills and the funding are read page by page from the period's start and summed as they come
 *   (`foldFills`, `foldFunding`): a reading goes on where the last one stopped, so a busy account costs the venue its new
 *   rows only, not its whole period again.
 * - **Return** — that PnL over the most the account held in the period (its highest value sampled in it, from the period's
 *   start on): money brought in mid-way only makes the base larger, never the return.
 * - **Drawdown** — the deepest fall of the account's PnL from a high inside the period, over the same base.
 *
 * The edges are read from `portfolio`'s samples, never from outside the period: the start from the first sample at or
 * after it, the end from the last at or before it, within `EDGE_GAP_MS` — `week` (every two hours) or `month` (daily),
 * the month's joined to the week's for a period longer than a week (`pathOf`).
 * Nothing coarser: a competition runs at most `COMPETITION_LIMITS.maxDays`, so its first day is still inside the month an
 * hour after its last.
 *
 * A wallet is ranked by the competition's rule (return by default — how well, not how much) only when every
 * figure the rule needs could be read whole, it traded at least the competition's floor on RXN, and its drawdown stayed
 * under the competition's ceiling. Everyone who joined is listed; the rest stand under the ranked, each with why.
 * Nothing here is a prize or a promise: a table of the past.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import type { OwnFunding } from "./funding.ts";
import type { PerpFill } from "./info.ts";

export const COMPETITION_RANKS = ["return", "pnl", "volume"] as const;
/** What orders the table: PnL over the account's base, PnL in dollars, or volume on RXN. */
export type CompetitionRank = (typeof COMPETITION_RANKS)[number];
export const isCompetitionRank = (v: unknown): v is CompetitionRank => typeof v === "string" && (COMPETITION_RANKS as readonly string[]).includes(v);

export type CompetitionRules = Readonly<{
  rank: CompetitionRank;
  /** Volume on RXN in the period a wallet needs to be ranked, whole dollars. */
  minVolumeUsd: number;
  /** The deepest drawdown a ranked wallet may have had, hundredths of a percent; null — no ceiling. */
  maxDrawdownBps: number | null;
}>;

/** Return first, $1,000 on RXN, no drawdown over 25% — the quality table's ceiling. */
export const DEFAULT_COMPETITION_RULES: CompetitionRules = { rank: "return", minVolumeUsd: 1_000, maxDrawdownBps: 2_500 };

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

export const COMPETITION_LIMITS = {
  /** The base a return is counted over, and the least a wallet that never traded must hold to join. */
  minCapitalUsd: 100,
  /** The longest a competition runs: `portfolio`'s month (30 days, daily) still holds its first day an hour after its last. */
  maxDays: 28,
  /** The highest floor of volume and the deepest ceiling of drawdown a competition may name. */
  maxMinVolumeUsd: 100_000_000,
  maxDrawdownBps: 10_000,
} as const;

/** `[ms, value]`: a sample of the account's value or of its PnL. */
export type ValueSample = readonly [at: number, value: number];
/** One of `portfolio`'s windows: the account's value and its PnL over time (PnL starts at 0 at the window's start), and its volume. */
export type AccountWindow = Readonly<{ value: readonly ValueSample[]; pnl: readonly ValueSample[]; volume: number | null }>;
/** The windows read: `day` (its latest value), `week` (2-hour steps), `month` (daily), `allTime` — the whole account, as the boards read it. */
export const PORTFOLIO_WINDOWS = ["day", "week", "month", "allTime"] as const;
export type PortfolioWindow = (typeof PORTFOLIO_WINDOWS)[number];
export type AccountWindows = Readonly<Partial<Record<PortfolioWindow, AccountWindow>>>;

/** The windows an edge is read from, finest first, and how far inside the period a sample may stand from it: a step and more. */
export const EDGE_GAP_MS: Readonly<Record<"week" | "month", number>> = { week: 6 * HOUR_MS, month: 26 * HOUR_MS };

const record = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

function samples(raw: unknown): ValueSample[] {
  if (!Array.isArray(raw)) return [];
  const out: [number, number][] = [];
  for (const p of raw) {
    const at = Array.isArray(p) ? Number(p[0]) : Number.NaN;
    const v = Array.isArray(p) ? Number(p[1]) : Number.NaN;
    if (Number.isFinite(at) && Number.isFinite(v)) out.push([at, v]);
  }
  return out.sort((a, b) => a[0] - b[0]);
}

/** Hyperliquid's `portfolio` answer: the three whole-account windows; null when it is not that answer. */
export function parsePortfolio(body: unknown): AccountWindows | null {
  if (!Array.isArray(body)) return null;
  const out: Partial<Record<PortfolioWindow, AccountWindow>> = {};
  for (const entry of body) {
    if (!Array.isArray(entry) || !(PORTFOLIO_WINDOWS as readonly unknown[]).includes(entry[0])) continue;
    const w = record(entry[1]);
    if (!w) continue;
    const volume = Number(w.vlm);
    out[entry[0] as PortfolioWindow] = { value: samples(w.accountValueHistory), pnl: samples(w.pnlHistory), volume: w.vlm === undefined || !Number.isFinite(volume) ? null : volume };
  }
  return Object.keys(out).length ? out : null;
}

/**
 * Whether a wallet has an account on Hyperliquid worth a row: it holds at least `minCapitalUsd` now, or it has traded at
 * all. An empty wallet signs as easily as a real one; a table of them would only push real traders out.
 */
export function isLiveAccount(windows: AccountWindows | null, minUsd: number = COMPETITION_LIMITS.minCapitalUsd): boolean {
  if (!windows) return false;
  if ((windows.allTime?.volume ?? 0) > 0) return true;
  let latest: ValueSample | null = null;
  for (const name of PORTFOLIO_WINDOWS) for (const s of windows[name]?.value ?? []) if (!latest || s[0] > latest[0]) latest = s;
  return latest !== null && latest[1] >= minUsd;
}

/** The first sample at or after `at`, within `gap`: a period's start, never a moment before it. */
export function sampleAfter(series: readonly ValueSample[] | undefined, at: number, gap: number): ValueSample | null {
  return (series ?? []).find((s) => s[0] >= at && s[0] - at <= gap) ?? null;
}

/** The last sample at or before `at`, within `gap`: a period's end, never a moment after it. */
export function sampleBefore(series: readonly ValueSample[] | undefined, at: number, gap: number): ValueSample | null {
  return [...(series ?? [])].reverse().find((s) => s[0] <= at && at - s[0] <= gap) ?? null;
}

/** The account's way through its period, sample by sample: its PnL from 0 at the first sample, and its value. */
export type AccountPath = Readonly<{ pnl: readonly ValueSample[]; value: readonly ValueSample[] }>;

/** A week's sample this close to a month's joins the two windows there. */
const JOINT_GAP_MS = HOUR_MS;

const within = (series: readonly ValueSample[], a: number, b: number): ValueSample[] => series.filter(([t]) => t >= a && t <= b);
const fromZero = (pnl: readonly ValueSample[], value: readonly ValueSample[]): AccountPath | null =>
  pnl.length ? { pnl: pnl.map(([t, v]) => [t, v - pnl[0][1]] as const), value } : null;

/**
 * The account's path through `from`…`until`, never from outside it: the week's 2-hour samples when they hold both edges;
 * else the month's daily ones from the start, joined to the week's at a moment both have (within `JOINT_GAP_MS`) so the
 * end is read to two hours, not a day; else the month alone. Null when no window holds the edges.
 */
export function pathOf(windows: AccountWindows | null, from: number, until: number): AccountPath | null {
  const week = windows?.week;
  const month = windows?.month;
  const wa = sampleAfter(week?.pnl, from, EDGE_GAP_MS.week);
  const wb = sampleBefore(week?.pnl, until, EDGE_GAP_MS.week);
  if (week && wa && wb && wa[0] <= wb[0]) return fromZero(within(week.pnl, wa[0], wb[0]), within(week.value, wa[0], wb[0]));
  const ma = sampleAfter(month?.pnl, from, EDGE_GAP_MS.month);
  if (!month || !ma) return null;
  if (week && wb) {
    const near = (t: number) => week.pnl.reduce<ValueSample | null>((best, s) => (Math.abs(s[0] - t) <= JOINT_GAP_MS && (!best || Math.abs(s[0] - t) < Math.abs(best[0] - t)) ? s : best), null);
    const joint = [...month.pnl].reverse().find(([t]) => t >= ma[0] && t <= wb[0] && near(t) !== null);
    if (joint) {
      const w0 = near(joint[0])!;
      const after = Math.max(w0[0], joint[0]);
      const shift = joint[1] - w0[1];
      const pnl = [...within(month.pnl, ma[0], joint[0]), ...week.pnl.filter(([t]) => t > after && t <= wb[0]).map(([t, v]) => [t, v + shift] as const)];
      const value = [...within(month.value, ma[0], joint[0]), ...week.value.filter(([t]) => t > after && t <= wb[0])];
      return fromZero(pnl, value);
    }
  }
  const mb = sampleBefore(month.pnl, until, EDGE_GAP_MS.month);
  return mb && ma[0] <= mb[0] ? fromZero(within(month.pnl, ma[0], mb[0]), within(month.value, ma[0], mb[0])) : null;
}

/** The account's PnL from `from` to `until` as its portfolio shows it (`pathOf`); null when its edges were not read. */
export function accountPnlBetween(windows: AccountWindows | null, from: number, until: number): number | null {
  const path = pathOf(windows, from, until);
  return path ? path.pnl[path.pnl.length - 1][1] : null;
}

/** The most the account held from `from` to `until` (`pathOf`); null when the period was not read. */
export function peakValueBetween(windows: AccountWindows | null, from: number, until: number): number | null {
  const path = pathOf(windows, from, until);
  return path && path.value.length ? path.value.reduce((m, [, v]) => Math.max(m, v), -Infinity) : null;
}

/**
 * Whether a wallet is thin — not counted, and the first to make way when the competition is full: no trade at all in its
 * period (`first` null) and under `minUsd` at its latest sample. A wallet with a single fill in the period is never thin,
 * whatever it held before: the $100 sent on from wallet to wallet makes no row, a trader who brought money in and
 * traded always does. False when not known.
 */
export function thinOf(windows: AccountWindows | null, from: number, until: number, first: number | null, minUsd: number = COMPETITION_LIMITS.minCapitalUsd): boolean {
  if (first !== null) return false;
  const path = pathOf(windows, from, until);
  const last = path?.value[path.value.length - 1];
  return last !== undefined && last[1] < minUsd;
}

/**
 * A fresh look at a thin wallet before it makes way (one `portfolio`): still under `minUsd` now, and no volume in the last
 * day. Any sign of life — money in, a trade since its last reading, or a day not read — keeps it in.
 */
export function stillIdle(windows: AccountWindows | null, minUsd: number = COMPETITION_LIMITS.minCapitalUsd): boolean {
  const day = windows?.day;
  if (!day || day.volume === null || day.volume > 0) return false;
  let latest: ValueSample | null = null;
  for (const name of PORTFOLIO_WINDOWS) for (const s of windows?.[name]?.value ?? []) if (!latest || s[0] > latest[0]) latest = s;
  return latest !== null && latest[1] < minUsd;
}

/**
 * The deepest fall of the account's PnL from a high inside the period, over `base`: 0 for a PnL that never fell; null when
 * its edges were not read or there is no base.
 */
export function drawdownBetween(windows: AccountWindows | null, from: number, until: number, base: number | null): number | null {
  const path = pathOf(windows, from, until);
  if (!path || base === null || !(base > 0)) return null;
  let peak = 0;
  let deepest = 0;
  for (const [, p] of path.pnl) {
    peak = Math.max(peak, p);
    deepest = Math.max(deepest, peak - p);
  }
  return deepest / base;
}

/* ———— the fills and the funding, page by page ———— */

/** Hyperliquid serves an account's last 10,000 fills: read past them before ever catching up, the period is not whole. */
export const FILLS_KEPT = 10_000;

/**
 * A running sum over one of an account's lists — its fills or its funding — read page by page from the period's start
 * (`startTime` = `cursor`). `atCursor` — the rows already counted at the cursor's millisecond (the next page starts there
 * again: one order filled against many makers shares it); `caughtUp` — the last page read was not full, so the list is read
 * to the moment it was asked up to; `settled` — it has caught up once; `cut` — it can never be read whole; `first` — the
 * time of the first row counted, null before one.
 */
export type Tally = Readonly<{ sum: number; count: number; cursor: number; atCursor: readonly string[]; caughtUp: boolean; settled: boolean; cut: boolean; first: number | null }>;

/** A list not read yet, from the period's first millisecond. */
export const tallyFrom = (from: number): Tally => ({ sum: 0, count: 0, cursor: from, atCursor: [], caughtUp: false, settled: false, cut: false, first: null });

/** The same tally, asked to read on to a later moment: it is behind again until a page comes back short. */
export const tallyOn = (t: Tally): Tally => (t.cut ? t : { ...t, caughtUp: false });

type Row = Readonly<{ id: string; time: number; value: number }>;

function fold(t: Tally, rows: readonly Row[], pageLast: number | null, end: number, full: boolean, kept: number): Tally {
  if (t.cut) return t;
  const counted = new Set(t.atCursor);
  let sum = t.sum;
  let count = t.count;
  let cursor = t.cursor;
  let first = t.first ?? null;
  let at = new Set(t.atCursor);
  for (const r of [...rows].sort((x, y) => x.time - y.time)) {
    if (r.time < t.cursor || r.time >= end || (r.time === t.cursor && counted.has(r.id))) continue;
    sum += r.value;
    count += 1;
    first ??= r.time;
    if (r.time > cursor) {
      cursor = r.time;
      at = new Set();
    }
    at.add(r.id);
  }
  // The page's last row moves the cursor even when it is not counted (spot, another token): everything before it is read.
  if (pageLast !== null && pageLast > cursor && pageLast < end) {
    cursor = pageLast;
    at = new Set();
  }
  const stuck = full && cursor === t.cursor && count === t.count;
  const settled = t.settled || !full;
  return { sum, count, cursor, atCursor: [...at], caughtUp: !full, settled, cut: stuck || (!settled && count >= kept), first };
}

/**
 * One page of `userFillsByTime` folded in: closed results less both fees, each fill once. `pageLast` — the latest time of
 * any row of the raw page; `full` — the page was as long as the venue serves, so more may follow.
 */
export function foldFills(t: Tally, fills: readonly PerpFill[], pageLast: number | null, end: number, full: boolean): Tally {
  return fold(t, fills.map((f) => ({ id: `${f.orderId}:${f.tradeId}:${f.time}:${f.coin}`, time: f.time, value: f.closedPnl - f.fee - f.builderFee })), pageLast, end, full, FILLS_KEPT);
}

/** One page of `userFunding` folded in: what the account received (above zero) or paid, each hour of each market once. */
export function foldFunding(t: Tally, rows: readonly OwnFunding[], pageLast: number | null, end: number, full: boolean): Tally {
  return fold(t, rows.map((r) => ({ id: `${r.time}:${r.coin}`, time: r.time, value: r.usdc })), pageLast, end, full, Number.POSITIVE_INFINITY);
}

const cents = (usd: number) => Math.round(usd * 100) / 100;

/** Closed results − fees + funding, once both lists are read to now; null while either is behind or can never be whole. */
export function closedOf(fills: Tally, funding: Tally): number | null {
  if (fills.cut || funding.cut || !fills.caughtUp || !funding.caughtUp) return null;
  return cents(fills.sum + funding.sum);
}

/* ———— one wallet ———— */

/** What is read of one wallet's account for its period. */
export type AccountInput = Readonly<{
  address: string;
  /** The wallet's period: its first millisecond, and the last counted — the end, or now while it runs. */
  from: number;
  until: number;
  /** `closedOf` its fills and funding; null — not read whole. */
  closedUsd: number | null;
  /** `portfolio`, read at `until` or after. */
  windows: AccountWindows | null;
  /** Its perp fills in the period, and the time of the first (null — none). */
  fills: number;
  firstFill: number | null;
}>;

/** One wallet's account over its period: everything but its volume on RXN. */
export type Account = Readonly<{
  address: string;
  /** Closed results − fees + funding, whole perp account. */
  closedUsd: number | null;
  /** The account's PnL over the period as its portfolio shows it. */
  accountUsd: number | null;
  /** The lower of the two: what the table counts. */
  pnlUsd: number | null;
  /** The most the account held in the period. */
  capitalUsd: number | null;
  /** PnL over the base, hundredths of a percent. */
  returnBps: number | null;
  /** The deepest fall from a high, hundredths of a percent of the base. */
  drawdownBps: number | null;
  fills: number;
  /** No trade in the period and under `minCapitalUsd` now: not counted (`thinOf`). */
  thin: boolean;
}>;

export function accountOf(input: AccountInput): Account {
  const { from, until, closedUsd, windows } = input;
  const accountUsd = accountPnlBetween(windows, from, until);
  const pnlUsd = closedUsd !== null && accountUsd !== null ? cents(Math.min(closedUsd, accountUsd)) : null;
  const capitalUsd = peakValueBetween(windows, from, until);
  const base = capitalUsd !== null && capitalUsd > 0 ? capitalUsd : null;
  const drawdown = drawdownBetween(windows, from, until, base);
  return {
    address: input.address.toLowerCase(),
    closedUsd,
    accountUsd: accountUsd === null ? null : cents(accountUsd),
    pnlUsd,
    capitalUsd: capitalUsd === null ? null : cents(capitalUsd),
    returnBps: pnlUsd !== null && base !== null ? Math.round((pnlUsd / base) * 10_000) : null,
    drawdownBps: drawdown === null ? null : Math.round(drawdown * 10_000),
    fills: input.fills,
    thin: thinOf(windows, from, until, input.firstFill),
  };
}

/** Whether a reading has every figure of the account the rules rank or cut by: then, once the period is over, it is final. */
export function accountComplete(a: Account, rules: CompetitionRules): boolean {
  if (rules.rank === "return" && (a.returnBps === null || a.capitalUsd === null)) return false;
  if (rules.rank === "pnl" && a.pnlUsd === null) return false;
  return rules.maxDrawdownBps === null || a.drawdownBps !== null;
}

/* ———— volume on RXN ———— */

/** A UTC day of RXN's builder file, read whole: each wallet (lower case) and its notional through RXN, dollars. */
export type BuilderDay = Readonly<{ day: string; traders: Readonly<Record<string, number>> }>;

/**
 * A wallet's volume on RXN over its counted days — from `fromDay` (`volumeFromDay`) on, of the days read — in whole
 * dollars; null when no such day has been read yet.
 */
export function rxnVolumeOf(days: readonly BuilderDay[], address: string, fromDay: string): number | null {
  const wallet = address.toLowerCase();
  const counted = days.filter((d) => d.day >= fromDay);
  return counted.length ? Math.round(counted.reduce((s, d) => s + (d.traders[wallet] ?? 0), 0)) : null;
}

/** The UTC day a millisecond falls on. */
export const dayOfMs = (ms: number): string => new Date(ms).toISOString().slice(0, 10);
/** The first millisecond a wallet counts from: the moment it joined, or the start when it joined before. */
export const countsFrom = (start: number, joinedAt: number): number => Math.max(start, joinedAt);
/** The first whole UTC day of a wallet's volume on RXN: the first day, or the day after the one it joined on. */
export const volumeFromDay = (start: number, joinedAt: number): string => (joinedAt <= start ? dayOfMs(start) : dayOfMs((Math.floor(joinedAt / DAY_MS) + 1) * DAY_MS));

/* ———— the table ———— */

export type Standing = Account & Readonly<{ volumeUsd: number | null }>;

/** A wallet's row: its account with its volume on RXN (`rxnVolumeOf`). */
export const standingOf = (account: Account, rxnVolumeUsd: number | null): Standing => ({ ...account, volumeUsd: rxnVolumeUsd === null ? null : Math.round(rxnVolumeUsd) });

/**
 * Why a wallet that joined is not ranked: `waiting` — not read yet, or no day of its volume on RXN is out yet; `thin` —
 * no trade in its period and under `minCapitalUsd`, not counted; `unread` — a figure the rule needs could not be read whole
 * (its fills, its funding or its account at the period's edges); `volume` — under the floor on RXN; `capital` — a return
 * over less than the smallest base; `drawdown` — over the ceiling.
 */
export type Unranked = "unread" | "volume" | "capital" | "drawdown" | "waiting" | "thin";

export type Ranked = Standing & Readonly<{ rank: number | null; why: Unranked | null }>;

/** The figure a rule orders by; null when it could not be read. */
export function figureOf(s: Standing, rank: CompetitionRank): number | null {
  return rank === "return" ? s.returnBps : rank === "pnl" ? s.pnlUsd : s.volumeUsd;
}

/** Why a wallet is off the ranks under these rules, or null. */
export function whyUnranked(s: Standing | null, rules: CompetitionRules): Unranked | null {
  if (!s || s.volumeUsd === null) return "waiting";
  if (s.thin) return "thin";
  if (figureOf(s, rules.rank) === null) return "unread";
  if (rules.maxDrawdownBps !== null && s.drawdownBps === null) return "unread";
  if (s.volumeUsd < rules.minVolumeUsd) return "volume";
  if (rules.rank === "return" && (s.capitalUsd ?? 0) < COMPETITION_LIMITS.minCapitalUsd) return "capital";
  if (rules.maxDrawdownBps !== null && s.drawdownBps! > rules.maxDrawdownBps) return "drawdown";
  return null;
}

const blank = (address: string): Standing => ({ address: address.toLowerCase(), volumeUsd: null, closedUsd: null, accountUsd: null, pnlUsd: null, capitalUsd: null, returnBps: null, drawdownBps: null, fills: 0, thin: false });

/**
 * The table: every wallet that joined, the ranked first by the rule's figure (higher first; a tie by volume on RXN, then by
 * address, so the order never depends on who was read first), equal figures sharing a rank; then the rest, best figure
 * first, each with why. A wallet not read yet (`null`) stands last.
 */
export function rankStandings(entries: readonly Readonly<{ address: string; standing: Standing | null }>[], rules: CompetitionRules): Ranked[] {
  const all = entries.map(({ address, standing }) => ({ ...(standing ?? blank(address)), why: whyUnranked(standing, rules), read: standing !== null }));
  const order = (a: (typeof all)[number], b: (typeof all)[number]) =>
    (figureOf(b, rules.rank) ?? -Infinity) - (figureOf(a, rules.rank) ?? -Infinity) || (b.volumeUsd ?? -1) - (a.volumeUsd ?? -1) || (a.address < b.address ? -1 : a.address > b.address ? 1 : 0);
  const ranked = all.filter((s) => s.why === null).sort(order);
  const rest = all.filter((s) => s.why !== null).sort((a, b) => Number(!a.read) - Number(!b.read) || order(a, b));
  const out: Ranked[] = [];
  ranked.forEach(({ read: _r, ...s }, i) => {
    const prev = out[i - 1];
    out.push({ ...s, rank: prev && figureOf(prev, rules.rank) === figureOf(s, rules.rank) ? prev.rank : i + 1 });
  });
  for (const { read: _r, ...s } of rest) out.push({ ...s, rank: null });
  return out;
}

/** A competition's rules from anything: each field checked against the limits; null when one is not a rule. */
export function parseCompetitionRules(raw: unknown): CompetitionRules | null {
  const r = record(raw);
  if (!r || !isCompetitionRank(r.rank)) return null;
  const min = r.minVolumeUsd;
  const dd = r.maxDrawdownBps;
  if (typeof min !== "number" || !Number.isSafeInteger(min) || min < 0 || min > COMPETITION_LIMITS.maxMinVolumeUsd) return null;
  if (dd !== null && (typeof dd !== "number" || !Number.isSafeInteger(dd) || dd < 1 || dd > COMPETITION_LIMITS.maxDrawdownBps)) return null;
  return { rank: r.rank, minVolumeUsd: min, maxDrawdownBps: dd };
}
