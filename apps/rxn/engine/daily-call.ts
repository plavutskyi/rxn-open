/**
 * Daily Call: one question a day for everyone, answered in a tap — never a trade, never money.
 *
 * **The question.** By default: «Will BTC be higher or lower at 00:00 UTC than now?» — `now` is the moment of the answer:
 * the server stamps each answer with Hyperliquid's BTC mid as it reads it then (`ref`), and the day is settled by the
 * close of Hyperliquid's BTC one-minute candle that ends at 00:00 UTC (`settlePriceOf`) — the venue the terminal's chart
 * and prices come from. Each answer has its own reference, so answering late gives no edge: whatever the hour, the price
 * from here to midnight goes either way. The window shuts `CLOSE_BEFORE_MS` before midnight, so the last answers still
 * have an hour of the market ahead of them. A price exactly equal at the settle is `flat`: neither right nor wrong.
 *
 * A second kind of question (`outcome`) asks a live HIP-4 outcome market — «Will this resolve Yes?» — its reference the
 * market's own chance at the answer, settled by the outcome's result. A late answer could read a market that has all but
 * decided, so an outcome takes answers only while its chance stays within `OUTCOME_OPEN` of either end
 * (`outcomeTakesAnswers`). Which kind a day asks is fixed when its question is first written and never changes after.
 *
 * **The streak.** A day counts when it was answered — right or wrong: the streak is the habit, accuracy is apart. A
 * missed day breaks it, unless a freeze covers it: freezes are held (at most `MAX_FREEZES`), one is earned every
 * `FREEZE_EVERY` days of a streak (and later by a lesson, `grantFreeze`), and missed days are covered one freeze each,
 * all or none, when the next answer comes. Milestones of 3, 7 and 30 days are celebrated once each time they are reached.
 *
 * **Two together.** Two people paired by an invitation keep a shared streak: a day counts for the pair when both kept
 * it (answered or frozen) and at least one answered; a day either missed ends it.
 *
 * **The day's result.** How many answered, how many said higher, how many were right — the wallets apart from the guests,
 * so a crowd of throwaway guests cannot move the wallets' figures: the data the «crowd vs the market» card will draw.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

export const DAY_MS = 86_400_000;
/** The window shuts this long before the settle: 23:00 UTC. */
export const CLOSE_BEFORE_MS = 60 * 60_000;
/** The coin the default question asks: Hyperliquid's BTC perp. */
export const DAILY_COIN = 'BTC';
/** The most freezes held at once. */
export const MAX_FREEZES = 2;
/** A freeze earned every this many days of a streak. */
export const FREEZE_EVERY = 7;
/** The streaks celebrated. */
export const MILESTONES = [3, 7, 30] as const;
/** How many days a player's history keeps — for the pair's streak and the week's dots. */
export const HISTORY_DAYS = 400;
/** An outcome market's chance at or past these reads as its result once its time has come. */
export const OUTCOME_YES = 0.99;
export const OUTCOME_NO = 0.01;
/** An outcome not settled this long after its time voids the day: nobody right, nobody wrong. */
export const OUTCOME_VOID_MS = 2 * DAY_MS;
/** An outcome market asks and takes answers only while its chance is at least this far from either end. */
export const OUTCOME_OPEN = 0.05;
/** How many days back a result may still come in: an outcome due up to two days after its day, void two days after that. */
export const SETTLE_BACK_DAYS = 5;

export type Day = string;
export type PricePick = 'higher' | 'lower';
export type OutcomePick = 'yes' | 'no';
export type Pick = PricePick | OutcomePick;
export type Verdict = 'hit' | 'miss' | 'flat';

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** The UTC day of a moment: «2026-11-18». */
export function dayOf(at: number): Day {
  return new Date(Math.floor(at / DAY_MS) * DAY_MS).toISOString().slice(0, 10);
}

