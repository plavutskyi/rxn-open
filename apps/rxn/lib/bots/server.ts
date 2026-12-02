/**
 * RXN's bots on RXN's server as the bots' pages say them — «24/7»: whether the new grid offers it,
 * the grid as the server would take it (its market, 2× at most, a loss of $100 at most, its worst case under that), the
 * steps of a start (the server's key, its approval in the wallet, the signed start), a server bot on the board, the words
 * a person signs, and the way out (every bot stopped, the key deleted on the server, then turned off on Hyperliquid).
 *
 * The rules are the engine's (`engine/server-bots.ts`) and the server checks every one of them again: the page says them
 * before it asks the wallet for anything, so nobody signs what the server would refuse. A bot's figures are the grid's own
 * arithmetic (`gridUnrealised`, `gridNet`, `gridPreview`), from the plan and slots the server reads out (`GET /api/bots`).
 *
 * Pure: no wallet, no network, no clock but the one handed in. Relative imports only: `node --test` imports this module
 * directly. The server's own code (`lib/bots-server/`) is never reached from here (`tests/door.test.mjs`): its answer's
 * shape is said again below and checked field by field (`serverReadOf`).
 */

import { botInUsd } from '../../engine/bot-money.ts';
import { mmNet, mmUnrealised } from '../../engine/bots/mm.ts';
import {
  gapReserveUsd,
  isServerMarket,
  SERVER_AGENT_DAY_CHOICES,
  SERVER_AGENT_DAYS,
  SERVER_AGENT_END_MARGIN_MS,
  SERVER_LIMITS,
  SERVER_MARKETS,
  SERVER_REQUEST_TTL_MS,
  dcaTermsOf,
  mmTermsOf,
  serverBotRefusal,
  serverRequestTerms,
  type ServerDcaTerms,
  type ServerGridTerms,
  type ServerMmTerms,
  type ServerNetwork,
  type ServerRefusalCode,
  type ServerRequest,
  type ServerRequestOp,
} from '../../engine/server-bots.ts';
import { gridNet, gridPreview, gridUnrealised, type GridPlan, type GridSlot, type GridSpacing } from '../trading/algo/grid.ts';
import { gridOutside, marketName, type BoardPart } from './board.ts';
import { NEW_GRID_PATH } from './paths.ts';

export { SERVER_AGENT_DAY_CHOICES, SERVER_AGENT_DAYS, SERVER_LIMITS, SERVER_MARKETS };

/**
 * How the deployment stands (`server-mode.ts`, read on the server per request): `on` — the server takes starts;
 * `out` — it holds keys but is switched off (`RXN_BOTS_SERVER`, `RXN_PAUSED`): its bots are shown with their ways out
 * only (pause, stop, turn off); `off` — nothing of it here, the pages as they were.
 */
export type ServerMode = 'on' | 'out' | 'off';

/* ------------------------------------------------------------ the read -- */

/** A bot as `GET /api/bots` says it (`lib/bots-server/model.ts` `BotView`). */
export type ServerBotView = Readonly<{
  id: string;
  coin: string;
  side: 'long' | 'short';
  /** `stopping` — its end is written down and its orders are still coming off Hyperliquid: still on the board. */
  state: 'running' | 'paused' | 'stopping' | 'stopped';
  /** `START` — its start has not set its leverage yet: it is starting, and nothing but a stop is asked of it. */
  paused: 'HAND' | 'SWITCH' | 'START' | null;
  end: string | null;
  words: string | null;
  terms: ServerGridTerms;
  stopLine: number;
  maxLossUsd: number;
  plan: GridPlan;
  slots: readonly GridSlot[];
  leverage: number;
  notionalUsd: number;
  worstUsd: number;
  startedAt: number;
  endedAt: number | null;
  stepAt: number;
  resting: number;
  stopResting: boolean;
  pairs: number;
  fills: number;
  realised: number;
  fees: number;
  funding: number;
}>;

/**
 * A DCA the server runs, as `GET /api/bots` says it (`kind: 'dca'`): its signed terms and how far its run is —
 * buys done, bought, skipped above its cap, when the next is due, what it holds by its own count and at what cost. Long,
 * 1×. Listed apart from the grids (`ServerRead.dcas`): every grid's reading stays as it was.
 */
