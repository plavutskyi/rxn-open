/**
 * The bots page's table and tiles with real money: every bot the account runs, said the same way as Demo's
 * (`board.ts`) — the grids this browser drives (`lib/trading/algo/grid-store.ts`), the autopilot's DCA and Trend runs
 * (`lib/pilot/store.ts`) and the copies of «Follow» (`lib/pilot/follow-store.ts`). TWAP and Chase are orders of the
 * ticket, not bots: they are not here. Earnings Guard and two legs run only in Demo so far: none of them is live.
 *
 * Every figure is the engine's or the bot's own: a grid's result is the grid's arithmetic (`gridNet`, `gridUnrealised`)
 * and its money its preview's margin; a run's result is what it realised (its fills' PnL less every fee, with its
 * funding) and what it holds by its own count at the mark (`engine/bot-money.ts` `heldResult`); a copy's is its own books,
 * open positions at the mark — each handed in by its own code, and each in its two parts: what it closed and what its
 * open position holds at the mark (a copy's books keep both). Seven days come from the runs' and the copies' own fills
 * and funding with their times; a live grid keeps no times of its fills, so a grid older than the window counts from its
 * start and the page says so — never a guess.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { botInUsd, heldResult } from '../../engine/bot-money.ts';
import type { BoardRow, BoardTiles } from '../../engine/bot-board.ts';
import type { DcaParams } from '../../engine/bots/dca.ts';
import type { TrendParams } from '../../engine/bots/trend.ts';
import { gridNet, gridPreview, gridUnrealised, type GridPlan, type GridSlot } from '../trading/algo/grid.ts';
import { boardFrom, gridOutside, marketName, type BoardLine, type BoardPart, type BotSide } from './board.ts';
import { serverBotPart, serverDcaPart, serverLive, serverMmPart, type ServerBotView, type ServerDcaView, type ServerMmView } from './server.ts';

/** A live grid as its store keeps it: the fields the board reads. */
export type LiveGridIn = Readonly<{
  coin: string;
  plan: GridPlan;
  slots: readonly GridSlot[];
  leverage: number;
  maxLoss: number;
  startedAt: number;
  state: 'running' | 'paused' | 'stopping' | 'stopped';
  realised: number;
  outside: number;
  funding: number;
  fees: number;
  follow?: unknown;
  /** Its key on the venue and the account it trades for, where the store hands them: a bot page's copy is bound by them. */
  key?: string;
  owner?: string;
}>;

/**
 * An autopilot run as its executor hands it (`components/pilot/Runner.tsx`): its rules, what it realised — its fills' PnL
 * less every fee, with its funding (`runMoney`) — what it holds by its own count (`heldByRun`) and its realised rows with
 * their times (`runRows`).
 */
export type LiveRunIn = Readonly<{
  runId: string;
  bot: 'dca' | 'trend';
  coin: string;
  params: DcaParams | TrendParams;
  leverage: number;
  status: 'running' | 'paused' | 'stopping' | 'stopped';
  startedAt: number;
  maxLossUsd: number;
  realised: number;
  held: Readonly<{ coins: number; entry: number | null }>;
  rows: readonly BoardRow[];
}>;

/** A copy as «Follow» hands it: its run's times, its card's figures (`followCardOf`) and its realised rows. */
export type LiveCopyIn = Readonly<{
  runId: string;
  leader: string;
  name: string | null;
  status: 'running' | 'stopped';
  /** Its exits still going out after it ended: it is stopping, not stopped. */
  closing: boolean;
  startedAt: number;
  coins: readonly string[];
  budgetUsd: number;
  maxLossUsd: number;
  /** After every fee and the funding, with what is open at the mark, as its own books count it. */
  netUsd: number;
  /** Of it, what it closed: after every fee, with the funding — the rest is what is open at the mark. */
  realisedUsd: number;
  rows: readonly BoardRow[];
}>;

export type LiveBoardInput = Readonly<{
  grids: readonly LiveGridIn[];
  runs: readonly LiveRunIn[];
  copies: readonly LiveCopyIn[];
  /** The account's bots on RXN's server (`GET /api/bots`): 24/7, whatever this browser does. */
  servers?: readonly ServerBotView[];
  /** The account's DCAs on RXN's server. */
  serverDcas?: readonly ServerDcaView[];
  /** The account's market makers on RXN's server. */
  serverMms?: readonly ServerMmView[];
  marks: Readonly<Record<string, number | null | undefined>>;
  maxLeverage: Readonly<Record<string, number | undefined>>;
  /** One side's fee on a grid's order, as a fraction: what its margin is counted with. */
  makerRate: number;
  now: number;
}>;

/** A leader as a person reads them: the agent's name, or the account's first and last characters. */
export const leaderName = (name: string | null, leader: string): string => (name && name.trim() !== '' ? name.trim() : leader.length > 10 ? `${leader.slice(0, 6)}…${leader.slice(-4)}` : leader);

function gridPart(g: LiveGridIn, input: LiveBoardInput): BoardPart {
  const mark = input.marks[g.coin] ?? null;
  const unrealised = gridUnrealised(g.plan, g.slots, mark);
  const net = gridNet({ realised: g.realised + g.outside, unrealised, funding: g.funding, fees: g.fees });
  const preview = gridPreview(g.plan, { makerRate: input.makerRate, leverage: g.leverage, maxLeverage: input.maxLeverage[g.coin] ?? Math.max(g.leverage, 1), price: mark });
  const inUsd = botInUsd({ kind: 'grid', marginUsd: preview.margin });
  const state = g.state === 'stopped' ? 'stopping' : g.state;
  const lines = g.plan.lines;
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
      where: 'browser',
      startedAt: g.startedAt,
      inUsd,
      maxLossUsd: g.maxLoss,
      net,
      unrealised,
    },
    /* No times of its fills here: its window counts from its start once it is older than the window. */
    bot: { id: `grid:${g.coin}`, state, startedAt: g.startedAt, inUsd, maxLossUsd: g.maxLoss, net, unrealised, rows: [], complete: false },
  };
}

