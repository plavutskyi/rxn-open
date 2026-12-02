/**
 * The partner's desk: what rxn.gg/referrals shows a partner once they sign in. The money on it comes from one of two
 * places, and the page says which:
 *
 * - **Weeks a weekly statement covers** are the statement's own lines (`apps/rxn-partners`, kept by `books.ts`): each
 *   day's volume and RXN fee of the partner's traders as the statement counted them (`days`), and the share its week's
 *   line paid, rounded down once a week as the line is — never above the line's own figure. A whole week on the desk is
 *   its line to the micro-dollar, and nothing the statement took back (one person's wallets, a ring, a trade before the
 *   join) shows.
 * - **Days after the latest statement** are an estimate from the daily summaries of Hyperliquid's builder file
 *   (`lib/stats/stats.ts`), so the figures move every day — of the traders a statement has already checked and credited
 *   the partner a fill of (`Stated.checked`): the checks of one person's wallets read Hyperliquid's ledgers, which the
 *   desk does not, so a trader none has checked yet waits (`waiting`) for the first statement that does. Each day of a
 *   checked trader counts only if the statement's own rule (`ledger.ts` `credited`) counts every fill of it, from the
 *   first trade the statements counted; a trader the latest statement took back, or that one of its rows gives another
 *   partner, is left out. The share is the lower of the partner's share now and the one the latest statement paid. The
 *   estimate can come out above the next statement only if that statement's checks find something new between a checked
 *   trader and the partner (money moved, a trade with each other) — then the week shows the statement's figure.
 * - **Without the statements** (`stated` absent: a reader that has none to give), every trader is estimated from the
 *   summaries alone, the first trade taken at the earliest the next statement may find it (`earliestFirst`): the first
 *   fill the summaries show, moved back to the start of its week when the estimate is of that same week (the statement
 *   adds the trader's own fills of the week it makes, the hours after each day's file stops among them), and back to the
 *   first day the summaries could not read (`gapFrom`: the statement reads the builder file itself).
 *
 * - **Other people's figures.** A trader whose join words did not say the partner sees their volume (`told`) is summed
 *   into a day only with at least `EARLIER_MIN` such traders trading that day, as the weekly cabinet does with their
 *   sum; left out, they are counted in `hidden`. Decided day by day, never by period, so no difference of two periods,
 *   nor of one period read on two days, is one wallet's own line in Hyperliquid's public file.
 * - **People** are the traders bound to the partner by the programme's own graph (`graph.ts`), less those the latest
 *   statement took back; their steps of the last 30 days come from the count of places (`lib/ref-tally.ts`).
 * - **The second rules** (`RXN_PARTNERS2`): the partner's step is the one the latest statement of those rules
 *   paid while today is in the same recount as its week, and the partner's least share once a new recount began and no
 *   statement of it is kept (`stepOf`) — the step is counted at the recount from money the desk does not read, so the
 *   desk never guesses it upward. The estimate's share is the lower of that step and the latest statement's share.
 *
 * The money is paid from the weekly statement, and the page says so. No trader's address leaves the server: only sums
 * and counts.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import type { RefRow } from '../ref-tally.ts';
import { DAY_MS, dayMs, dayOf, FILE_FINAL_MS, type FileDay } from '../stats/stats.ts';
import { weekLabelOf, type Statement } from './books.ts';
import { EARLIER_MIN } from './cabinet.ts';
import { credited } from './ledger.ts';
import { AMBASSADORS, earnedOf, nextRecountOf, nextStepOf, PARTNER, PARTNER2, recountOf, shareBpsOf, shareEndsAt, type Partners2, type Step } from './rules.ts';

/** The periods the desk sums, in days, and the key each is kept under. */
export const DESK_PERIODS = { d1: 1, d7: 7, d30: 30 } as const;
export type DeskPeriod = keyof typeof DESK_PERIODS;

/** How many days back the desk looks for the latest settled file before it calls every figure «updating». */
export const SETTLED_LOOKBACK = 7;

/** How many days the steps of the link are summed over, ending today. */
export const STEP_DAYS = 30;