export type ServerDcaView = Readonly<{
  id: string;
  coin: string;
  state: 'running' | 'paused' | 'stopping' | 'stopped';
  paused: 'HAND' | 'SWITCH' | 'START' | null;
  end: string | null;
  words: string | null;
  dca: ServerDcaTerms;
  stopLine: number;
  maxLossUsd: number;
  notionalUsd: number;
  worstUsd: number;
  startedAt: number;
  endedAt: number | null;
  stepAt: number;
  resting: number;
  stopResting: boolean;
  fills: number;
  realised: number;
  fees: number;
  funding: number;
  run: Readonly<{ done: number; bought: number; skipped: number; buys: number; nextAt: number; coins: number; cost: number; first: number | null; dipsDone: readonly number[]; endsAt: number }>;
}>;

/**
 * A market maker the server runs, as `GET /api/bots` says it (`kind: 'mm'`): its signed terms, the side it is on,
 * what it holds and at what cost, its volume and its fees apart — Hyperliquid's (less rebates) and RXN's — and what $1
 * million of its volume cost, counted from its fills. Listed apart from the grids and the DCAs (`ServerRead.mms`).
 */
export type ServerMmView = Readonly<{
  id: string;
  coin: string;
  side: 'long' | 'short';
  state: 'running' | 'paused' | 'stopping' | 'stopped';
  paused: 'HAND' | 'SWITCH' | 'START' | null;
  end: string | null;
  words: string | null;
  mm: ServerMmTerms;
  stopLine: number;
  maxLossUsd: number;
  leverage: number;
  notionalUsd: number;
  worstUsd: number;
  startedAt: number;
  endedAt: number | null;
  stepAt: number;
  resting: number;
  stopResting: boolean;
  fills: number;
  realised: number;
  fees: number;
  funding: number;
  run: Readonly<{ pos: number; cost: number; volume: number; exchangeFees: number; builderFees: number; costPerMillion: number | null; pausedUntil: number | null }>;
}>;

export type ServerKeyView = Readonly<{ agent: string; validUntil: number | null }>;

export type ServerRead = Readonly<{
  /** The server takes starts now (its switch and the deployment's trading switch). */
  open: boolean;
  /**
   * The closed beta (`RXN_BOTS_ALLOW`): true — open to everyone; null — the server does not say who is in it to an unsigned
   * read (it would tell anyone who is): the page offers 24/7 and the signed request's answer says (`BETA`); false — not.
   */
  beta: boolean | null;
  network: ServerNetwork;
  key: ServerKeyView | null;
  bots: readonly ServerBotView[];
  /** The account's DCAs on the server: beside the grids, never among them. */
  dcas: readonly ServerDcaView[];
  /** The account's market makers on the server: beside the others, never among them. */
  mms: readonly ServerMmView[];
  /** The server's total now, dollars (`RXN_BOTS_MAX_TOTAL_USD`, never above the code's). */
  totalCapUsd: number;
}>;

const rec = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const ADDRESS = /^0x[0-9a-f]{40}$/;

function planOf(v: unknown): GridPlan | null {
  const p = rec(v);
  if (!p || (p.side !== 'long' && p.side !== 'short') || !Array.isArray(p.lines) || p.lines.length < 2 || !p.lines.every(fin)) return null;
  if (![p.size, p.cap, p.szDecimals, p.stopBelow, p.stopAbove].every(fin)) return null;
  return p as unknown as GridPlan;
}

function botOf(v: unknown): ServerBotView | null {
  const b = rec(v);
  if (!b || typeof b.id !== 'string' || !/^[0-9a-f]{6}$/.test(b.id) || typeof b.coin !== 'string') return null;
  if (b.state !== 'running' && b.state !== 'paused' && b.state !== 'stopping' && b.state !== 'stopped') return null;
  const plan = planOf(b.plan);
  const terms = rec(b.terms);
  if (!plan || !terms || !Array.isArray(b.slots) || b.slots.length !== plan.lines.length - 1) return null;
  if (![b.maxLossUsd, b.leverage, b.startedAt, b.realised, b.fees, b.funding].every(fin)) return null;
  return {
    id: b.id,
    coin: b.coin,
    side: plan.side,
    state: b.state,
    paused: b.paused === 'HAND' || b.paused === 'SWITCH' || b.paused === 'START' ? b.paused : null,
    end: typeof b.end === 'string' ? b.end : null,
    words: typeof b.words === 'string' ? b.words : null,
    terms: terms as unknown as ServerGridTerms,
    stopLine: fin(b.stopLine) ? b.stopLine : plan.side === 'long' ? plan.stopBelow : plan.stopAbove,
    maxLossUsd: b.maxLossUsd as number,
    plan,
    slots: b.slots as GridSlot[],
    leverage: b.leverage as number,
    notionalUsd: fin(b.notionalUsd) ? b.notionalUsd : 0,
    worstUsd: fin(b.worstUsd) ? b.worstUsd : 0,
    startedAt: b.startedAt as number,
    endedAt: fin(b.endedAt) ? b.endedAt : null,
    stepAt: fin(b.stepAt) ? b.stepAt : (b.startedAt as number),
    resting: fin(b.resting) ? b.resting : 0,
    stopResting: b.stopResting === true,
    pairs: fin(b.pairs) ? b.pairs : 0,
    fills: fin(b.fills) ? b.fills : 0,
    realised: b.realised as number,
    fees: b.fees as number,
    funding: b.funding as number,
  };
}