function runSide(r: LiveRunIn): BotSide {
  if (r.bot === 'dca') return 'long';
  const sides = (r.params as TrendParams).sides;
  return sides === 'long' || sides === 'short' ? sides : 'both';
}

function runPart(r: LiveRunIn, input: LiveBoardInput): BoardPart {
  const mark = input.marks[r.coin] ?? null;
  /* What it realised is after every fee and with its funding already; its position at the mark beside it. */
  const { net, unrealised } = heldResult({ realised: r.realised, funding: 0, fees: 0, held: [{ coins: r.held.coins, entry: r.held.entry, mark }] });
  const inUsd = r.bot === 'dca' ? botInUsd({ kind: 'dca', params: r.params as DcaParams, leverage: r.leverage }) : botInUsd({ kind: 'trend', maxNotionalUsd: (r.params as TrendParams).maxNotionalUsd, leverage: (r.params as TrendParams).leverage });
  const rule: BoardLine['rule'] =
    r.bot === 'dca'
      ? { kind: 'dca', amountUsd: (r.params as DcaParams).amountUsd, everyHours: (r.params as DcaParams).everyHours, dipShare: (r.params as DcaParams).dipSteps > 0 ? (r.params as DcaParams).dipShare : null }
      : { kind: 'trend', mode: (r.params as TrendParams).mode, lookback: (r.params as TrendParams).lookback, frame: (r.params as TrendParams).frame };
  const state = r.status === 'stopped' ? 'stopping' : r.status;
  const id = `${r.bot}:${r.runId}`;
  return {
    line: { id, type: r.bot, ref: r.runId, coin: r.coin, market: marketName(r.coin), side: runSide(r), leverage: r.bot === 'dca' ? r.leverage : (r.params as TrendParams).leverage, rule, state, outside: false, where: 'browser', startedAt: r.startedAt, inUsd, maxLossUsd: r.maxLossUsd, net, unrealised },
    bot: { id, state, startedAt: r.startedAt, inUsd, maxLossUsd: r.maxLossUsd, net, unrealised, rows: r.rows, complete: true },
  };
}

function copyPart(c: LiveCopyIn): BoardPart {
  const inUsd = botInUsd({ kind: 'copy', budgetUsd: c.budgetUsd });
  const state = c.status === 'running' && !c.closing ? 'running' : 'stopping';
  const id = `copy:${c.runId}`;
  const coin = c.coins[0] ?? '';
  const unrealised = c.netUsd - c.realisedUsd;
  return {
    line: { id, type: 'copy', ref: c.runId, coin, market: c.coins.length > 0 ? c.coins.map(marketName).join(' · ') : '—', side: 'both', leverage: null, rule: { kind: 'copy', leader: leaderName(c.name, c.leader) }, state, outside: false, where: 'browser', startedAt: c.startedAt, inUsd, maxLossUsd: c.maxLossUsd, net: c.netUsd, unrealised },
    bot: { id, state, startedAt: c.startedAt, inUsd, maxLossUsd: c.maxLossUsd, net: c.netUsd, unrealised, rows: c.rows, complete: true },
  };
}

/**
 * Every live bot that runs — or whose stop is on its way — its line in the table and its figures for the tiles. A grid
 * over, a run stopped, a copy stopped with nothing left to close: history, not here. Runs in shadow are paper: the
 * executor never hands them.
 */
export function liveBoardOf(input: LiveBoardInput): Readonly<{ lines: readonly BoardLine[]; tiles: BoardTiles }> {
  const parts: BoardPart[] = [];
  for (const g of input.grids) if (g.state !== 'stopped') parts.push(gridPart(g, input));
  for (const r of input.runs) if (r.status !== 'stopped') parts.push(runPart(r, input));
  for (const c of input.copies) if (c.status === 'running' || c.closing) parts.push(copyPart(c));
  for (const b of input.servers ?? []) if (serverLive(b)) parts.push(serverBotPart(b, input));
  for (const d of input.serverDcas ?? []) if (serverLive(d)) parts.push(serverDcaPart(d, input));
  for (const m of input.serverMms ?? []) if (serverLive(m)) parts.push(serverMmPart(m, input));
  return boardFrom(parts, input.now);
}

/** Whether a coin already has a live bot: a grid not over, a run, or a copy holding or trading it. */
export function liveCoinTaken(coin: string, input: Pick<LiveBoardInput, 'grids' | 'runs' | 'copies' | 'servers' | 'serverDcas' | 'serverMms'>): boolean {
  if (input.grids.some((g) => g.coin === coin && g.state !== 'stopped')) return true;
  if ((input.servers ?? []).some((b) => b.coin === coin && serverLive(b))) return true;
  if ((input.serverDcas ?? []).some((d) => d.coin === coin && serverLive(d))) return true;
  if ((input.serverMms ?? []).some((m) => m.coin === coin && serverLive(m))) return true;
  if (input.runs.some((r) => r.coin === coin && r.status !== 'stopped')) return true;
  return input.copies.some((c) => (c.status === 'running' || c.closing) && c.coins.includes(coin));
}
