/**
 * The Community Cup as the organizer set it: `RXN_CUP_PLAN`, JSON — which communities' competitions are
 * its teams, the days it runs, who organises it, its prizes and its dated changes. The rules' numbers are the engine's
 * (`engine/cup.ts` `CUP`); everything that is the organizer's word is here, and nothing of it is guessed:
 *
 *   {"id":"cup-1","from":"2026-12-07","to":"2026-12-27","teams":["nightdesk-cup","kiyo-squad",…],
 *    "organizer":"…","prizes":{"teams":[450,270,180],"streak":[200,120,80,50],"captains":350,"daily":[30,20,10]},
 *    "final":"2026-12-31T12:00:00Z","changes":[{"day":"2026-12-01","note":{"en":"…"}}]}
 *
 * - **id** — the cup's own word (a code's shape): its records keep apart by it.
 * - **from**, **to** — whole UTC days, both in, at most `CUP.period.maxDays`; every team's competition runs exactly these
 *   days (a team that does not is left out, and the desk says why).
 * - **teams** — the codes of the communities' competitions (rxn.gg/c/<code>), made on rxn.gg/admin, 1 to 12.
 * - **organizer** — who runs it, as the rules name them; left out — RXN.
 * - **prizes** — USDC by place for the teams and the streak, one sum for the captains, and by place for each day
 *   (`daily`: the day's best returns in the daily streak's standing, every day the cup runs); any of them left out — no
 *   such prize, and the pages say nothing of it; all left out — no prize: the pages say nothing of money at all.
 * - **final** — when the organizer confirmed the final table, the disputes settled — never before `CUP.prize.disputeHours`
 *   after the last day (refused, and the phase holds to it); until then every table is provisional and no
 *   one can claim.
 * - **changes** — the rules' dated changes, shown on the rules page.
 *
 * A setting with anything wrong in it is refused whole — a half-read cup is never shown; the desk says why.
 *
 * **Moved dates** — while the cup has not started (before its first day, or held at it), the desk moves its days and every
 * team's competition with them (the organizer's desk): the new days are kept in the cup's store (`CupDates`) and stand over
 * `from` and `to` here (`withDates`), so the teams, their codes and their wallets stay as they are, and a held cup starts
 * again at its new first day without anyone joining again. A `final` that comes too early for the new days is let go.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { CUP, type CupPrizes } from '../../engine/cup.ts';
import { isCode } from '../partners/code.ts';

type Env = Readonly<Record<string, string | undefined>>;

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
/** The most USDC one place or the captains' sum may name. */
export const MAX_PRIZE_USDC = 100_000;
export const NOTE_MAX = 240;
export const NAME_MAX = 60;
const MAX_TEAMS = 12;
const MAX_PLACES = 10;

export type { CupPrizes };
export type CupChange = Readonly<{ day: string; note: Readonly<Record<string, string>> }>;

export type CupPlan = Readonly<{
  id: string;
  name: string;
  organizer: string | null;
  from: string;
  to: string;
  teams: readonly string[];
  prizes: CupPrizes | null;
  final: number | null;
  changes: readonly CupChange[];
}>;

export type PlanRead = Readonly<{ plan: CupPlan | null; problem: string | null }>;

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const DAY = /^\d{4}-\d{2}-\d{2}$/;
export const dayMs = (day: string): number => Date.parse(`${day}T00:00:00Z`);
const isDay = (v: unknown): v is string => typeof v === 'string' && DAY.test(v) && new Date(dayMs(v)).toISOString().slice(0, 10) === v;
const plain = (v: unknown, max: number): v is string => typeof v === 'string' && v.trim().length >= 2 && [...v].length <= max && !/[\u0000-\u001f\u007f<>]/.test(v);
/** A USDC amount: above zero, at most `MAX_PRIZE_USDC`, two places at most. */
const isUsdc = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= MAX_PRIZE_USDC && Math.abs(v * 100 - Math.round(v * 100)) < 1e-6;

function noteOf(raw: unknown): Record<string, string> | null {
  if (plain(raw, NOTE_MAX)) return { en: raw.trim() };
  if (isObject(raw) && plain(raw.en, NOTE_MAX) && Object.entries(raw).every(([k, v]) => /^[a-z]{2}$/.test(k) && plain(v, NOTE_MAX))) return Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, (v as string).trim()]));
  return null;
}

