/**
 * The builder watch: rules in code that tell RXN's operator when RXN's builder fee is at risk — the same kind of
 * rule as the Monitor's (`alerts-monitor.ts`), for the company's own account, checked by the Telegram bot's tick.
 *
 * - **The balance.** Hyperliquid pays a builder only while its perps account holds `BUILDER_MINIMUM_USD` and the account
 *   is in the standard mode (`config.ts`, `builderReady`). The account is read as that check reads it — its value and its
 *   mode, both or nothing (`accountStep`): a unified account keeps its USDC in spot, so its perps read 0 while the money
 *   is there; out of the standard mode the word is the mode, never «top up». In the standard mode: below $110 — a
 *   warning; below $102 — an alarm; the same word again no more often than every six hours; «back» once, when the account
 *   is at $111 or more after a warning (`balanceStep`).
 * - **DefiLlama's listing.** DefiLlama ranks builders by what its adapter counts. A day whose `total24h` on DefiLlama is
 *   empty or 0 while Hyperliquid's own `builderRewards` of the builder grew is a silent day; two in a row — the adapter
 *   is silent (`llamaStep`). A day is whole only when both its running totals were read in the first hours of their days
 *   (`rewardsOnTime`): growth up to a total read late may be the next day's, so it proves nothing; a sum over a day whose
 *   start was read late is not a day's sum, so the words say «not a whole day», never a figure.
 * - **The account unread.** A read that fails tells no alarm, but a watch that cannot read is no watch: when
 *   the account has not been read whole — its value and its mode — for six hours, the operator is told once, then once a day
 *   while it lasts, and once when it is read again (`readStep`).
 * - **The ladder.** Once a week: RXN's place for a day, 7 and 30 days among DefiLlama's protocols of the tag
 *   «Hyperliquid Builder», and the revenue at places 50, 30, 20 and 10 (`ladderOf`) — the rules of the ladder:
 *   the place is one more than the builders with more; a builder with no figure in a window is not in it, never a 0.
 *
 * A rule only tells. It never signs, sends or moves money. Every figure that was not read is null, never a 0.
 *
 * Pure. Relative imports only: `node --test` and the bot (`apps/rxn-bot`) import this module directly.
 */

import { BUILDER_MINIMUM_USD, builderPaidIn } from "./config.ts";

export const HOUR_MS = 3_600_000;
export const DAY_MS = 24 * HOUR_MS;

/* ------------------------------------------------------------ balance -- */

/** The watch's lines, in dollars of the perps account's value. */
export const BALANCE_LINES = {
  /** Hyperliquid pays the builder fee from here (`config.ts`). */
  paidFrom: BUILDER_MINIMUM_USD,
  warnBelow: 110,
  alarmBelow: 102,
  /** «Back» only from here: an account that hovers at the warning line never says «back» and «below» by turns. */
  backFrom: 111,
  /** The same word again no sooner than this. */
  repeatMs: 6 * HOUR_MS,
} as const;

export type BalanceLevel = "ok" | "warn" | "alarm";

export function balanceLevel(value: number): BalanceLevel {
  return value < BALANCE_LINES.alarmBelow ? "alarm" : value < BALANCE_LINES.warnBelow ? "warn" : "ok";
}

/** What the watch has told of the balance: when each word was last said (0 — not since the account was last back). */
export type BalanceWatch = Readonly<{
  warnAt: number;
  alarmAt: number;
  /** The account out of the standard mode (absent in a record kept before it was read — 0). */
  modeAt?: number;
  backAt: number;
  /** A warning, an alarm or the mode was told and the account has not been told «back» since. */
  open: boolean;
}>;

export const BALANCE_FRESH: BalanceWatch = { warnAt: 0, alarmAt: 0, modeAt: 0, backAt: 0, open: false };