/** A period's figures: whole micro-USDC, the traders who paid a counted fee in it. */
export type DeskFigures = Readonly<{
  /** First and last day, both in. */
  from: string;
  to: string;
  traders: number;
  volumeMicro: number;
  feesMicro: number;
  earnedMicro: number;
  /** Days of the period the file could not be read for and never will be: counted as nothing. */
  gaps: number;
  /** Traders left out of the sums on a day: fewer than `EARLIER_MIN` that day whose join words did not say the partner sees them. */
  hidden: number;
  /** The last day of the period a weekly statement covers — its figures to that day are the statement's; null — none. */
  statedTo: string | null;
}>;

/** The steps of the people who came by the link, from the count of places. */
export type DeskSteps = Readonly<{ opened: number; wallet: number; funded: number; traded: number }>;

export type Desk = Readonly<{
  v: 1;
  /**
   * The last day the figures run to: the latest day whose builder file is settled, or the last day a weekly statement
   * covers if that is later; null — neither, and every figure is «updating».
   */
  through: string | null;
  /** Each period's figures; null — a day of it is not read yet. */
  figures: Readonly<Record<DeskPeriod, DeskFigures | null>>;
  /** The partner's share now, basis points, and the months it lasts from each trader's first trade (null — no end). */
  shareBps: number;
  months: number | null;
  /** The second rules: the step the partner is on (`stepOf`); absent — the first rules. */
  step?: DeskStep;
  /** Traders bound to the partner by the programme's graph, less those the latest weekly statement took back. */
  referees: number;
  /** Of them, those who have traded through RXN. */
  traded: number;
  /** Of them, those whose months have run out by `through`. */
  ended: number;
  /**
   * Of them, those who traded and no weekly statement has checked yet: their days count once one does, as it counted
   * them (without the statements: those whose first trade may have come before their join as far as the summaries tell).
   */
  waiting: number;
  /** The last `STEP_DAYS` days' steps, the first and last day; null while the count of steps is off here. */
  steps: (DeskSteps & Readonly<{ from: string; to: string }>) | null;
  /** The link's clicks and signed joins to date, live. */
  clicks: number;
  joins: number;
}>;

/**
 * The partner's step under the second rules: the active traders the latest statement of this recount counted (null — none
 * kept yet: the least share until one is), the share now, the rung after it, and when the step is counted next (ms).
 */
export type DeskStep = Readonly<{ active: number | null; shareBps: number; next: Step | null; nextCountAt: number }>;

/** A day of the builder file as the desk takes it: counted, a gap that never fills, or not read yet. */
export type DayState = 'counted' | 'gap' | 'pending';

/**
 * How a day's summary stands at `now`. A file read is counted; no file is no fill once the cron has stopped looking for
 * it (`FILE_FINAL_MS` after its day) or once a later day's file is in (`later`: the files come out in order, and a day
 * nobody traded on never gets one); a failed read the cron gave up on is a gap; anything else is still coming.
 */
export function dayStateOf(file: FileDay | null, day: string, now: number, later = false): DayState {
  if (file?.status === 'ok') return 'counted';
  if (!file) return 'pending';
  const final = now - dayMs(day) >= DAY_MS + FILE_FINAL_MS;
  if (file.status === 'none' && later) return 'counted';
  if (!final) return 'pending';
  return file.status === 'none' ? 'counted' : 'gap';
}

/** Each day's state, `days` oldest first with `files` beside them. */
export function statesOf(days: readonly string[], files: readonly (FileDay | null)[], now: number): DayState[] {
  const out: DayState[] = new Array(days.length);
  let later = false;
  for (let i = days.length - 1; i >= 0; i -= 1) {
    const file = files[i] ?? null;
    out[i] = dayStateOf(file, days[i]!, now, later);
    if (file?.status === 'ok') later = true;
  }
  return out;
}

/**
 * When a wallet's first fill through RXN was, as far as the summaries tell: its day, and the earliest and latest moment it
 * may have been — the very moment where the day's summary holds it (`firsts`), else anywhere in the day; earlier still
 * where a day before it is not read yet, since the first fill may be in that day.
 */
export type FirstTrade = Readonly<{ day: string; from: number; to: number }>;

/**
 * The first days the desk keeps between reads, so a read needs only the days since: every wallet's first trade over the
 * days to `through`, each of them settled.
 */
