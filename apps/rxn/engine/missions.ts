/**
 * Missions, XP and levels: what a mission asks, what it is worth, how a fact is checked and how XP is written.
 *
 * **The XP rule.** XP never grows with the number of trades or with volume. A mission rewards a lesson learned, a Daily
 * Call answered, a habit of protection (a stop that stood from the opening, a week with no liquidation) and one-off firsts
 * (the first trade with Guard, the first stop) — each a fixed number, once, or once a day or a week, never once a trade.
 * Every mission says what it rewards (`basis`), and no basis counts trades or money traded (`FORBIDDEN_BASES`, a test).
 * A trader with a thousand trades and one with a single trade earn the same from a trade mission (a test).
 *
 * - **Missions** (`MISSIONS`): an id, a group (Start · Learn · Daily · Demo · Invite), what it checks, its XP, how often
 *   (`once`, `daily`, `weekly`, `per-friend` up to `INVITE_MOST`) and the version of its rule. A rule that changes is a
 *   new version; an entry written under the old one stays as it was (`ruleOf`, `ruleHashOf`).
 * - **Checks** are pure: the facts in, `{ ok }` or a reason out. A trade mission reads public fills and orders
 *   (`tradeFactsOf`, from `discipline.ts`): the first closed trade whose own stop stood from the opening (`stopOfTrade`,
 *   Guard not counted as the trader's stop), the first trade with RXN's Guard standing at its opening, the last whole week
 *   with no liquidation. A lesson is three answers the server checks (`lessonPasses`); Daily Call is its own store's word;
 *   an invitation is a friend who brought in from `INVITE_DEPOSIT_USD` (a deposit, or money another account moved to it —
 *   never the inviter's own, `depositsOf`) and traded on `INVITE_DAYS` UTC days — days that
 *   count only trades against someone else than the one who invited (`tid` shared by both sides of a trade: a ring).
 *   Telegram is the chat's own word (`getChatMember`).
 * - **Levels** (`LEVELS`): thresholds of XP and names. What a level opens (`UNLOCKS`: a bot more, hours of server
 *   autopilot, AI credits) is a description only: `on: false` for each, «unlocks at level N» on the page — switching any of
 *   them on is not this module's to do.
 * - **The journal** (`nextXpEntry`): one per wallet, only ever added to. Each entry names its mission, rule version and the
 *   hash of the rule's numbers, the period it is for (`once`, a day, a week, a friend), the XP, the hash of the facts it
 *   was checked on and the hash of the entry before it; a changed or dropped entry breaks the chain (`checkXpChain`). The
 *   same mission and period are written once: a second Verify finds it there and gives nothing (`already`).
 * - **Money**: nothing here pays. An entry says whether the wallet could ever stand for something of money (`money`): not
 *   while its first fill is younger than `YOUNG_DAYS` days, or unknown. AI credits, USDC and chests are «soon» only
 *   (`SOON`).
 *
 * Pure: no clock, no reads. Relative imports only: `node --test` imports this module directly.
 */

import { canonicalJson } from './canonical-json.ts';
import { addressOf, DISCIPLINE, fillsOf, ordersFromOf, stopOfTrade, stopSpansOf, tradeKeyOf, tradesOf, type StopSpan } from './discipline.ts';
import type { ReplayTrade } from './replay.ts';
import { sha256Hex } from './sha256.ts';

const DAY = 86_400_000;
const WEEK = 7 * DAY;

/* ------------------------------------------------------------ missions -- */

export const GROUPS = ['start', 'learn', 'daily', 'demo', 'invite'] as const;
export type Group = (typeof GROUPS)[number];

/** What a mission rewards. Never the count of trades nor money traded: `FORBIDDEN_BASES`. */
export type Basis = 'protection' | 'quality' | 'lesson' | 'daily-call' | 'practice' | 'community' | 'invite';
export const FORBIDDEN_BASES: readonly string[] = ['trades', 'trade-count', 'volume', 'notional', 'fees'];

export type Repeat = 'once' | 'daily' | 'weekly' | 'per-friend';