export type BalanceSay = Readonly<{
  kind: "warn" | "alarm" | "back" | "mode";
  /** The perps account's value read now. */
  value: number;
  /** Whether Hyperliquid pays the builder fee at this read: the standard mode and the value. */
  paid: boolean;
  /** The same word as before, after six hours — not news, a reminder. */
  again: boolean;
  /** Dollars above the line Hyperliquid pays from (below it — less than 0). */
  room: number;
  /** «mode»: the account's mode as `userAbstraction` names it. */
  mode?: string;
  /** «mode»: the account's USDC in spot, where a unified account keeps its money (null — not read). */
  spot?: number | null;
  /** «back»: the word it clears was of the mode — the account is in the standard mode again. */
  modeBack?: boolean;
}>;

/**
 * One read of the account's value: what to tell, if anything, and the watch after it.
 *
 * - An alarm, whenever none was said in the last six hours — a warning before it does not hold it back.
 * - A warning, when neither a warning nor an alarm was said in the last six hours.
 * - «Back», once the account holds `backFrom` after a word was told, at most once in six hours; it clears the words, so
 *   the next fall is told at once.
 */
export function balanceStep(state: BalanceWatch, value: number, now: number): Readonly<{ state: BalanceWatch; say: BalanceSay | null }> {
  if (!Number.isFinite(value)) return { state, say: null };
  const level = balanceLevel(value);
  const said = (kind: BalanceSay["kind"], again: boolean): BalanceSay => ({ kind, value, paid: value >= BALANCE_LINES.paidFrom, again, room: value - BALANCE_LINES.paidFrom });
  const since = (at: number) => (at > 0 ? now - at : Number.POSITIVE_INFINITY);
  if (level === "alarm") {
    if (since(state.alarmAt) < BALANCE_LINES.repeatMs) return { state, say: null };
    return { state: { ...state, alarmAt: now, open: true }, say: said("alarm", state.alarmAt > 0) };
  }
  if (level === "warn") {
    if (since(state.warnAt) < BALANCE_LINES.repeatMs || since(state.alarmAt) < BALANCE_LINES.repeatMs) return { state, say: null };
    return { state: { ...state, warnAt: now, open: true }, say: said("warn", state.warnAt > 0) };
  }
  if (!state.open || value < BALANCE_LINES.backFrom || since(state.backAt) < BALANCE_LINES.repeatMs) return { state, say: null };
  return { state: { warnAt: 0, alarmAt: 0, modeAt: 0, backAt: now, open: false }, say: { ...said("back", false), ...((state.modeAt ?? 0) > 0 ? { modeBack: true } : {}) } };
}

/** The builder's account as read: the perps account's value and the mode — both, or the watch is told nothing. */
export type BuilderAccount = Readonly<{ value: number; mode: string; spot?: number | null }>;

/**
 * One read of the builder's account, as the engine's own check reads it (`config.ts` `builderReady`): in the standard
 * mode the value decides (`balanceStep`); out of it Hyperliquid pays nothing whatever the value, so the word is the mode
 * — at once, then no more often than every six hours, the value and the spot USDC beside it, never «top up». «Back»
 * clears it as it clears the balance's words. A read without a value or a mode changes nothing.
 */
export function accountStep(state: BalanceWatch, read: BuilderAccount, now: number): Readonly<{ state: BalanceWatch; say: BalanceSay | null }> {
  if (!Number.isFinite(read.value) || typeof read.mode !== "string") return { state, say: null };
  if (builderPaidIn(read.mode)) return balanceStep(state, read.value, now);
  const modeAt = state.modeAt ?? 0;
  if (modeAt > 0 && now - modeAt < BALANCE_LINES.repeatMs) return { state, say: null };
  const spot = typeof read.spot === "number" && Number.isFinite(read.spot) ? read.spot : null;
  return {
    state: { ...state, modeAt: now, open: true },
    say: { kind: "mode", value: read.value, paid: false, again: modeAt > 0, room: read.value - BALANCE_LINES.paidFrom, mode: read.mode, spot },
  };
}

/* -------------------------------------------------------------- unread -- */

/** How long the account may go unread before the operator is told, and how often after. */
export const READ_LINES = { quietMs: 6 * HOUR_MS, againMs: DAY_MS } as const;

/**
 * Whether the watch can read the account. `okAt` — when it was last read whole (or when the watch began: a watch switched
 * on is given the same six hours); `toldAt` — when «unread» was last told (0 — not since the last good read).
 */