export type DeskIndex = Readonly<{
  v: 1;
  through: string;
  first: Readonly<Record<string, FirstTrade>>;
  /** The first day the cron gave up reading (a gap): a wallet first seen after it may have traded in it. */
  gapFrom?: string;
}>;

/** An index as the store gave it back, checked whole; null — not one, and the next read makes it again. */
export function parseDeskIndex(raw: unknown): DeskIndex | null {
  if (!raw || typeof raw !== 'object') return null;
  const x = raw as Record<string, unknown>;
  if (x.v !== 1 || typeof x.through !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(x.through) || !x.first || typeof x.first !== 'object') return null;
  if (x.gapFrom !== undefined && (typeof x.gapFrom !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(x.gapFrom))) return null;
  for (const [wallet, f] of Object.entries(x.first as Record<string, unknown>)) {
    const t = f as Record<string, unknown> | null;
    if (!/^0x[0-9a-f]{40}$/.test(wallet) || !t || typeof t.day !== 'string' || typeof t.from !== 'number' || typeof t.to !== 'number' || !(t.from <= t.to)) return null;
  }
  return raw as DeskIndex;
}

const firstIn = (file: FileDay, day: string, wallet: string, holeFrom: number | null): FirstTrade => {
  const exact = file.firsts?.[wallet];
  const known = typeof exact === 'number' && Number.isFinite(exact) && dayOf(exact) === day;
  const from = dayMs(day);
  return { day, from: holeFrom ?? (known ? exact : from), to: known ? exact : from + DAY_MS - 1 };
};

/** The index carried on over the settled days after its `through`: it stops at the first day not settled yet. */
export function foldIndex(index: DeskIndex | null, days: readonly string[], files: readonly (FileDay | null)[], now: number): DeskIndex | null {
  const states = statesOf(days, files, now);
  const first: Record<string, FirstTrade> = { ...(index?.first ?? {}) };
  let through = index?.through ?? null;
  let gapFrom = index?.gapFrom ?? null;
  for (let i = 0; i < days.length; i += 1) {
    const day = days[i]!;
    if (through !== null && day <= through) continue;
    // Only the next day after `through`: the index never skips a day.
    if (through !== null && dayMs(day) !== dayMs(through) + DAY_MS) break;
    if (states[i] === 'pending') break;
    const file = files[i] ?? null;
    if (file?.status === 'ok') for (const wallet of Object.keys(file.traders)) if (!(wallet in first)) first[wallet] = firstIn(file, day, wallet, null);
    if (states[i] === 'gap' && gapFrom === null) gapFrom = day;
    through = day;
  }
  return through === null ? null : through === index?.through ? index : { v: 1, through, first, ...(gapFrom !== null ? { gapFrom } : {}) };
}

/**
 * Every wallet's first trade among `days` (oldest first, `files` beside them) after what `index` holds. A day not read yet
 * stays a hole: a wallet first seen after it may have traded in it, and its first trade is taken as early as the hole.
 */
export function firstTradesOf(days: readonly string[], files: readonly (FileDay | null)[], now: number, index: DeskIndex | null = null): ReadonlyMap<string, FirstTrade> {
  const states = statesOf(days, files, now);
  const out = new Map<string, FirstTrade>(Object.entries(index?.first ?? {}));
  let holeFrom: number | null = null;
  days.forEach((day, i) => {
    if (index && day <= index.through) return;
    if (states[i] === 'pending' && holeFrom === null) holeFrom = dayMs(day);
    const file = files[i];
    if (file?.status !== 'ok') return;
    for (const wallet of Object.keys(file.traders)) if (!out.has(wallet)) out.set(wallet, firstIn(file, day, wallet, holeFrom));
  });
  return out;
}

/** The first day each wallet shows in a read file, among `days` (oldest first, `files` beside them). */
export function firstDaysOf(days: readonly string[], files: readonly (FileDay | null)[]): ReadonlyMap<string, string> {
  const first = new Map<string, string>();
  days.forEach((day, i) => {
    const file = files[i];
    if (file?.status !== 'ok') return;
    for (const wallet of Object.keys(file.traders)) if (!first.has(wallet)) first.set(wallet, day);
  });
  return first;
}

/** Whether a trader's whole `day` counts for the partner, their first trade on `firstDay` at an hour not known. */
export function countsOn(day: string, firstDay: string, months: number | null = PARTNER.months): boolean {
  const at = dayMs(day);
  return credited({ fromMs: at, toMs: at + DAY_MS }, Number.NEGATIVE_INFINITY, dayMs(firstDay), months);
}