/** Whether a string is a real UTC day. */
export function isDay(value: unknown): value is Day {
  if (typeof value !== 'string' || !DAY_RE.test(value)) return false;
  const at = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(at) && new Date(at).toISOString().slice(0, 10) === value;
}

/** The first millisecond of a day. */
export const startOf = (day: Day): number => Date.parse(`${day}T00:00:00Z`);

/** The day `n` days after (or before, with a negative `n`). */
export const addDays = (day: Day, n: number): Day => dayOf(startOf(day) + n * DAY_MS);

/** Whole days from `a` to `b` (`b` later: positive). */
export const daysBetween = (a: Day, b: Day): number => Math.round((startOf(b) - startOf(a)) / DAY_MS);

export type Window = Readonly<{ opens: number; closes: number; settles: number }>;

/** A day's window: open from 00:00 UTC, shut at 23:00 UTC, settled at the next 00:00 UTC. */
export function windowOf(day: Day): Window {
  const opens = startOf(day);
  return { opens, closes: opens + DAY_MS - CLOSE_BEFORE_MS, settles: opens + DAY_MS };
}

export type Phase = 'open' | 'shut';

/** Whether a day's question takes answers at `now`. */
export function phaseOf(day: Day, now: number): Phase {
  const w = windowOf(day);
  return now >= w.opens && now < w.closes ? 'open' : 'shut';
}

/* ------------------------------------------------------------------ the question */

export type PriceQuestion = Readonly<{ kind: 'price'; day: Day; coin: string }>;
export type OutcomeQuestion = Readonly<{
  kind: 'outcome';
  day: Day;
  /** The outcome's number on Hyperliquid, and the coin of its first side (`#<10 · outcome>`). */
  outcome: number;
  coin: string;
  /** The market's own title, as the venue writes it. */
  title: string;
  /** The names of its two sides: «Yes» and «No», or two names. */
  sides: readonly [string, string];
  /** When the venue says the result is due. */
  due: number;
}>;
export type Question = PriceQuestion | OutcomeQuestion;

/** The default question of a day. */
export const priceQuestion = (day: Day, coin: string = DAILY_COIN): PriceQuestion => ({ kind: 'price', day, coin });

/** The picks a question takes. */
export const picksOf = (q: Question): readonly Pick[] => (q.kind === 'price' ? ['higher', 'lower'] : ['yes', 'no']);

/** Whether `pick` answers `q`. */
export const pickFits = (q: Question, pick: unknown): pick is Pick => typeof pick === 'string' && (picksOf(q) as readonly string[]).includes(pick);

/** When a question is settled: the price at the next midnight; an outcome when it is due, never before that midnight. */
export const settlesAt = (q: Question): number => (q.kind === 'price' ? windowOf(q.day).settles : Math.max(q.due, windowOf(q.day).settles));

const fin = (v: unknown): number | null => {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : typeof v === 'number' ? v : Number.NaN;
  return Number.isFinite(n) ? n : null;
};

/** A question as it was kept, checked; null when it is not one. */
export function parseQuestion(raw: unknown): Question | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (!isDay(r.day)) return null;
  if (r.kind === 'price') return typeof r.coin === 'string' && r.coin !== '' ? { kind: 'price', day: r.day, coin: r.coin } : null;
  if (r.kind !== 'outcome') return null;
  const outcome = fin(r.outcome);
  const due = fin(r.due);
  const sides = Array.isArray(r.sides) && r.sides.length === 2 && r.sides.every((s) => typeof s === 'string') ? (r.sides as [string, string]) : null;
  if (outcome === null || !Number.isSafeInteger(outcome) || outcome < 0 || due === null || !sides || typeof r.title !== 'string' || typeof r.coin !== 'string') return null;
  return { kind: 'outcome', day: r.day, outcome, coin: r.coin, title: r.title, sides: [sides[0], sides[1]], due };
}

/* ------------------------------------------------------------------ answers and the settle */

export type Via = 'wallet' | 'guest' | 'telegram';

