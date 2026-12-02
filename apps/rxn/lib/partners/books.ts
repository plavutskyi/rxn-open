/**
 * The programme's books: the weekly statements `apps/rxn-partners` makes, as rxn.gg keeps them, and the operator's
 * table on rxn.gg/admin — who is owed what now, from every week kept and every payout he recorded to this moment.
 *
 * A statement is made away from the site, by the scheduled job (`.github/workflows/rxn-partners.yml` → `npm run weekly`),
 * and sent here with GitHub's token for that job (`books.ts` only reads it; `http.ts` `booksRoute` checks who sent it).
 * Each is checked for shape before it is kept: a figure that is not a whole count of micro-USDC, an address that is not
 * one, a week that is not a week — the whole batch is refused. Nothing here pays: the table says to whom and how much,
 * the transfer is the operator's, and «Mark as paid» only writes down what he sent (`Payout`, with its transaction).
 *
 * Pure. Relative imports only: `node --test` and `apps/rxn-partners` import this module directly.
 */

import { isCode, isSource } from './code.ts';
import { VOID_REASONS, type VoidReason } from './graph.ts';
import { standings, usdcOf, type DayLine, type Payout, type RefLine, type Standing, type WeekLine } from './ledger.ts';
import { decisionOf, HOLD_KINDS, HOLD_REASONS, PARTNER, PARTNER2, REASON_MAX, REASON_MIN, REVOKED_CODES, type HoldDecision, type HoldReason } from './rules.ts';
import type { PartnerStats } from './store.ts';
import { earningLines, SLIP_MAX_TENTHS, type AgentLine } from '../agents/ledger.ts';
import { AGENT } from '../agents/rules.ts';

export type Due = Readonly<{ partner: string; code: string; micro: number; usdc: string }>;

/** A payout held under the second rules: what the partner is owed, kept owed, not due, and why. */
export type Held = Readonly<{ partner: string; code: string; owedMicro: number; reasons: readonly HoldReason[] }>;

export type Statement = Readonly<{
  v: 1;
  kind: 'rxn.partners-statement';
  week: Readonly<{ label: string; start: string; end: string }>;
  readAt: number;
  /** Every source read and every trader checked: a statement that is not waits to be made again. */
  complete: boolean;
  /**
   * What counted the week. `version` 'p2' — the second rules (`rules.ts` `PARTNER2`): `months` may be null (no end), each
   * line carries its own share and active traders, and payouts may be `held`. Absent — the first rules.
   */
  rules: Readonly<{ shareBps: number; months: number | null; payoutMinMicro: number; version?: 'p2' }>;
  lines: readonly WeekLine[];
  standings: readonly Standing[];
  /** Payouts due when it was made: owed at least the minimum. */
  due: readonly Due[];
  dueMicro: number;
  /** The joins that brought nobody, with why — the operator's only (addresses). */
  voided: readonly Readonly<{ referee: string; referrer: string; code: string; why: VoidReason }>[];
  voidedBy: Readonly<Record<VoidReason, number>>;
  bindings: number;
  /** Volume and fees of every week kept so far, per partner, for the partner's page. */
  totals: readonly Readonly<{ partner: string; volumeMicro: number; feesMicro: number }>[];
  /** Payouts recorded to an address that earned nothing. */
  stray: readonly Payout[];
  notes: readonly string[];
  /**
   * The agent market's week: each agent's results, and its creator's share of the RXN fee its runs paid. Paid
   * from this same ledger: `earnLinesOf` adds the creators to the partners, so one wallet is owed one sum. A statement
   * made before the market has none.
   */
  agents?: readonly AgentLine[];
  /**
   * The partner's cabinet: every trader bound by the week's end with their week, and each partner's days — the
   * very fills `lines` counted, so they add up to them (`parseStatement` checks). Full addresses: the operator's only; the
   * partner's page gets them shortened, and only for a trader who was told (`cabinet.ts`). A statement made before has none.
   */
  referrals?: readonly RefLine[];
  days?: readonly DayLine[];
  /** The second rules: payouts held when it was made — owed, left out of `due`, until the operator looks. */
  held?: readonly Held[];
}>;

export const WEEK_LABEL = /^\d{4}-W\d{2}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const ADDRESS = /^0x[0-9a-f]{40}$/;