/** The latest settled day among the last `SETTLED_LOOKBACK` of `days`, or null. */
export function throughOf(days: readonly string[], files: readonly (FileDay | null)[], now: number): string | null {
  const states = statesOf(days, files, now);
  for (let i = days.length - 1; i >= Math.max(0, days.length - SETTLED_LOOKBACK); i -= 1) {
    if (states[i] !== 'pending') return days[i]!;
  }
  return null;
}

/** Dollars of a daily summary as whole micro-USDC. */
const micro = (usd: number) => (Number.isFinite(usd) && usd > 0 ? Math.round(usd * 1_000_000) : 0);

/** The Monday a day's statement week starts on, ms: the statements round the share once a week. */
export const weekOf = (at: number) => dayMs(dayOf(at)) - ((new Date(at).getUTCDay() + 6) % 7) * DAY_MS;

/**
 * A partner's step under the second rules at `now`, from the statements kept (any order; those of other rules are passed
 * over): the share and the active traders of the latest statement of these rules while `now` is in the same recount as
 * its week; otherwise the partner's least share (25 %, or an ambassador's) and no count — never a guess upward.
 */
export function stepOf(statements: readonly Statement[], partner: string, now: number, rules: Partners2 = PARTNER2, ambassadors: Readonly<Record<string, number>> = AMBASSADORS): DeskStep {
  const address = partner.toLowerCase();
  const floor = shareBpsOf(address, ambassadors);
  const latest = statements.filter((s) => s.rules.version === rules.version).sort((a, b) => (a.week.label < b.week.label ? 1 : -1))[0] ?? null;
  const recount = recountOf(now, rules);
  const same = latest !== null && recount !== null && recountOf(dayMs(latest.week.start), rules) === recount;
  const line = same ? (latest.lines.find((l) => l.partner === address) ?? null) : null;
  const active = same ? (line?.active ?? 0) : null;
  return { active, shareBps: line?.shareBps ?? floor, next: active === null ? null : nextStepOf(active, rules), nextCountAt: nextRecountOf(now, rules) };
}

/** The labels of the statement weeks of the recount `now` is in, oldest first; none before the first recount. */
export function recountWeeksOf(now: number, rules: Partners2 = PARTNER2): string[] {
  const from = recountOf(now, rules);
  const out: string[] = [];
  if (from === null) return out;
  for (let monday = from; monday <= now; monday += 7 * DAY_MS) {
    const label = weekLabelOf(dayOf(monday));
    if (label) out.push(label);
  }
  return out;
}

/** The first day among `days` the cron gave up reading, or null. */
export function gapFromOf(days: readonly string[], states: readonly DayState[]): string | null {
  const i = states.indexOf('gap');
  return i < 0 ? null : days[i]!;
}

/** A week of a weekly statement as the desk reads it for one partner. */
export type StatedWeek = Readonly<{
  /** The week's Monday, `YYYY-MM-DD`. */
  start: string;
  /** The partner's line: the share it paid and its sums; null — the statement has no line for the partner that week. */
  line: Readonly<{ shareBps: number; traders: number; volumeMicro: number; feesMicro: number; earnedMicro: number }> | null;
  /** The partner's days as the statement counted them; null — a statement made before it kept them. */
  days: ReadonlyMap<string, Readonly<{ traders: number; volumeMicro: number; feesMicro: number }>> | null;
  /** The traders it counted a fill of for the partner: whether their join words said so, their last counted fill (ms). */
  credited: ReadonlyMap<string, Readonly<{ told: boolean; lastAt: number }>> | null;
}>;

/** What the weekly statements kept say of one partner: their weeks, and what the estimate after them goes by. */
export type Stated = Readonly<{
  /** Each statement week kept, by its Monday `YYYY-MM-DD`. */
  weeks: ReadonlyMap<string, StatedWeek>;
  /** Each trader's first trade as a statement counted it, ms — the earliest of the statements read. */
  firstAt: ReadonlyMap<string, number>;
  /** The traders the latest statement took back, from whichever partner: one person's wallets, a ring, a trade before the join, … */
  voided: ReadonlySet<string>;
  /** The traders the latest statement row of each names another partner. */
  elsewhere: ReadonlySet<string>;
  /** The traders a statement read credited the partner a fill of: checked by its weekly checks. */
  checked: ReadonlySet<string>;
  /** The share the latest statement paid the partner; null — it has no line for them. */
  shareBps: number | null;
}>;