/**
 * How a mission is checked:
 * - `trade-stop` · `trade-guard` · `week-clean` — public fills and orders of the wallet on Hyperliquid;
 * - `lesson` — three answers, checked on the server;
 * - `daily-today` · `daily-streak` — Daily Call's store;
 * - `telegram` — the chat's own answer about a member;
 * - `invite` — a friend's public deposits and fills;
 * - `device` — kept on the person's device only (Demo): RXN cannot check it from the server, so it is not open.
 */
export type Check = 'trade-stop' | 'trade-guard' | 'week-clean' | 'lesson' | 'daily-today' | 'daily-streak' | 'telegram' | 'invite' | 'device';

export type Mission = Readonly<{
  id: string;
  group: Group;
  check: Check;
  basis: Basis;
  xp: number;
  repeat: Repeat;
  /** The rule's version: a change is a new version, never an edit of the old one. */
  version: number;
  /** A lesson's slug on rxn.gg/news, for `lesson`. */
  lesson?: string;
  /** Daily Call's streak a `daily-streak` mission asks for. */
  days?: number;
  /** A lesson passed gives a Daily Call freeze (`daily-call.ts` `grantFreeze`). */
  freeze?: boolean;
}>;

/** A friend counts from this much deposited, in USDC. */
export const INVITE_DEPOSIT_USD = 100;
/** …and trades on this many different UTC days. */
export const INVITE_DAYS = 2;
/** Friends a wallet earns XP for, at most. */
export const INVITE_MOST = 5;
/** A wallet whose first fill is younger than this gets XP, never anything of money. */
export const YOUNG_DAYS = 14;
/** Questions of a lesson and how many must be right. */
export const LESSON_QUESTIONS = 3;

export const MISSIONS: readonly Mission[] = [
  { id: 'first-stop', group: 'start', check: 'trade-stop', basis: 'protection', xp: 150, repeat: 'once', version: 1 },
  { id: 'first-guard', group: 'start', check: 'trade-guard', basis: 'protection', xp: 100, repeat: 'once', version: 1 },
  { id: 'telegram', group: 'start', check: 'telegram', basis: 'community', xp: 30, repeat: 'once', version: 1 },
  { id: 'lesson-first-trade', group: 'learn', check: 'lesson', basis: 'lesson', xp: 60, repeat: 'once', version: 1, lesson: 'how-to-open-your-first-perp-trade', freeze: true },
  { id: 'lesson-stop', group: 'learn', check: 'lesson', basis: 'lesson', xp: 60, repeat: 'once', version: 1, lesson: 'how-to-set-a-take-profit-and-a-stop-loss-on-rxn', freeze: true },
  { id: 'lesson-costs', group: 'learn', check: 'lesson', basis: 'lesson', xp: 60, repeat: 'once', version: 1, lesson: 'what-a-trade-costs-on-rxn', freeze: true },
  { id: 'daily-today', group: 'daily', check: 'daily-today', basis: 'daily-call', xp: 10, repeat: 'daily', version: 1 },
  { id: 'daily-7', group: 'daily', check: 'daily-streak', basis: 'daily-call', xp: 70, repeat: 'once', version: 1, days: 7 },
  { id: 'week-clean', group: 'daily', check: 'week-clean', basis: 'quality', xp: 40, repeat: 'weekly', version: 1 },
  { id: 'demo-stop', group: 'demo', check: 'device', basis: 'practice', xp: 40, repeat: 'once', version: 1 },
  { id: 'demo-plan', group: 'demo', check: 'device', basis: 'practice', xp: 40, repeat: 'once', version: 1 },
  { id: 'invite', group: 'invite', check: 'invite', basis: 'invite', xp: 120, repeat: 'per-friend', version: 1 },
];

export const missionOf = (id: unknown): Mission | null => MISSIONS.find((m) => m.id === id) ?? null;

/** Whether the server can check a mission at all: Demo's account lives on the device. */
export const checkable = (m: Mission): boolean => m.check !== 'device';

/** The rule as it is hashed: everything that decides the XP, nothing of the words. */
export const ruleOf = (m: Mission) => ({ id: m.id, check: m.check, basis: m.basis, xp: m.xp, repeat: m.repeat, version: m.version, lesson: m.lesson ?? null, days: m.days ?? null, consts: CONSTS_OF[m.check] ?? null });