function prizesOf(raw: unknown): CupPrizes | string {
  if (!isObject(raw)) return '«prizes» is an object: {"teams":[…],"streak":[…],"captains":…,"daily":[…]}';
  const unknown = Object.keys(raw).filter((k) => !['teams', 'streak', 'captains', 'daily'].includes(k));
  if (unknown.length) return `unknown prize «${unknown[0]}»`;
  const list = (v: unknown, name: string): number[] | string => {
    if (v === undefined) return [];
    if (!Array.isArray(v) || v.length > MAX_PLACES || !v.every(isUsdc)) return `«${name}» is up to ${MAX_PLACES} amounts of USDC, each above zero and at most ${MAX_PRIZE_USDC}, two places after the point`;
    return v;
  };
  const teams = list(raw.teams, 'teams');
  if (typeof teams === 'string') return teams;
  const streak = list(raw.streak, 'streak');
  if (typeof streak === 'string') return streak;
  const daily = list(raw.daily, 'daily');
  if (typeof daily === 'string') return daily;
  if (raw.captains !== undefined && !isUsdc(raw.captains)) return `«captains» is one amount of USDC above zero, at most ${MAX_PRIZE_USDC}`;
  const captains = raw.captains === undefined ? null : (raw.captains as number);
  if (!teams.length && !streak.length && !daily.length && captains === null) return '«prizes» names no amount: leave it out for a cup with no prize';
  return { teams, streak, captains, daily };
}

/** `RXN_CUP_PLAN` read: the cup, or none and why. Nothing set — none, and no problem. */
export function parsePlan(raw: string | undefined): PlanRead {
  const text = raw?.trim() ?? '';
  if (!text) return { plan: null, problem: null };
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch {
    return { plan: null, problem: 'RXN_CUP_PLAN is not JSON' };
  }
  if (!isObject(v)) return { plan: null, problem: 'RXN_CUP_PLAN is one object' };
  const fail = (problem: string): PlanRead => ({ plan: null, problem });
  const unknown = Object.keys(v).filter((k) => !['id', 'name', 'organizer', 'from', 'to', 'teams', 'prizes', 'final', 'changes'].includes(k));
  if (unknown.length) return fail(`unknown field «${unknown[0]}»`);
  if (!isCode(v.id)) return fail('«id» is one word: 3 to 20 of a–z, 0–9 and single hyphens, e.g. «cup-1»');
  if (v.name !== undefined && !plain(v.name, NAME_MAX)) return fail(`«name» is one line of at most ${NAME_MAX} characters, no markup`);
  if (v.organizer !== undefined && !plain(v.organizer, NAME_MAX)) return fail(`«organizer» is one line of at most ${NAME_MAX} characters, no markup`);
  if (!isDay(v.from) || !isDay(v.to) || v.to < v.from) return fail('«from» and «to» are UTC days, «from» first: «2026-12-07»');
  const days = (dayMs(v.to) - dayMs(v.from)) / DAY_MS + 1;
  if (days > CUP.period.maxDays) return fail(`a cup runs at most ${CUP.period.maxDays} days`);
  if (days < 2) return fail('a cup runs at least two days');
  if (!Array.isArray(v.teams) || !v.teams.length || v.teams.length > MAX_TEAMS || !v.teams.every(isCode)) return fail(`«teams» is 1 to ${MAX_TEAMS} competition codes`);
  if (new Set(v.teams).size !== v.teams.length) return fail('a team twice');
  let prizes: CupPrizes | null = null;
  if (v.prizes !== undefined) {
    const p = prizesOf(v.prizes);
    if (typeof p === 'string') return fail(p);
    prizes = p;
  }
  let final: number | null = null;
  if (v.final !== undefined) {
    if (typeof v.final !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00(\.000)?Z$/.test(v.final)) return fail('«final» is a moment in UTC: «2026-12-31T12:00:00Z»');
    final = Date.parse(v.final);
    // Never before the hours to dispute the provisional table are over.
    if (!(final >= dayMs(v.to) + DAY_MS + CUP.prize.disputeHours * HOUR_MS)) return fail(`«final» comes at least ${CUP.prize.disputeHours} hours after the last day: the hours to dispute the provisional table`);
  }
  const changes: CupChange[] = [];
  if (v.changes !== undefined) {
    if (!Array.isArray(v.changes) || v.changes.length > 30) return fail('«changes» is a list of at most 30');
    for (const c of v.changes) {
      const note = isObject(c) ? noteOf(c.note) : null;
      if (!isObject(c) || !isDay(c.day) || !note) return fail(`each change is {"day":"2026-12-01","note":…}: one line, or one per language with «en», at most ${NOTE_MAX} characters`);
      changes.push({ day: c.day, note });
    }
  }
  return {
    plan: {
      id: v.id,
      name: typeof v.name === 'string' ? v.name.trim() : 'Community Cup',
      organizer: typeof v.organizer === 'string' ? v.organizer.trim() : null,
      from: v.from,
      to: v.to,
      teams: v.teams,
      prizes,
      final,
      changes: changes.sort((a, b) => (a.day < b.day ? 1 : -1)),
    },
    problem: null,
  };
}

