/**
 * The bots page's table and tiles from what Demo keeps in this browser: each grid (`rxn.practice.grid.v1`) and
 * each bot (`rxn.practice.bots.v1`) that runs, said the same way whatever its kind — its type, market, side, leverage and
 * rule, the money in it, its result in three numbers (what it closed, what it holds at the mark, the two together), seven
 * days of it as a curve, how long it has run, its state — a grid's price out of its range too — and where it runs. Every
 * figure is counted by the grid's own arithmetic, the bot's own totals (handed in: `results`) and the engine's board
 * (`engine/bot-board.ts`): nothing here adds, marks or guesses a figure of its own.
 *
 * A bot's seven days come from its realised changes with their times: a DCA's and a Trend's own rows (what its mandate
 * counts); a grid's, the demo account's journal on its market since it began — the grid's market is its own while it runs,
 * so every trade there is the grid's. A journal that let its oldest lines go before the grid began makes that grid count
 * from its start (`sinceStart`), and the page says so.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { BOARD, boardTiles, botSeries, resultParts, runFor, shareOf, type BoardBot, type BoardTiles } from '../../engine/bot-board.ts';
import { botInUsd } from '../../engine/bot-money.ts';
import { gridPreview } from '../trading/algo/grid.ts';
import type { PracticeBot } from '../practice/bot-store.ts';
import type { PracticeGrid } from '../practice/grid-store.ts';
import type { Carried, LedgerEntry } from '../practice/ledger.ts';

/** What runs, by kind, in the order the page lists them: a copy of a trader («Follow») runs only with real money. */
export const BOT_TYPES = ['grid', 'dca', 'mm', 'trend', 'earnings', 'legs', 'copy'] as const;
export type BotType = (typeof BOT_TYPES)[number];

/** Which way a bot leans: a grid's or a rehearsal's side, a DCA's long, a Trend's sides, two legs' pair, a copy's — its leader's, either way. */
export type BotSide = 'long' | 'short' | 'both' | 'pair';

/**
 * Where a bot runs: Demo's paper book, this browser (a live bot runs while RXN is open in a tab of it) — or, once RXN
 * runs bots of its own, RXN's server, day and night. The page says it beside the bot's state.
 */
export type BotWhere = 'demo' | 'browser' | 'server';

/** Its rule in its own figures; the page says it in words. */
export type BotRule =
  | Readonly<{ kind: 'grid'; lower: number; upper: number; lines: number; follows: boolean }>
  | Readonly<{ kind: 'dca'; amountUsd: number; everyHours: number; dipShare: number | null }>
  /** A market maker: its order's dollars, its band, its volume so far and what $1 million of it cost (null before a fill). */
  | Readonly<{ kind: 'mm'; quoteUsd: number; lower: number; upper: number; volumeUsd: number; costPerMillion: number | null }>
  | Readonly<{ kind: 'trend'; mode: string; lookback: number; frame: string }>
  | Readonly<{ kind: 'earnings'; action: string }>
  | Readonly<{ kind: 'legs'; other: string }>
  | Readonly<{ kind: 'copy'; leader: string }>;

export type BoardLine = Readonly<{
  id: string;
  type: BotType;
  /** What its own store knows it by: a grid's or a Demo bot's market, an autopilot run's or a copy's id. */
  ref: string;
  /** The venue's name, and as a person reads it. */
  coin: string;
  market: string;
  side: BotSide;
  /** Its leverage, where it has one of its own: a copy's is its leader's, market by market. */
  leverage: number | null;
  rule: BotRule;
  /** `starting` — a bot of RXN's server whose start has not set its leverage yet. */
  state: 'running' | 'paused' | 'stopping' | 'starting';
  /** A grid whose market's mark is now outside its range: it waits for the price, or moves its range to it. */
  outside: boolean;
  where: BotWhere;
  startedAt: number;
  inUsd: number;
  maxLossUsd: number;
  /**
   * Its result now in three numbers (`resultParts`): whole (`net`), what it closed — a grid's pairs, the other bots'
   * trades, after every fee and with funding — and what its open position would make or lose at the mark.
   */
  net: number;
  realised: number;
  unrealised: number;
  /** What it made in its window, and that as a share of the money in it. */
  profit: number;
  share: number;
  points: readonly (readonly [number, number])[];
  sinceStart: boolean;
  runs: Readonly<{ days: number; hours: number; minutes: number }>;
}>;

