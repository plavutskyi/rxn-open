/**
 * The window of «Follow»: what the person sees before the signature, in numbers — the leader's month from their
 * own fills, the copy's mandate as the engine would sign it, a month of fees as a share of the budget, and why it would
 * be refused. The page draws only this; every number is the engine's (`engine/follow.ts`, `engine/copy.ts`).
 *
 * - **The leader** (`leaderOf`): their capital now — perps and USDC in spot, as the engine sums them (`leaderCapital`) —
 *   their positions, their last 30 days of fills — the turns a copy makes
 *   (`leaderMonth`) — and the markets they traded there that a copy may trade (Hyperliquid's own perps; the bots' list
 *   decides at the start). **Of an agent's leader, only the agent's own fills** (their cloid names it, `lib/agents/tag.ts`):
 *   a copy of an agent opens only what the agent opened, so its month is the agent's, not the whole account's.
 * - **Every fill of the 30 days, page after page** (`fillPages`): Hyperliquid answers 2 000 fills a request, so one request
 *   cuts a busy leader's month short and the fees read lower than they are. A month not read to its end is counted over
 *   the days that were read (`through`) — never as if the rest were quiet.
 * - **The fees before the signature** (`windowOf`): every order of a copy takes, so a month is the leader's turns ×
 *   (Hyperliquid's taker rate + RXN's rate): «a month of fees eats ≈ X % of your budget». Unread — said so, never a zero.
 * - **The mandate in words**: the most loss («more in a gap or outage»), what it may hold, the leverage, the markets, the
 *   day it ends; the author's share in words — nothing, or of RXN's fee only above the copy's best.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { leaderCapital, leaderMonth, draftFollow, followDrag, followProblem, FOLLOW, type LeaderMonth } from '../../engine/follow.ts';
import { parseAccountMode, parseSpotUsdc } from '../../engine/info.ts';
import type { FeeDrag } from '../../engine/copy.ts';
import { HYPERLIQUID_BASE_TAKER_RATE } from '../../engine/market.ts';
import { HYPERLIQUID_BASE_MAKER_RATE } from '../practice/rules.ts';
import type { MandateProblem, MandateV2 } from '../../engine/mandate.ts';
import type { FollowParams } from '../../engine/follow.ts';
import { agentOfCloid } from '../agents/tag.ts';
import type { FollowRates } from './config.ts';

const DAY_MS = 86_400_000;
/** Placeholders the window drafts with: the real account and key come in at the signature (`components/pilot/FollowSign.tsx`). */
const SAMPLE_ACCOUNT = '0x0000000000000000000000000000000000000001';
const SAMPLE_KEY = '0x0000000000000000000000000000000000000002';
const SAMPLE_RUN = '0x0000000000000001';

export type LeaderRead = Readonly<{
  capitalUsd: number | null;
  positions: ReadonlyMap<string, number>;
  month: LeaderMonth;
  /** The orders behind the month's fills: an order filled in parts is one trade. */
  trades: number;
  /** Hyperliquid's own perps they traded in 30 days, the most traded first. */
  markets: readonly string[];
}>;

/** Hyperliquid answers at most this many fills a request (`userFillsByTime`). */
export const FILLS_PAGE = 2_000;
/** The most requests one window makes for a leader's month: Hyperliquid keeps an account's 10 000 most recent fills. */
export const FILLS_PAGES = 6;

/**
 * A leader's fills from `from` on, page after page: a full page means more — the next starts at the last fill's time, the
 * fills already read there not read twice. `whole` — read to the end; else `through` is the time of the last fill read
 * (the pages ran out first). Null — a page not read: no month is better than a short one.
 */