export const planOf = (env: Env = process.env): PlanRead => parsePlan(env.RXN_CUP_PLAN);

/** The cup's days as moved on the desk (kept in the cup's store), over the plan's: whole UTC days, both in, and when. */
export type CupDates = Readonly<{ from: string; to: string; at: number }>;

/**
 * Why a cup cannot be moved to these days, in the organizer's words; null — it can: whole UTC days, «from» first, at
 * least two and at most `CUP.period.maxDays` of them, and the first one still ahead (`now` before its start).
 */
export function datesProblemOf(from: string, to: string, now: number): string | null {
  if (!isDay(from) || !isDay(to) || to < from) return 'Дати — дні UTC у вигляді 2026-12-14, спершу перший: нічого не змінено';
  const days = (dayMs(to) - dayMs(from)) / DAY_MS + 1;
  if (days < 2) return 'Кубок триває щонайменше два дні — нічого не змінено';
  if (days > CUP.period.maxDays) return `Кубок триває щонайменше два й не більше ${CUP.period.maxDays} днів — нічого не змінено`;
  if (!(now < dayMs(from))) return 'Перший день має бути ще попереду (від завтра за UTC) — нічого не змінено';
  return null;
}

/** The plan with the days moved on the desk standing over its own; a `final` too early for them is let go. */
export function withDates(plan: CupPlan, moved: CupDates | null): CupPlan {
  if (!moved || !isDay(moved.from) || !isDay(moved.to) || moved.to < moved.from) return plan;
  const final = plan.final !== null && plan.final >= dayMs(moved.to) + DAY_MS + CUP.prize.disputeHours * HOUR_MS ? plan.final : null;
  return { ...plan, from: moved.from, to: moved.to, final };
}

/* ———— the cup's time ———— */

/** The live days in milliseconds: the first, and the first after them. */
export const spanOf = (plan: Pick<CupPlan, 'from' | 'to'>): Readonly<{ start: number; end: number }> => ({ start: dayMs(plan.from), end: dayMs(plan.to) + DAY_MS });

/**
 * Before the first day, during the days, after them while the table is provisional, and once the organizer confirmed it.
 * `held` — the first day came without enough captains or wallets (`engine/cup.ts` `startCheck`): the cup did not start.
 * The plan alone never says `held`: the cup's reading does, once it decided at the first day (`read.ts`).
 */
export type CupPhase = 'soon' | 'held' | 'live' | 'review' | 'final';

export function cupPhaseOf(plan: CupPlan, now: number): Exclude<CupPhase, 'held'> {
  const { start, end } = spanOf(plan);
  if (now < start) return 'soon';
  if (now < end) return 'live';
  // Final only once confirmed — and never before the hours to dispute are over, whatever the plan says.
  return plan.final !== null && now >= Math.max(plan.final, disputeUntilOf(plan)) ? 'final' : 'review';
}

/**
 * The first moment no one may join: after the `CUP.period.lastJoinDay`th day — and never later than the start of the last
 * day, so a late joiner still has whole days to count.
 */
export function joinUntilOf(plan: CupPlan): number {
  const { start, end } = spanOf(plan);
  return Math.min(start + CUP.period.lastJoinDay * DAY_MS, end - DAY_MS);
}

/** Whether a wallet may join the cup now (each team's competition has its own rules besides). */
export const cupJoinable = (plan: CupPlan, now: number): boolean => now < joinUntilOf(plan);

/** Until when the provisional table may be disputed. */
export const disputeUntilOf = (plan: CupPlan): number => spanOf(plan).end + CUP.prize.disputeHours * HOUR_MS;

/** Whether a winner may claim now: the table is final, and the days to claim are not over. */
export function claimsOpen(plan: CupPlan, now: number): boolean {
  return plan.final !== null && cupPhaseOf(plan, now) === 'final' && now < plan.final + CUP.prize.claimDays * DAY_MS;
}

/** The organizer's own line in a language, English standing in. */
export const noteIn = (note: Readonly<Record<string, string>>, locale: string): string => note[locale] ?? note.en ?? '';

/** Whether the cup names any prize at all. */
export const hasPrize = (plan: CupPlan): boolean => plan.prizes !== null;

/** Whether the cup names a prize for each day. */
export const hasDaily = (plan: CupPlan): boolean => (plan.prizes?.daily.length ?? 0) > 0;
