/**
 * One agent's page with the new agents page (`RXN_AGENTS2`), decided apart from how it is drawn
 * (`components/agents/AgentProfile.tsx`): its one result with its curve, the pairs of figures beside it, what it does now,
 * its open positions and its last trades — each with why it opened and why it closed. A test of this is a test of the page.
 *
 * - **One result, said where it comes from.** Real fills on Hyperliquid (the weekly statements) once the agent has a
 *   result past the ranking's floor — its last weeks, else its whole record (`hub.ts` `liveStandOf`); else its whole
 *   replay in the Demo league, marked Demo, beside just holding the same coins; else real fills under the floor — «New»
 *   and how many; else nothing. Never a made-up number, never a percent of a few fills.
 * - **Trades from the replay's own orders.** A trade is a line that cut or closed a position — its result after both fees
 *   is the league's own (`engine/demo-league.ts`) — and its entry is the average price of what was open, as the league's
 *   ledger counts it. The replay keeps its newest orders only: a close whose opening came before them has no entry here,
 *   never a guessed one.
 * - **Why, from the rules, not from an AI.** The league trades only by its agent's rules (`demo-agents.ts`), so each
 *   order's reason is the rule that alone could place it: a breakout or a cross the regime's way for a trend, a day's buy
 *   in an uptrend for a DCA, a line of the grid in a range — and for a close, its stop, the signal the other way, or the
 *   grid's next line. Said by key and values (`arena.profile.why`), the same in every language.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { FRAME_MS } from '../../engine/backtest.ts';
import { weeklyCurve, type Point } from '../../engine/agent-card.ts';
import { DEMO_LEAGUE, thin, type DemoAgent, type DemoOrder, type DemoReplay } from '../../engine/demo-league.ts';
import { liveStandOf, type LiveRecord } from './hub.ts';

// ---------- the result ----------

/**
 * The page's one result. `live` — real fills over `span` (its last weeks, or all its record since `from`); `demo` — its
 * replay since `from`, beside just holding; `new` — real fills, fewer than the floor; `none` — nothing to count yet.
 */
export type ProfileResult =
  | Readonly<{ kind: 'live'; span: 'recent' | 'all'; weeks: number; from: number | null; returnBps: number; netUsd: number; drawdownBps: number | null; feesUsd: number; fills: number; stops: number; curve: readonly Point[] }>
  | Readonly<{ kind: 'demo'; from: number; returnBps: number; netUsd: number; budgetUsd: number; drawdownBps: number; feesUsd: number; trades: number; wins: number; holdBps: number | null; curve: readonly Point[]; hold: readonly Point[] }>
  | Readonly<{ kind: 'new'; fills: number }>
  | Readonly<{ kind: 'none' }>;

const notStarted = (r: DemoReplay) => r.through <= r.from;

export function resultOf(input: Readonly<{ live: LiveRecord | null; replay: DemoReplay | null }>): ProfileResult {
  const { live, replay } = input;
  const stand = live && live.all.fills > 0 ? liveStandOf(live) : null;
  if (live && (stand === 'recent' || stand === 'all')) {
    const span = stand === 'recent' ? live.recent : live.all;
    return {
      kind: 'live',
      span: stand,
      weeks: span.weeks,
      from: span.from ? Date.parse(`${span.from}T00:00:00Z`) : null,
      returnBps: span.returnBps!,
      netUsd: span.netMicro / 1_000_000,
      drawdownBps: span.drawdownBps,
      feesUsd: span.feesMicro / 1_000_000,
      fills: span.fills,
      stops: span.stops,
      curve: weeklyCurve(stand === 'recent' ? live.recentWeeks : live.weeks),
    };
  }
  if (replay && !notStarted(replay)) {
    return {
      kind: 'demo',
      from: replay.from,
      returnBps: replay.returnBps,
      netUsd: replay.netUsd,
      budgetUsd: replay.budgetUsd,
      drawdownBps: replay.drawdownBps,
      feesUsd: replay.feesUsd,
      trades: replay.trades,
      wins: replay.wins,
      holdBps: replay.hold ? replay.hold.returnBps : null,
      curve: thin(replay.curve, DEMO_LEAGUE.curve),
      hold: thin(replay.holdCurve, DEMO_LEAGUE.curve),
    };
  }
  if (live && live.all.fills > 0) return { kind: 'new', fills: live.all.fills };
  return { kind: 'none' };
}

/** Won over closed, as a fraction — null before its first close. */
export const winRateOf = (trades: number, wins: number): number | null => (trades > 0 ? wins / trades : null);

