/**
 * The Community Cup: communities' teams on one table, from public data only — each team a community
 * competition (`competition.ts`, `rxn.gg/c/<code>`), each wallet read as that table reads it, and the cup's own rules on
 * top. Every number of the rules stands in `CUP`, in one place: a proposal until the organizer sets it.
 *
 * - **A wallet's gates** (`gateChecks`) — what makes a wallet count at all: capital, volume on RXN, closing orders on
 *   several days, leverage under a ceiling at every fill, drawdown under a ceiling, at least half its perp volume through
 *   RXN, little of its RXN volume flagged by the points' rules against farming (`arena-farm.ts`), no fill against itself.
 *   A wallet that misses one is listed with why, never hidden.
 * - **Linked entrants, reviewed by hand** (`linkSightsOf`, `countAsOne`) — two entrants of the cup that traded against
 *   each other enough (a share of each one's volume through RXN — so of the larger one's — over a few fills, and a sum
 *   between them worth a look) may be one person's. A link is seen at the end of the first day read whose days so far pass the thresholds, and stays seen for
 *   the whole cup: a share that falls later — the pair trading more elsewhere — never undoes it. The link itself changes
 *   nothing: anyone can join a team with a throwaway wallet and hit a star's orders, so a link only marks the pair for the
 *   organiser's review by hand. In one team the organiser says which it is (`LinkVerdict`): «one person» — the group
 *   counts for the team only, as one wallet — its PnL, capital, volume and days summed, the worse drawdown and leverage —
 *   and no one of it takes a place, streak points or a share of a prize of their own (`teamOnly`, `personal`): hitting a
 *   teammate's orders never moves the teammate's results to one's own address; «not one person» — each counts on its own,
 *   as if never linked. The word stands, whatever the numbers do after it; only a disqualification lifts a group. Until
 *   the word each counts on its own too, the pair is listed for review (`review`), and its prizes wait — never taken away
 *   by the link alone. The final table waits for the word on the first few links of each team (`finalReviews`); a team's
 *   other links wait for it at their payout. Across teams nothing is changed by the link either: each wallet counts for
 *   its own team with its own figures, and the link is marked for the organiser's review (`crossTeam`). A disqualified
 *   wallet links no one: it never drags another down with it. Only entrants link: a fill against a wallet outside the cup
 *   links no one, and is only flagged when a rule against farming says so. A small wallet that keeps hitting a large one's
 *   orders links no one: its fills are a small share of the large one's volume.
 * - **A wallet that left its team after the start** (`left`) stays an entrant for the links: what it traded against the
 *   others is still read, its links stay seen, and the organiser's word on them stands — leaving never undoes a review. It
 *   counts for nothing itself; a link of it with no word holds its partner's prizes as any link does; «one person» with it
 *   keeps the partner `teamOnly`, and a group with a wallet that left counts for nothing as a whole (`leftGroup`): one
 *   person's results are read whole or not at all, so a wallet that lost to its twin and left takes the twin's gain with it.
 * - **A team's score** (`teamTable`) — `T = Σ PnL′ ÷ Σ C′` over the team's wallets that passed the gates, where each
 *   wallet weighs at most `team.capUsd` (`C′ = min(C, cap)`, `PnL′ = PnL × C′ ÷ C`): one large wallet cannot carry a
 *   team, and two of one's own wallets on opposite sides add up to nothing but their fees. A team is ranked with at least
 *   `team.minWallets` such wallets; a tie goes to more wallets, then to more volume on RXN.
 * - **The streak** (`streakTable`) — each day the wallets ranked by that day's return: the top 10 % take 3 points, the
 *   top 25 % 2, the top half 1 when the day was above zero. A day counts for a wallet with a fill through RXN within the
 *   last `streak.activeDays` days. Steady days beat one lucky one; a tie goes to the smaller drawdown. A wallet that can
 *   never pass again (leverage or drawdown over the ceiling — both only rise) takes no place in a day's tiers.
 * - **What a wallet's own fills say** (`foldCup`, `cupFiguresOf`) — folded page by page beside the competition's own
 *   tally, never kept: closing orders by day, perp volume by hour (so the share on RXN is weighed only over the hours the
 *   builder's daily file covers), and the open notional of every two-hour step, set against the account's value around
 *   the step once that value is out — each step's leverage kept from then on, never read again.
 * - **The builder's day** (`cupFileDay`, `cupFarmDay`) — RXN's daily builder file, read once a day is out: each entrant's
 *   volume through RXN from the very moment it joined, what entrants traded against each other, and — once the rules
 *   against farming are read on the venue's data too — what they flag.
 * - **Prizes** (`finalAwards`, `dayAwards`) — only what the organizer set is divided, and only once the table is final
 *   (a day's prize — once its day is read whole): places that share a rank share the prizes of the places they hold.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { flagDay, type FarmCandle, type FarmFill } from "./arena-farm.ts";
import { EDGE_GAP_MS, sampleAfter, sampleBefore, type AccountWindows, type Tally, type ValueSample } from "./competition.ts";
import type { PerpFill } from "./info.ts";

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

/** Every number of the cup's rules, in one place. A proposal: the organizer sets them. */
export const CUP = {
  gate: {
    /** The most the account held in the cup (its capital), USD. */
    minCapitalUsd: 250,
    /**
     * Volume through RXN from the moment the wallet joined, USD — as RXN's daily builder file lists it, which reaches only
     * until about midday UTC: the threshold is set for that.
     */
    minRxnVolumeUsd: 2_000,
    /** Closing orders, on at least so many UTC days. */
    minCloses: 5,
    minCloseDays: 3,
    /** Open notional over the account's value, at every fill. */
    maxLeverage: 20,
    /** The deepest fall from a high, hundredths of a percent of the capital. */
    maxDrawdownBps: 2_500,
    /** The share of the account's perp volume that went through RXN, in the hours the builder's file covers. */
    minRxnShare: 0.5,
    /** The share of its RXN volume the rules against farming flagged. */
    maxFlaggedShare: 0.1,
  },
  link: {
    /** Two entrants link when what they traded against each other is at least this share of each one's RXN volume… */
    minShare: 0.2,
    /** …over at least this many fills between them… */
    minFills: 3,
    /**
     * …and at least this much traded between them over the days read, USD: two small friends who met in the book a few
     * times are not worth a review, and a sum this small moves next to nothing from one to the other.
     */
    minUsd: 1_000,
    /**
     * The final table waits for the organiser's word on at most this many links of one team — the first seen; a team's
     * other links wait for the word at their payout instead (`finalReviews`).
     */
    reviewsPerTeam: 5,
  },
  team: {
    /** The most one wallet weighs in its team's score, USD of capital. */
    capUsd: 10_000,
    /** Wallets that passed the gates a team needs to be ranked. */
    minWallets: 5,
  },
  streak: {
    /** Each day's tiers, best first: the share of the day's ranked wallets, the points, and whether the day must be above zero. */
    tiers: [
      { top: 0.1, points: 3, plus: false },
      { top: 0.25, points: 2, plus: false },
      { top: 0.5, points: 1, plus: true },
    ],
    /** A day counts for a wallet with a fill through RXN on it or on the days just before, this many days in all. */
    activeDays: 3,
  },
  start: {
    /** The cup starts only with at least this many teams that have a captain… */
    minCaptains: 3,
    /** …and at least this many wallets joined before its first day; else it does not start, and says why. */
    minWallets: 20,
  },
  period: {
    /** The live cup's days (a proposal: three weeks); never more than a competition may run. */
    days: 21,
    maxDays: 28,
    /** The last day a wallet may join, counted from the first (1 — the first day). */
    lastJoinDay: 14,
  },
  prize: {
    /** A team's prize goes in equal parts to its gated wallets with a gain, at most this many. */
    teamWallets: 10,
    /** No captain takes more than this share of the captains' prize. */
    captainMaxShare: 0.4,
    /** Days a winner has to claim after the final table. */
    claimDays: 14,
    /** Hours to dispute the provisional table. */
    disputeHours: 72,
  },
  /** The open notional is kept at its highest in steps of this length (the account's value is sampled every two hours). */
  leverageStepMs: 2 * HOUR_MS,
} as const;

export type CupRules = typeof CUP;

const cents = (usd: number) => Math.round(usd * 100) / 100;

/* ———— a wallet's own fills, folded ———— */