/** What `statements` (any order) say of `partner`. Full addresses stay here: the desk gives out sums and counts only. */
export function statedOf(statements: readonly Statement[], partner: string): Stated {
  const p = partner.toLowerCase();
  const sorted = [...statements].sort((a, b) => (a.week.label < b.week.label ? -1 : 1));
  const weeks = new Map<string, StatedWeek>();
  const firstAt = new Map<string, number>();
  const owner = new Map<string, string>();
  for (const s of sorted) {
    const l = s.lines.find((x) => x.partner === p) ?? null;
    weeks.set(s.week.start, {
      start: s.week.start,
      line: l ? { shareBps: l.shareBps, traders: l.traders, volumeMicro: l.volumeMicro, feesMicro: l.feesMicro, earnedMicro: l.earnedMicro } : null,
      days: s.days ? new Map(s.days.filter((d) => d.partner === p).map((d) => [d.day, { traders: d.traders, volumeMicro: d.volumeMicro, feesMicro: d.feesMicro }])) : null,
      credited: s.referrals ? new Map(s.referrals.filter((r) => r.partner === p && r.fills > 0 && r.lastAt !== null).map((r) => [r.referee, { told: r.told, lastAt: r.lastAt as number }])) : null,
    });
    for (const r of s.referrals ?? []) {
      if (r.firstAt !== null) firstAt.set(r.referee, Math.min(firstAt.get(r.referee) ?? r.firstAt, r.firstAt));
      owner.set(r.referee, r.partner);
    }
  }
  const latest = sorted.at(-1) ?? null;
  return {
    weeks,
    firstAt,
    checked: new Set([...weeks.values()].flatMap((w) => [...(w.credited?.keys() ?? [])])),
    voided: new Set((latest?.voided ?? []).map((v) => v.referee)),
    elsewhere: new Set([...owner].filter(([, x]) => x !== p).map(([w]) => w)),
    shareBps: latest?.lines.find((l) => l.partner === p)?.shareBps ?? null,
  };
}

/**
 * The earliest moment the next statement may take a trader's first trade at, for a day of the week starting `monday`:
 * a statement's own count of it; else the first fill the summaries show, moved back to `monday` when it is in that week
 * (the statement adds the trader's own fills of the week it makes) and to the first day not read (`gapFrom`) before it.
 */
export function earliestFirst(first: FirstTrade | null, exact: number | null, gapFrom: string | null, monday: number): number | null {
  if (exact !== null) return exact;
  if (!first) return null;
  let from = first.from;
  if (gapFrom !== null && gapFrom < first.day) from = Math.min(from, dayMs(gapFrom));
  if (weekOf(dayMs(first.day)) === monday) from = Math.min(from, monday);
  return from;
}

/** The steps of a partner's code in the count's rows: a browser's new visit, wallet, money and first trade. */
export function stepsOf(rows: readonly RefRow[], code: string): DeskSteps {
  const out = { opened: 0, wallet: 0, funded: 0, traded: 0 };
  for (const r of rows) {
    if (r.via !== code) continue;
    if (r.step === 'visit') out.opened += r.count;
    else if (r.step === 'wallet') out.wallet += r.count;
    else if (r.step === 'funded') out.funded += r.count;
    else if (r.step === 'trade') out.traded += r.count;
  }
  return out;
}

export type DeskInput = Readonly<{
  shareBps: number;
  /**
   * The traders bound to the partner, each with the moment of the join that holds and whether its words said the partner
   * sees their volume (absent — they did not).
   */
  referees: readonly Readonly<{ wallet: string; at: number; told?: boolean }>[];
  /** Consecutive days, oldest first, to yesterday; `files` beside them (null — not read). */
  days: readonly string[];
  files: readonly (FileDay | null)[];
  now: number;
  steps: DeskSteps | null;
  clicks: number;
  joins: number;
  /** Months from each trader's first trade; null — no end; absent — the first rules' twelve. */
  months?: number | null;
  /** The second rules: the partner's step (`stepOf`); `shareBps` is its share then. */
  step?: DeskStep;
  /** Each wallet's first trade (`firstTradesOf`); absent — worked out from `days` alone. */
  firsts?: ReadonlyMap<string, FirstTrade>;
  /** The first day the cron gave up reading since the launch; absent — the first among `days`. */
  gapFrom?: string | null;
  /** What the weekly statements kept say of the partner (`statedOf`); absent — none kept, every day an estimate. */
  stated?: Stated;
}>;