export type ReadWatch = Readonly<{ okAt: number; toldAt: number }>;

export type ReadSay = Readonly<{ kind: "unread"; sinceMs: number; again: boolean; okAt: number }> | Readonly<{ kind: "read"; sinceMs: number }>;

/**
 * One tick of the account's reads: `read` true — read whole now; false — tried and failed (no value, no mode, no answer);
 * null — not tried this tick. Unread past `quietMs` — told once, then every `againMs`; read again after that — told once.
 */
export function readStep(state: ReadWatch | undefined, read: boolean | null, now: number): Readonly<{ state: ReadWatch; say: ReadSay | null }> {
  const kept: ReadWatch = state && state.okAt > 0 ? state : { okAt: now, toldAt: 0 };
  if (read === true) {
    const say: ReadSay | null = kept.toldAt > 0 ? { kind: "read", sinceMs: now - kept.okAt } : null;
    return { state: { okAt: now, toldAt: 0 }, say };
  }
  const since = now - kept.okAt;
  if (since < READ_LINES.quietMs) return { state: kept, say: null };
  if (kept.toldAt > 0 && now - kept.toldAt < READ_LINES.againMs) return { state: kept, say: null };
  return { state: { ...kept, toldAt: now }, say: { kind: "unread", sinceMs: since, again: kept.toldAt > 0, okAt: kept.okAt } };
}

/* ----------------------------------------------------------- defillama -- */

/** A day of UTC as `2026-11-10`. */
export const dayOf = (at: number): string => new Date(at).toISOString().slice(0, 10);
const dayAfter = (day: string): string => dayOf(Date.parse(`${day}T00:00:00Z`) + DAY_MS);

/** When in a UTC day each read is due: Hyperliquid's running total at the day's start, DefiLlama once its day is in. */
export const LLAMA_HOURS = {
  /** `builderRewards` from 00:10 UTC: the day before is whole. */
  rewardsFromMs: 10 * 60_000,
  /** `builderRewards` read later than this into its day is late: the day it closes and the day it opens are not whole (four tries fit before it). */
  rewardsLateMs: 2 * HOUR_MS,
  /** DefiLlama's `total24h` from 06:00 UTC: its day before is counted by then. */
  llamaFromMs: 6 * HOUR_MS,
  /** A read that failed is tried again after this. */
  retryMs: 30 * 60_000,
  /** Silent days in a row that make the signal. */
  silentDays: 2,
  /**
   * A day the builder was paid less than this proves nothing of DefiLlama: a sum of cents may stand as 0 on a
   * listing that rounds it, and «the adapter is silent» would be said every quiet day.
   */
  minPaidUsd: 0.01,
  /** Days kept. */
  keep: 10,
} as const;

/**
 * One UTC day as the watch read it. `rewards` — Hyperliquid's `builderRewards` of the builder near the day's start
 * (null — not read); `llama` — DefiLlama's `total24h` of RXN read that day, which is the day before's (absent — not read
 * yet; null — read, and DefiLlama has no figure).
 */
export type LlamaDay = Readonly<{ day: string; rewards: number | null; rewardsAt?: number; llama?: number | null; llamaAt?: number }>;

/** Whether a day's running total was read near the day's start (`rewardsLateMs`): only then does it close a whole day. */
export function rewardsOnTime(d: LlamaDay): boolean {
  return d.rewards !== null && d.rewardsAt !== undefined && d.rewardsAt - Date.parse(`${d.day}T00:00:00Z`) <= LLAMA_HOURS.rewardsLateMs;
}

/**
 * Whether DefiLlama was silent about the day before `day`: it read 0 or nothing while the builder was paid. The day's
 * own total must be on time: growth up to a total read late in `day` may have come in `day` itself, so it says nothing of
 * the day before. A start read late still proves the payment — what grew after it grew in the day before.
 */
export function silentDay(days: readonly LlamaDay[], day: string): boolean {
  const today = days.find((d) => d.day === day);
  const before = days.find((d) => dayAfter(d.day) === day);
  if (!today || !before || today.llama === undefined) return false;
  if (today.llama !== null && today.llama > 0) return false;
  return today.rewards !== null && before.rewards !== null && rewardsOnTime(today) && today.rewards - before.rewards >= LLAMA_HOURS.minPaidUsd - 1e-9;
}