/**
 * What the cup keeps of a wallet's fills as they are read, beside the competition's tally: each market's position and last
 * price (`pos`, `px`), the highest open notional in each step (`gross`, by step number), the closing orders of each UTC
 * day (`closes`, a few order ids a day — enough to count to the gate), and perp volume by hour (`perp`, by hour number,
 * whole dollars).
 */
export type CupFold = Readonly<{
  pos: Readonly<Record<string, number>>;
  px: Readonly<Record<string, number>>;
  gross: Readonly<Record<string, number>>;
  closes: Readonly<Record<string, readonly number[]>>;
  perp: Readonly<Record<string, number>>;
}>;

export const cupFoldFrom = (): CupFold => ({ pos: {}, px: {}, gross: {}, closes: {}, perp: {} });

/** A fill's identity, as the competition's tally keeps it: the same fill read on two pages is counted once. */
export const fillKeyOf = (f: PerpFill): string => `${f.orderId}:${f.tradeId}:${f.time}:${f.coin}`;

/**
 * The fills of a page the competition's tally counts (`competition.ts` `foldFills`): at or after its cursor, before the
 * end, and not one already counted at the cursor's millisecond. The cup folds exactly these.
 */
export function newFills(t: Tally, fills: readonly PerpFill[], end: number): PerpFill[] {
  if (t.cut) return [];
  const counted = new Set(t.atCursor);
  return [...fills].sort((a, b) => a.time - b.time).filter((f) => f.time >= t.cursor && f.time < end && !(f.time === t.cursor && counted.has(fillKeyOf(f))));
}

const dayOf = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/**
 * Whether a fill closes: it trades against the position open before it (Hyperliquid's own `startPosition`, else the one
 * folded), and is not a liquidation's — the venue closing it is not the trader's close.
 */
function closes(f: PerpFill, before: number): boolean {
  if (/liquidat/i.test(f.direction) || f.liquidatedUser) return false;
  return before !== 0 && Math.sign(before) !== (f.side === "buy" ? 1 : -1);
}

/** Fills the competition counts, folded into the cup's own reading of the wallet. */
export function foldCup(fold: CupFold, fills: readonly PerpFill[]): CupFold {
  const pos: Record<string, number> = { ...fold.pos };
  const px: Record<string, number> = { ...fold.px };
  const gross: Record<string, number> = { ...fold.gross };
  const closed: Record<string, number[]> = Object.fromEntries(Object.entries(fold.closes).map(([d, ids]) => [d, [...ids]]));
  const perp: Record<string, number> = { ...fold.perp };
  for (const f of [...fills].sort((a, b) => a.time - b.time)) {
    if (!(f.price > 0) || !(f.size > 0)) continue;
    const before = f.startPosition ?? pos[f.coin] ?? 0;
    pos[f.coin] = before + (f.side === "buy" ? f.size : -f.size);
    if (Math.abs(pos[f.coin]) < 1e-12) pos[f.coin] = 0;
    px[f.coin] = f.price;
    const open = Object.entries(pos).reduce((s, [c, p]) => s + Math.abs(p) * (px[c] ?? 0), 0);
    const step = String(Math.floor(f.time / CUP.leverageStepMs));
    gross[step] = Math.max(gross[step] ?? 0, cents(open));
    const hour = String(Math.floor(f.time / HOUR_MS));
    perp[hour] = cents((perp[hour] ?? 0) + f.price * f.size);
    if (closes(f, before)) {
      const day = dayOf(f.time);
      const ids = (closed[day] ??= []);
      if (!ids.includes(f.orderId) && ids.length < CUP.gate.minCloses) ids.push(f.orderId);
    }
  }
  for (const c of Object.keys(pos)) if (pos[c] === 0) delete pos[c];
  return { pos, px, gross, closes: closed, perp };
}

/** The highest leverage a ceiling ever needs told: anything above stands as this (JSON has no infinity). */
export const LEVERAGE_TOP = 1_000;

/**
 * The account's value around a two-hour step, as Hyperliquid samples it: the most of its samples from one sample before
 * the step to one after it — the week's two-hourly ones, else the month's daily ones for a step the week no longer holds —
 * and `settled`: a sample after the step's end is out, so the value can be kept. Null — no sample around the step at all.
 */
export function valueAround(windows: AccountWindows | null, step: number): Readonly<{ value: number; settled: boolean }> | null {
  const a = step * CUP.leverageStepMs;
  const b = a + CUP.leverageStepMs;
  for (const name of ["week", "month"] as const) {
    const gap = name === "week" ? CUP.leverageStepMs : DAY_MS;
    const near = (windows?.[name]?.value ?? []).filter((s: ValueSample) => s[0] >= a - gap && s[0] <= b + gap);
    if (!near.length) continue;
    return { value: Math.max(...near.map((s) => s[1])), settled: near.some((s) => s[0] >= b) };
  }
  return null;
}

/**
 * Each step's leverage: its highest open notional over the account's value around it (`valueAround`). A step is kept once
 * its value is settled and never valued again — the week's samples move on, a kept step does not. An account with no value
 * to measure against (none above zero around the step) has no leverage there: never the ceiling on a guess.
 * `open` — the steps still waiting for their value, valued as far as the samples out so far say (not kept).
 */
export function leverageSteps(fold: CupFold, windows: AccountWindows | null, kept: Readonly<Record<string, number>> = {}): Readonly<{ kept: Record<string, number>; open: Record<string, number> }> {
  const out: Record<string, number> = { ...kept };
  const open: Record<string, number> = {};
  for (const [step, notional] of Object.entries(fold.gross)) {
    if (step in kept) continue;
    if (!(notional > 0)) {
      out[step] = 0;
      continue;
    }
    const around = valueAround(windows, Number(step));
    if (!around) continue;
    const lev = around.value > 0 ? cents(Math.min(LEVERAGE_TOP, notional / around.value)) : 0;
    if (around.settled) out[step] = lev;
    else open[step] = lev;
  }
  return { kept: out, open };
}

/** A UTC day of the account: its PnL over the day and the most it held in it. */
export type CupDay = readonly [pnlUsd: number, baseUsd: number];

/**
 * The account's PnL of each UTC day of `from`…`until`, from the week's two-hour samples: the day's PnL from the last sample
 * at or before its start (the first at or after `from` on the wallet's first day) to the last at or before its end; its
 * base — the most the account held between. A day the week's window no longer holds keeps what an earlier reading said
 * (`kept`): the table is read every few minutes, so each day is read while the week still holds it.
 */
export function daysOf(windows: AccountWindows | null, from: number, until: number, kept: Readonly<Record<string, CupDay>> = {}): Record<string, CupDay> {
  const out: Record<string, CupDay> = { ...kept };
  const week = windows?.week;
  if (!week || until <= from) return out;
  const gap = EDGE_GAP_MS.week;
  const first = sampleAfter(week.pnl, from, gap);
  if (!first) return out;
  for (let day = Math.floor(from / DAY_MS) * DAY_MS; day < until; day += DAY_MS) {
    const start = Math.max(from, day);
    const end = Math.min(until, day + DAY_MS);
    const before = start === from ? first : sampleBefore(week.pnl, start, gap);
    const a = before && before[0] < first[0] ? first : before;
    const b = sampleBefore(week.pnl, end, gap);
    if (!a || !b || b[0] < a[0]) continue;
    let base = -Infinity;
    for (const [t, v] of week.value) if (t >= a[0] && t <= b[0]) base = Math.max(base, v);
    if (!Number.isFinite(base)) continue;
    out[dayOf(day)] = [cents(b[1] - a[1]), cents(base)];
  }
  return out;
}

/** What the cup reads of a wallet besides its competition account: closing orders, leverage, its days. */
export type CupFigures = Readonly<{
  /** Closing orders counted (a few a day at most: enough for the gate), and the UTC days they fell on. */
  closes: number;
  closeDays: number;
  closeDayList?: readonly string[];
  /** The highest leverage at any fill so far: every step kept, and the open ones as far as they are valued. */
  leverage: number | null;
  /** Each two-hour step's leverage, kept once its value settled (`leverageSteps`). */
  steps?: Readonly<Record<string, number>>;
  days: Readonly<Record<string, CupDay>>;
}>;