/** The ISO week a Monday is in, `2026-W45` — the label a statement must carry for its days. */
export function weekLabelOf(monday: string): string | null {
  const at = Date.parse(`${monday}T00:00:00Z`);
  if (!Number.isFinite(at) || new Date(at).getUTCDay() !== 1) return null;
  const thursday = new Date(at + 3 * 86_400_000);
  const year = thursday.getUTCFullYear();
  const week = Math.floor((thursday.getTime() - Date.UTC(year, 0, 1)) / (7 * 86_400_000)) + 1;
  return `${year}-W${String(week).padStart(2, '0')}`;
}

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const micro = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
const count = micro;
const address = (v: unknown): v is string => typeof v === 'string' && ADDRESS.test(v);
const code = (v: unknown): v is string => typeof v === 'string' && (isCode(v) || REVOKED_CODES.includes(v));
const listOf = <T>(v: unknown, each: (x: unknown) => x is T, max = 100_000): v is T[] => Array.isArray(v) && v.length <= max && v.every(each);

const line = (v: unknown): v is WeekLine =>
  isObject(v) &&
  address(v.partner) &&
  code(v.code) &&
  count(v.shareBps) &&
  v.shareBps <= PARTNER.ambassadorMaxBps &&
  [v.referees, v.traders, v.volumeMicro, v.feesMicro, v.earnedMicro, v.uncreditedMicro].every(micro) &&
  (v.active === undefined || count(v.active));
const held = (v: unknown): v is Held =>
  isObject(v) && address(v.partner) && code(v.code) && micro(v.owedMicro) && Array.isArray(v.reasons) && v.reasons.length > 0 && v.reasons.length <= HOLD_REASONS.length && v.reasons.every((r) => HOLD_REASONS.includes(r as HoldReason));
const standing = (v: unknown): v is Standing => isObject(v) && address(v.partner) && code(v.code) && [v.earnedMicro, v.paidMicro, v.owedMicro, v.dueMicro, v.overpaidMicro].every(micro);
const due = (v: unknown): v is Due => isObject(v) && address(v.partner) && code(v.code) && micro(v.micro) && v.usdc === usdcOf(v.micro);
const voided = (v: unknown): v is Statement['voided'][number] => isObject(v) && address(v.referee) && address(v.referrer) && code(v.code) && VOID_REASONS.includes(v.why as VoidReason);
const total = (v: unknown): v is Statement['totals'][number] => isObject(v) && address(v.partner) && micro(v.volumeMicro) && micro(v.feesMicro);
const payout = (v: unknown): v is Payout => isObject(v) && address(v.partner) && micro(v.micro) && typeof v.at === 'number' && Number.isFinite(v.at) && typeof v.tx === 'string' && /^0x[0-9a-fA-F]{64}$/.test(v.tx);
const note = (v: unknown): v is string => typeof v === 'string' && v.length <= 600;
const signed = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v);
/** The passport's week of an agent: counts and micro-USDC, the run's top at or above zero and its bottom at or below. */
const passportWeek = (v: unknown): boolean =>
  isObject(v) &&
  [v.fills, v.closes, v.feesMicro, v.highMicro, v.drawdownMicro, v.stops, v.liquidations, v.accounts, v.unread].every(count) &&
  [v.netMicro, v.fundingMicro, v.lowMicro].every(signed) &&
  (v.closes as number) <= (v.fills as number) &&
  (v.unread as number) <= (v.accounts as number) &&
  (v.lowMicro as number) <= 0 &&
  (v.lowMicro as number) <= (v.netMicro as number) &&
  (v.netMicro as number) <= (v.highMicro as number) &&
  (v.drawdownMicro as number) >= (v.highMicro as number) - (v.netMicro as number) &&
  (v.drawdownMicro as number) <= (v.highMicro as number) - (v.lowMicro as number) &&
  Array.isArray(v.slip) &&
  v.slip.length <= SLIP_MAX_TENTHS + 1 &&
  v.slip.every((p, i, all) => Array.isArray(p) && p.length === 2 && count(p[0]) && p[0] <= SLIP_MAX_TENTHS && count(p[1]) && p[1] > 0 && (i === 0 || p[0] > (all[i - 1] as number[])[0])) &&
  [v.firstAt, v.lastAt].every((t) => t === null || (typeof t === 'number' && Number.isFinite(t)));