export type Answer = Readonly<{
  pick: Pick;
  /** When the server took it. */
  at: number;
  /** The reference: the price at the answer (a price question), the market's chance of its first side (an outcome). */
  ref: number;
  via: Via;
}>;

/** An answer as it was kept, checked; null when it is not one. */
export function parseAnswer(raw: unknown): Answer | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const at = fin(r.at);
  const ref = fin(r.ref);
  if (at === null || ref === null || !(ref >= 0)) return null;
  if (!['higher', 'lower', 'yes', 'no'].includes(r.pick as string)) return null;
  if (r.via !== 'wallet' && r.via !== 'guest' && r.via !== 'telegram') return null;
  return { pick: r.pick as Pick, at, ref, via: r.via };
}

/**
 * How a day settled: the price at the settle (a price question), or the side that won (an outcome) — `void` when an
 * outcome had no result in time: then nobody is right and nobody wrong.
 */
export type Settle = Readonly<{ kind: 'price'; price: number } | { kind: 'outcome'; won: OutcomePick | 'void' }>;

/** One answer's verdict against the settle. */
export function verdictOf(answer: Answer, settle: Settle): Verdict {
  if (settle.kind === 'price') {
    if (answer.pick !== 'higher' && answer.pick !== 'lower') return 'flat';
    if (settle.price === answer.ref) return 'flat';
    return (settle.price > answer.ref) === (answer.pick === 'higher') ? 'hit' : 'miss';
  }
  if (settle.won === 'void' || (answer.pick !== 'yes' && answer.pick !== 'no')) return 'flat';
  return answer.pick === settle.won ? 'hit' : 'miss';
}

export type Candle = Readonly<{ t: number; c: number }>;

/** Candles as Hyperliquid's `candleSnapshot` answers them (`t` its start, `c` its close); the broken ones dropped. */
export function candlesOf(raw: unknown): Candle[] {
  if (!Array.isArray(raw)) return [];
  const out: Candle[] = [];
  for (const e of raw) {
    if (!e || typeof e !== 'object') continue;
    const t = fin((e as Record<string, unknown>).t);
    const c = fin((e as Record<string, unknown>).c);
    if (t !== null && c !== null && c > 0) out.push({ t, c });
  }
  return out.sort((a, b) => a.t - b.t);
}

/** The price at `at` (a whole minute): the close of the one-minute candle that ends there; null when it is not there. */
export function settlePriceOf(candles: readonly Candle[], at: number): number | null {
  return candles.find((c) => c.t === at - 60_000)?.c ?? null;
}

/**
 * An outcome's result from its first side's chance once it is due: `yes` at or above `OUTCOME_YES`, `no` at or below
 * `OUTCOME_NO`, `void` when it is still neither `OUTCOME_VOID_MS` after; null — not yet.
 */
export function outcomeResultOf(chance: number | null, due: number, now: number): OutcomePick | 'void' | null {
  if (now < due) return null;
  if (chance !== null && chance >= OUTCOME_YES) return 'yes';
  if (chance !== null && chance <= OUTCOME_NO) return 'no';
  return now - due >= OUTCOME_VOID_MS ? 'void' : null;
}

/** Whether an outcome market still asks something: its chance not within `OUTCOME_OPEN` of either end. */
export const outcomeTakesAnswers = (chance: number): boolean => Number.isFinite(chance) && chance >= OUTCOME_OPEN && chance <= 1 - OUTCOME_OPEN;

export type Count = Readonly<{ total: number; picks: Readonly<Record<Pick, number>>; hits: number; misses: number; flats: number }>;

/** The day's result: everyone, the wallets (and Telegram's people) apart from the guests. */
export type DayResult = Readonly<{
  day: Day;
  question: Question;
  settle: Settle;
  settledAt: number;
  all: Count;
  /** Answers from a signed wallet or a Telegram account. */
  signed: Count;
  guests: Count;
}>;