/** A DCA as the server says it (`kind: 'dca'`), or null when it is not whole. */
export function dcaOf(v: unknown): ServerDcaView | null {
  const b = rec(v);
  if (!b || b.kind !== 'dca' || typeof b.id !== 'string' || !/^[0-9a-f]{6}$/.test(b.id) || typeof b.coin !== 'string') return null;
  if (b.state !== 'running' && b.state !== 'paused' && b.state !== 'stopping' && b.state !== 'stopped') return null;
  const dca = dcaTermsOf(b.dca);
  const r = rec(b.run);
  if (!dca || !r || ![b.stopLine, b.maxLossUsd, b.startedAt, b.realised, b.fees, b.funding].every(fin)) return null;
  if (![r.done, r.bought, r.skipped, r.buys, r.nextAt, r.coins, r.cost, r.endsAt].every(fin) || !Array.isArray(r.dipsDone) || !r.dipsDone.every(fin)) return null;
  return {
    id: b.id,
    coin: b.coin,
    state: b.state,
    paused: b.paused === 'HAND' || b.paused === 'SWITCH' || b.paused === 'START' ? b.paused : null,
    end: typeof b.end === 'string' ? b.end : null,
    words: typeof b.words === 'string' ? b.words : null,
    dca,
    stopLine: b.stopLine as number,
    maxLossUsd: b.maxLossUsd as number,
    notionalUsd: fin(b.notionalUsd) ? b.notionalUsd : 0,
    worstUsd: fin(b.worstUsd) ? b.worstUsd : 0,
    startedAt: b.startedAt as number,
    endedAt: fin(b.endedAt) ? b.endedAt : null,
    stepAt: fin(b.stepAt) ? b.stepAt : (b.startedAt as number),
    resting: fin(b.resting) ? b.resting : 0,
    stopResting: b.stopResting === true,
    fills: fin(b.fills) ? b.fills : 0,
    realised: b.realised as number,
    fees: b.fees as number,
    funding: b.funding as number,
    run: {
      done: r.done as number,
      bought: r.bought as number,
      skipped: r.skipped as number,
      buys: r.buys as number,
      nextAt: r.nextAt as number,
      coins: r.coins as number,
      cost: r.cost as number,
      first: fin(r.first) ? r.first : null,
      dipsDone: r.dipsDone as number[],
      endsAt: r.endsAt as number,
    },
  };
}

/** A market maker as the server says it (`kind: 'mm'`), or null when it is not whole. */
export function mmOf(v: unknown): ServerMmView | null {
  const b = rec(v);
  if (!b || b.kind !== 'mm' || typeof b.id !== 'string' || !/^[0-9a-f]{6}$/.test(b.id) || typeof b.coin !== 'string') return null;
  if (b.state !== 'running' && b.state !== 'paused' && b.state !== 'stopping' && b.state !== 'stopped') return null;
  const mm = mmTermsOf(b.mm);
  const r = rec(b.run);
  if (!mm || !r || (b.side !== 'long' && b.side !== 'short') || ![b.stopLine, b.maxLossUsd, b.leverage, b.startedAt, b.realised, b.fees, b.funding].every(fin)) return null;
  if (![r.pos, r.cost, r.volume, r.exchangeFees, r.builderFees].every(fin)) return null;
  return {
    id: b.id,
    coin: b.coin,
    side: b.side,
    state: b.state,
    paused: b.paused === 'HAND' || b.paused === 'SWITCH' || b.paused === 'START' ? b.paused : null,
    end: typeof b.end === 'string' ? b.end : null,
    words: typeof b.words === 'string' ? b.words : null,
    mm,
    stopLine: b.stopLine as number,
    maxLossUsd: b.maxLossUsd as number,
    leverage: b.leverage as number,
    notionalUsd: fin(b.notionalUsd) ? b.notionalUsd : 0,
    worstUsd: fin(b.worstUsd) ? b.worstUsd : 0,
    startedAt: b.startedAt as number,
    endedAt: fin(b.endedAt) ? b.endedAt : null,
    stepAt: fin(b.stepAt) ? b.stepAt : (b.startedAt as number),
    resting: fin(b.resting) ? b.resting : 0,
    stopResting: b.stopResting === true,
    fills: fin(b.fills) ? b.fills : 0,
    realised: b.realised as number,
    fees: b.fees as number,
    funding: b.funding as number,
    run: {
      pos: r.pos as number,
      cost: r.cost as number,
      volume: r.volume as number,
      exchangeFees: r.exchangeFees as number,
      builderFees: r.builderFees as number,
      costPerMillion: fin(r.costPerMillion) ? r.costPerMillion : null,
      pausedUntil: fin(r.pausedUntil) ? r.pausedUntil : null,
    },
  };
}

