/**
 * The agent's passport — what its runs really did on Hyperliquid, read from the weekly statements' agent lines
 * (`ledger.ts`). Every figure is from fills and the funding on them, and each comes with the days it covers: the
 * ranking's span (the last `AGENT.rankWeeks` statements) and the whole record (every week kept — nothing leaves it: a
 * stopped, losing or withdrawn agent keeps its own). With them, how it was checked, said plainly:
 *
 * - **read** — the fills of every account that ran it, read from Hyperliquid's public record;
 * - **partial** — read, but some run accounts were not (the passport says how many; their fills are not counted);
 * - **stated** — nothing read: no run has been counted yet, or it places no orders (practice, research): what the page
 *   shows of it is its creator's words.
 *
 * A return is the PnL over the average budget at work, in the span's own days — never a rate a year, never a projection.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { fillsOfLine, netOfLine, onBudgetBps, type AgentLine, type Run } from './ledger.ts';
import { modeOf, type AgentMode, type Listing } from './listing.ts';
import { AGENT } from './rules.ts';
import { agentTagOf } from './tag.ts';

const DAY = 86_400_000;

/** A statement's week as the passport reads it: its Monday, its Sunday, its agents' lines. */
export type StatementWeek = Readonly<{ start: string; end: string; lines: readonly AgentLine[] }>;

/** What the agent's runs did over a span of statements. */
export type Span = Readonly<{
  /** The first and the last day it covers, `YYYY-MM-DD`; null — no statement covers the agent yet. */
  from: string | null;
  through: string | null;
  /** Statements in the span with a line of the agent. */
  weeks: number;
  /** Fills: its own orders' and the closes of its positions (`closes` of them). */
  fills: number;
  closes: number;
  /** After every fee and funding, signed. */
  netMicro: number;
  feesMicro: number;
  fundingMicro: number;
  /** The deepest fall of the running net PnL from a top, fill by fill: zero or more. */
  drawdownMicro: number;
  /** Net PnL and the deepest fall over the average budget at work, in basis points; null with no budget. */
  returnBps: number | null;
  drawdownBps: number | null;
  stops: number;
  liquidations: number;
  /** The median taker order's slippage, in basis points; null with none. */
  slipBps: number | null;
  slipOrders: number;
  /** The most accounts that filled in one week. */
  runners: number;
  /** Run accounts at work, week by week, and of them the ones not read; the weeks with one not read. */
  accounts: number;
  unread: number;
  unreadWeeks: number;
  /** Weeks made before the passport: its own fills only — no closes, funding, stops or slippage; the last one's Sunday. */
  older: number;
  olderThrough: string | null;
}>;

/** How the passport's figures were checked. */
export type Proof = Readonly<{ level: 'read' | 'partial' | 'stated'; accounts: number; unread: number; unreadWeeks: number }>;

export type Passport = Readonly<{
  mode: AgentMode;
  proof: Proof;
  recent: Span;
  all: Span;
  /** Runs signed in each span's days, all of them, and at work now. */
  runs: Readonly<{ recent: number; all: number; now: number }>;
  /** When it was published, and its age in whole days. */
  published: number;
  ageDays: number;
  /** «New»: fewer than `AGENT.rankMinTrades` fills in all its record. */
  fresh: boolean;
  /** The first bytes its orders carry alone: anyone who ran it finds them on Hyperliquid. Null — it places no orders. */
  tag: string | null;
}>;

const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** The median of `[value, count]` pairs sorted by value: the middle one, or the mean of the middle two. */
export function medianOf(pairs: readonly (readonly [number, number])[]): number | null {
  const total = pairs.reduce((a, [, n]) => a + n, 0);
  if (total <= 0) return null;
  const at = (k: number) => {
    let seen = 0;
    for (const [v, n] of pairs) {
      seen += n;
      if (k < seen) return v;
    }
    return pairs[pairs.length - 1][0];
  };
  return total % 2 === 1 ? at((total - 1) / 2) : (at(total / 2 - 1) + at(total / 2)) / 2;
}

/**
 * One agent's span over `weeks` (oldest first), from `fromDay` at the earliest — its publishing day: a statement before
 * it holds nothing of it. The deepest fall carries across weeks: each week's run starts where the last one ended.
 */