const CONSTS_OF: Partial<Record<Check, Readonly<Record<string, number>>>> = {
  'trade-stop': { stopWithinMs: DISCIPLINE.stopWithinMs, stopGapMs: DISCIPLINE.stopGapMs },
  'trade-guard': { stopWithinMs: DISCIPLINE.stopWithinMs },
  'week-clean': { weekMs: WEEK },
  lesson: { questions: LESSON_QUESTIONS },
  invite: { depositUsd: INVITE_DEPOSIT_USD, days: INVITE_DAYS, most: INVITE_MOST },
};

/** The rule's version as an entry names it: `first-stop@1`. */
export const ruleNameOf = (m: Mission): string => `${m.id}@${m.version}`;
export const ruleHashOf = (m: Mission): string => sha256Hex(canonicalJson(ruleOf(m)));

/* -------------------------------------------------------------- levels -- */

export type Level = Readonly<{ n: number; name: string; from: number }>;

export const LEVELS: readonly Level[] = [
  { n: 1, name: 'Rookie', from: 0 },
  { n: 2, name: 'Learner', from: 100 },
  { n: 3, name: 'Planner', from: 250 },
  { n: 4, name: 'Steady', from: 450 },
  { n: 5, name: 'Disciplined', from: 700 },
  { n: 6, name: 'Veteran', from: 1_000 },
  { n: 7, name: 'Mentor', from: 1_400 },
  { n: 8, name: 'Hyper', from: 1_900 },
];

/** What a level would open — a description only: none of it is on (`on: false`), the page says «unlocks at level N». */
export type Unlock = Readonly<{ id: 'bot-slot' | 'autopilot-hours' | 'ai-credits'; level: number; on: false }>;
export const UNLOCKS: readonly Unlock[] = [
  { id: 'bot-slot', level: 3, on: false },
  { id: 'autopilot-hours', level: 5, on: false },
  { id: 'ai-credits', level: 7, on: false },
];

/** Rewards of money or kind the page names only as «soon»: none is given here. */
export const SOON = ['ai-credits', 'usdc', 'chests'] as const;

export type LevelNow = Readonly<{
  level: Level;
  next: Level | null;
  xp: number;
  /** XP into this level and the span to the next; the bar's share, 1 at the top level. */
  into: number;
  span: number | null;
  share: number;
}>;

export function levelOf(xp: number): LevelNow {
  const total = Number.isFinite(xp) && xp > 0 ? Math.floor(xp) : 0;
  let i = 0;
  while (i + 1 < LEVELS.length && LEVELS[i + 1]!.from <= total) i += 1;
  const level = LEVELS[i]!;
  const next = LEVELS[i + 1] ?? null;
  const into = total - level.from;
  const span = next ? next.from - level.from : null;
  return { level, next, xp: total, into, span, share: span ? Math.min(1, into / span) : 1 };
}

/* --------------------------------------------------------------- periods -- */

/** A UTC day, `2026-11-18`. */
export const dayOf = (t: number): string => new Date(t).toISOString().slice(0, 10);

/** The Monday 00:00 UTC that starts the week of `t`. */
export function weekStartOf(t: number): number {
  const d = new Date(Math.floor(t / DAY) * DAY);
  return d.getTime() - ((d.getUTCDay() + 6) % 7) * DAY;
}

/** A week's name by its Monday: `w2026-11-09`. */
export const weekNameOf = (t: number): string => `w${dayOf(weekStartOf(t))}`;

/** The last whole week before `now`: from Monday to Monday. */
export function lastWeekOf(now: number): Readonly<{ from: number; to: number; name: string }> {
  const to = weekStartOf(now);
  return { from: to - WEEK, to, name: weekNameOf(to - WEEK) };
}

/* ---------------------------------------------------------- trade facts -- */

export type TradeRef = Readonly<{ key: string; coin: string; openedAt: number; closedAt: number | null }>;

export type TradeFacts = Readonly<{
  /** The first closed trade whose own stop stood from the opening. */
  stopTrade: TradeRef | null;
  /** The first trade with RXN's Guard standing at its opening. */
  guardTrade: TradeRef | null;
  /** Closed trades whose stop could not be known: older than the orders read. */
  unknownStops: number;
  /** Trades seen at all, closed and open — said in a reason, never worth anything. */
  trades: number;
  /** The first fill read; `firstWhole` — it is the account's very first. */
  firstFill: number | null;
  firstWhole: boolean;
  /** The orders were read. */
  ordersRead: boolean;
  /** The trades as checked, for the week's mission. */
  closed: readonly Readonly<{ closedAt: number; liquidated: boolean }>[];
}>;