// ---------- what it does now ----------

/**
 * Where it stands now, in one line with a light: `holding` — positions open in its replay; `watching` — trading on, flat,
 * with when it last traded; `ended` — withdrew itself or hit its stop line, for good; `starts` — its record not started.
 */
export type ProfileNow = Readonly<{ kind: 'holding' } | { kind: 'watching'; lastAt: number | null } | { kind: 'ended' } | { kind: 'starts'; at: number }>;

export function nowOf(replay: DemoReplay): ProfileNow {
  if (notStarted(replay)) return { kind: 'starts', at: replay.from };
  if (replay.ended === 'CEILING' || replay.ended === 'LOSS_LIMIT' || replay.ended === 'STOP_LINE') return { kind: 'ended' };
  if (replay.open.length) return { kind: 'holding' };
  return { kind: 'watching', lastAt: replay.lastOrderAt };
}

// ---------- its trades ----------

/** How a trade ended: its stop (a trend's trailing one, a DCA's line, a grid's past its end), the signal the other way, or part of it taken. */
export type ExitKind = 'stop' | 'signal' | 'take';

export type ProfileTrade = Readonly<{
  coin: string;
  /** The side of the position it closed. */
  long: boolean;
  /** When what it closed was opened — null when that came before the orders the replay keeps. */
  openedAt: number | null;
  closedAt: number;
  /** The average price of what was open, as the league's ledger counts it; null as `openedAt`. */
  entry: number | null;
  exit: number;
  /** After both fees, the league's own. */
  pnlUsd: number;
  how: ExitKind;
}>;

type Book = { long: boolean; openedAt: number | null; coins: number; cost: number };

const coinsOf = (o: DemoOrder) => (o.price > 0 ? o.notionalUsd / o.price : 0);
const exitOf = (o: DemoOrder): ExitKind => (o.action === 'stop' ? 'stop' : o.action === 'reduce' ? 'take' : 'signal');

/**
 * The replay's closed trades, newest first, at most `keep`: every line that cut or closed a position (its result is the
 * league's), with the average entry of what was open — counted over the orders kept, oldest first, one book a market.
 */
export function tradesOf(recent: readonly DemoOrder[], keep: number = 8): readonly ProfileTrade[] {
  const books = new Map<string, Book | null>();
  const out: ProfileTrade[] = [];
  const oldest = [...recent].sort((a, b) => a.at - b.at);
  for (const o of oldest) {
    const book = books.get(o.coin) ?? null;
    const coins = coinsOf(o);
    if (o.action === 'open') {
      books.set(o.coin, { long: o.long, openedAt: o.at, coins, cost: o.notionalUsd });
      continue;
    }
    if (o.action === 'add') {
      if (book && book.long === o.long) books.set(o.coin, { ...book, coins: book.coins + coins, cost: book.cost + o.notionalUsd });
      // An add to a position opened before the orders kept: its average is not known here.
      else books.set(o.coin, { long: o.long, openedAt: null, coins: Number.NaN, cost: Number.NaN });
      continue;
    }
    if (o.pnlUsd === null) continue;
    const known = book !== null && book.long === o.long && book.coins > 0 && Number.isFinite(book.coins);
    const entry = known ? book!.cost / book!.coins : null;
    out.push({ coin: o.coin, long: o.long, openedAt: known ? book!.openedAt : null, closedAt: o.at, entry, exit: o.price, pnlUsd: o.pnlUsd, how: exitOf(o) });
    if (o.action === 'reduce') {
      if (known) {
        const left = Math.max(0, book!.coins - coins);
        books.set(o.coin, left > 0 ? { ...book!, coins: left, cost: entry! * left } : null);
      }
    } else if (o.action === 'flip') {
      // Turned: the rest of the fill opens the other side at its price.
      const rest = known ? coins - book!.coins : Number.NaN;
      books.set(o.coin, rest > 0 ? { long: !o.long, openedAt: o.at, coins: rest, cost: rest * o.price } : { long: !o.long, openedAt: o.at, coins: Number.NaN, cost: Number.NaN });
    } else books.set(o.coin, null);
  }
  return out.sort((a, b) => b.closedAt - a.closedAt).slice(0, keep);
}

/** Hours held, whole: null when its opening is not known. */
export const heldHoursOf = (t: Pick<ProfileTrade, 'openedAt' | 'closedAt'>): number | null => (t.openedAt === null ? null : Math.max(0, Math.round((t.closedAt - t.openedAt) / 3_600_000)));