export type BoardInput = Readonly<{
  grids: Readonly<Record<string, PracticeGrid>>;
  bots: Readonly<Record<string, PracticeBot>>;
  /** The demo account's journal and what was cut from it. */
  ledger: readonly LedgerEntry[];
  carried: Carried;
  /** Each market's mark now. */
  marks: Readonly<Record<string, number | null | undefined>>;
  /**
   * Each bot's result now by its line's id (`grid:BTC`, `bot:HYPE`), as its own totals count it — whole, and of it what
   * its open position makes or loses at the mark: a grid's `gridTotals`, a DCA's or a Trend's `botTotals` at the mark —
   * handed in by the page, which runs Demo: this module keeps to plain figures: every bot that runs has one — a grid's,
   * a DCA's, a Trend's, Earnings Guard's (`guardTotals`) and two legs' (`legsTotals`). One missing is counted without its
   * position, never as nothing.
   */
  results: Readonly<Record<string, BotResult | undefined>>;
  /** Each market's own maximum leverage, where known: a grid's liquidation counts with it. */
  maxLeverage: Readonly<Record<string, number | undefined>>;
  /** One side's fee on a grid's order, as a fraction. */
  makerRate: number;
  now: number;
}>;

/** A bot's result now as its own totals count it: whole, and of it what its open position holds at the mark. */
export type BotResult = Readonly<{ net: number; unrealised: number }>;

/** Whether a grid's market is outside its range now: under its lowest line or over its highest. A mark not known is not. */
export function gridOutside(lower: number, upper: number, mark: number | null | undefined): boolean {
  return typeof mark === 'number' && mark > 0 && Number.isFinite(mark) && (mark < lower || mark > upper);
}

/** A coin as a person reads it: a HIP-3 market's own symbol, without its dex. */
export const marketName = (coin: string) => (coin.includes(':') ? coin.slice(coin.indexOf(':') + 1) : coin);

const num = (v: string | number | null | undefined) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

/** A grid's line: the grid's arithmetic for its result and its margin, the journal on its market for its seven days. */
function gridLine(g: PracticeGrid, input: BoardInput): BoardPart {
  const mark = input.marks[g.coin] ?? null;
  const result = input.results[`grid:${g.coin}`];
  const net = result?.net ?? g.realised + g.outside + g.funding - g.fees;
  const unrealised = result?.unrealised ?? 0;
  const preview = gridPreview(g.plan, { makerRate: input.makerRate, leverage: g.leverage, maxLeverage: input.maxLeverage[g.coin] ?? Math.max(g.leverage, 1), price: mark });
  const rows = input.ledger.filter((l) => l.coin === g.coin && l.t >= g.startedAt).map((l) => ({ t: l.t, pnl: num(l.realised) - num(l.fee) }));
  /* The journal kept every line since the grid began: nothing was cut, or its oldest line is no younger than the grid. */
  const oldest = input.ledger.length > 0 ? Math.min(...input.ledger.map((l) => l.t)) : Number.POSITIVE_INFINITY;
  const complete = input.carried.trades === 0 || oldest <= g.startedAt;
  const lines = g.plan.lines;
  const state = g.state === 'stopped' ? 'stopping' : g.state;
  return {
    line: {
      id: `grid:${g.coin}`,
      type: 'grid',
      ref: g.coin,
      coin: g.coin,
      market: marketName(g.coin),
      side: g.plan.side,
      leverage: g.leverage,
      rule: { kind: 'grid', lower: lines[0]!, upper: lines[lines.length - 1]!, lines: lines.length, follows: Boolean(g.follow) },
      state,
      outside: state === 'running' && gridOutside(lines[0]!, lines[lines.length - 1]!, mark),
      where: 'demo',
      startedAt: g.startedAt,
      inUsd: botInUsd({ kind: 'grid', marginUsd: preview.margin }),
      maxLossUsd: g.maxLoss,
      net,
      unrealised,
    },
    bot: { id: `grid:${g.coin}`, state, startedAt: g.startedAt, inUsd: botInUsd({ kind: 'grid', marginUsd: preview.margin }), maxLossUsd: g.maxLoss, net, unrealised, rows, complete },
  };
}

/** A bot's result now, as the page counted it with its own totals; without one, what it realised, funding and fees. */
const botResult = (b: PracticeBot, input: BoardInput): BotResult => input.results[`bot:${b.coin}`] ?? { net: b.realised + b.funding - b.fees, unrealised: 0 };

/** A bot's own leverage: DCA's, a Trend's, two legs'; Earnings Guard rehearses a position it does not size. */
function botLeverage(b: PracticeBot): number | null {
  switch (b.kind) {
    case 'dca':
      return b.leverage;
    case 'trend':
      return b.params.leverage;
    case 'earnings':
      return null;
    case 'legs':
      return b.params.leverage;
  }
}

/** The money a bot puts up at most, by the engine's count (`engine/bot-money.ts`). */
function botIn(b: PracticeBot): number {
  switch (b.kind) {
    case 'dca':
      return botInUsd({ kind: 'dca', params: b.params, leverage: b.leverage });
    case 'trend':
      return botInUsd({ kind: 'trend', maxNotionalUsd: b.params.maxNotionalUsd, leverage: b.params.leverage });
    case 'earnings':
      return botInUsd({ kind: 'earnings', backingUsd: b.rehearsal.backing });
    case 'legs':
      return botInUsd({ kind: 'legs', legUsd: b.params.usd, leverage: b.params.leverage });
  }
}