const refOf = (t: ReplayTrade): TradeRef => ({ key: tradeKeyOf(t), coin: t.coin, openedAt: t.openedAt, closedAt: t.closedAt });

/** Guard at a trade's opening: one of RXN's Guards against the position, standing within `stopWithinMs` of the first fill. */
function guardedAtOpening(trade: ReplayTrade, spans: readonly StopSpan[]): boolean {
  const against = trade.side === 'long' ? 'A' : 'B';
  const until = trade.openedAt + DISCIPLINE.stopWithinMs;
  const end = trade.closedAt ?? Number.POSITIVE_INFINITY;
  return spans.some((s) => s.guard && s.coin === trade.coin && s.side === against && s.from <= Math.min(until, end) && s.to > trade.openedAt);
}

export type TradeFactsInput = Readonly<{
  address: string;
  /** `userFills` answers. */
  fills: readonly unknown[];
  /** False — a full page: the oldest fill read is not the account's first. */
  fillsWhole: boolean;
  /** `historicalOrders`, every row as Hyperliquid tells it; null — not read. */
  orders: unknown;
  readAt: number;
}>;

export function tradeFactsOf(input: TradeFactsInput): TradeFacts {
  const fills = fillsOf(input.fills, input.address);
  const trades = tradesOf(fills);
  const spans = input.orders === null ? null : stopSpansOf(input.orders, input.readAt);
  const ordersFrom = ordersFromOf(input.orders);
  let stopTrade: TradeRef | null = null;
  let guardTrade: TradeRef | null = null;
  let unknownStops = 0;
  for (const t of trades) {
    if (spans && !guardTrade && (ordersFrom === null || ordersFrom <= t.openedAt) && guardedAtOpening(t, spans)) guardTrade = refOf(t);
    if (t.closedAt === null) continue;
    const v = stopOfTrade(t, spans, ordersFrom);
    if (v.kind === 'unknown') unknownStops += 1;
    else if (v.kind === 'from-open' && !stopTrade) stopTrade = refOf(t);
  }
  const first = fills.length ? Math.min(...fills.map((f) => f.time)) : null;
  return {
    stopTrade,
    guardTrade,
    unknownStops,
    trades: trades.length,
    firstFill: first,
    firstWhole: input.fillsWhole,
    ordersRead: spans !== null,
    closed: trades.filter((t) => t.closedAt !== null).map((t) => ({ closedAt: t.closedAt!, liquidated: t.pieces.some((p) => p.fill.liquidation) })),
  };
}

/* --------------------------------------------------------------- checks -- */

export type Reason =
  | 'no-trades'
  | 'no-closed'
  | 'no-stop'
  | 'orders-unread'
  | 'orders-old'
  | 'no-guard'
  | 'no-week-trades'
  | 'liquidated'
  | 'wrong-answers'
  | 'no-answer-today'
  | 'streak-short'
  | 'not-member'
  | 'no-friend'
  | 'self'
  | 'deposit-short'
  | 'days-short'
  | 'friends-most'
  | 'device';

export type CheckResult = Readonly<{ ok: true; period: string; proof: Readonly<Record<string, string | number>> } | { ok: false; reason: Reason; have?: number; need?: number }>;

const no = (reason: Reason, have?: number, need?: number): CheckResult => ({ ok: false, reason, ...(have === undefined ? {} : { have }), ...(need === undefined ? {} : { need }) });

export function checkStop(f: TradeFacts): CheckResult {
  if (f.stopTrade) return { ok: true, period: 'once', proof: { trade: f.stopTrade.key } };
  if (!f.trades) return no('no-trades');
  if (!f.closed.length) return no('no-closed');
  if (!f.ordersRead) return no('orders-unread');
  if (f.unknownStops === f.closed.length) return no('orders-old');
  return no('no-stop');
}

export function checkGuard(f: TradeFacts): CheckResult {
  if (f.guardTrade) return { ok: true, period: 'once', proof: { trade: f.guardTrade.key } };
  if (!f.trades) return no('no-trades');
  if (!f.ordersRead) return no('orders-unread');
  return no('no-guard');
}