/** The cup's figures of a wallet as of a reading: what its fold and its account's samples say, on top of what was kept. */
export function cupFiguresOf(fold: CupFold, windows: AccountWindows | null, from: number, until: number, kept: CupFigures | null): CupFigures {
  const days = Object.entries(fold.closes).filter(([, ids]) => ids.length > 0);
  const steps = leverageSteps(fold, windows, kept?.steps ?? {});
  return {
    closes: days.reduce((s, [, ids]) => s + ids.length, 0),
    closeDays: days.length,
    closeDayList: days.map(([d]) => d).sort(),
    leverage: Math.max(0, ...Object.values(steps.kept), ...Object.values(steps.open)),
    steps: steps.kept,
    days: daysOf(windows, from, until, kept?.days ?? {}),
  };
}

/**
 * The account's perp volume in the hours the builder's file covers: of each UTC day `from` on, the hours before the file
 * stopped (`until`, by day: the file's last fill; a day not read — none of its hours). The share on RXN is weighed over
 * these hours only, since after the file stops nothing can be told RXN's.
 */
export function coveredPerpUsd(fold: CupFold, fromDay: string, until: Readonly<Record<string, number | null>>): number {
  let sum = 0;
  for (const [hour, usd] of Object.entries(fold.perp)) {
    const at = Number(hour) * HOUR_MS;
    const day = dayOf(at);
    const last = until[day];
    if (day < fromDay || last === undefined || last === null || at > last) continue;
    sum += usd;
  }
  return cents(sum);
}

/* ———— the builder's day, and the rules against farming on it ———— */

/** One pair of entrants that traded against each other on a day: the two (`a` < `b`), the notional (USD) and the fills. */
export type CupPair = readonly [a: string, b: string, usd: number, fills: number];

/** What RXN's builder file of one day says of the cup's entrants — and, once read, what the rules against farming found. */
export type CupFarmDay = Readonly<{
  day: string;
  /** Until when the day's file reaches: its last fill; a day with no file — the millisecond before it (no hour covered). */
  lastAt: number;
  /**
   * `false` — RXN's file of the day never came out: the day is not read, never read as nothing traded — no hour of it
   * covered, no volume through RXN, no flag, and it is not scored. Absent — the file was read.
   */
  file?: false;
  /** Each entrant's notional through RXN that day, from the moment it joined (USD). */
  counted: Readonly<Record<string, number>>;
  /** What two entrants traded against each other that day, both joined by then. */
  pairs: readonly CupPair[];
  /** Each wallet's first fill through RXN that day (for the next days' `ring`). */
  seen: Readonly<Record<string, number>>;
  /** The rules against farming were read whole for the day: until then nothing is flagged, and the day counts volume only. */
  flagsRead: boolean;
  /** Each entrant's flagged notional through RXN from the moment it joined: against itself, and for any other reason (USD). */
  flagged: Readonly<Record<string, readonly [selfUsd: number, otherUsd: number]>>;
}>;

/** The parts of a day that need no venue's data: who traded through RXN, how much, against which entrant, until when. */
function fileParts(day: string, fills: readonly FarmFill[] | null, joined: ReadonlyMap<string, number>) {
  const end = Date.parse(`${day}T00:00:00Z`) + DAY_MS;
  const seen: Record<string, number> = {};
  const counted: Record<string, number> = {};
  const pairs = new Map<string, { ab: [number, number]; ba: [number, number] }>();
  let lastAt = -Infinity;
  for (const f of fills ?? []) {
    lastAt = Math.max(lastAt, f.at);
    seen[f.user] = Math.min(seen[f.user] ?? Infinity, f.at);
    const since = joined.get(f.user);
    if (since === undefined || f.at < since) continue;
    const usd = f.notionalMicro / 1_000_000;
    counted[f.user] = cents((counted[f.user] ?? 0) + usd);
    const other = joined.get(f.counterparty);
    if (f.counterparty === f.user || other === undefined || f.at < other) continue;
    // Each side of a trade between two RXN wallets is its own row: a pair keeps both directions and takes the larger.
    const [a, b] = f.user < f.counterparty ? [f.user, f.counterparty] : [f.counterparty, f.user];
    const p = pairs.get(`${a}|${b}`) ?? { ab: [0, 0], ba: [0, 0] };
    const side = f.user === a ? p.ab : p.ba;
    side[0] += usd;
    side[1] += 1;
    pairs.set(`${a}|${b}`, p);
  }
  return {
    // A file of no fill reaches nowhere: its day counts no hour.
    lastAt: Number.isFinite(lastAt) ? lastAt : Date.parse(`${day}T00:00:00Z`) - 1,
    counted,
    seen,
    pairs: [...pairs.entries()]
      .sort(([x], [y]) => (x < y ? -1 : 1))
      .map(([key, p]) => [...key.split("|"), cents(Math.max(p.ab[0], p.ba[0])), Math.max(p.ab[1], p.ba[1])] as unknown as CupPair),
  };
}

/**
 * A day of RXN's builder file before the rules against farming are read on it: the entrants' volume from the moment each
 * joined (`joined`: entrant → when), the pairs of entrants, how far the file reaches. `fills` null — the file never came
 * out: the day is not read (`file: false`) — no hour covered, no volume, nothing to flag — never a day of nothing traded.
 */
export function cupFileDay(day: string, fills: readonly FarmFill[] | null, joined: ReadonlyMap<string, number>): CupFarmDay {
  if (fills === null) return { day, ...fileParts(day, [], joined), file: false, flagsRead: true, flagged: {} };
  return { day, ...fileParts(day, fills, joined), flagsRead: false, flagged: {} };
}

/** Whether a day's file was read: a day whose file never came out is not (`file: false`). */
export const fileRead = (d: CupFarmDay): boolean => d.file !== false;

/**
 * One day of the points' rules against farming on the cup's entrants (`arena-farm.ts`, rule for rule): the day's fills of
 * the builder's file, each wallet's first fill through RXN before, the fill count of the counterparties read (unread —
 * narrow), and the day's candles of the markets the entrants traded (a market not read — no thin test there). Only an
 * entrant's fills from the moment it joined are its.
 */
export function cupFarmDay(day: string, fills: readonly FarmFill[], joined: ReadonlyMap<string, number>, firstSeen: ReadonlyMap<string, number>, counterparties: Readonly<Record<string, number>>, markets: Readonly<Record<string, FarmCandle | null>>): CupFarmDay {
  const parts = fileParts(day, fills, joined);
  const known = new Map(firstSeen);
  for (const [w, at] of Object.entries(parts.seen)) known.set(w, Math.min(known.get(w) ?? Infinity, at));
  const ours = fills.filter((f) => joined.has(f.user) || joined.has(f.counterparty));
  const { reasons } = flagDay(ours, known, counterparties, markets);
  const flagged: Record<string, [number, number]> = {};
  for (const f of ours) {
    const since = joined.get(f.user);
    const reason = reasons.get(f);
    if (since === undefined || f.at < since || !reason) continue;
    const usd = f.notionalMicro / 1_000_000;
    const row = (flagged[f.user] ??= [0, 0]);
    if (reason === "self") row[0] = cents(row[0] + usd);
    else row[1] = cents(row[1] + usd);
  }
  return { day, ...parts, flagsRead: true, flagged };
}

/**
 * An entrant's volume through RXN over the days whose file was read, from its first day on, and the days it traded; null
 * — no such day read.
 */
export function rxnOf(days: readonly CupFarmDay[], address: string, fromDay: string): Readonly<{ usd: number | null; days: readonly string[] }> {
  const mine = days.filter((d) => d.day >= fromDay && fileRead(d));
  return { usd: mine.length ? cents(mine.reduce((s, d) => s + (d.counted[address] ?? 0), 0)) : null, days: mine.filter((d) => (d.counted[address] ?? 0) > 0).map((d) => d.day) };
}

/** Two entrants that traded against each other past the link's thresholds (`linksOf`): `a` < `b`. */
export type CupLink = readonly [a: string, b: string];

/** A link's key, whichever way round its two are named: the lower address first. */
export const linkKeyOf = (x: string, y: string): string => (x < y ? `${x}|${y}` : `${y}|${x}`);

/**
 * The organiser's word on a link of two entrants of one team, after a look at their fills: `one` — one person's wallets
 * (the group counts for the team only, `countAsOne`); `apart` — not one person's (each counts on its own, as if never
 * linked). By the link's key (`linkKeyOf`); a link without a word waits for review and changes nothing meanwhile.
 */
export type LinkVerdict = "one" | "apart";

/**
 * What two entrants traded against each other over the days read: the notional between them (USD), the fills, and its
 * share of the larger of the two's volume through RXN (of the two the file shows trading at all: one may trade through
 * another front end, and shows none; 0 — neither shows any).
 */