const emptyCount = (): { total: number; picks: Record<Pick, number>; hits: number; misses: number; flats: number } => ({ total: 0, picks: { higher: 0, lower: 0, yes: 0, no: 0 }, hits: 0, misses: 0, flats: 0 });

/** The count of some answers against the settle (or none yet: hits, misses and flats stay 0). */
export function countOf(answers: Iterable<Answer>, settle: Settle | null): Count {
  const c = emptyCount();
  for (const a of answers) {
    c.total += 1;
    c.picks[a.pick] += 1;
    if (!settle) continue;
    const v = verdictOf(a, settle);
    if (v === 'hit') c.hits += 1;
    else if (v === 'miss') c.misses += 1;
    else c.flats += 1;
  }
  return c;
}

/** The day's result from all its answers. */
export function dayResultOf(question: Question, answers: Iterable<Answer>, settle: Settle, settledAt: number): DayResult {
  const list = [...answers];
  return {
    day: question.day,
    question,
    settle,
    settledAt,
    all: countOf(list, settle),
    signed: countOf(
      list.filter((a) => a.via !== 'guest'),
      settle,
    ),
    guests: countOf(
      list.filter((a) => a.via === 'guest'),
      settle,
    ),
  };
}

/** A share of a count, 0–1; null when nobody answered. */
export const shareOf = (part: number, total: number): number | null => (total > 0 ? part / total : null);

/* ------------------------------------------------------------------ the streak */

export type Streak = Readonly<{
  /** The streak as of `last`: days in a row answered or covered. */
  current: number;
  best: number;
  /** The last day answered; null — never. */
  last: Day | null;
  /** Freezes held. */
  freezes: number;
  /** Days answered, the newest last, at most `HISTORY_DAYS`. */
  days: readonly Day[];
  /** Days a freeze covered, the newest last. */
  frozen: readonly Day[];
}>;

export const NEW_STREAK: Streak = { current: 0, best: 0, last: null, freezes: 0, days: [], frozen: [] };

export type Advance = Readonly<{
  streak: Streak;
  /** A milestone reached by this answer (3, 7, 30), or null. */
  milestone: (typeof MILESTONES)[number] | null;
  /** Freezes this answer spent to cover missed days. */
  spent: number;
  /** A freeze this answer earned. */
  earned: boolean;
  /** The streak broke before this answer (it starts at 1 again). */
  broke: boolean;
}>;

const cap = <T>(list: readonly T[]): T[] => list.slice(Math.max(0, list.length - HISTORY_DAYS));

/** The streak after an answer on `day`: the same day twice changes nothing; an earlier day than the last is refused (null). */
export function advance(s: Streak, day: Day): Advance | null {
  if (!isDay(day)) return null;
  if (s.last === day) return { streak: s, milestone: null, spent: 0, earned: false, broke: false };
  if (s.last !== null && daysBetween(s.last, day) < 0) return null;
  const missed = s.last === null ? 0 : daysBetween(s.last, day) - 1;
  let { current, freezes } = s;
  let frozen = [...s.frozen];
  let spent = 0;
  let broke = false;
  if (s.last === null) current = 1;
  else if (missed === 0) current += 1;
  else if (missed <= freezes) {
    spent = missed;
    freezes -= missed;
    for (let i = 1; i <= missed; i++) frozen.push(addDays(s.last, i));
    current += 1;
  } else {
    broke = s.current > 0;
    current = 1;
  }
  const earned = current % FREEZE_EVERY === 0 && freezes < MAX_FREEZES;
  if (earned) freezes += 1;
  const milestone = (MILESTONES as readonly number[]).includes(current) ? (current as (typeof MILESTONES)[number]) : null;
  frozen = cap(frozen);
  return { streak: { current, best: Math.max(s.best, current), last: day, freezes, days: cap([...s.days, day]), frozen }, milestone, spent, earned, broke };
}

/** One more freeze held (a lesson done), up to `MAX_FREEZES`. */
export const grantFreeze = (s: Streak): Streak => (s.freezes >= MAX_FREEZES ? s : { ...s, freezes: s.freezes + 1 });