/** The last whole week: at least one trade closed in it, none of them liquidated. Its period is the week. */
export function checkWeek(f: TradeFacts, now: number): CheckResult {
  const w = lastWeekOf(now);
  const inWeek = f.closed.filter((t) => t.closedAt >= w.from && t.closedAt < w.to);
  if (!inWeek.length) return no('no-week-trades');
  if (inWeek.some((t) => t.liquidated)) return no('liquidated');
  return { ok: true, period: w.name, proof: { week: w.name } };
}

/** A lesson's three answers against the right ones: all three right. */
export function lessonPasses(answers: unknown, right: readonly number[]): CheckResult {
  if (!Array.isArray(answers) || answers.length !== right.length || right.length !== LESSON_QUESTIONS) return no('wrong-answers', 0, LESSON_QUESTIONS);
  const good = answers.filter((a, i) => Number.isSafeInteger(a) && a === right[i]).length;
  return good === right.length ? { ok: true, period: 'once', proof: { right: good } } : no('wrong-answers', good, right.length);
}

export function checkDailyToday(answeredToday: boolean, now: number): CheckResult {
  return answeredToday ? { ok: true, period: dayOf(now), proof: { day: dayOf(now) } } : no('no-answer-today');
}

export function checkDailyStreak(best: number, days: number): CheckResult {
  return best >= days ? { ok: true, period: 'once', proof: { best } } : no('streak-short', best, days);
}

/** Telegram's `getChatMember` status: in the chat, or not. */
export function checkTelegram(status: unknown, isMember: unknown = null): CheckResult {
  const inChat = status === 'creator' || status === 'administrator' || status === 'member' || (status === 'restricted' && isMember === true);
  return inChat ? { ok: true, period: 'once', proof: { telegram: 'member' } } : no('not-member');
}

/** Moves on Hyperliquid that name who sent them and to whom (`user` → `destination`). */
const MOVES: ReadonlySet<string> = new Set(['send', 'spotTransfer', 'internalTransfer']);

/**
 * USD that came into the account from `since`, from `userNonFundingLedgerUpdates`: a deposit through Hyperliquid's
 * bridge (`deposit`), and money another account moved to it (`send`, `spotTransfer`, `internalTransfer`, at its
 * `usdcValue`) — that is how most money arrives: an exchange's withdrawal to Hyperliquid, Relay (RXN's own «Move money»),
 * Unit's BTC, ETH and SOL. Read live, most active accounts had no `deposit` at all, only moves.
 * Not counted: a move of the account's own (between its perps, spot and a dex: `user` is the account), and anything from
 * `not` — the one who invited: its own money is no new friend's.
 */
export function depositsOf(body: unknown, since = 0, account: string | null = null, not: string | null = null): number {
  if (!Array.isArray(body)) return 0;
  const me = account?.toLowerCase() ?? null;
  const them = not?.toLowerCase() ?? null;
  let sum = 0;
  for (const raw of body) {
    const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
    const d = r?.delta && typeof r.delta === 'object' ? (r.delta as Record<string, unknown>) : undefined;
    if (!d || !(Number(r?.time) >= since)) continue;
    let usd = Number.NaN;
    if (d.type === 'deposit') usd = Number(d.usdc);
    else if (MOVES.has(String(d.type)) && me !== null) {
      const from = typeof d.user === 'string' ? d.user.toLowerCase() : '';
      const to = typeof d.destination === 'string' ? d.destination.toLowerCase() : '';
      if (to !== me || from === '' || from === me || from === them) continue;
      usd = Number(d.usdcValue ?? d.usdc);
    }
    if (Number.isFinite(usd) && usd > 0) sum += usd;
  }
  return sum;
}

export type InviteInput = Readonly<{
  inviter: string;
  friend: string;
  /** The friend's `userNonFundingLedgerUpdates`. */
  ledger: unknown;
  /** The friend's `userFills`. */
  friendFills: readonly unknown[];
  /** The inviter's `userFills`: a fill both share (`tid`) is a trade between the two. */
  inviterFills: readonly unknown[];
  /** Friends already written in the inviter's journal. */
  counted: number;
  /** When the friend took the invitation: deposits and trades before it are not counted — it was no new friend then. */
  since: number;
}>;