export type PairFigures = Readonly<{ usd: number; fills: number; share: number }>;

/** Each pair of `entrants` that traded against each other over `days`, by the link's key (`linkKeyOf`), in order. */
export function pairFiguresOf(days: readonly CupFarmDay[], entrants: Iterable<string>): Map<string, PairFigures> {
  const inCup = new Set(entrants);
  const volume = new Map<string, number>();
  const between = new Map<string, { usd: number; fills: number }>();
  for (const d of days) {
    for (const [w, usd] of Object.entries(d.counted)) volume.set(w, (volume.get(w) ?? 0) + usd);
    for (const [a, b, usd, fills] of d.pairs) {
      if (!inCup.has(a) || !inCup.has(b) || a === b) continue;
      const key = linkKeyOf(a, b);
      const p = between.get(key) ?? { usd: 0, fills: 0 };
      between.set(key, { usd: p.usd + usd, fills: p.fills + fills });
    }
  }
  const out = new Map<string, PairFigures>();
  for (const [key, p] of [...between.entries()].sort(([x], [y]) => (x < y ? -1 : 1))) {
    const [a, b] = key.split("|");
    const larger = Math.max(volume.get(a) ?? 0, volume.get(b) ?? 0);
    out.set(key, { usd: cents(p.usd), fills: p.fills, share: larger > 0 ? p.usd / larger : 0 });
  }
  return out;
}

/**
 * Whether a pair's figures pass the link's thresholds: `link.minShare` of the larger one's volume, `link.minFills` fills,
 * `link.minUsd` between them.
 */
const passesLink = (p: PairFigures, rules: CupRules): boolean => p.fills >= rules.link.minFills && p.usd >= rules.link.minUsd - 1e-9 && p.share > 0 && p.share >= rules.link.minShare - 1e-12;

/**
 * The links between entrants over the days read as one span, in order: two entrants linked when what they traded against
 * each other is at least `link.minShare` of each one's volume through RXN — so of the larger of the two — over at least
 * `link.minFills` fills and `link.minUsd` in all. A few fills of a small wallet against a large one's orders are a small
 * share of the large one's volume: they link no one. Only `entrants`: no wallet outside them is linked.
 */
export function linksOf(days: readonly CupFarmDay[], entrants: Iterable<string>, rules: CupRules = CUP): CupLink[] {
  return [...pairFiguresOf(days, entrants)].filter(([, p]) => passesLink(p, rules)).map(([key]) => key.split("|") as unknown as CupLink);
}

/** When a link was first seen: the day at whose end the days read so far first passed its thresholds, and its figures then. */
export type LinkSight = PairFigures & Readonly<{ day: string }>;

/**
 * Every link seen over the days read (`days`, in order from the first), by its key: a pair is linked once the days from
 * the first to any day passed the thresholds (`linksOf`) — and stays linked, whatever its share does later (the pair
 * trading more elsewhere never undoes a link). Each with the first such day and the figures at its end. A pure function of
 * the days read: the same whenever, and however often, it is read. Only `entrants`; the caller passes every one of them —
 * a disqualification lifts a link where it is applied (`countAsOne`), never from what was seen.
 */
export function linkSightsOf(days: readonly CupFarmDay[], entrants: Iterable<string>, rules: CupRules = CUP): Map<string, LinkSight> {
  const list = [...entrants];
  const out = new Map<string, LinkSight>();
  for (let i = 0; i < days.length; i += 1) {
    if (!days[i].pairs.length) continue;
    for (const [key, p] of pairFiguresOf(days.slice(0, i + 1), list)) if (!out.has(key) && passesLink(p, rules)) out.set(key, { ...p, day: days[i].day });
  }
  return new Map([...out.entries()].sort(([x], [y]) => (x < y ? -1 : 1)));
}

/** An entrant's flagged notional over the days read: against itself, and in all (from the moment it joined). */
export function flaggedOf(days: readonly CupFarmDay[], address: string): Readonly<{ selfUsd: number; usd: number }> {
  let self = 0;
  let all = 0;
  for (const d of days) {
    const row = d.flagged[address];
    if (!row) continue;
    self += row[0];
    all += row[0] + row[1];
  }
  return { selfUsd: cents(self), usd: cents(all) };
}

/* ———— a wallet's gates ———— */

/** Everything the cup knows of one wallet at the end of a reading: the competition's figures and its own. */
export type CupWallet = Readonly<{
  address: string;
  /** The team's competition code. */
  team: string;
  /** PnL after fees (the lower of closed and the account's), capital, drawdown — the competition's (`accountOf`). */
  pnlUsd: number | null;
  capitalUsd: number | null;
  drawdownBps: number | null;
  /** Volume through RXN from the moment it joined, of the days read; null — no day's file read yet. */
  rxnUsd: number | null;
  /** The account's perp volume in the hours the builder's file covers (`coveredPerpUsd`); null — not read whole. */
  perpUsd: number | null;
  /** The cup's own figures; null — not read whole. */
  figures: CupFigures | null;
  /** The rules against farming: flagged RXN volume, against itself and in all (USD). */
  flaggedSelfUsd: number;
  flaggedUsd: number;
  /** The other entrants it is linked with directly (`linksOf`), of its own team and of others, whatever the organiser said. */
  linked: readonly string[];
  /**
   * The entrants of its own team it is linked with and the organiser has not reviewed yet (`LinkVerdict`): nothing is
   * changed by them meanwhile — it counts on its own — and its prizes wait for the organiser's word.
   */
  review?: readonly string[];
  /** The others of its group counted as one: entrants of its team linked with it that the organiser found one person's. */
  group?: readonly string[];
  /**
   * The entrant of its team its results are counted inside (the first of its group to join); none — it counts for itself,
   * or it carries its group.
   */
  with?: string | null;
  /**
   * In a group counted as one (`group`, `countAsOne`): the group counts for the team only — no place, streak points or
   * share of a prize for any of it.
   */
  teamOnly?: boolean;
  /** Linked with an entrant of another team (`countAsOne`): marked for the organiser's review by hand, nothing changed by it. */
  crossTeam?: boolean;
  /**
   * It left its team after the cup started: it counts for nothing, and stays an entrant for the links — its links and the
   * organiser's word on them hold its partners as before (`countAsOne`).
   */
  left?: boolean;
  /**
   * In a group counted as one with a wallet that left its team after the start (`countAsOne`): the group counts for
   * nothing — one person's results are read whole or not at all.
   */
  leftGroup?: boolean;
  /** The reason the organiser gave, when the wallet was disqualified; null — not. */
  disqualified: string | null;
}>;

const sumOf = (xs: readonly (number | null)[]): number | null => (xs.some((x) => x === null) ? null : cents(xs.reduce<number>((s, x) => s + (x ?? 0), 0)));
const maxOf = (xs: readonly (number | null)[]): number | null => (xs.some((x) => x === null) ? null : Math.max(...(xs as number[])));

/** One person's figures from several wallets: counts summed, close days joined, the worst leverage, days summed by day. */
function mergeFigures(list: readonly (CupFigures | null)[]): CupFigures | null {
  if (list.some((f) => !f)) return null;
  const figs = list as readonly CupFigures[];
  const lists = figs.map((f) => f.closeDayList);
  const dayList = lists.every((l) => l) ? [...new Set(lists.flatMap((l) => l!))].sort() : null;
  const days: Record<string, CupDay> = {};
  for (const f of figs) for (const [d, [pnl, base]] of Object.entries(f.days)) days[d] = [cents((days[d]?.[0] ?? 0) + pnl), cents((days[d]?.[1] ?? 0) + base)];
  const steps: Record<string, number> = {};
  for (const f of figs) for (const [s, lev] of Object.entries(f.steps ?? {})) steps[s] = Math.max(steps[s] ?? 0, lev);
  return {
    closes: figs.reduce((s, f) => s + f.closes, 0),
    closeDays: dayList ? dayList.length : Math.max(...figs.map((f) => f.closeDays)),
    ...(dayList ? { closeDayList: dayList } : {}),
    leverage: maxOf(figs.map((f) => f.leverage)),
    steps,
    days,
  };
}