/** Silent days in a row up to `day`, `day` itself first. */
export function silentStreak(days: readonly LlamaDay[], day: string): number {
  let streak = 0;
  for (let d = day; silentDay(days, d); d = dayOf(Date.parse(`${d}T00:00:00Z`) - DAY_MS)) streak += 1;
  return streak;
}

/** What the watch knows of DefiLlama: the days read, and the day the silence was last told. */
export type LlamaWatch = Readonly<{ days: readonly LlamaDay[]; toldOn: string | null; rewardsTriedAt: number; llamaTriedAt: number }>;

export const LLAMA_FRESH: LlamaWatch = { days: [], toldOn: null, rewardsTriedAt: 0, llamaTriedAt: 0 };

/** Which reads are due now: Hyperliquid's running total, DefiLlama's day. */
export function llamaDue(state: LlamaWatch, now: number): Readonly<{ rewards: boolean; llama: boolean }> {
  const day = dayOf(now);
  const into = now - Date.parse(`${day}T00:00:00Z`);
  const today = state.days.find((d) => d.day === day);
  const rested = (at: number) => now - at >= LLAMA_HOURS.retryMs;
  return {
    rewards: into >= LLAMA_HOURS.rewardsFromMs && (today?.rewards ?? null) === null && rested(state.rewardsTriedAt),
    llama: into >= LLAMA_HOURS.llamaFromMs && today?.llama === undefined && rested(state.llamaTriedAt),
  };
}

export type LlamaSay =
  /**
   * The adapter is silent: `days` in a row, the builder paid `paid` dollars over them by Hyperliquid's own count — null
   * when the first day is not whole: its start was read late (at `startAt`), so the sum is not of those days.
   */
  | Readonly<{ kind: "silent"; days: number; paid: number | null; startAt?: number; day: string }>
  /** DefiLlama counts RXN again after the silence was told. */
  | Readonly<{ kind: "heard"; llama: number; day: string }>;

/**
 * Today's reads into the watch, and what to tell. `rewards` and `llama` as read now: undefined — not asked this time;
 * «failed» — asked, no answer (tried again after `retryMs`); `llama` null — DefiLlama answered without a figure. The
 * silence is told once a day while it lasts; «heard» once DefiLlama has a figure again.
 */
export function llamaStep(state: LlamaWatch, read: Readonly<{ rewards?: number | "failed"; llama?: number | null | "failed" }>, now: number): Readonly<{ state: LlamaWatch; say: LlamaSay | null }> {
  const day = dayOf(now);
  const kept = state.days.find((d) => d.day === day) ?? { day, rewards: null };
  let next: LlamaDay = kept;
  if (typeof read.rewards === "number" && Number.isFinite(read.rewards) && read.rewards >= 0) next = { ...next, rewards: read.rewards, rewardsAt: now };
  if (read.llama === null || (typeof read.llama === "number" && Number.isFinite(read.llama) && read.llama >= 0)) next = { ...next, llama: read.llama, llamaAt: now };
  const days = [...state.days.filter((d) => d.day !== day), next].sort((a, b) => a.day.localeCompare(b.day)).slice(-LLAMA_HOURS.keep);
  const tried = {
    rewardsTriedAt: read.rewards !== undefined ? now : state.rewardsTriedAt,
    llamaTriedAt: read.llama !== undefined ? now : state.llamaTriedAt,
  };
  const after: LlamaWatch = { ...state, ...tried, days };
  /* Only a read that came in now can say anything: the day's figure, or its running total after the figure. */
  const arrived = next.llama !== kept.llama || next.rewards !== kept.rewards;
  if (!arrived || next.llama === undefined) return { state: after, say: null };
  const streak = silentStreak(days, day);
  if (streak >= LLAMA_HOURS.silentDays) {
    if (state.toldOn === day) return { state: after, say: null };
    const first = dayOf(Date.parse(`${day}T00:00:00Z`) - (streak - 1) * DAY_MS);
    const start = days.find((d) => dayAfter(d.day) === first);
    /* Every later total of the streak is on time (`silentDay`): only the start can make the sum not of whole days. */
    if (!start || !rewardsOnTime(start)) return { state: { ...after, toldOn: day }, say: { kind: "silent", days: streak, paid: null, ...(start?.rewardsAt !== undefined ? { startAt: start.rewardsAt } : {}), day } };
    const paid = (next.rewards ?? 0) - (start.rewards ?? 0);
    return { state: { ...after, toldOn: day }, say: { kind: "silent", days: streak, paid, day } };
  }
  if (state.toldOn !== null && next.llama !== null && next.llama > 0) return { state: { ...after, toldOn: null }, say: { kind: "heard", llama: next.llama, day } };
  return { state: after, say: null };
}