export async function fillPages(ask: (startTime: number) => Promise<unknown>, from: number, pages = FILLS_PAGES, page = FILLS_PAGE): Promise<Readonly<{ fills: readonly unknown[]; whole: boolean; through: number }> | null> {
  const fills: unknown[] = [];
  const seen = new Set<string>();
  let startTime = Math.floor(from);
  let through = startTime;
  for (let n = 0; n < pages; n += 1) {
    const answer = await ask(startTime);
    if (!Array.isArray(answer)) return null;
    for (const raw of answer) {
      const f = raw as { time?: unknown; hash?: unknown; tid?: unknown; oid?: unknown; coin?: unknown; sz?: unknown; px?: unknown } | null;
      const key = `${String(f?.time)}:${String(f?.hash ?? '')}:${String(f?.tid ?? f?.oid ?? '')}:${String(f?.coin)}:${String(f?.px)}:${String(f?.sz)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      fills.push(raw);
      if (Number.isFinite(Number(f?.time))) through = Math.max(through, Number(f?.time));
    }
    if (answer.length < page) return { fills, whole: true, through };
    /* A full page: on from the last fill's time — or a millisecond past it, should a whole page share one. */
    startTime = through > startTime ? through : startTime + 1;
  }
  return { fills, whole: false, through };
}

/**
 * The leader's capital from Hyperliquid's public answers: `clearinghouseState`, `spotClearinghouseState` and
 * `userAbstraction` (`leaderCapital`); null — not read, or nothing above zero.
 */
export function leaderCapitalOf(state: unknown, spot: unknown, mode: unknown): number | null {
  const perp = Number((state as { marginSummary?: { accountValue?: unknown } } | null)?.marginSummary?.accountValue);
  return leaderCapital({ perpUsd: Number.isFinite(perp) ? perp : null, spotUsdc: parseSpotUsdc(spot)?.total ?? null, mode: parseAccountMode(mode) });
}

/**
 * The leader from Hyperliquid's public answers: `clearinghouseState`, `spotClearinghouseState`, `userAbstraction` and
 * `userFillsByTime` of 30 days; null — not read. `agent` above zero — only the fills of that agent's own orders count
 * (what a copy of it would open). `through` — the month's fills were read only to that time: the turns are counted over
 * the days read.
 */
export function leaderOf(state: unknown, fills: unknown, now: number, opts: Readonly<{ agent?: number; through?: number; spot?: unknown; mode?: unknown }> = {}): LeaderRead | null {
  const s = state as { marginSummary?: { accountValue?: unknown }; assetPositions?: readonly { position?: { coin?: unknown; szi?: unknown } }[] } | null;
  if (!s || typeof s !== 'object' || !Array.isArray(fills)) return null;
  const positions = new Map<string, number>();
  for (const p of s.assetPositions ?? []) if (typeof p.position?.coin === 'string' && Number.isFinite(Number(p.position.szi))) positions.set(p.position.coin, Number(p.position.szi));
  const agent = opts.agent ?? 0;
  const until = Math.min(now, opts.through ?? now);
  const orders = new Set<string>();
  const rows = fills.flatMap((raw, i) => {
    const f = raw as { time?: unknown; px?: unknown; sz?: unknown; crossed?: unknown; coin?: unknown; cloid?: unknown; oid?: unknown };
    const time = Number(f.time);
    const price = Number(f.px);
    const size = Number(f.sz);
    if (typeof f.coin !== 'string' || !Number.isFinite(time) || !(price > 0) || !(size > 0)) return [];
    if (agent > 0 && agentOfCloid(f.cloid) !== agent) return [];
    if (time >= until - 30 * DAY_MS && time <= until) orders.add(typeof f.oid === 'number' ? `o${f.oid}` : `f${i}`);
    return [{ coin: f.coin, time, price, size, crossed: f.crossed === true }];
  });
  const capitalUsd = leaderCapitalOf(state, opts.spot === undefined ? { balances: [] } : opts.spot, opts.mode ?? null);
  const byCoin = new Map<string, number>();
  for (const r of rows) if (r.time >= until - 30 * DAY_MS && !r.coin.includes(':') && !r.coin.includes('/') && !r.coin.startsWith('@')) byCoin.set(r.coin, (byCoin.get(r.coin) ?? 0) + r.price * r.size);
  return { capitalUsd, positions, month: leaderMonth(rows, capitalUsd, until), trades: orders.size, markets: [...byCoin.entries()].sort((a, b) => b[1] - a[1]).map(([coin]) => coin) };
}

export type WindowInput = Readonly<{
  leader: string;
  agent: number;
  read: LeaderRead | null;
  budgetUsd: number;
  maxLossUsd: number;
  leverage: number;
  markets: readonly string[];
  days: number;
  rates: FollowRates;
  /** The person's taker and maker rates when read; Hyperliquid's base ones before. */
  takerRate?: number | null;
  makerRate?: number | null;
  now: number;
}>;

export type FollowWindow = Readonly<{
  params: FollowParams;
  mandate: MandateV2;
  /** A month's fees — null: the leader's month not read. */
  drag: FeeDrag | null;
  turns: number | null;
  /** Why the engine would refuse it, or null. */
  problem: MandateProblem | null;
  /** The author's share of RXN's fee, as a percent of it; 0 — nothing. */
  authorPct: number;
  rateBps: number;
}>;

/** The window's numbers for what the person typed: the mandate drafted as it will be signed, its fees and its refusal. */
export function windowOf(input: WindowInput): FollowWindow {
  const { params, mandate } = draftFollow({
    account: SAMPLE_ACCOUNT,
    key: SAMPLE_KEY,
    network: 'mainnet',
    chainId: 42161,
    runId: SAMPLE_RUN,
    now: input.now,
    keyValidUntil: input.now + 180 * DAY_MS,
    leader: input.leader,
    agent: input.agent,
    budgetUsd: input.budgetUsd,
    maxLossUsd: input.maxLossUsd,
    maxLeverage: input.leverage,
    markets: input.markets,
    days: input.days,
    rateTenths: input.rates.rateTenths,
    authorBps: input.rates.authorBps,
  });
  /* A month with no trade read says nothing of the pace: the fees are not counted, never shown as none. */
  const turns = input.read && input.read.month.fills > 0 ? input.read.month.turns : null;
  const drag = turns === null ? null : followDrag({ budgetUsd: params.budgetUsd, turnsPerMonth: turns, takerRate: input.takerRate ?? HYPERLIQUID_BASE_TAKER_RATE, makerRate: input.makerRate ?? HYPERLIQUID_BASE_MAKER_RATE, rateTenths: params.rateTenths });
  return { params, mandate, drag, turns, problem: followProblem(params, mandate), authorPct: input.rates.authorBps / 100, rateBps: input.rates.rateTenths / 10 };
}

/** The window's first numbers: a budget of $1 000 at most the account, a fifth of it the most loss, 1×, 7 days. */
export function windowStart(accountUsd: number | null): Readonly<{ budgetUsd: number; maxLossUsd: number; leverage: number; days: number }> {
  const budgetUsd = Math.max(FOLLOW.minBudgetUsd, Math.min(1_000, accountUsd !== null && accountUsd > 0 ? Math.floor(accountUsd) : 1_000));
  return { budgetUsd, maxLossUsd: Math.round(budgetUsd * FOLLOW.lossShare), leverage: 1, days: FOLLOW.days };
}

/** What the window hands the signature: the person's own numbers. */
export type FollowSignInput = Readonly<{ budgetUsd: number; maxLossUsd: number; leverage: number; markets: readonly string[]; days: number }>;

export const WINDOW_DAYS = [7, 14, 30] as const;
export const WINDOW_LEVERAGE = [1, 2, 3] as const;