/**
 * Linked entrants as the organiser's review left them (`verdicts`, by `linkKeyOf`). `links` — every link seen
 * (`linkSightsOf`); a pair the organiser said a word on is linked as well, whatever the numbers say now: a word is said
 * only on a link seen. Only pairs of one team the organiser found one person's (`one`) join a group — on the word alone,
 * never on the numbers of the moment, so a share that falls later never breaks a group up — and each group is everyone so
 * joined to anyone in it. A group counts for the team only, as one wallet: the first of it to join (`wallets` in the order
 * they joined) carries the others for the team's score — PnL, capital, volume and flagged volume summed, the worse
 * drawdown, the figures merged — the others are listed as counted with it, and every one of them is `teamOnly`: no place,
 * streak points or share of a prize of its own. One person's wallets on opposite sides so add up to their fees, as they
 * would in one account, and no one takes a teammate's results to their own address by trading against them.
 *
 * Every other link changes nothing — each wallet counts on its own, with its own figures: a link of one team not reviewed
 * yet is listed (`review`) and waits for the organiser's word; one found not one person's (`apart`) stays as it is; a link
 * to an entrant of another team is marked (`crossTeam`) for the organiser to review by hand, and to disqualify with a
 * published reason when it is one person's. A throwaway wallet that joins a star's team and hits the star's orders so takes
 * nothing from the star by itself. A disqualified wallet links no one (its links are left out): a disqualification is its
 * own, never its group's — the only thing that lifts a group's word.
 *
 * A wallet that left its team after the start (`left`) is passed in too, with no figures: leaving lifts nothing. Its links
 * stay, so a partner of its team waits for the word (`review`) and one of another team is marked (`crossTeam`); the word
 * «one person» with it keeps the group, the partner `teamOnly` — and since the wallet that left can no longer be read, the
 * group counts for nothing as a whole (`leftGroup`): one person's wallet that lost to its twin and left never leaves the
 * twin's gain counted for the team.
 */
export function countAsOne(wallets: readonly CupWallet[], links: readonly CupLink[], verdicts: Readonly<Record<string, LinkVerdict>> = {}): CupWallet[] {
  const by = new Map(wallets.map((w) => [w.address, w]));
  const order = new Map(wallets.map((w, i) => [w.address, i]));
  const byJoin = (x: string, y: string) => order.get(x)! - order.get(y)!;
  const partners = new Map<string, string[]>();
  const parent = new Map<string, string>();
  const find = (a: string): string => {
    let root = a;
    while (parent.has(root) && parent.get(root) !== root) root = parent.get(root)!;
    parent.set(a, root);
    return root;
  };
  const worded = Object.keys(verdicts)
    .map((key) => key.split("|"))
    .filter((p): p is [string, string] => p.length === 2);
  for (const [a, b] of [...links, ...worded]) {
    const [x, y] = [by.get(a), by.get(b)];
    if (!x || !y || a === b || x.disqualified || y.disqualified) continue;
    partners.set(a, [...(partners.get(a) ?? []), b]);
    partners.set(b, [...(partners.get(b) ?? []), a]);
    if (x.team !== y.team || verdicts[linkKeyOf(a, b)] !== "one") continue;
    const [ra, rb] = [find(a), find(b)];
    if (ra !== rb) parent.set(byJoin(ra, rb) < 0 ? rb : ra, byJoin(ra, rb) < 0 ? ra : rb);
  }
  const groups = new Map<string, string[]>();
  for (const w of wallets) if (parent.has(w.address)) groups.set(find(w.address), [...(groups.get(find(w.address)) ?? []), w.address]);
  return wallets.map((w) => {
    const linked = [...new Set(partners.get(w.address) ?? [])].sort();
    const crossTeam = linked.some((a) => by.get(a)!.team !== w.team);
    const review = linked.filter((a) => by.get(a)!.team === w.team && !verdicts[linkKeyOf(w.address, a)]);
    const members = parent.has(w.address) ? [...groups.get(find(w.address))!].sort(byJoin) : [w.address];
    if (members.length < 2) return { ...w, linked, review, group: [], with: null, teamOnly: false, crossTeam };
    const group = members.filter((a) => a !== w.address).sort();
    const head = members[0];
    const leftGroup = members.some((a) => by.get(a)!.left);
    if (head !== w.address) return { ...w, linked, review, group, with: head, teamOnly: true, crossTeam, ...(leftGroup ? { leftGroup } : {}) };
    const all = members.map((a) => by.get(a)!);
    return {
      ...w,
      pnlUsd: sumOf(all.map((x) => x.pnlUsd)),
      capitalUsd: sumOf(all.map((x) => x.capitalUsd)),
      drawdownBps: maxOf(all.map((x) => x.drawdownBps)),
      rxnUsd: sumOf(all.map((x) => x.rxnUsd)),
      perpUsd: sumOf(all.map((x) => x.perpUsd)),
      figures: mergeFigures(all.map((x) => x.figures)),
      flaggedSelfUsd: cents(all.reduce((s, x) => s + x.flaggedSelfUsd, 0)),
      flaggedUsd: cents(all.reduce((s, x) => s + x.flaggedUsd, 0)),
      linked,
      review,
      group,
      with: null,
      teamOnly: true,
      crossTeam,
      ...(leftGroup ? { leftGroup } : {}),
    };
  });
}

/** A link as the final table's wait for words weighs it: its key, the team of its two (one team), the day first seen. */
export type TeamLink = Readonly<{ key: string; team: string; day: string }>;

/**
 * Which links of one team hold the final table until the organiser's word: of each team's links (`links`, of one team
 * only — a link across teams never holds it), the first `link.reviewsPerTeam` — those of a wallet that holds a prize of
 * the final table as it stands (`holders`) first, then by the day first seen, then the key; `open` — those of them with no
 * word yet (the final table waits for each), `queued` — a team's other links with no word: the final table does not wait
 * for them, and their wallets' prizes wait for the word at their payout instead. A rival's throwaway wallets in a star's
 * team so never hold the cup's end past the ceiling, a link beyond it still takes no prize unreviewed — and a swarm of
 * throwaway pairs seen on the first day never pushes a winner's link out of the ceiling: «one person» said on it moves the
 * table before it is kept, so the honest below move up. A word may be said on any link, within the ceiling or not.
 */
export function finalReviews(links: readonly TeamLink[], verdicts: Readonly<Record<string, LinkVerdict>>, rules: CupRules = CUP, holders: ReadonlySet<string> = new Set()): Readonly<{ open: readonly string[]; queued: readonly string[] }> {
  const open: string[] = [];
  const queued: string[] = [];
  const teams = new Map<string, TeamLink[]>();
  for (const l of links) teams.set(l.team, [...(teams.get(l.team) ?? []), l]);
  const holds = (l: TeamLink) => (l.key.split("|").some((a) => holders.has(a)) ? 0 : 1);
  for (const team of [...teams.keys()].sort()) {
    const sorted = [...new Map(teams.get(team)!.map((l) => [l.key, l])).values()].sort((x, y) => holds(x) - holds(y) || (x.day < y.day ? -1 : x.day > y.day ? 1 : x.key < y.key ? -1 : x.key > y.key ? 1 : 0));
    sorted.forEach((l, i) => {
      if (verdicts[l.key]) return;
      (i < rules.link.reviewsPerTeam ? open : queued).push(l.key);
    });
  }
  return { open, queued };
}

export const GATES = ["capital", "volume", "closes", "leverage", "drawdown", "share", "farm"] as const;
export type Gate = (typeof GATES)[number];

/**
 * One gate of a wallet: `ok`, `miss` or `unread` (a figure not read yet: never passed on a guess), with what the wallet
 * has and what the gate needs — the page shows the person their own list.
 */
export type GateCheck = Readonly<{ gate: Gate; state: "ok" | "miss" | "unread"; have: number | null; need: number }>;

const check = (gate: Gate, have: number | null, need: number, ok: (h: number) => boolean): GateCheck => ({ gate, have, need, state: have === null ? "unread" : ok(have) ? "ok" : "miss" });