function botSide(b: PracticeBot): BotSide {
  switch (b.kind) {
    case 'dca':
      return 'long';
    case 'trend':
      return b.params.sides === 'long' || b.params.sides === 'short' ? b.params.sides : 'both';
    case 'earnings':
      return b.rehearsal.side;
    case 'legs':
      return 'pair';
  }
}

function botRule(b: PracticeBot): BotRule {
  switch (b.kind) {
    case 'dca':
      return { kind: 'dca', amountUsd: b.params.amountUsd, everyHours: b.params.everyHours, dipShare: b.params.dipSteps > 0 ? b.params.dipShare : null };
    case 'trend':
      return { kind: 'trend', mode: b.params.mode, lookback: b.params.lookback, frame: b.params.frame };
    case 'earnings':
      return { kind: 'earnings', action: b.params.action };
    case 'legs':
      return { kind: 'legs', other: marketName(b.other) };
  }
}

/** Every bot that runs, its line in the table and its figures for the tiles. Stopped ones are history: not here. */
export function boardOf(input: BoardInput): Readonly<{ lines: readonly BoardLine[]; tiles: BoardTiles }> {
  const parts: BoardPart[] = [];
  for (const g of Object.values(input.grids)) if (g.state !== 'stopped') parts.push(gridLine(g, input));
  for (const b of Object.values(input.bots)) {
    if (b.status === 'stopped') continue;
    const { net, unrealised } = botResult(b, input);
    const inUsd = botIn(b);
    const state = b.status;
    const rows = b.rows.map((r) => ({ t: r.time, pnl: r.pnl }));
    parts.push({
      line: { id: `bot:${b.coin}`, type: b.kind, ref: b.coin, coin: b.coin, market: marketName(b.coin), side: botSide(b), leverage: botLeverage(b), rule: botRule(b), state, outside: false, where: 'demo', startedAt: b.startedAt, inUsd, maxLossUsd: b.mandate.maxLossUsd, net, unrealised },
      bot: { id: `bot:${b.coin}`, state, startedAt: b.startedAt, inUsd, maxLossUsd: b.mandate.maxLossUsd, net, unrealised, rows, complete: true },
    });
  }
  return boardFrom(parts, input.now);
}

/** A bot's line before its window and its parts are counted, and its figures for the engine's board. */
export type BoardPart = Readonly<{ line: Omit<BoardLine, 'realised' | 'profit' | 'share' | 'points' | 'sinceStart' | 'runs'>; bot: BoardBot }>;

/** The table and the tiles from each bot's line and figures: in the page's order, each window counted by the engine. */
export function boardFrom(parts: readonly BoardPart[], now: number): Readonly<{ lines: readonly BoardLine[]; tiles: BoardTiles }> {
  const order = (type: BotType) => BOT_TYPES.indexOf(type);
  const sorted = [...parts].sort((a, b) => order(a.line.type) - order(b.line.type) || a.line.startedAt - b.line.startedAt);
  const lines = sorted.map(({ line, bot }): BoardLine => {
    const series = botSeries(bot, now, BOARD.windowMs);
    const parts = resultParts(line.net, line.unrealised);
    return { ...line, net: parts.total, realised: parts.realised, unrealised: parts.unrealised, profit: series.profit, share: shareOf(series.profit, line.inUsd), points: series.points, sinceStart: series.sinceStart, runs: runFor(line.startedAt, now) };
  });
  return { lines, tiles: boardTiles(sorted.map((p) => p.bot), now) };
}

/** How many lines each type has, for the filter: «All 4 · Grid 2 · DCA 1». Types with none are left out. */
export function typeCounts(lines: readonly BoardLine[]): readonly Readonly<{ type: BotType; count: number }>[] {
  return BOT_TYPES.map((type) => ({ type, count: lines.filter((l) => l.type === type).length })).filter((c) => c.count > 0);
}

/**
 * Whether a coin already has a bot of Demo: a grid, a bot on it, or two legs holding it. One coin holds one position on
 * Hyperliquid — and in Demo, as there — so a second bot on it waits for that one to stop (or, live, a sub-account).
 */
export function coinTaken(coin: string, grids: Readonly<Record<string, PracticeGrid>>, bots: Readonly<Record<string, PracticeBot>>): boolean {
  if (grids[coin] && grids[coin].state !== 'stopped') return true;
  return Object.values(bots).some((b) => b.status !== 'stopped' && (b.coin === coin || (b.kind === 'legs' && b.other === coin)));
}