/** The trade ids of fills. */
function tidsOf(bodies: readonly unknown[]): Set<string> {
  const out = new Set<string>();
  for (const body of bodies) {
    if (!Array.isArray(body)) continue;
    for (const raw of body) {
      const tid = raw && typeof raw === 'object' ? (raw as Record<string, unknown>).tid : undefined;
      if (typeof tid === 'number' || (typeof tid === 'string' && tid !== '')) out.add(String(tid));
    }
  }
  return out;
}

/** UTC days, from `since`, of the friend's fills against anyone but the one who invited. */
export function friendDaysOf(friendFills: readonly unknown[], inviterFills: readonly unknown[], since = 0): readonly string[] {
  const ring = tidsOf(inviterFills);
  const days = new Set<string>();
  for (const body of friendFills) {
    if (!Array.isArray(body)) continue;
    for (const raw of body) {
      const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
      const time = Number(r?.time);
      if (!r || !Number.isFinite(time) || time < since) continue;
      if (r.tid !== undefined && ring.has(String(r.tid))) continue;
      days.add(dayOf(time));
    }
  }
  return [...days].sort();
}

export function checkInvite(input: InviteInput): CheckResult {
  const inviter = addressOf(input.inviter);
  const friend = addressOf(input.friend);
  if (!inviter || !friend) return no('no-friend');
  if (inviter === friend) return no('self');
  if (input.counted >= INVITE_MOST) return no('friends-most', input.counted, INVITE_MOST);
  const deposited = depositsOf(input.ledger, input.since, friend, inviter);
  if (deposited < INVITE_DEPOSIT_USD) return no('deposit-short', Math.floor(deposited), INVITE_DEPOSIT_USD);
  const days = friendDaysOf(input.friendFills, input.inviterFills, input.since);
  if (days.length < INVITE_DAYS) return no('days-short', days.length, INVITE_DAYS);
  return { ok: true, period: friend, proof: { friend, days: days.length } };
}

/* -------------------------------------------------------------- journal -- */

export const GENESIS = 'genesis';

export type XpEntry = Readonly<{
  /** 1, 2, 3… in the wallet's journal. */
  n: number;
  wallet: string;
  mission: string;
  /** `first-stop@1`. */
  rule: string;
  /** sha256 of the rule's numbers (`ruleHashOf`): a number changed under the same version shows. */
  ruleHash: string;
  /** `once`, a day, a week (`w2026-11-09`) or a friend's address. */
  period: string;
  xp: number;
  /** What the check found: a trade's key, a week, a friend. */
  proof: Readonly<Record<string, string | number>>;
  /** sha256 of the facts the check read. */
  facts: string;
  /** Whether this XP could ever stand for money: never while the wallet is young or its age unknown. */
  money: boolean;
  at: number;
  prev: string;
  hash: string;
}>;

export const entryHashOf = (body: Omit<XpEntry, 'hash'>): string => sha256Hex(canonicalJson(body));

/** A claim of the same mission and period is written once: this names it. */
export const claimKeyOf = (mission: string, period: string): string => `${mission}|${period}`;

/** Whether the wallet's XP could stand for money: its first fill known and at least `YOUNG_DAYS` old. */
export function moneyOf(firstFill: number | null, at: number): boolean {
  // A full page of fills reaches back no further than its oldest read: the account's first fill is that old or older,
  // so the oldest read is enough to say «old enough», never to say «young».
  return firstFill !== null && at - firstFill >= YOUNG_DAYS * DAY;
}

export type Claim = Readonly<{
  wallet: string;
  mission: Mission;
  result: Extract<CheckResult, { ok: true }>;
  facts: unknown;
  money: boolean;
  at: number;
}>;

export type Next = Readonly<{ kind: 'new'; entry: XpEntry } | { kind: 'already'; entry: XpEntry } | { kind: 'refused'; reason: Reason }>;