/** The server's answer to `GET /api/bots?account=` as the page reads it — or null when it is not one. */
export function serverReadOf(body: unknown): ServerRead | null {
  const b = rec(body);
  if (!b || typeof b.open !== 'boolean' || (b.network !== 'mainnet' && b.network !== 'testnet') || !Array.isArray(b.bots)) return null;
  const k = rec(b.key);
  const key = k && typeof k.agent === 'string' && ADDRESS.test(k.agent) ? { agent: k.agent, validUntil: fin(k.validUntil) ? k.validUntil : null } : null;
  const limits = rec(b.limits);
  return {
    open: b.open,
    beta: b.beta === true ? true : b.beta === null ? null : false,
    network: b.network,
    key,
    /* A grid has no kind, or `grid`; a DCA says `dca`, a market maker `mm` — each read by its own reader. */
    bots: b.bots.filter((x) => rec(x)?.kind !== 'dca' && rec(x)?.kind !== 'mm').map(botOf).filter((x): x is ServerBotView => x !== null),
    dcas: b.bots.map(dcaOf).filter((x): x is ServerDcaView => x !== null),
    mms: b.bots.map(mmOf).filter((x): x is ServerMmView => x !== null),
    totalCapUsd: fin(limits?.totalNotionalUsd) ? Math.min(limits.totalNotionalUsd, SERVER_LIMITS.totalNotionalUsd) : SERVER_LIMITS.totalNotionalUsd,
  };
}

/** A bot the server still runs, holds paused or is stopping: on the board. A stopped one is history. */
export const serverLive = (b: Pick<ServerBotView, 'state'>): boolean => b.state !== 'stopped';

/** Whether the new grid offers «24/7 on RXN»: the server takes starts, the account is in its beta, and money is real. */
export function serverOffered(mode: ServerMode, read: ServerRead | null, demo: boolean): boolean {
  return mode === 'on' && !demo && read !== null && read.open && read.beta !== false;
}

/**
 * Whether the account's key on the server is approved long enough to start a bot: an hour past the margin in which the
 * server ends its bots before the approval does (`SERVER_AGENT_END_MARGIN_MS`) — as the server itself asks
 * (`http.ts` `approvedKey`). A key never read back from Hyperliquid (`validUntil` null) is not.
 */
export function keyReady(key: ServerKeyView | null, now: number): boolean {
  return key !== null && key.validUntil !== null && key.validUntil - now >= SERVER_AGENT_END_MARGIN_MS + 3_600_000;
}

/** When an approval asked now ends: the days chosen (7 or 30), in milliseconds. */
export function approvalEnd(now: number, days: number): number {
  const d = (SERVER_AGENT_DAY_CHOICES as readonly number[]).includes(days) ? days : SERVER_AGENT_DAYS;
  return now + d * 86_400_000;
}

/* ------------------------------------------------- the grid for 24/7 -- */

/** Why the server would not take this grid, in the page's words: the market, the leverage, the loss, the size, the account's bots. */
export type ServerGridProblem = 'MARKET' | 'LEVERAGE' | 'LOSS' | 'WORST' | 'NOTIONAL' | 'ACCOUNT_BOTS' | 'TOTAL' | 'GRID';

export type ServerGridInput = Readonly<{
  coin: string;
  side: 'long' | 'short';
  spacing: GridSpacing;
  /** The grid's plan as the screen lays it out; null — the screen's own problem stands. */
  plan: GridPlan | null;
  perOrderUsd: number;
  leverage: number;
  /** Its worst case and largest position by its own arithmetic (`gridPreview().worst`, `.maxValue`). */
  worstUsd: number | null;
  notionalUsd: number | null;
  /** The person's own stop, dollars; null — none typed: the server's loss limit is laid over the worst case. */
  ownLossUsd: number | null;
  /** The account's live bots on the server now (a change: without the one changed). */
  accountBots: number;
  totalCapUsd: number;
}>;