/** Every gate of a wallet, in order (`GATES`). */
export function gateChecks(w: CupWallet, rules: CupRules = CUP): readonly GateCheck[] {
  const g = rules.gate;
  const f = w.figures;
  const share = w.rxnUsd === null || w.perpUsd === null ? null : w.perpUsd > 0 ? Math.min(1, w.rxnUsd / w.perpUsd) : w.rxnUsd > 0 ? 1 : 0;
  const flaggedShare = w.rxnUsd === null ? null : w.flaggedSelfUsd > 0 ? 1 : w.rxnUsd > 0 ? w.flaggedUsd / w.rxnUsd : 0;
  // Closes and their days are one gate: both numbers must hold. `have` — the closes, counted to the gate.
  const closes: GateCheck = !f ? { gate: "closes", have: null, need: g.minCloses, state: "unread" } : { gate: "closes", have: f.closes, need: g.minCloses, state: f.closes >= g.minCloses && f.closeDays >= g.minCloseDays ? "ok" : "miss" };
  return [
    check("capital", w.capitalUsd, g.minCapitalUsd, (h) => h >= g.minCapitalUsd),
    check("volume", w.rxnUsd, g.minRxnVolumeUsd, (h) => h >= g.minRxnVolumeUsd),
    closes,
    check("leverage", f ? f.leverage : null, g.maxLeverage, (h) => h <= g.maxLeverage),
    check("drawdown", w.drawdownBps, g.maxDrawdownBps, (h) => h <= g.maxDrawdownBps),
    check("share", share, g.minRxnShare, (h) => h >= g.minRxnShare),
    check("farm", flaggedShare, g.maxFlaggedShare, (h) => h < g.maxFlaggedShare),
  ];
}

/**
 * Why a wallet does not count for its team, or null when it does: the organiser's disqualification, having left its team
 * after the start or being in a group counted as one with a wallet that did (`left`), being counted inside another entrant
 * of its team (`linked` — a group the organiser found one person's), a figure not read yet (`unread`), or the first gate it
 * misses. A link the organiser has not reviewed is no reason, in a team or across teams.
 */
export type CupMiss = "disqualified" | "left" | "linked" | "unread" | Gate;

export function missOf(w: CupWallet, rules: CupRules = CUP): CupMiss | null {
  if (w.disqualified) return "disqualified";
  if (w.left || w.leftGroup) return "left";
  if (w.with) return "linked";
  if (w.pnlUsd === null) return "unread";
  const checks = gateChecks(w, rules);
  const miss = checks.find((c) => c.state === "miss");
  if (miss) return miss.gate;
  return checks.some((c) => c.state === "unread") ? "unread" : null;
}

/** Whether a wallet counts for its team. */
export const passes = (w: CupWallet, rules: CupRules = CUP): boolean => missOf(w, rules) === null;

/**
 * Whether a wallet may take a place, streak points or a share of a prize of its own: it counts (`passes`) and is not in a
 * group counted as one (`teamOnly` — such a group's results are the team's only).
 */
export const personal = (w: CupWallet, rules: CupRules = CUP): boolean => !w.teamOnly && passes(w, rules);

/** Gates a wallet can never pass again once missed: leverage and drawdown only rise; a flagged share is held as missed. */
const FOR_GOOD: readonly Gate[] = ["leverage", "drawdown", "farm"];

/**
 * Whether a wallet may take a place in a day's tiers (and a day's prize): not disqualified, not in a group counted as one
 * (`teamOnly`), and no gate missed for good — a wallet that can never count does not push others down a tier. A link the
 * organiser has not reviewed, in a team or across teams, takes nothing away by itself.
 */
export function scores(w: CupWallet, rules: CupRules = CUP): boolean {
  if (w.disqualified || w.left || w.with || w.teamOnly) return false;
  return !gateChecks(w, rules).some((c) => FOR_GOOD.includes(c.gate) && c.state === "miss");
}

/** A wallet's return: PnL over capital, hundredths of a percent; null — not read. */
export const returnBpsOf = (w: Pick<CupWallet, "pnlUsd" | "capitalUsd">): number | null => (w.pnlUsd !== null && w.capitalUsd !== null && w.capitalUsd > 0 ? Math.round((w.pnlUsd / w.capitalUsd) * 10_000) : null);

/** A wallet's weight in its team: capital up to the cap, and its PnL in the same proportion. */
export function weighted(w: Pick<CupWallet, "pnlUsd" | "capitalUsd">, rules: CupRules = CUP): Readonly<{ pnlUsd: number; capitalUsd: number }> | null {
  if (w.pnlUsd === null || w.capitalUsd === null || !(w.capitalUsd > 0)) return null;
  const capital = Math.min(w.capitalUsd, rules.team.capUsd);
  return { pnlUsd: (w.pnlUsd * capital) / w.capitalUsd, capitalUsd: capital };
}

/* ———— whether the cup starts ———— */

/** Whether the cup may start: enough teams with a captain and enough wallets joined before its first day, and how many. */
export type StartCheck = Readonly<{ ok: boolean; captains: number; wallets: number; needCaptains: number; needWallets: number }>;

export function startCheck(captains: number, wallets: number, rules: CupRules = CUP): StartCheck {
  return { ok: captains >= rules.start.minCaptains && wallets >= rules.start.minWallets, captains, wallets, needCaptains: rules.start.minCaptains, needWallets: rules.start.minWallets };
}

/* ———— the teams ———— */

export type TeamInput = Readonly<{ code: string; wallets: readonly CupWallet[] }>;

export type TeamRow = Readonly<{
  code: string;
  /** 1, 2, … among the ranked; equal scores share one; null — not ranked. */
  rank: number | null;
  /** T, hundredths of a percent; null — no wallet counts yet. */
  scoreBps: number | null;
  /** Σ PnL′ and Σ C′ of the wallets that count. */
  pnlUsd: number;
  capitalUsd: number;
  /** Wallets that passed the gates, and every wallet that joined. */
  counted: number;
  entrants: number;
  /** Volume through RXN of the wallets that count. */
  volumeUsd: number;
  /** `few` — fewer than `team.minWallets` wallets count; null — ranked. */
  why: "few" | null;
}>;

/** A team's row: its score over the wallets that count. */
export function teamRowOf(team: TeamInput, rules: CupRules = CUP): Omit<TeamRow, "rank"> {
  let pnl = 0;
  let capital = 0;
  let volume = 0;
  let counted = 0;
  for (const w of team.wallets) {
    if (!passes(w, rules)) continue;
    const x = weighted(w, rules);
    if (!x) continue;
    pnl += x.pnlUsd;
    capital += x.capitalUsd;
    volume += w.rxnUsd ?? 0;
    counted += 1;
  }
  return {
    code: team.code,
    scoreBps: capital > 0 ? Math.round((pnl / capital) * 10_000) : null,
    pnlUsd: cents(pnl),
    capitalUsd: cents(capital),
    counted,
    entrants: team.wallets.length,
    volumeUsd: Math.round(volume),
    why: counted >= rules.team.minWallets ? null : "few",
  };
}

/**
 * The cup's table: the ranked teams by score (a tie — more wallets that count, then more volume on RXN; the same three
 * share a rank), then the rest, the most wallets that count first.
 */
export function teamTable(teams: readonly TeamInput[], rules: CupRules = CUP): TeamRow[] {
  const rows = teams.map((t) => teamRowOf(t, rules));
  const order = (a: (typeof rows)[number], b: (typeof rows)[number]) => (b.scoreBps ?? -Infinity) - (a.scoreBps ?? -Infinity) || b.counted - a.counted || b.volumeUsd - a.volumeUsd || (a.code < b.code ? -1 : a.code > b.code ? 1 : 0);
  const ranked = rows.filter((r) => r.why === null).sort(order);
  const rest = rows.filter((r) => r.why !== null).sort((a, b) => b.counted - a.counted || order(a, b));
  const out: TeamRow[] = [];
  ranked.forEach((r, i) => {
    const prev = out[i - 1];
    const same = prev && prev.scoreBps === r.scoreBps && prev.counted === r.counted && prev.volumeUsd === r.volumeUsd;
    out.push({ ...r, rank: same ? prev.rank : i + 1 });
  });
  for (const r of rest) out.push({ ...r, rank: null });
  return out;
}

/* ———— the streak ———— */

/** The UTC days `day` counts activity over: itself and the `activeDays − 1` before it. */
export function activeWindow(day: string, rules: CupRules = CUP): string[] {
  const at = Date.parse(`${day}T00:00:00Z`);
  return Array.from({ length: rules.streak.activeDays }, (_, i) => dayOf(at - i * DAY_MS));
}

/** One wallet's day for the streak: its return that day, hundredths of a percent. */
export type StreakEntry = Readonly<{ address: string; returnBps: number }>;

/**
 * One day's points: the day's entries by return, best first; equal returns share the place of the first of them. The
 * top `tier.top` of the entries (rounded up, so the best of a small day still scores) take the tier's points; a tier
 * that asks for a plus gives nothing to a day at or under zero.
 */