// ---------- why ----------

export type WhyKey =
  | 'breakoutLong'
  | 'breakoutShort'
  | 'crossLong'
  | 'crossShort'
  | 'dcaBuys'
  | 'gridFill'
  | 'trailStop'
  | 'breakoutBack'
  | 'crossBack'
  | 'dcaStop'
  | 'gridTakeLong'
  | 'gridTakeShort'
  | 'gridStop';

export type Why = Readonly<{ key: WhyKey; values: Readonly<Record<string, string | number>> }>;

const hoursOf = (frame: keyof typeof FRAME_MS) => FRAME_MS[frame] / 3_600_000;

/**
 * Why it opened and why it closed, from the agent's own rules: only the professional's bots of the league (`proTrend`,
 * `proDca`, `grid`), which open only the regime's way — the old league's rules, without the regime, say none. `entry`
 * is null when the opening is not among the orders kept; a DCA's share percent comes as a fraction (`pct`).
 */
export function whyOf(agent: DemoAgent | null, trade: Pick<ProfileTrade, 'long' | 'coin' | 'openedAt' | 'how'>): Readonly<{ entry: Why | null; exit: Why | null }> {
  const b = agent?.bot;
  const coin = trade.coin.replace(/^xyz:/, '');
  if (!b) return { entry: null, exit: null };
  if (b.kind === 'proTrend') {
    const h = hoursOf(b.frame);
    const entry: Why | null =
      trade.openedAt === null
        ? null
        : b.mode === 'breakout'
          ? { key: trade.long ? 'breakoutLong' : 'breakoutShort', values: { hours: b.lookback * h } }
          : { key: trade.long ? 'crossLong' : 'crossShort', values: { fast: Math.round(b.lookback / 3), slow: b.lookback, hours: h } };
    const exit: Why | null = trade.how === 'stop' ? { key: 'trailStop', values: { atr: b.atrStop } } : trade.how === 'signal' ? { key: b.mode === 'breakout' ? 'breakoutBack' : 'crossBack', values: {} } : null;
    return { entry, exit };
  }
  if (b.kind === 'proDca') {
    return { entry: trade.openedAt === null ? null : { key: 'dcaBuys', values: { coin } }, exit: trade.how === 'stop' ? { key: 'dcaStop', values: { pct: b.stopShare } } : null };
  }
  if (b.kind === 'grid') {
    return {
      entry: trade.openedAt === null ? null : { key: 'gridFill', values: { coin } },
      exit: trade.how === 'stop' ? { key: 'gridStop', values: {} } : { key: trade.long ? 'gridTakeLong' : 'gridTakeShort', values: {} },
    };
  }
  return { entry: null, exit: null };
}

/** What closes an open position, from the same rules: a trend's stop and signal, a DCA's line, a grid's next line and stops. */
export type ExitPlan = Readonly<{ kind: 'trend'; atr: number; mode: 'breakout' | 'cross' } | { kind: 'dca'; pct: number } | { kind: 'grid' }> | null;

export function exitPlanOf(agent: DemoAgent | null): ExitPlan {
  const b = agent?.bot;
  if (!b) return null;
  if (b.kind === 'proTrend' || b.kind === 'trend') return { kind: 'trend', atr: b.atrStop, mode: b.mode };
  if (b.kind === 'proDca' || b.kind === 'dca') return { kind: 'dca', pct: b.stopShare };
  return { kind: 'grid' };
}

// ---------- using it ----------

/**
 * How «Use this agent» opens on the page: `run` — a run on one's own account can start now (the market open, RXN's agent
 * package published: «Run this agent»); `ask` — one's own AI follows its strategy and asks before each trade (RXN's hosted
 * MCP); `demo` — an agent that trades on paper only: its way, tried in Demo; `research` — it places no orders; `closed` —
 * it trades, but no way to use it is open on this site; `withdrawn` — it takes no new runs.
 */
export type HireWay = 'run' | 'ask' | 'demo' | 'research' | 'closed' | 'withdrawn';

export function hireWayOf(input: Readonly<{ runnable: boolean; mode: 'trade' | 'practice' | 'research'; canRun: boolean; ask: boolean }>): HireWay {
  if (!input.runnable) return 'withdrawn';
  if (input.mode === 'practice') return 'demo';
  if (input.mode === 'research') return 'research';
  if (input.canRun) return 'run';
  return input.ask ? 'ask' : 'closed';
}