export type ServerGrid = Readonly<{
  /** What the person signs and the server builds the bot from; null while there is a problem. */
  terms: ServerGridTerms | null;
  problem: ServerGridProblem | null;
  /** Its worst case with the reserve for a gap past the stop: what the $100 is held against. */
  worstUsd: number | null;
  /** The loss limit it goes with. */
  lossUsd: number | null;
}>;

/**
 * The share above its worst case a grid's loss limit goes with when the person typed none: the server counts the worst
 * case again at the price of its own moment, a hair away from the page's — the limit keeps above it.
 */
export const LOSS_ROOM = 0.1;

const cents = (usd: number) => Math.ceil(usd * 100 - 1e-6) / 100;

/**
 * The screen's grid as the server would take it for 24/7: its market on the list (BTC, ETH, SOL, HYPE), 2× at most, a
 * loss limit of $100 at most with its worst case and a gap's reserve under it, its size at most 20 × that limit, the
 * account's bots. The loss limit is the person's own stop when they typed one; else its worst case with `LOSS_ROOM`
 * over it and at least a twentieth of its largest position, $100 at most. The engine's own refusal (`serverBotRefusal`) — the market's facts now are the server's to read
 * at the start, so they are not asked here.
 */
export function serverGridOf(input: ServerGridInput): ServerGrid {
  const none = (problem: ServerGridProblem, worstUsd: number | null = null, lossUsd: number | null = null): ServerGrid => ({ terms: null, problem, worstUsd, lossUsd });
  if (!isServerMarket(input.coin)) return none('MARKET');
  if (!Number.isInteger(input.leverage) || input.leverage < 1 || input.leverage > SERVER_LIMITS.maxLeverage) return none('LEVERAGE');
  if (!input.plan || input.worstUsd === null || input.notionalUsd === null) return none('GRID');
  const worst = cents(input.worstUsd + gapReserveUsd(input.notionalUsd));
  /* No stop of the person's own: over its worst case by `LOSS_ROOM`, and at least a twentieth of its largest position (a
     bot holds at most 20 × its loss limit) — $100 at most. */
  const loss = input.ownLossUsd !== null ? input.ownLossUsd : Math.min(SERVER_LIMITS.maxLossUsd, Math.max(0.01, cents(worst * (1 + LOSS_ROOM)), cents(input.notionalUsd / SERVER_LIMITS.notionalPerLoss)));
  const refusal = serverBotRefusal({
    coin: input.coin,
    /* The market's facts are the server's to read at the start (mainnet's list on the facts now): here, the rest. */
    network: 'testnet',
    facts: null,
    leverage: input.leverage,
    maxLossUsd: loss,
    worstUsd: input.worstUsd,
    notionalUsd: input.notionalUsd,
    othersNotionalUsd: 0,
    totalCapUsd: input.totalCapUsd,
    accountBots: input.accountBots,
    serverBots: 0,
  });
  if (refusal) return none(problemOf(refusal.code), worst, loss);
  const lines = input.plan.lines;
  return {
    terms: { coin: input.coin, side: input.side, lower: lines[0]!, upper: lines[lines.length - 1]!, lines: lines.length, spacing: input.spacing, perOrderUsd: input.perOrderUsd, leverage: input.leverage, maxLossUsd: loss },
    problem: null,
    worstUsd: worst,
    lossUsd: loss,
  };
}

function problemOf(code: ServerRefusalCode): ServerGridProblem {
  switch (code) {
    case 'MARKET':
    case 'MARKET_UNREAD':
    case 'MARKET_FACTS':
      return 'MARKET';
    case 'LEVERAGE':
    case 'LOSS':
    case 'WORST':
    case 'NOTIONAL':
    case 'ACCOUNT_BOTS':
    case 'TOTAL':
      return code;
    case 'SERVER_BOTS':
      return 'TOTAL';
  }
}

/** The leverages a 24/7 grid may take of those the screen offers: 2× at most. */
export const serverLeverageOk = (leverage: number): boolean => leverage >= 1 && leverage <= SERVER_LIMITS.maxLeverage;

/* ------------------------------------------------------------ the steps -- */

/** A start's steps: the server makes its key; the wallet approves it on Hyperliquid; the wallet signs the grid and it starts. */
export const START_STEPS = ['key', 'approve', 'start'] as const;
export type StartStep = (typeof START_STEPS)[number];
/** The way out's steps: each bot stopped; the key deleted on the server; the key turned off on Hyperliquid. */
export const OFF_STEPS = ['stop', 'revoke', 'hl'] as const;
export type OffStep = (typeof OFF_STEPS)[number];