export function pointsOfDay(entries: readonly StreakEntry[], rules: CupRules = CUP): Map<string, number> {
  const sorted = [...entries].sort((a, b) => b.returnBps - a.returnBps || (a.address < b.address ? -1 : 1));
  const n = sorted.length;
  const out = new Map<string, number>();
  let place = 0;
  sorted.forEach((e, i) => {
    if (i === 0 || sorted[i - 1].returnBps !== e.returnBps) place = i;
    const tier = rules.streak.tiers.find((t) => place < Math.ceil(n * t.top) && (!t.plus || e.returnBps > 0));
    out.set(e.address, tier?.points ?? 0);
  });
  return out;
}

/** A wallet as the streak reads it: its days, the days it traded through RXN, its drawdown, and whether it may score. */
export type StreakWallet = Readonly<{
  address: string;
  days: Readonly<Record<string, CupDay>>;
  /** UTC days with a fill through RXN (the builder's files). */
  rxnDays: readonly string[];
  /** Its first counted UTC day: days before it are not its. */
  fromDay: string;
  drawdownBps: number | null;
  /** May take a place in a day's tiers (`scores`). Places in the streak's table still need every gate. */
  scores: boolean;
  passes: boolean;
}>;

/** The wallets a day ranks: those that may score, traded through RXN within `activeDays` and held the capital gate that day. */
export function streakEntries(wallets: readonly StreakWallet[], day: string, rules: CupRules = CUP): StreakEntry[] {
  const window = activeWindow(day, rules);
  const entries: StreakEntry[] = [];
  for (const w of wallets) {
    const d = w.days[day];
    if (!w.scores || day < w.fromDay || !d || !(d[1] >= rules.gate.minCapitalUsd)) continue;
    if (!window.some((x) => x >= w.fromDay && w.rxnDays.includes(x))) continue;
    entries.push({ address: w.address, returnBps: Math.round((d[0] / d[1]) * 10_000) });
  }
  return entries;
}

export type StreakRow = Readonly<{
  address: string;
  points: number;
  /** Days it scored on, and days it was ranked on. */
  scored: number;
  ranked: number;
  rank: number | null;
  passes: boolean;
}>;

/**
 * The streak over the days whose builder's file is read (`days`): each day's entries (`streakEntries`), ranked by the day's
 * return. The table: every wallet with a ranked day, the ones that pass every gate ranked by points (a tie — the smaller
 * drawdown, then more days scored; the same two share a rank), then the rest.
 */
export function streakTable(wallets: readonly StreakWallet[], days: readonly string[], rules: CupRules = CUP): StreakRow[] {
  const points = new Map<string, number>();
  const scored = new Map<string, number>();
  const ranked = new Map<string, number>();
  for (const day of days) {
    for (const [address, p] of pointsOfDay(streakEntries(wallets, day, rules), rules)) {
      points.set(address, (points.get(address) ?? 0) + p);
      ranked.set(address, (ranked.get(address) ?? 0) + 1);
      if (p > 0) scored.set(address, (scored.get(address) ?? 0) + 1);
    }
  }
  const byAddress = new Map(wallets.map((w) => [w.address, w]));
  const rows = [...ranked.keys()].map((address) => ({ address, points: points.get(address) ?? 0, scored: scored.get(address) ?? 0, ranked: ranked.get(address) ?? 0, passes: byAddress.get(address)?.passes ?? false, dd: byAddress.get(address)?.drawdownBps ?? Infinity }));
  const order = (a: (typeof rows)[number], b: (typeof rows)[number]) => b.points - a.points || a.dd - b.dd || b.scored - a.scored || (a.address < b.address ? -1 : 1);
  const top = rows.filter((r) => r.passes).sort(order);
  const rest = rows.filter((r) => !r.passes).sort(order);
  const out: StreakRow[] = [];
  top.forEach(({ dd, ...r }, i) => {
    const prev = top[i - 1];
    out.push({ ...r, rank: prev && prev.points === r.points && prev.dd === dd ? out[i - 1].rank : i + 1 });
  });
  for (const { dd: _dd, ...r } of rest) out.push({ ...r, rank: null });
  return out;
}

/** One day's standing: the day's entries by return, equal returns sharing a rank (1 + how many did better). */
export type DayRow = Readonly<{ address: string; returnBps: number; rank: number }>;

export function dayTable(wallets: readonly StreakWallet[], day: string, rules: CupRules = CUP): DayRow[] {
  const entries = streakEntries(wallets, day, rules).sort((a, b) => b.returnBps - a.returnBps || (a.address < b.address ? -1 : 1));
  return entries.map((e) => ({ ...e, rank: 1 + entries.filter((x) => x.returnBps > e.returnBps).length }));
}

/* ———— dividing a prize the organizer set ———— */

/** USDC in millionths: every split is in whole micro-USDC, the remainder to the first share. */
const micro = (usdc: number) => Math.round(usdc * 1_000_000);

/** The prizes the organizer set, USDC: by place for the teams, the streak and each day; one sum for the captains. */
export type CupPrizes = Readonly<{ teams: readonly number[]; streak: readonly number[]; captains: number | null; daily: readonly number[] }>;

export type AwardTrack = "team" | "streak" | "captain" | "daily";

/** One prize of one wallet: its track, the place (0 — first), how much (micro-USDC), its team, and the day of a day's prize. */
export type Award = Readonly<{ address: string; track: AwardTrack; place: number; micro: number; team: string | null; day: string | null }>;

/**
 * Places that share a rank share the prizes of the places they hold: rows of rank `r` (1 — first) shared by `n` rows hold
 * places `r − 1` … `r + n − 2`, whose prizes are summed and split in equal parts, the remainder to the first. Unranked
 * rows hold none.
 */
export function sharedPlaces<T>(rows: readonly T[], rankOf: (row: T) => number | null, usdc: readonly number[]): Array<Readonly<{ row: T; place: number; micro: number }>> {
  const ranked = rows.filter((r) => rankOf(r) !== null);
  const out: Array<{ row: T; place: number; micro: number }> = [];
  for (const rank of [...new Set(ranked.map((r) => rankOf(r)!))].sort((a, b) => a - b)) {
    const group = ranked.filter((r) => rankOf(r) === rank);
    const pool = usdc.slice(rank - 1, rank - 1 + group.length).reduce((s, x) => s + micro(x), 0);
    if (!pool) continue;
    const each = Math.floor(pool / group.length);
    group.forEach((row, i) => out.push({ row, place: rank - 1, micro: each + (i === 0 ? pool - each * group.length : 0) }));
  }
  return out;
}

/**
 * A team's prize in micro-USDC, in equal parts to its gated wallets with a gain, at most `prize.teamWallets` — the best
 * returns first; a group counted as one takes no part (`personal`).
 */
function teamSplit(total: number, wallets: readonly CupWallet[], rules: CupRules): Array<Readonly<{ address: string; micro: number }>> {
  const winners = wallets
    .filter((w) => personal(w, rules) && (w.pnlUsd ?? 0) > 0)
    .sort((a, b) => (returnBpsOf(b) ?? 0) - (returnBpsOf(a) ?? 0) || (a.address < b.address ? -1 : 1))
    .slice(0, rules.prize.teamWallets);
  if (!winners.length || !(total > 0)) return [];
  const each = Math.floor(total / winners.length);
  return winners.map((w, i) => ({ address: w.address, micro: each + (i === 0 ? total - each * winners.length : 0) }));
}

/**
 * A team's prize: in equal parts to its wallets that passed the gates with a gain, at most `prize.teamWallets` of them —
 * the best returns first, none of a group counted as one. Nothing — no such wallet. Amounts in micro-USDC; they add
 * up to the prize exactly.
 */
export function teamPrizeSplit(usdc: number, wallets: readonly CupWallet[], rules: CupRules = CUP): readonly Readonly<{ address: string; micro: number }>[] {
  return teamSplit(micro(usdc), wallets, rules);
}

/**
 * The captains' prize: by each captain's share of the wallets that passed the gates in their team (a captain's own wallet
 * not counted), none above `prize.captainMaxShare` — what a capped captain cannot take goes to the others in proportion,
 * and is left over only when every captain is capped. Amounts in micro-USDC; `left` — what no captain could take.
 */