/** A trader on the desk: the join that holds, the first trade as the summaries and as a statement have it. */
type Referee = Readonly<{ wallet: string; at: number; told: boolean; first: FirstTrade | null; exact: number | null }>;

/** The desk of one partner. */
export function deskOf(input: DeskInput): Desk {
  const months = input.months === undefined ? PARTNER.months : input.months;
  const { days, files, now } = input;
  const stated = input.stated ?? null;
  const index = new Map(days.map((d, i) => [d, i]));
  const states = statesOf(days, files, now);
  const firsts = input.firsts ?? firstTradesOf(days, files, now);
  const gapFrom = input.gapFrom !== undefined ? input.gapFrom : gapFromOf(days, states);
  const referees: Referee[] = input.referees
    .map((r) => {
      const wallet = r.wallet.toLowerCase();
      return { wallet, at: r.at, told: r.told === true, first: firsts.get(wallet) ?? null, exact: stated?.firstAt.get(wallet) ?? null };
    })
    // Taken back by the latest statement, or another partner's in its rows: never this partner's on the desk.
    .filter((r) => !stated || (!stated.voided.has(r.wallet) && !stated.elsewhere.has(r.wallet)));
  const lastStated = stated && stated.weeks.size ? dayOf(Math.max(...[...stated.weeks.keys()].map(dayMs)) + 6 * DAY_MS) : null;
  const settled = throughOf(days, files, now);
  const through = settled === null ? lastStated : lastStated === null || settled > lastStated ? settled : lastStated;
  // The estimate's share: never above what the latest statement paid.
  const estimateBps = stated?.shareBps != null ? Math.min(input.shareBps, stated.shareBps) : input.shareBps;
  const fileOn = (day: string): FileDay | null => {
    const i = index.get(day);
    const file = i === undefined ? null : (files[i] ?? null);
    return file?.status === 'ok' ? file : null;
  };
  const firstMs = (r: Referee): number | null => r.exact ?? r.first?.from ?? null;

  const period = (length: number): DeskFigures | null => {
    if (!through) return null;
    const to = dayMs(through);
    const from = to - (length - 1) * DAY_MS;
    // Each statement week's fee, the share it is counted at and the most it may earn: rounded down once a week.
    const weeks = new Map<number, { fees: number; bps: number; most: number }>();
    const fee = (monday: number, fees: number, bps: number, most: number) => {
      const w = weeks.get(monday) ?? { fees: 0, bps, most };
      w.fees += fees;
      weeks.set(monday, w);
    };
    const shown = new Set<string>();
    const hidden = new Set<string>();
    let volume = 0;
    let gaps = 0;
    let anonymous = 0;
    let statedTo: string | null = null;
    for (let at = from; at <= to; at += DAY_MS) {
      const day = dayOf(at);
      const monday = weekOf(at);
      const week = stated?.weeks.get(dayOf(monday)) ?? null;
      if (week) {
        statedTo = day;
        if (!week.line) continue;
        const line = week.line;
        if (!week.days || !week.credited) {
          // A statement made before it kept days: its whole week when the period holds all of it, else none of it.
          if (at === monday && monday + 6 * DAY_MS <= to) {
            volume += line.volumeMicro;
            fee(monday, line.feesMicro, line.shareBps, line.earnedMicro);
            anonymous += line.traders;
          }
          continue;
        }
        const counted = week.days.get(day);
        if (!counted) continue;
        const untold = [...week.credited].filter(([, c]) => !c.told).map(([w]) => w);
        if (!untold.length) {
          volume += counted.volumeMicro;
          fee(monday, counted.feesMicro, line.shareBps, line.earnedMicro);
          continue;
        }
        const file = fileOn(day);
        const present = file ? untold.filter((w) => file.traders[w]) : null;
        if (present !== null && (present.length === 0 || present.length >= EARLIER_MIN)) {
          volume += counted.volumeMicro;
          fee(monday, counted.feesMicro, line.shareBps, line.earnedMicro);
          for (const w of present) shown.add(w);
          continue;
        }
        // One or two who were not told traded that day — or who traded is not known: the told traders' own figures of
        // the day in the summary, never more than the statement's day.
        const told = file ? [...week.credited].filter(([w, c]) => c.told && file.traders[w]).map(([w]) => w) : [];
        volume += Math.min(counted.volumeMicro, told.reduce((a, w) => a + micro(file!.traders[w]![0]), 0));
        fee(monday, Math.min(counted.feesMicro, told.reduce((a, w) => a + micro(file!.traders[w]![1]), 0)), line.shareBps, line.earnedMicro);
        for (const w of present ?? untold.filter((u) => week.credited!.get(u)!.lastAt >= at)) hidden.add(w);
        continue;
      }
      const i = index.get(day);
      // Before the first day read (RXN's launch) there was no fill to count.
      if (i === undefined) continue;
      const state = states[i]!;
      if (state === 'pending') return null;
      if (state === 'gap') gaps += 1;
      const file = files[i] ?? null;
      if (file?.status !== 'ok') continue;
      const told: string[] = [];
      const untold: string[] = [];
      for (const r of referees) {
        if (!file.traders[r.wallet] || (stated && !stated.checked.has(r.wallet))) continue;
        const first = earliestFirst(r.first, r.exact, gapFrom, monday);
        if (first === null || !credited({ fromMs: at, toMs: at + DAY_MS }, r.at, first, months)) continue;
        (r.told ? told : untold).push(r.wallet);
      }
      // Who was not told is summed only with at least three of them trading that day.
      if (untold.length < EARLIER_MIN) for (const w of untold) hidden.add(w);
      for (const w of untold.length < EARLIER_MIN ? told : [...told, ...untold]) {
        const tally = file.traders[w]!;
        shown.add(w);
        volume += micro(tally[0]);
        fee(monday, micro(tally[1]), estimateBps, Number.POSITIVE_INFINITY);
      }
    }
    // The told traders a statement counted a fill of inside the period.
    for (const week of stated?.weeks.values() ?? []) {
      for (const [w, c] of week.credited ?? []) if (c.told && week.line && c.lastAt >= from && c.lastAt < to + DAY_MS) shown.add(w);
    }
    let fees = 0;
    let earned = 0;
    for (const w of weeks.values()) {
      fees += w.fees;
      earned += Math.min(earnedOf(w.fees, w.bps), w.most);
    }
    return { from: dayOf(from), to: through, traders: shown.size + anonymous, volumeMicro: volume, feesMicro: fees, earnedMicro: earned, gaps, hidden: hidden.size, statedTo };
  };

  const today = dayOf(now);
  return {
    v: 1,
    through,
    figures: { d1: period(DESK_PERIODS.d1), d7: period(DESK_PERIODS.d7), d30: period(DESK_PERIODS.d30) },
    shareBps: input.shareBps,
    months,
    ...(input.step ? { step: input.step } : {}),
    referees: referees.length,
    traded: referees.filter((r) => firstMs(r) !== null).length,
    ended: through
      ? referees.filter((r) => {
          const first = firstMs(r);
          return first !== null && dayOf(first) <= through && dayMs(through) + DAY_MS > shareEndsAt(first, months);
        }).length
      : 0,
    // Traded, and not checked by a statement yet — or, without the statements, the summaries cannot tell whether the
    // first trade came after the join: the week's statement will.
    waiting: referees.filter((r) => {
      if (stated) return firstMs(r) !== null && !stated.checked.has(r.wallet);
      // A first trade after the join at the latest it may have been is no join at all (the graph's `before`).
      if (r.exact !== null || !r.first || r.first.to < r.at) return false;
      const first = earliestFirst(r.first, null, gapFrom, weekOf(dayMs(r.first.day)));
      return first !== null && first < r.at;
    }).length,
    steps: input.steps ? { ...input.steps, from: dayOf(now - (STEP_DAYS - 1) * DAY_MS), to: today } : null,
    clicks: input.clicks,
    joins: input.joins,
  };
}