/** `skip` — not needed (the key is there, or approved); `doing` — asked of the wallet or the server now. */
export type StepState = 'todo' | 'skip' | 'doing' | 'done' | 'failed';
export type Steps<S extends string> = Readonly<Record<S, StepState>>;

/**
 * A start's steps as the account's key stands: no key — all three; a key not approved (or ending within the server's
 * margin and an hour) — its approval and the start; approved — the start alone. A change of a bot — the change alone.
 */
export function startSteps(key: ServerKeyView | null, now: number, op: 'start' | 'change' = 'start'): Steps<StartStep> {
  if (op === 'change') return { key: 'skip', approve: 'skip', start: 'todo' };
  return { key: key ? 'skip' : 'todo', approve: keyReady(key, now) ? 'skip' : 'todo', start: 'todo' };
}

/** The way out's steps: the bots' stops only when one is live; the key's deletion on the server and on Hyperliquid always. */
export function offSteps(liveBots: number, keyOnServer: boolean): Steps<OffStep> {
  return { stop: liveBots > 0 ? 'todo' : 'skip', revoke: keyOnServer ? 'todo' : 'skip', hl: 'todo' };
}

/**
 * One step moved: the step asked now is `doing`, then `done` or `failed` — as the run itself says it, whatever the page
 * guessed before it began (a key the page did not know of, or one deleted meanwhile).
 */
export function stepTo<S extends string>(steps: Steps<S>, step: S, state: Exclude<StepState, 'skip' | 'todo'>): Steps<S> {
  return { ...steps, [step]: state };
}

/** A run that went through: each step it did not need to ask is skipped — the server's own read is newer than the page's. */
export function finishSteps<S extends string>(steps: Steps<S>): Steps<S> {
  const out = { ...steps } as Record<S, StepState>;
  for (const k of Object.keys(out) as S[]) if (out[k] === 'todo') out[k] = 'skip';
  return out;
}

/** The steps as a try again finds them: what failed or was cut off is to do again; what is done stays done. */
export function retrySteps<S extends string>(steps: Steps<S>): Steps<S> {
  const out = { ...steps } as Record<S, StepState>;
  for (const k of Object.keys(out) as S[]) if (out[k] === 'failed' || out[k] === 'doing') out[k] = 'todo';
  return out;
}

/** The step to do next, in order; null — every step done or skipped. */
export function nextStep<S extends string>(steps: Steps<S>, order: readonly S[]): S | null {
  return order.find((s) => steps[s] === 'todo' || steps[s] === 'failed' || steps[s] === 'doing') ?? null;
}

/** Whether a run of steps is over: each done or skipped. */
export function stepsDone<S extends string>(steps: Steps<S>, order: readonly S[]): boolean {
  return order.every((s) => steps[s] === 'done' || steps[s] === 'skip');
}

/* ------------------------------------------------------- the signed words -- */

/** A signature is asked for four and a half minutes: the server takes five at most, and a wallet's clock may be behind. */
export const REQUEST_MS = SERVER_REQUEST_TTL_MS - 30_000;

/**
 * The words a person's wallet signs for the server (`engine/server-bots.ts` `serverRequestTypedData`): the account, the
 * network, the site, what is asked, the bot, its terms written by the engine, a nonce taken once, and the times.
 */
export function serverRequestOf(input: Readonly<{ account: string; network: ServerNetwork; host: string; op: ServerRequestOp; bot?: string; grid?: ServerGridTerms | null; dca?: ServerDcaTerms | null; mm?: ServerMmTerms | null; close?: boolean; replace?: boolean; nonce: string; now: number; chainId: number }>): ServerRequest {
  return {
    account: input.account.toLowerCase(),
    network: input.network,
    host: input.host,
    op: input.op,
    bot: input.bot ?? '',
    terms: serverRequestTerms(input.op, { grid: input.grid ?? null, dca: input.dca ?? null, mm: input.mm ?? null, close: input.close === true, replace: input.replace === true }),
    nonce: input.nonce.toLowerCase(),
    issuedAt: input.now,
    expiresAt: input.now + REQUEST_MS,
    chainId: input.chainId,
  };
}

/** The body `POST /api/bots` takes: the words, their signature, and what they carry. */
export function serverBodyOf(request: ServerRequest, signature: string, extras: Readonly<{ grid?: ServerGridTerms | null; dca?: ServerDcaTerms | null; mm?: ServerMmTerms | null; close?: boolean; replace?: boolean }> = {}): Readonly<Record<string, unknown>> {
  return { request, signature, ...(extras.grid ? { grid: extras.grid } : {}), ...(extras.dca ? { dca: extras.dca } : {}), ...(extras.mm ? { mm: extras.mm } : {}), ...(extras.close ? { close: true } : {}), ...(extras.replace ? { replace: true } : {}) };
}