const agentLine = (v: unknown): v is AgentLine =>
  isObject(v) &&
  (v.passport === undefined || passportWeek(v.passport)) &&
  code(v.agent) &&
  (v.creator === null || address(v.creator)) &&
  count(v.shareBps) &&
  v.shareBps <= AGENT.creatorShareBps &&
  (v.creator !== null || (v.shareBps === 0 && v.earnedMicro === 0)) &&
  [v.runs, v.runners, v.trades, v.volumeMicro, v.feesMicro, v.earnedMicro, v.uncreditedMicro, v.budgetMicro].every(micro) &&
  signed(v.pnlMicro) &&
  (v.earnedMicro as number) <= (v.feesMicro as number);

const moment = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const refLine = (v: unknown): v is RefLine =>
  isObject(v) &&
  address(v.referee) &&
  address(v.partner) &&
  code(v.code) &&
  moment(v.at) &&
  (v.source === null || isSource(v.source)) &&
  typeof v.told === 'boolean' &&
  (v.firstAt === null || moment(v.firstAt)) &&
  (v.lastAt === null || moment(v.lastAt)) &&
  [v.fills, v.volumeMicro, v.feesMicro, v.earnedMicro].every(micro) &&
  (v.earnedMicro as number) <= (v.feesMicro as number) &&
  (v.fills === 0) === (v.lastAt === null);
const dayLine = (v: unknown): v is DayLine => isObject(v) && address(v.partner) && typeof v.day === 'string' && DAY.test(v.day) && [v.traders, v.volumeMicro, v.feesMicro, v.earnedMicro].every(micro) && (v.traders as number) > 0 && (v.earnedMicro as number) <= (v.feesMicro as number);

/**
 * The cabinet's lines add up to the week's: a row a trader who traded in the week or joined in it — no more rows than the
 * line's traders bound, as many with a fill as its traders —, the same volume and fees, no more earned; days inside the
 * week, one a partner a day, the same volume and fees, no more earned, no more traders a day than the week's. Absent — a
 * week made before statements carried referrals. One pass over each list.
 */
function breakdownHolds(lines: readonly WeekLine[], week: Statement['week'], referrals: unknown, days: unknown): boolean {
  if (referrals === undefined && days === undefined) return true;
  if (!listOf(referrals, refLine) || !listOf(days, dayLine, 100_000)) return false;
  const fromMs = Date.parse(`${week.start}T00:00:00Z`);
  const toMs = Date.parse(`${week.end}T00:00:00Z`) + 86_400_000;
  const byPartner = new Map(lines.map((l) => [l.partner, l]));
  type Sum = { rows: number; traded: number; volume: number; fees: number; earned: number; dayTraders: number };
  const sums = new Map<string, { r: Sum; d: Sum }>();
  const sumOf = (partner: string) => {
    let s = sums.get(partner);
    if (!s) sums.set(partner, (s = { r: { rows: 0, traded: 0, volume: 0, fees: 0, earned: 0, dayTraders: 0 }, d: { rows: 0, traded: 0, volume: 0, fees: 0, earned: 0, dayTraders: 0 } }));
    return s;
  };
  const referees = new Set<string>();
  for (const r of referrals) {
    const line = byPartner.get(r.partner);
    if (!line || line.code !== r.code || referees.has(r.referee)) return false;
    referees.add(r.referee);
    const joinedIn = r.at >= fromMs && r.at < toMs;
    if (r.fills === 0 ? !joinedIn || r.volumeMicro !== 0 || r.feesMicro !== 0 : r.lastAt === null || r.lastAt < fromMs || r.lastAt >= toMs) return false;
    const s = sumOf(r.partner).r;
    s.rows += 1;
    s.traded += r.fills > 0 ? 1 : 0;
    s.volume += r.volumeMicro;
    s.fees += r.feesMicro;
    s.earned += r.earnedMicro;
  }
  const seenDays = new Set<string>();
  for (const d of days) {
    const line = byPartner.get(d.partner);
    if (!line || d.day < week.start || d.day > week.end || seenDays.has(`${d.partner}|${d.day}`) || d.traders > line.traders) return false;
    seenDays.add(`${d.partner}|${d.day}`);
    const s = sumOf(d.partner).d;
    s.volume += d.volumeMicro;
    s.fees += d.feesMicro;
    s.earned += d.earnedMicro;
  }
  return lines.every((l) => {
    const { r, d } = sums.get(l.partner) ?? sumOf(l.partner);
    return r.rows <= l.referees && r.traded === l.traders && r.volume === l.volumeMicro && r.fees === l.feesMicro && r.earned <= l.earnedMicro && d.volume === l.volumeMicro && d.fees === l.feesMicro && d.earned <= l.earnedMicro;
  });
}