export function captainSplit(usdc: number, captains: readonly Readonly<{ captain: string; counted: number }>[], rules: CupRules = CUP): Readonly<{ shares: readonly Readonly<{ captain: string; micro: number }>[]; left: number }> {
  const total = micro(usdc);
  const live = captains.filter((c) => c.counted > 0);
  const cap = Math.floor(total * rules.prize.captainMaxShare);
  const out = new Map<string, number>();
  let open = [...live];
  let pool = total;
  while (open.length && pool > 0) {
    const weight = open.reduce((s, c) => s + c.counted, 0);
    const over = open.filter((c) => (out.get(c.captain) ?? 0) + (pool * c.counted) / weight > cap);
    if (!over.length) {
      let given = 0;
      open.forEach((c, i) => {
        const part = i === open.length - 1 ? pool - given : Math.floor((pool * c.counted) / weight);
        out.set(c.captain, (out.get(c.captain) ?? 0) + part);
        given += part;
      });
      pool = 0;
      break;
    }
    for (const c of over) {
      pool -= cap - (out.get(c.captain) ?? 0);
      out.set(c.captain, cap);
    }
    open = open.filter((c) => !over.includes(c));
  }
  return { shares: live.map((c) => ({ captain: c.captain, micro: out.get(c.captain) ?? 0 })), left: Math.max(0, pool) };
}

/** What a final table holds that its prizes are divided by: the teams, the streak, every wallet, each team's captain then. */
export type FinalStanding = Readonly<{ table: readonly TeamRow[]; streak: readonly StreakRow[]; entrants: readonly CupWallet[]; captains: Readonly<Record<string, string | null>> }>;

/**
 * Every prize of the final table, in order: the teams (teams that share a rank share their places' prizes, each team's part
 * split among its wallets — `teamPrizeSplit`), the streak's places (shared the same way), the captains (`captainSplit`, by
 * the gated wallets of each team other than the captain's own — a group counted as one the captain is in is the
 * captain's own — the captain as the final table names them).
 */
export function finalAwards(prizes: CupPrizes | null, final: FinalStanding, rules: CupRules = CUP): Award[] {
  if (!prizes) return [];
  const out: Award[] = [];
  for (const { row, place, micro: part } of sharedPlaces(final.table, (t) => t.rank, prizes.teams)) {
    for (const s of teamSplit(part, final.entrants.filter((e) => e.team === row.code), rules)) out.push({ address: s.address, track: "team", place, micro: s.micro, team: row.code, day: null });
  }
  for (const { row, place, micro: part } of sharedPlaces(final.streak, (s) => s.rank, prizes.streak)) out.push({ address: row.address, track: "streak", place, micro: part, team: null, day: null });
  if (prizes.captains !== null) {
    const captains = Object.entries(final.captains)
      .filter((e): e is [string, string] => e[1] !== null)
      .map(([team, captain]) => {
        const inTeam = final.entrants.some((e) => e.address === captain && e.team === team);
        const own = (e: CupWallet) => e.address === captain || (inTeam && !!e.teamOnly && (e.group ?? []).includes(captain));
        return { key: `${captain}|${team}`, counted: final.entrants.filter((e) => e.team === team && !own(e) && passes(e, rules)).length };
      });
    for (const s of captainSplit(prizes.captains, captains.map((c) => ({ captain: c.key, counted: c.counted })), rules).shares) {
      const [address, team] = s.captain.split("|");
      if (s.micro > 0) out.push({ address, track: "captain", place: 0, micro: s.micro, team, day: null });
    }
  }
  return out;
}

/** A day's prizes: the day's standing (`dayTable`) by place, equal returns sharing the prizes of the places they hold. */
export function dayAwards(daily: readonly number[], day: string, rows: readonly DayRow[], teamOf: (address: string) => string | null = () => null): Award[] {
  return sharedPlaces(rows, (r) => r.rank, daily).map(({ row, place, micro: part }) => ({ address: row.address, track: "daily" as const, place, micro: part, team: teamOf(row.address), day }));
}

/**
 * Whether a day's prize can be paid to its wallet now: it counts (`ready`), not yet (`gates`), a link of its team kept
 * with the day waits for the organiser's word (`review` — the prize stands), the organiser found it one person with a
 * teammate (`linked` — such a group takes no prize of its own), or it was disqualified.
 */
export type DayPrizeState = "ready" | "gates" | "review" | "linked" | "disqualified";

/** A wallet as a day's prize weighs it now: its team, whether it is disqualified, whom it is linked with, whether it counts. */
export type DayPrizeWallet = Readonly<{
  team: string | null;
  disqualified: boolean;
  /** The entrants it is linked with now (`countAsOne`: every link seen, none with a disqualified wallet). */
  linked: readonly string[];
  /** It passes every gate on its own figures, as if in no group: a day kept before a group was found pays on these. */
  counts: boolean;
}>;

/**
 * Whether a day's prize of a wallet can be paid now (`DayPrizeState`). Never to a disqualified wallet. Its links are the
 * ones kept with the day (`then`) still linked now (`w.linked`): a link seen after the day was kept never reaches its
 * prize, and a link with a wallet disqualified since holds nothing — a share that fell later lifts none. Of those, each
 * link of its own team (`teamOf`) waits for the organiser's word (`verdicts`): «one person» takes the prize away (such a
 * group takes no prize of its own), «not one person» pays it, no word yet holds it — never taken away by the link alone.
 * Then it pays once the wallet counts on its own figures — every gate of the cup held. A link across teams is the
 * organiser's look at the payout, not this.
 */
export function dayPrizeOf(w: DayPrizeWallet | null, address: string, then: readonly string[], teamOf: (address: string) => string | null | undefined, verdicts: Readonly<Record<string, LinkVerdict>>): DayPrizeState {
  if (!w || w.disqualified) return w ? "disqualified" : "gates";
  const words = w.linked
    .filter((p) => then.includes(p) && teamOf(p) === w.team)
    .map((p): LinkVerdict | null => verdicts[linkKeyOf(address, p)] ?? null);
  if (words.includes("one")) return "linked";
  if (words.includes(null)) return "review";
  return w.counts ? "ready" : "gates";
}

/**
 * Whether a prize of the final table can be paid to its wallet now: it can (`ready`), a link of its own team waits for the
 * organiser's word (`review` — the prize stands), or the organiser found it one person with a teammate by a word said after
 * the final table was kept, on a link the table left queued (`linked` — the tables stand as kept, and such a wallet takes no
 * prize of its own: a team's or the streak's; a captain's prize is the captain's for the team's other wallets, and stays).
 */
export type FinalPrizeState = "ready" | "review" | "linked";

/** A wallet as a prize of the final table weighs it: its team, whom it is linked with, the links waiting, its group. */
export type FinalPrizeWallet = Readonly<{ team: string; linked: readonly string[]; review?: readonly string[]; teamOnly?: boolean }>;

/**
 * Whether a prize of the final table of a wallet can be paid now (`FinalPrizeState`). A link of its own team with no word
 * (`w.review`) holds every prize of it. A word «one person» said on a link of its team (`teamOf` — a teammate, also one
 * that left the team after the start) takes its own prizes away — a team's or the streak's — unless it was already counted
 * in a group when the table was kept (`teamOnly`: such a group holds no prize of its own). A link across teams is the
 * organiser's look at the payout, not this.
 */
export function finalPrizeOf(w: FinalPrizeWallet | null, address: string, track: AwardTrack, teamOf: (address: string) => string | null | undefined, verdicts: Readonly<Record<string, LinkVerdict>>): FinalPrizeState {
  if (!w) return "ready";
  if (w.review?.length) return "review";
  if (track === "captain" || w.teamOnly) return "ready";
  return w.linked.some((p) => teamOf(p) === w.team && verdicts[linkKeyOf(address, p)] === "one") ? "linked" : "ready";
}

/**
 * How much of one prize may still be written down as paid to a wallet, micro-USDC: its own part of the place (`place` —
 * every award of that place: one track, place and day), never past what the place holds in all less what was already
 * paid for it to anyone (`paid`, micro-USDC each) — so a place is never paid past its prize, whoever holds it now.
 */
export function payoutLeft(place: readonly Award[], address: string, paid: readonly number[]): number {
  const own = place.filter((a) => a.address === address.toLowerCase()).reduce((s, a) => s + a.micro, 0);
  const placeLeft = place.reduce((s, a) => s + a.micro, 0) - paid.reduce((s, x) => s + x, 0);
  return Math.max(0, Math.min(own, placeLeft));
}

/** A wallet's prizes, and their sum in micro-USDC. */
export function awardsFor(awards: readonly Award[], address: string): Readonly<{ awards: readonly Award[]; micro: number }> {
  const mine = awards.filter((a) => a.address === address.toLowerCase());
  return { awards: mine, micro: mine.reduce((s, a) => s + a.micro, 0) };
}