/**
 * What the page says when a step is refused — by the wallet (declined, another account, a contract wallet), by
 * Hyperliquid (an approval refused or unanswered, every named key taken, the approval not listed yet) or by the server
 * (its codes, `lib/bots-server/http.ts`). Anything else — `OTHER`, with the server's own words beside it.
 */
export const SERVER_SAID = [
  'DECLINED',
  'ACCOUNT',
  'CONTRACT_SIGNER',
  'WALLET',
  'REFUSED',
  'SILENT',
  'FULL',
  'SETTLING',
  'PENDING',
  'CLOSED',
  'BETA',
  'NOT_APPROVED',
  'NO_KEY',
  'NOT_FLAT',
  'MARGIN',
  'BUDGET',
  'MARKET',
  'LEVERAGE',
  'LOSS',
  'WORST',
  'NOTIONAL',
  'TOTAL',
  'ACCOUNT_BOTS',
  'SERVER_BOTS',
  'FEES',
  'HELD',
  'STATE',
  'LEASE',
  'VENUE',
  'BUSY',
  'KEYS',
  'BOTS_LIVE',
  'BUILDER',
  'STOPPING',
  'NETWORK',
  'HOST',
  'STALE',
  'EARLY',
  'OTHER',
] as const;
export type ServerSaid = (typeof SERVER_SAID)[number];

/** A refusal's code as the page says it. */
export function saidOf(code: unknown): ServerSaid {
  return typeof code === 'string' && (SERVER_SAID as readonly string[]).includes(code) ? (code as ServerSaid) : 'OTHER';
}

/**
 * Hyperliquid's refusal of an approval in the page's words: every named key taken (three on an account of small volume —
 * an ended one still takes its place), or the last key change still settling (≈ 15 s, testnet 18.11).
 */
export function approvalSaid(detail: string | null | undefined): ServerSaid {
  const text = (detail ?? '').toLowerCase();
  if (text.includes('too many extra agents')) return 'FULL';
  if (text.includes('pending agent removal')) return 'SETTLING';
  return 'REFUSED';
}

/* ------------------------------------------------------------ the board -- */

export type ServerBoardInput = Readonly<{
  marks: Readonly<Record<string, number | null | undefined>>;
  maxLeverage: Readonly<Record<string, number | undefined>>;
  /** One side's fee on a grid's order, as a fraction: its margin is counted with it. */
  makerRate: number;
}>;

/**
 * A server bot on the board, said as a grid of this browser is (`live-board.ts`): its result in its three numbers by the
 * grid's own arithmetic at the mark, its money its margin, its range — and where it runs: RXN's server, 24/7. Its range
 * does not move (stage 1). A paused bot is paused; a stopped one is not here.
 */
export function serverBotPart(view: ServerBotView, input: ServerBoardInput): BoardPart {
  const mark = input.marks[view.coin] ?? null;
  const unrealised = gridUnrealised(view.plan, view.slots, mark);
  const net = gridNet({ realised: view.realised, unrealised, funding: view.funding, fees: view.fees });
  const preview = gridPreview(view.plan, { makerRate: input.makerRate, leverage: view.leverage, maxLeverage: input.maxLeverage[view.coin] ?? Math.max(view.leverage, 1), price: mark });
  const inUsd = botInUsd({ kind: 'grid', marginUsd: preview.margin });
  const state = view.state === 'stopped' ? 'stopping' : view.state;
  const lines = view.plan.lines;
  const id = `server:${view.id}`;
  return {
    line: {
      id,
      type: 'grid',
      ref: view.id,
      coin: view.coin,
      market: marketName(view.coin),
      side: view.plan.side,
      leverage: view.leverage,
      rule: { kind: 'grid', lower: lines[0]!, upper: lines[lines.length - 1]!, lines: lines.length, follows: false },
      /* A start that has not set its leverage yet: said «starting», with no Resume — the server would refuse it. */
      state: view.state === 'paused' && view.paused === 'START' ? 'starting' : state,
      outside: state === 'running' && gridOutside(lines[0]!, lines[lines.length - 1]!, mark),
      where: 'server',
      startedAt: view.startedAt,
      inUsd,
      maxLossUsd: view.maxLossUsd,
      net,
      unrealised,
    },
    bot: { id, state, startedAt: view.startedAt, inUsd, maxLossUsd: view.maxLossUsd, net, unrealised, rows: [], complete: false },
  };
}