/** What a statement's week earned, partners and creators together: the lines the debts are counted from. */
export const earnLinesOf = (s: Pick<Statement, 'lines' | 'agents'>): readonly WeekLine[] => [...s.lines, ...earningLines(s.agents ?? [])];

/** A statement as `apps/rxn-partners` writes it, or null when anything in it is not what it must be. */
export function parseStatement(raw: unknown): Statement | null {
  if (!isObject(raw) || raw.v !== 1 || raw.kind !== 'rxn.partners-statement') return null;
  const w = raw.week;
  if (!isObject(w) || typeof w.label !== 'string' || !WEEK_LABEL.test(w.label) || typeof w.start !== 'string' || !DAY.test(w.start) || typeof w.end !== 'string' || !DAY.test(w.end)) return null;
  // The label, the Monday and the Sunday say one week.
  if (weekLabelOf(w.start) !== w.label || Date.parse(`${w.end}T00:00:00Z`) - Date.parse(`${w.start}T00:00:00Z`) !== 6 * 86_400_000) return null;
  if (typeof raw.readAt !== 'number' || !Number.isFinite(raw.readAt) || typeof raw.complete !== 'boolean') return null;
  const r = raw.rules;
  const p2 = isObject(r) && r.version === PARTNER2.version;
  if (!isObject(r) || (r.version !== undefined && !p2) || !count(r.shareBps) || !(count(r.months) || (p2 && r.months === null)) || !micro(r.payoutMinMicro)) return null;
  // Lines of the second rules carry what set their share; a hold is theirs alone, one a partner, never also due.
  if (!p2 && (raw.held !== undefined || (Array.isArray(raw.lines) && raw.lines.some((l) => isObject(l) && l.active !== undefined)))) return null;
  if (raw.held !== undefined && (!listOf(raw.held, held) || new Set(raw.held.map((h) => h.partner)).size !== raw.held.length)) return null;
  if (raw.held !== undefined && Array.isArray(raw.due) && raw.due.some((d) => isObject(d) && (raw.held as Held[]).some((h) => h.partner === d.partner))) return null;
  if (!listOf(raw.lines, line) || !listOf(raw.standings, standing) || !listOf(raw.due, due) || !micro(raw.dueMicro)) return null;
  if (!listOf(raw.voided, voided) || !isObject(raw.voidedBy) || !VOID_REASONS.every((k) => count((raw.voidedBy as Record<string, unknown>)[k]))) return null;
  if (!count(raw.bindings) || !listOf(raw.totals, total) || !listOf(raw.stray, payout) || !listOf(raw.notes, note, 1_000)) return null;
  if (raw.agents !== undefined && (!listOf(raw.agents, agentLine, 10_000) || new Set((raw.agents as AgentLine[]).map((a) => a.agent)).size !== raw.agents.length)) return null;
  // One line, one standing and one total a partner; the sum of what is due is the sum of its rows.
  for (const list of [raw.lines, raw.standings, raw.totals] as { partner: string }[][]) if (new Set(list.map((x) => x.partner)).size !== list.length) return null;
  if ((raw.due as Due[]).reduce((a, d) => a + d.micro, 0) !== raw.dueMicro) return null;
  if (!breakdownHolds(raw.lines as WeekLine[], w as Statement['week'], raw.referrals, raw.days)) return null;
  return raw as unknown as Statement;
}

/**
 * What the store keeps for each partner's page: counts and micro-USDC, no trader's address — volume, fees, earned and
 * paid to date, and the traders active in the statement's week. (The page shows paid as the operator's record has it now.)
 */
export function statsOf(statement: Statement): ReadonlyMap<string, PartnerStats> {
  const out = new Map<string, PartnerStats>();
  for (const s of statement.standings) {
    const line = statement.lines.find((l) => l.partner === s.partner);
    const total = statement.totals.find((t) => t.partner === s.partner);
    out.set(s.partner, { through: statement.week.end, traders: line?.traders ?? 0, volumeMicro: total?.volumeMicro ?? 0, feesMicro: total?.feesMicro ?? 0, earnedMicro: s.earnedMicro, paidMicro: s.paidMicro });
  }
  return out;
}

/** The latest of the statements kept: the one the partners' pages and the operator's table read. */
export const latestOf = (statements: readonly Statement[]): Statement | null => [...statements].sort((a, b) => (a.week.label < b.week.label ? 1 : -1))[0] ?? null;

/**
 * `held` — the partner's payout is held (the second rules): owed, not due, and why; `decided` — the operator's latest
 * decision on it, with its reason.
 */