export type StreakNow = Readonly<{
  /** The streak as it stands today: 0 when it broke. */
  current: number;
  /** Whether today is answered. */
  today: boolean;
  /** Missed days since the last answer (today not counted) the held freezes would cover on the next answer. */
  covering: number;
  /** Whether the streak is alive but needs today's answer to go on: a milestone or a break is one answer away. */
  atRisk: boolean;
}>;

/** The streak at `today`: alive while the missed days (before today) are no more than the freezes held. */
export function streakNow(s: Streak, today: Day): StreakNow {
  if (s.last === null) return { current: 0, today: false, covering: 0, atRisk: false };
  if (s.last === today) return { current: s.current, today: true, covering: 0, atRisk: false };
  const missed = daysBetween(s.last, today) - 1;
  if (missed < 0) return { current: s.current, today: true, covering: 0, atRisk: false };
  if (missed > s.freezes) return { current: 0, today: false, covering: 0, atRisk: false };
  return { current: s.current, today: false, covering: missed, atRisk: true };
}

/** The next milestone above a streak, or null past the last. */
export const nextMilestone = (current: number): number | null => MILESTONES.find((m) => m > current) ?? null;

/** A streak as it was kept, checked; a broken one reads as new. */
export function parseStreak(raw: unknown): Streak {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return NEW_STREAK;
  const r = raw as Record<string, unknown>;
  const whole = (v: unknown) => (typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? v : null);
  const current = whole(r.current);
  const best = whole(r.best);
  const freezes = whole(r.freezes);
  const days = Array.isArray(r.days) ? r.days.filter(isDay) : [];
  const frozen = Array.isArray(r.frozen) ? r.frozen.filter(isDay) : [];
  if (current === null || best === null || freezes === null || (r.last !== null && !isDay(r.last))) return NEW_STREAK;
  return { current, best: Math.max(best, current), last: r.last as Day | null, freezes: Math.min(freezes, MAX_FREEZES), days: cap(days), frozen: cap(frozen) };
}

/* ------------------------------------------------------------------ two together */

/** What a pair's streak reads of each side: the days it answered and the days a freeze covered. */
export type Kept = Readonly<{ days: readonly Day[]; frozen: readonly Day[] }>;

/**
 * The pair's streak at `today`, counted only from `since` (the day they paired): back from today — or from yesterday
 * while today is not yet answered by both — each day both kept counts when at least one of them answered; a day either
 * did not keep ends it.
 */
export function pairStreakOf(a: Kept, b: Kept, since: Day, today: Day): number {
  const answeredA = new Set(a.days);
  const answeredB = new Set(b.days);
  const keptA = new Set([...a.days, ...a.frozen]);
  const keptB = new Set([...b.days, ...b.frozen]);
  let day = keptA.has(today) && keptB.has(today) ? today : addDays(today, -1);
  let n = 0;
  for (let i = 0; i < HISTORY_DAYS && daysBetween(since, day) >= 0; i++, day = addDays(day, -1)) {
    if (!keptA.has(day) || !keptB.has(day)) break;
    if (answeredA.has(day) || answeredB.has(day)) n += 1;
  }
  return n;
}

/** The last `n` days up to `today` and what each was for a player: answered, covered by a freeze, or missed. */
export function weekOf(s: Pick2<Streak, 'days' | 'frozen'>, today: Day, n = 7): readonly Readonly<{ day: Day; mark: 'answered' | 'frozen' | 'missed' | 'today' }>[] {
  const answered = new Set(s.days);
  const frozen = new Set(s.frozen);
  return Array.from({ length: n }, (_, i) => {
    const day = addDays(today, i - n + 1);
    const mark = answered.has(day) ? 'answered' : frozen.has(day) ? 'frozen' : day === today ? 'today' : 'missed';
    return { day, mark } as const;
  });
}

type Pick2<T, K extends keyof T> = { [P in K]: T[P] };