/* -------------------------------------------------------------- ladder -- */

export const LADDER_WINDOWS = ["d1", "d7", "d30"] as const;
export type LadderWindow = (typeof LADDER_WINDOWS)[number];

/** The places the weekly line names, the far one first. */
export const LADDER_RUNGS = [50, 30, 20, 10] as const;

/** A protocol's revenue on DefiLlama for a day, 7 and 30 days; null — DefiLlama has no figure in that window. */
export type LadderRow = Readonly<{ id: string; name: string; d1: number | null; d7: number | null; d30: number | null }>;

export type LadderPlace = Readonly<{
  window: LadderWindow;
  /** RXN's place (1 — the first); null — DefiLlama has no figure of RXN in the window. */
  place: number | null;
  /** Protocols with a figure in the window, RXN among them. */
  of: number;
  revenue: number | null;
}>;

export type LadderRung = Readonly<{ place: number; revenue: number | null; name: string | null }>;

export type Ladder = Readonly<{ places: readonly LadderPlace[]; rungs: readonly LadderRung[] }>;

const figure = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null);

/**
 * RXN's places and the rungs of the 30 days from the protocols' figures: the place is one more than the protocols with
 * more (ties share a place); the rung «top-N» is the revenue of the N-th protocol by 30 days.
 */
export function ladderOf(rows: readonly LadderRow[], rxnId: string): Ladder {
  const clean = rows.map((r) => ({ ...r, d1: figure(r.d1), d7: figure(r.d7), d30: figure(r.d30) }));
  const rxn = clean.find((r) => r.id === rxnId) ?? null;
  const places = LADDER_WINDOWS.map((window): LadderPlace => {
    const ranked = clean.filter((r) => r[window] !== null);
    const mine = rxn ? rxn[window] : null;
    return { window, place: mine === null ? null : ranked.filter((r) => (r[window] as number) > mine).length + 1, of: ranked.length, revenue: mine };
  });
  const by30 = clean.filter((r) => r.d30 !== null).sort((a, b) => (b.d30 as number) - (a.d30 as number) || a.name.localeCompare(b.name));
  const rungs = LADDER_RUNGS.map((place): LadderRung => {
    const at = by30[place - 1];
    return { place, revenue: at ? (at.d30 as number) : null, name: at ? at.name : null };
  });
  return { places, rungs };
}

/** When the weekly line is read and told: Mondays, UTC — read from 07:50, told from 08:00, given up at 12:00. */
export const LADDER_HOURS = {
  readFromMs: 7 * HOUR_MS + 50 * 60_000,
  tellFromMs: 8 * HOUR_MS,
  giveUpMs: 12 * HOUR_MS,
} as const;

/** This week's Monday (UTC) and where in the morning `now` is — null on any other day. */
export function ladderDue(now: number): Readonly<{ monday: string; read: boolean; tell: boolean; late: boolean }> | null {
  if (new Date(now).getUTCDay() !== 1) return null;
  const monday = dayOf(now);
  const into = now - Date.parse(`${monday}T00:00:00Z`);
  return { monday, read: into >= LADDER_HOURS.readFromMs && into < LADDER_HOURS.giveUpMs, tell: into >= LADDER_HOURS.tellFromMs, late: into >= LADDER_HOURS.giveUpMs };
}