export type BookRow = Standing & Readonly<{ revoked: boolean; held?: readonly HoldReason[]; decided?: HoldDecision }>;

/** A decision on a held payout as the store or the weekly job got it, checked whole; null — not one. */
export function parseDecision(raw: unknown): HoldDecision | null {
  if (!isObject(raw) || !address(raw.partner) || !HOLD_KINDS.includes(raw.kind as HoldDecision['kind']) || !moment(raw.at)) return null;
  if (typeof raw.reason !== 'string') return null;
  const reason = raw.reason.trim();
  if (reason.length < REASON_MIN || reason.length > REASON_MAX) return null;
  return { partner: (raw.partner as string).toLowerCase(), kind: raw.kind as HoldDecision['kind'], reason, at: raw.at as number };
}

export type Books = Readonly<{
  /** The last week a statement covers, or null before the first. */
  latest: Readonly<{ label: string; start: string; end: string; readAt: number; complete: boolean; notes: readonly string[]; bindings: number }> | null;
  /** Every partner who earned, as owed now: every week kept, every payout recorded up to now. */
  rows: readonly BookRow[];
  /** Owed at least the minimum now, and not taken back: what to send. */
  dueMicro: number;
  /** Payouts recorded, newest first. */
  payouts: readonly Payout[];
  /** Payouts recorded to an address that earned nothing. */
  stray: readonly Payout[];
  /** Weeks counted that are not final yet: a source was not read; the job makes them again until `FINAL_AFTER_MS`. */
  unfinished: readonly string[];
  /** Weeks a source of which was never read in `FINAL_AFTER_MS`: taken as they are, made no more. */
  asIs: readonly string[];
}>;

/** How long the weekly job makes again a week that is not final; after that the week is taken as it is. */
export const FINAL_AFTER_MS = 14 * 86_400_000;

const endOf = (s: Statement) => Date.parse(`${s.week.end}T00:00:00Z`) + 86_400_000;

/**
 * The operator's table now. A statement says what was due when it was made; this counts again from every week's lines
 * and every payout written down since, so a payout marked a minute ago is off the table at once. Under the second rules
 * the decisions written on rxn.gg/admin count at once too (`decisions`, read only where those rules count): a hold made
 * since the latest statement holds the payout, a release since it lets that statement's hold go — the next statement
 * counts both again.
 */
export function booksOf(statements: readonly Statement[], payouts: readonly Payout[], now: number, decisions: readonly HoldDecision[] = []): Books {
  const latest = latestOf(statements);
  const { standings: rows, stray } = standings(
    statements.map(earnLinesOf),
    payouts,
    now,
  );
  // A payout the latest statement holds stays held on the table: owed, never due, until a statement no longer holds it
  // or the operator lets it go after that statement was made.
  const heldOf = new Map((latest?.held ?? []).map((h) => [h.partner, h.reasons]));
  const table = rows
    .map((r): BookRow => {
      const decided = decisionOf(decisions, r.partner, now);
      const fresh = decided !== null && latest !== null && decided.at > latest.readAt;
      const kept = fresh && decided.kind === 'release' ? undefined : heldOf.get(r.partner);
      const reasons = fresh && decided.kind === 'hold' ? [...new Set<HoldReason>(['manual', ...(kept ?? [])])] : kept;
      const row = { ...r, revoked: REVOKED_CODES.includes(r.code), ...(decided ? { decided } : {}) };
      return reasons && r.owedMicro > 0 ? { ...row, dueMicro: 0, held: reasons } : row;
    })
    .sort((a, b) => b.dueMicro - a.dueMicro || b.owedMicro - a.owedMicro || (a.code < b.code ? -1 : 1));
  return {
    latest: latest ? { ...latest.week, readAt: latest.readAt, complete: latest.complete, notes: latest.notes, bindings: latest.bindings } : null,
    rows: table,
    dueMicro: table.filter((r) => !r.revoked).reduce((a, r) => a + r.dueMicro, 0),
    payouts: [...payouts].sort((a, b) => b.at - a.at),
    stray,
    unfinished: statements.filter((s) => !s.complete && now - endOf(s) < FINAL_AFTER_MS).map((s) => s.week.label).sort(),
    asIs: statements.filter((s) => !s.complete && now - endOf(s) >= FINAL_AFTER_MS).map((s) => s.week.label).sort(),
  };
}

/** How long a payout written down by mistake can be taken back. */
export const UNDO_MS = 24 * 3_600_000;