export function spanOf(weeks: readonly StatementWeek[], agent: string, fromDay: string): Span {
  const kept = weeks.filter((w) => w.end >= fromDay);
  const first = kept[0];
  const last = kept[kept.length - 1];
  let fills = 0;
  let closes = 0;
  let net = 0;
  let fees = 0;
  let funding = 0;
  let peak = 0;
  let drawdown = 0;
  let stops = 0;
  let liquidations = 0;
  let runners = 0;
  let accounts = 0;
  let unread = 0;
  let unreadWeeks = 0;
  let older = 0;
  let olderThrough: string | null = null;
  let count = 0;
  let budget = 0;
  let budgetWeeks = 0;
  const slip = new Map<number, number>();
  for (const w of kept) {
    const l = w.lines.find((x) => x.agent === agent);
    if (!l) continue;
    count += 1;
    const p = l.passport;
    const weekNet = netOfLine(l);
    // A week before the passport: its PnL as one step, its top and bottom where that step ends.
    const high = p ? p.highMicro : Math.max(0, weekNet);
    const low = p ? p.lowMicro : Math.min(0, weekNet);
    drawdown = Math.max(drawdown, p ? p.drawdownMicro : 0, peak - (net + low));
    peak = Math.max(peak, net + high);
    net += weekNet;
    fills += fillsOfLine(l);
    runners = Math.max(runners, l.runners);
    if (l.budgetMicro > 0) {
      budget += l.budgetMicro;
      budgetWeeks += 1;
    }
    if (!p) {
      older += 1;
      olderThrough = w.end;
      continue;
    }
    closes += p.closes;
    fees += p.feesMicro;
    funding += p.fundingMicro;
    stops += p.stops;
    liquidations += p.liquidations;
    accounts += p.accounts;
    unread += p.unread;
    if (p.unread > 0) unreadWeeks += 1;
    for (const [v, n] of p.slip) slip.set(v, (slip.get(v) ?? 0) + n);
  }
  const pairs = [...slip].sort((a, b) => a[0] - b[0]);
  const median = medianOf(pairs);
  const covers = first !== undefined && last !== undefined;
  return {
    from: covers ? (first.start > fromDay ? first.start : fromDay) : null,
    through: covers ? last.end : null,
    weeks: count,
    fills,
    closes,
    netMicro: net,
    feesMicro: fees,
    fundingMicro: funding,
    drawdownMicro: drawdown,
    returnBps: onBudgetBps(net, budget, budgetWeeks),
    drawdownBps: onBudgetBps(drawdown, budget, budgetWeeks),
    stops,
    liquidations,
    slipBps: median === null ? null : median / 10,
    slipOrders: pairs.reduce((a, [, n]) => a + n, 0),
    runners,
    accounts,
    unread,
    unreadWeeks,
    older,
    olderThrough,
  };
}

/** How it was checked: only words while nothing was read, in part while a run account was not. */
export function proofOf(mode: AgentMode, all: Span): Proof {
  const level = mode !== 'trade' || all.weeks === 0 ? 'stated' : all.unread > 0 ? 'partial' : 'read';
  return { level, accounts: all.accounts, unread: all.unread, unreadWeeks: all.unreadWeeks };
}

/** Runs of an agent at work in `[from, to)`. */
const runsIn = (runs: readonly Run[], from: number, to: number) => runs.filter((r) => r.from < to && r.until > from).length;

/**
 * The passport of one agent: its listing, the statements kept (oldest first), its runs as signed, and the moment the
 * page is drawn. The ranking's span is the last `AGENT.rankWeeks` statements, as the shelf ranks it (`recordsOf`).
 */
export function passportOf(input: Readonly<{ listing: Listing; weeks: readonly StatementWeek[]; runs: readonly Run[]; now: number }>): Passport {
  const { listing, now } = input;
  const mode = modeOf(listing);
  const published = dayOf(listing.at);
  const weeks = [...input.weeks].sort((a, b) => (a.end < b.end ? -1 : 1));
  const recent = spanOf(weeks.slice(-AGENT.rankWeeks), listing.id, published);
  const all = spanOf(weeks, listing.id, published);
  const own = input.runs.filter((r) => r.agent === listing.id);
  const spanRuns = (s: Span) => (s.from && s.through ? runsIn(own, Date.parse(`${s.from}T00:00:00Z`), Date.parse(`${s.through}T00:00:00Z`) + DAY) : 0);
  return {
    mode,
    proof: proofOf(mode, all),
    recent,
    all,
    runs: { recent: spanRuns(recent), all: own.length, now: own.filter((r) => r.from <= now && now < r.until).length },
    published: listing.at,
    ageDays: Math.max(0, Math.floor((now - listing.at) / DAY)),
    fresh: all.fills < AGENT.rankMinTrades,
    tag: mode === 'trade' ? agentTagOf(listing.n) : null,
  };
}