/**
 * A DCA on RXN's server as a line of the bots page: its rule (the amount, how often, its dips), what it put in
 * at most, its result by its own count — what its sales realised, what it holds at the mark against what it paid, its
 * funding, less its fees — and its state. Long, 1×.
 */
export function serverDcaPart(view: ServerDcaView, input: Pick<ServerBoardInput, 'marks'>): BoardPart {
  const mark = input.marks[view.coin] ?? null;
  const unrealised = mark !== null && mark > 0 && view.run.coins > 0 ? view.run.coins * mark - view.run.cost : 0;
  const net = view.realised + unrealised + view.funding - view.fees;
  const d = view.dca;
  const inUsd = botInUsd({ kind: 'dca', params: { coin: view.coin, szDecimals: 0, amountUsd: d.amountUsd, everyHours: d.everyHours, buys: d.buys, dipSteps: d.dipSteps, dipShare: d.dipShare, dipMultiplier: d.dipMultiplier, priceCap: d.priceCap, stopLine: d.stopLine }, leverage: 1 });
  const state = view.state === 'stopped' ? 'stopping' : view.state;
  const id = `server:${view.id}`;
  return {
    line: {
      id,
      type: 'dca',
      ref: view.id,
      coin: view.coin,
      market: marketName(view.coin),
      side: 'long',
      leverage: 1,
      rule: { kind: 'dca', amountUsd: d.amountUsd, everyHours: d.everyHours, dipShare: d.dipSteps > 0 ? d.dipShare : null },
      state: view.state === 'paused' && view.paused === 'START' ? 'starting' : state,
      outside: false,
      where: 'server',
      startedAt: view.startedAt,
      inUsd,
      maxLossUsd: view.maxLossUsd,
      net,
      unrealised,
    },
    bot: { id, state, startedAt: view.startedAt, inUsd, maxLossUsd: view.maxLossUsd, net, unrealised, rows: [], complete: false },
  };
}

/**
 * A market maker on RXN's server as a line of the bots page: its order and band, its volume and what $1 million
 * of it cost, the side it is on, its margin at most, and its result by its own count — what it realised, what it holds at
 * the mark against what it paid, its funding, less every fee.
 */
export function serverMmPart(view: ServerMmView, input: Pick<ServerBoardInput, 'marks'>): BoardPart {
  const mark = input.marks[view.coin] ?? null;
  const r = view.run;
  /* The engine's own figures (`engine/bots/mm.ts`): what it holds at the mark, and its result less both fees. */
  const unrealised = mmUnrealised(r, mark);
  const net = mmNet({ pos: r.pos, cost: r.cost, realised: view.realised, exchangeFees: r.exchangeFees, builderFees: r.builderFees }, mark, view.funding);
  const inUsd = botInUsd({ kind: 'mm', maxInventoryUsd: view.mm.maxInventoryUsd, leverage: view.leverage });
  const state = view.state === 'stopped' ? 'stopping' : view.state;
  const id = `server:${view.id}`;
  return {
    line: {
      id,
      type: 'mm',
      ref: view.id,
      coin: view.coin,
      market: marketName(view.coin),
      side: r.pos > 0 ? 'long' : r.pos < 0 ? 'short' : 'both',
      leverage: view.leverage,
      rule: { kind: 'mm', quoteUsd: view.mm.quoteUsd, lower: view.mm.lower, upper: view.mm.upper, volumeUsd: r.volume, costPerMillion: r.costPerMillion },
      state: view.state === 'paused' && view.paused === 'START' ? 'starting' : state,
      outside: state === 'running' && mark !== null && (mark <= view.mm.lower || mark >= view.mm.upper),
      where: 'server',
      startedAt: view.startedAt,
      inUsd,
      maxLossUsd: view.maxLossUsd,
      net,
      unrealised,
    },
    bot: { id, state, startedAt: view.startedAt, inUsd, maxLossUsd: view.maxLossUsd, net, unrealised, rows: [], complete: false },
  };
}

/** A server bot's settings on the new grid, as they are — the screen opens on 24/7, its button a change of this bot. */
export function serverEditPath(view: ServerBotView, marginUsd: number): string {
  const t = view.terms;
  return `${NEW_GRID_PATH}?server=${view.id}&coin=${encodeURIComponent(view.coin)}&side=${view.plan.side}&lower=${t.lower}&upper=${t.upper}&lines=${t.lines}&follow=0&investment=${Math.floor(marginUsd)}&leverage=${view.leverage}`;
}

/** The bot an «Edit» of the new grid names: its id, or null. */
export const serverEditOf = (value: string | null | undefined): string | null => (value && /^[0-9a-f]{6}$/.test(value) ? value : null);