/** The next entry of a wallet's journal for a claim that passed its check; the one already there for the same period. */
export function nextXpEntry(journal: readonly XpEntry[], claim: Claim): Next {
  const wallet = addressOf(claim.wallet);
  if (!wallet) throw new Error('missions: not a wallet');
  const key = claimKeyOf(claim.mission.id, claim.result.period);
  const had = journal.find((e) => claimKeyOf(e.mission, e.period) === key);
  if (had) return { kind: 'already', entry: had };
  if (claim.mission.repeat === 'once' && claim.result.period !== 'once') throw new Error('missions: a once mission is for `once`');
  if (claim.mission.repeat === 'per-friend' && journal.filter((e) => e.mission === claim.mission.id).length >= INVITE_MOST) return { kind: 'refused', reason: 'friends-most' };
  const last = journal.at(-1);
  const body: Omit<XpEntry, 'hash'> = {
    n: (last?.n ?? 0) + 1,
    wallet,
    mission: claim.mission.id,
    rule: ruleNameOf(claim.mission),
    ruleHash: ruleHashOf(claim.mission),
    period: claim.result.period,
    xp: claim.mission.xp,
    proof: claim.result.proof,
    facts: sha256Hex(canonicalJson(claim.facts ?? null)),
    money: claim.money,
    at: claim.at,
    prev: last?.hash ?? GENESIS,
  };
  return { kind: 'new', entry: { ...body, hash: entryHashOf(body) } };
}

/** Whether the chain holds: entries in turn, each hash its own, each `prev` the one before's, no claim twice. */
export function checkXpChain(journal: readonly XpEntry[]): readonly string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  journal.forEach((e, i) => {
    const { hash, ...body } = e;
    if (entryHashOf(body) !== hash) problems.push(`entry ${e.n}: its hash is not its own`);
    if (e.prev !== (i === 0 ? GENESIS : journal[i - 1]!.hash)) problems.push(`entry ${e.n}: prev is not the entry before`);
    if (e.n !== i + 1) problems.push(`entry ${i + 1} is numbered ${e.n}`);
    const key = claimKeyOf(e.mission, e.period);
    if (seen.has(key)) problems.push(`entry ${e.n}: ${key} is written twice`);
    seen.add(key);
  });
  return problems;
}

/** The XP of a journal: the sum of its entries. */
export const xpOf = (journal: readonly XpEntry[]): number => journal.reduce((sum, e) => sum + e.xp, 0);

export function parseXpEntry(raw: unknown): XpEntry | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const str = (k: string) => (typeof r[k] === 'string' ? (r[k] as string) : null);
  const n = (k: string) => (typeof r[k] === 'number' && Number.isFinite(r[k]) ? (r[k] as number) : null);
  const proof = r.proof && typeof r.proof === 'object' && !Array.isArray(r.proof) ? (r.proof as Record<string, string | number>) : null;
  const [wallet, mission, rule, ruleHash, period, facts, prev, hash] = ['wallet', 'mission', 'rule', 'ruleHash', 'period', 'facts', 'prev', 'hash'].map(str);
  const [num, xp, at] = ['n', 'xp', 'at'].map(n);
  if (!wallet || !mission || !rule || !ruleHash || !period || !facts || !prev || !hash || num === null || xp === null || at === null || !proof || typeof r.money !== 'boolean') return null;
  return { n: num, wallet, mission, rule, ruleHash, period, xp, proof, facts, money: r.money, at, prev, hash };
}

/* ---------------------------------------------------------------- board -- */

export type MissionState = Readonly<{
  id: string;
  /** Done for its current period (or ever, for `once`); a per-friend mission — as many friends as written. */
  done: boolean;
  /** How many times written. */
  times: number;
  /** The server can check it now. */
  open: boolean;
}>;

/** Each mission's state for a wallet's journal at `now`. */
export function statesOf(journal: readonly XpEntry[], now: number, hidden: ReadonlySet<string> = new Set()): readonly MissionState[] {
  return MISSIONS.filter((m) => !hidden.has(m.id)).map((m) => {
    const mine = journal.filter((e) => e.mission === m.id);
    const done =
      m.repeat === 'once'
        ? mine.length > 0
        : m.repeat === 'daily'
          ? mine.some((e) => e.period === dayOf(now))
          : m.repeat === 'weekly'
            ? mine.some((e) => e.period === lastWeekOf(now).name)
            : mine.length >= INVITE_MOST;
    return { id: m.id, done, times: mine.length, open: checkable(m) };
  });
}
