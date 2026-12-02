/**
 * «Follow», part 2: the copy wired to the mandate v2, the bots' rules and the autopilot's signer. A person repeats
 * an agent or a trader with a budget of their own, from their own Hyperliquid account, under their own mandate; the
 * arithmetic of one copied fill is `copy.ts` — here is what turns it into a run of the autopilot.
 *
 * - **A copy is a bot** (`BOT_RULES.copy`, `mandate.ts`): Hyperliquid's own perps only, 1 to 10 markets, 1× unless the
 *   person says more, 3× at most, 30 opening orders an hour — the same mandate v2, signed in the person's wallet, checked
 *   by the same signer before every order (`pilot-sign.ts`), in the desktop app only (`PILOT_HOSTS.copy`). It signs fewer
 *   actions than any bot: no `modify` (`allow.ts`, `COPY_ACTIONS`); never money, never an approval (`NEVER`).
 * - **Its parameters are signed** (`FollowParams`, their sha256 in the mandate): the leader, the agent it runs (0 — a
 *   trader), the budget the sizes are cut from, how far the price may move from the leader's fill, the largest position,
 *   the share of a position its stop may cost, the funding reserved — and **RXN's rate and the author's share**
 *   (parameters from the config, never constants here). Another rate is another signature.
 * - **What it may hold is the budget at its leverage** (`maxNotionalUsd` = budget × leverage); its most loss is at most
 *   the budget, a fifth of it by default; its day's loss a quarter of that (`MANDATE.dailyShare`); its days 7, 30 at most.
 * - **A stop at the fill**: every opening goes with its stop in the same action, IOC — at the price where this
 *   position alone would cost `stopBps` of its worth, fees and slippage in (`copyStopPrice`). `stopBps` is what is left
 *   of the most loss after a gap on all it may hold and the funding reserve, over what it may hold — so all its stops
 *   together never stand to lose more than the mandate allows, even with the computer off. A gap or an outage can lose
 *   more: the exchange does not hold this limit.
 * - **Its orders carry the leader** (`copyOperation`): «rxna» · c0 · the agent's number · the run · a sequence · the leg —
 *   the agent's mark, as the arena's (`lib/agents/tag.ts`), with its own byte: a copy is never counted as the agent's own
 *   run, and no agent's 30 % is paid on it (`agentOfCloid` reads `00` there). The share of a copy is `followBook`'s: only
 *   of RXN's fee, only above the copy's best.
 * - **Its own count, apart from the person's** (`copyHeld`): Hyperliquid holds one position a market, so what the copy
 *   holds is its own fills' count, never more than the account holds the same way. More there than the copy bought — a
 *   trade by hand — and the copy opens nothing more on that market (`MIXED`) and closes no more than its own.
 * - **A stop of its own gone from the list** (`stopStatus`): Hyperliquid's own word on it by its id (`orderStatus`) —
 *   `filled`: it sold what filled of it (`origSz − sz`); cancelled — by the person, by Hyperliquid when another order
 *   closed the position it reduced (`reduceOnlyCanceled`), for margin — or rejected: it sold nothing. Only when
 *   Hyperliquid did not answer, the account's word (`stopSold`, `stopCoins`), **on the stop's own side** — a stop of a
 *   long sells and never buys back a short: sold when the account fell by its coins there — the leg, never more than the
 *   copy holds on that side; not sold when nothing moved there since it was last seen; and on a market mixed meanwhile — a
 *   trade by hand there, or more there than the copy after a move — sold: what it sold is not known, and the copy never
 *   keeps in its count coins that may be the person's.
 * - **Its own result, from its own entry** (`closedUsd`): what a fill closed of the copy is counted from the copy's own
 *   average entry, in the same step that moves its count — never from the account's position, which a trade by hand
 *   averages with the person's own. A fill that sold more than the copy held is the copy's only up to what it held.
 * - **Its stops come to what it holds** (`stopsDue`): the reduce-only stops the copy has resting on a market always add
 *   up to its own count there — taken off when it holds nothing, cut when it holds less (a part closed after the leader,
 *   an order filled in part), added to when a part stands with none — and a stop that replaces others never stands
 *   farther than the nearest of them. A position by hand on the same market keeps what is its own.
 * - **A price-only step on every look** (`copyBooksStep`): the books move with the mark between fills, so the most loss and
 *   the day's stop the copy when the price falls, not only on its next fill or funding.
 * - **A sequence that cannot run out on a way out** (`seqLeft`): the last 512 of a copy's 65 535 operations are kept for
 *   what reduces — a close, a stop — so a copy that spent its numbers ends and still closes what it holds.
 * - **A close that did not fill goes again, ever slower** (`closeAgainMs`): 15 s, then twice the wait before, 5 minutes
 *   at most — a way out is never given up, and never burns the address's requests on a book that does not take it.
 * - **The fees before the signature** (`followDrag`): a copy takes — every order IOC — so a month's fees are the leader's
 *   turns × (Hyperliquid's taker rate + RXN's rate): «a month of fees eats ≈ X % of the budget».
 * - **The leader's month** (`leaderMonth`): their notional over their capital from their own fills — the turns a copy makes.
 * - **The leader's capital** (`leaderCapital`): all the dollars of their account — the perps' value and USDC in spot; a
 *   unified account's USDC in spot alone, which already carries the perps' result. A copy's share is its budget over it.
 *
 * What the executor places — an opening with its stop, a close, what the mandate counts — is `follow-run.ts`: it reaches the
 * autopilot's own rules (`pilot.ts`); this module stays what a page may reach (the window before the signature).
 *
 * Pure, no words. Relative imports only: `node --test` imports this module directly.
 */

import { COPY_SKIPS, copyMandateProblem, feeDrag, followBook, turnsOf, type BookStart, type BookStep, type CopyMandate, type FeeDrag } from "./copy.ts";
import { RYNTRA_PERP_FEE_TENTHS_BPS, wirePrice, wireSize } from "./market.ts";
import { BOT_RULES, MANDATE, ORDER_SLIPPAGE, draftMandate, mandateProblem, orderRiskUsd, paramsHash, utcDay, type LaunchRisk, type MandateNetwork, type MandateProblem, type MandateV2 } from "./mandate.ts";

const BPS = 10_000;
const DAY_MS = 86_400_000;
const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const RUN = /^0x[0-9a-f]{16}$/;
const CLOID = /^0x[0-9a-f]{32}$/;
const PERP_MAX_DECIMALS = 6;

const finite = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);
const positive = (n: unknown): n is number => finite(n) && n > 0;
const cents = (v: number) => Math.round(v * 100) / 100;
const centsDown = (v: number) => Math.floor(v * 100 + 1e-9) / 100;
const no = (code: string, words: string): MandateProblem => ({ code, words });

/** The copy's defaults and bounds. */
export const FOLLOW = {
  /** The least budget a copy sizes from: below it nearly every order of a leader is under Hyperliquid's $10. */
  minBudgetUsd: 100,
  /** The most loss by default: a fifth of the budget. */
  lossShare: 0.2,
  /** How far the price may move from the leader's fill for an opening to go, by default and at most. */
  moveBps: 50,
  maxMoveBps: 300,
  /** The farthest a stop stands from its entry, whatever the share left: a stop is always on the exchange. */
  stopFarBps: 5_000,
  /** The days of a copy by default and at most (the mandate's own 30). */
  days: 7,
  maxDays: 30,
  /** The highest agent number a cloid carries; 0 — a trader, no agent. */
  maxAgent: 0xff_ffff,
  /** The operations kept for what only reduces — a close, a stop — once the rest of a copy's sequence is spent. */
  seqReserve: 512,
} as const;

/* ------------------------------------------------------------ the copy's mark in every cloid -- */

/** «rxna» · c0: an agent's tag (`lib/agents/tag.ts` `AGENT_TAG`) with the copy's byte — never an agent's own `00`. */
export const COPY_TAG = "72786e61c0";
/** The largest sequence a copy's operations take: two bytes. */
export const COPY_SEQ_MAX = 0xffff;

/** The operation id of a copy's n-th action: «rxna» · c0 · the agent's number (3 bytes) · the run's first 5 bytes · sequence (2 bytes) · leg 00. */
export function copyOperation(agent: number, runId: string, seq: number): `0x${string}` {
  if (!Number.isInteger(agent) || agent < 0 || agent > FOLLOW.maxAgent) throw new Error("An agent's number is 0 (a trader) to 16 777 215.");
  if (!RUN.test(runId)) throw new Error("A run's id is 0x and 16 hex digits.");
  if (!Number.isInteger(seq) || seq < 1 || seq > COPY_SEQ_MAX) throw new Error("A copy's sequence is 1 to 65 535.");
  return `0x${COPY_TAG}${agent.toString(16).padStart(6, "0")}${runId.slice(2, 12)}${seq.toString(16).padStart(4, "0")}00`;
}

/**
 * What is left of a copy's sequence after `seq` operations: whether it may still open (the reserve untouched) and whether
 * anything at all may still be placed. The last number is never an order's: the executor names a cancel and a leverage by it.
 */
export function seqLeft(seq: number): Readonly<{ opens: boolean; any: boolean }> {
  const used = Number.isInteger(seq) && seq >= 0 ? seq : COPY_SEQ_MAX;
  return { opens: used < COPY_SEQ_MAX - 1 - FOLLOW.seqReserve, any: used < COPY_SEQ_MAX - 1 };
}

/* ------------------------------------------------------------ a close that did not fill, again -- */

/**
 * How a close of the copy that did not fill goes again — after the leader's exit, at its most loss: the first time after
 * 15 s, then each wait twice the one before, never longer than 5 minutes. Each try that did not fill is an order
 * Hyperliquid counts against the address's requests: at a fixed 15 s a close the book does not take was 240 refusals an
 * hour on one market; so it is 6 tries in the first 8 minutes, then one each 5 minutes — 16 in the first hour, 12 in
 * each hour after it. A part filled starts the count again: what is left goes at once.
 */
export const CLOSE_AGAIN = { firstMs: 15_000, maxMs: 5 * 60_000 } as const;

/** The wait before a close goes again after `fails` tries in a row that did not fill; 0 — none failed: it goes at once. */
export function closeAgainMs(fails: number): number {
  if (!finite(fails) || fails < 1) return 0;
  const doublings = Math.min(Math.floor(fails) - 1, 30);
  return Math.min(CLOSE_AGAIN.firstMs * 2 ** doublings, CLOSE_AGAIN.maxMs);
}

/** Whether a cloid is a copy's — and, given a run, that run's. */
export function isCopyCloid(cloid: unknown, runId?: string): boolean {
  if (typeof cloid !== "string") return false;
  const c = cloid.toLowerCase();
  if (!CLOID.test(c) || !c.startsWith(`0x${COPY_TAG}`)) return false;
  return runId === undefined || (RUN.test(runId) && c.slice(18, 28) === runId.slice(2, 12));
}

/** The agent a copy's cloid names (0 — a trader); null — not a copy's. */
export function copyAgentOf(cloid: unknown): number | null {
  return isCopyCloid(cloid) ? Number.parseInt((cloid as string).toLowerCase().slice(12, 18), 16) : null;
}

/* ------------------------------------------------------------ the parameters and the mandate -- */

/** What the person signs of a copy beyond the mandate's own fields: its sha256 is the mandate's `paramsHash`. */
export type FollowParams = Readonly<{
  /** The leader's Hyperliquid account, lower case. */
  leader: string;
  /** The agent the leader runs, by its number in the store; 0 — a trader of their own. */
  agent: number;
  /** What the sizes are cut from: the budget's share of the leader's capital. */
  budgetUsd: number;
  maxMoveBps: number;
  /** The largest position on one market, at the price now. */
  maxPositionUsd: number;
  /** What one position's stop may cost, in bps of its worth — fees and slippage in. */
  stopBps: number;
  /** The funding the copy's days are counted at, in dollars, against it. */
  fundingUsd: number;
  /** RXN's rate on every order of the copy, tenths of a bp, and the author's share of it, bps — set by configuration. */
  rateTenths: number;
  authorBps: number;
}>;

export type FollowInput = Readonly<{
  account: string;
  /** The RXN key that signs. */
  key: string;
  network: MandateNetwork;
  chainId: number;
  runId: string;
  now: number;
  keyValidUntil: number;
  leader: string;
  agent: number;
  budgetUsd: number;
  markets: readonly string[];
  rateTenths: number;
  authorBps: number;
  maxLossUsd?: number;
  maxLeverage?: number;
  leverageConfirmed?: boolean;
  days?: number;
  maxMoveBps?: number;
  maxPositionUsd?: number;
  /** The funding the copy's days may cost, against it (`followFunding`); 0 when none is counted. */
  fundingUsd?: number;
}>;

export type FollowDraft = Readonly<{ params: FollowParams; mandate: MandateV2 }>;

/** What a gap on all a copy may hold and the funding take from its most loss — the rest is its stops'. */
function stopBpsOf(maxLossUsd: number, maxNotionalUsd: number, fundingUsd: number): number {
  const gap = (maxNotionalUsd * MANDATE.gapBps) / BPS;
  const left = maxLossUsd - gap - Math.max(0, fundingUsd);
  return left > 0 && maxNotionalUsd > 0 ? Math.min(FOLLOW.stopFarBps, Math.floor((left / maxNotionalUsd) * BPS)) : 0;
}

/** A copy as its defaults fill it — the parameters and the mandate v2 to show in words, check and sign. */
export function draftFollow(input: FollowInput): FollowDraft {
  const budget = cents(input.budgetUsd);
  const leverage = input.maxLeverage ?? BOT_RULES.copy.leverage;
  const notional = cents(budget * leverage);
  const loss = cents(input.maxLossUsd ?? Math.max(1, budget * FOLLOW.lossShare));
  const fundingUsd = cents(Math.max(0, input.fundingUsd ?? 0));
  const days = Math.min(FOLLOW.maxDays, Math.max(1, Math.round(input.days ?? FOLLOW.days)));
  const params: FollowParams = {
    leader: input.leader.toLowerCase(),
    agent: input.agent,
    budgetUsd: budget,
    maxMoveBps: input.maxMoveBps ?? FOLLOW.moveBps,
    maxPositionUsd: cents(Math.min(input.maxPositionUsd ?? notional, notional)),
    stopBps: stopBpsOf(loss, notional, fundingUsd),
    fundingUsd,
    rateTenths: input.rateTenths,
    authorBps: input.authorBps,
  };
  const mandate = draftMandate({
    account: input.account,
    agent: input.key,
    network: input.network,
    chainId: input.chainId,
    runId: input.runId,
    strategy: { id: "copy", version: 1, paramsHash: paramsHash(params) },
    maxLossUsd: loss,
    stopLine: null,
    markets: input.markets,
    now: input.now,
    keyValidUntil: input.keyValidUntil,
    /* One position may cost its share of the loss limit; the limit itself is what bounds them all. */
    riskPerTradeUsd: loss,
    maxNotionalUsd: notional,
    maxLeverage: leverage,
    leverageConfirmed: input.leverageConfirmed ?? leverage > BOT_RULES.copy.leverage,
    validUntil: input.now + days * DAY_MS,
  });
  return { params, mandate };
}

/** Why a copy's parameters and mandate are not ones the engine takes — or null. The mandate's own rules first. */
export function followProblem(p: FollowParams, m: MandateV2): MandateProblem | null {
  const own = mandateProblem(m);
  if (own) return own;
  if (m.strategy.id !== "copy" || m.strategy.version !== 1) return no("STRATEGY", "This mandate is not a copy’s.");
  if (m.strategy.paramsHash !== paramsHash(p)) return no("PARAMS", "The copy’s parameters are not the ones the mandate signed.");
  if (!ADDRESS.test(p.leader) || p.leader !== p.leader.toLowerCase()) return no("LEADER", "The leader is an address, lower case.");
  if (p.leader === m.account.toLowerCase()) return no("LEADER", "An account cannot follow itself.");
  if (!Number.isInteger(p.agent) || p.agent < 0 || p.agent > FOLLOW.maxAgent) return no("AGENT", "The agent is a store’s number, or 0 for a trader.");
  if (!positive(p.budgetUsd) || p.budgetUsd < FOLLOW.minBudgetUsd || cents(p.budgetUsd) !== p.budgetUsd) return no("BUDGET", `A copy sizes from $${FOLLOW.minBudgetUsd} at least, in cents.`);
  if (Math.abs(m.maxNotionalUsd - cents(p.budgetUsd * m.maxLeverage)) > 0.005) return no("NOTIONAL", "What a copy holds is its budget at its leverage.");
  if (m.maxLossUsd > p.budgetUsd + 1e-9) return no("LOSS", "A copy’s most loss is at most its budget.");
  if (!positive(p.maxPositionUsd) || p.maxPositionUsd > m.maxNotionalUsd + 1e-9) return no("POSITION", "The largest position is above zero and at most what the copy holds.");
  if (!Number.isInteger(p.maxMoveBps) || p.maxMoveBps < 1 || p.maxMoveBps > FOLLOW.maxMoveBps) return no("MOVE", `The price may move 1 to ${FOLLOW.maxMoveBps} bps from the leader’s fill.`);
  if (!finite(p.fundingUsd) || p.fundingUsd < 0) return no("FUNDING", "The funding reserve is dollars, never below zero.");
  if (!Number.isInteger(p.stopBps) || p.stopBps !== stopBpsOf(m.maxLossUsd, m.maxNotionalUsd, p.fundingUsd)) return no("STOP", "The stops’ share is what the most loss leaves after a gap and the funding.");
  if (p.stopBps <= 0) return no("STOP", "A gap on all the copy may hold and its funding take the whole most loss: raise it, or the budget’s leverage down.");
  if (!Number.isInteger(p.rateTenths) || p.rateTenths < 0 || p.rateTenths > RYNTRA_PERP_FEE_TENTHS_BPS) return no("RATE", `RXN’s rate on a copy is 0 to ${RYNTRA_PERP_FEE_TENTHS_BPS} tenths of a bp.`);
  if (!Number.isInteger(p.authorBps) || p.authorBps < 0 || p.authorBps > BPS) return no("AUTHOR", "The author’s share is 0 to 10 000 bps of RXN’s fee.");
  return null;
}

/** The gates of one copied fill (`copy.ts`, `copyPlan`) from the signed mandate and parameters. */
export function copyMandateOf(m: MandateV2, p: FollowParams): CopyMandate {
  return { markets: m.markets, maxLeverage: m.maxLeverage, dayLossUsd: m.dailyLossUsd, maxPositionUsd: p.maxPositionUsd, maxMoveBps: p.maxMoveBps, maxLossUsd: m.maxLossUsd };
}

/** A copy's worst case before its start, as the launch counts it (`launchProblem`): every stop, a gap on all it may hold, the funding. */
export function copyRisk(m: MandateV2, p: FollowParams): LaunchRisk {
  const toStop = (m.maxNotionalUsd * p.stopBps) / BPS;
  const gap = (m.maxNotionalUsd * MANDATE.gapBps) / BPS;
  const funding = Math.max(0, p.fundingUsd);
  return { usd: toStop + gap + funding, toStop, fees: 0, gap, funding, notional: m.maxNotionalUsd, coins: 0 };
}

/** The funding a copy's days may cost, against it: the worst 30-day rate an hour of its markets (above zero — longs pay), on all it may hold, × safety. */
export function followFunding(input: Readonly<{ ratesPerHour: readonly number[]; days: number; notionalUsd: number }>): number {
  const worst = input.ratesPerHour.reduce((w, r) => (finite(r) ? Math.max(w, Math.abs(r)) : w), 0);
  return centsDown(worst * input.days * 24 * input.notionalUsd * MANDATE.fundingSafety);
}

/* ------------------------------------------------------------ a stop at the fill -- */

/** A price rounded to one Hyperliquid takes, toward the entry: up for a long's stop, down for a short's. */
function inward(raw: number, up: boolean, szDecimals: number): number {
  const decimals = Math.max(0, Math.min(4 - Math.floor(Math.log10(raw)), PERP_MAX_DECIMALS - szDecimals));
  const factor = 10 ** decimals;
  return up ? Math.ceil(raw * factor - 1e-9) / factor : Math.floor(raw * factor + 1e-9) / factor;
}

/**
 * The stop of an opening: where this position alone costs `stopBps` of its worth at its limit — the way there, the fee of
 * the exit and the slippage of both (`orderRiskUsd`) — never farther than `FOLLOW.stopFarBps`, rounded toward the entry.
 * Null — no stop on the losing side.
 */
export function copyStopPrice(input: Readonly<{ isBuy: boolean; price: number; coins: number; stopBps: number; exitRate: number; szDecimals: number }>): number | null {
  const { isBuy, price: p, coins: q, stopBps, exitRate } = input;
  if (!positive(p) || !positive(q) || !positive(stopBps) || !finite(exitRate) || exitRate < 0) return null;
  const k = exitRate + ORDER_SLIPPAGE;
  const r = (p * stopBps) / BPS;
  const far = (p * Math.min(stopBps, FOLLOW.stopFarBps)) / BPS;
  let raw = isBuy ? (p * (1 + k) - r) / (1 - k) : (r + p * (1 - k)) / (1 + k);
  raw = isBuy ? Math.max(raw, p - far) : Math.min(raw, p + far);
  if (!(raw > 0)) return null;
  const stop = Number(wirePrice(inward(raw, isBuy, input.szDecimals), input.szDecimals));
  if (isBuy ? stop >= p : stop <= p) return null;
  /* Rounded toward the entry, it costs no more than its share; should rounding say otherwise, there is no stop. */
  return orderRiskUsd(p, stop, q, exitRate) <= (r * q) + 1e-9 ? stop : null;
}

/* ------------------------------------------------------------ its own count -- */

/** A position of the copy by its own fills: signed coins and their average entry. */
export type CopyPosition = Readonly<{ coins: number; entry: number }>;
export const FLAT: CopyPosition = { coins: 0, entry: 0 };

/** The copy's position after one of its fills: an add averages the entry, a cut keeps it, a turn starts it at the fill. */
export function positionAfter(pos: CopyPosition, fill: Readonly<{ isBuy: boolean; size: number; price: number }>): CopyPosition {
  if (!positive(fill.size) || !positive(fill.price)) return pos;
  const delta = fill.isBuy ? fill.size : -fill.size;
  const coins = pos.coins + delta;
  if (Math.abs(coins) < 1e-12) return FLAT;
  if (pos.coins === 0 || Math.sign(pos.coins) === Math.sign(delta)) return { coins, entry: (Math.abs(pos.coins) * pos.entry + fill.size * fill.price) / Math.abs(coins) };
  if (Math.sign(coins) === Math.sign(pos.coins)) return { coins, entry: pos.entry };
  return { coins, entry: fill.price };
}

/** The coins of a fill that reduce the copy's own position: never more than it holds, none when the fill adds. */
export function reducedCoins(pos: CopyPosition, fill: Readonly<{ isBuy: boolean; size: number }>): number {
  if (!positive(fill.size) || pos.coins === 0 || fill.isBuy === pos.coins > 0) return 0;
  return Math.min(fill.size, Math.abs(pos.coins));
}

/**
 * What a fill closed of the copy's own position, in dollars, from the copy's own entry: (price − entry) × the coins it
 * reduced, the other way for a short. What the fill adds, or sells beyond what the copy held, closes nothing of the copy's.
 */
export function closedUsd(pos: CopyPosition, fill: Readonly<{ isBuy: boolean; size: number; price: number }>): number {
  const coins = reducedCoins(pos, fill);
  return coins > 0 && positive(fill.price) ? (fill.price - pos.entry) * coins * Math.sign(pos.coins) : 0;
}

/** A stop of the copy resting on a market, on the side that reduces what it holds: a key of its own, its coins, its trigger. */
export type StopRest = Readonly<{ key: string; size: number; price: number | null }>;
/** What makes the copy's stops come to what it holds: the stops to take off, and a stop to place — its coins and, when it replaces others, the price it stands at. */
export type StopsDue = Readonly<{ cancel: readonly string[]; place: Readonly<{ coins: number; price: number | null }> | null }>;

/**
 * The copy's stops against what it holds on a market (`own`, signed coins): nothing held — every stop goes; exactly
 * covered — nothing; less than held — a stop for the part that has none (`price` null: at the bound the executor keeps);
 * more than held — the fewest stops that still come to exactly what is held stay and the rest go, and when no such choice
 * exists one new stop of exactly what is held is placed first, at the nearest of the resting stops' prices (never a
 * looser stop), the old ones going on a look after it rests. A stop is never taken off while what is left would not
 * cover the copy's own coins.
 */
export function stopsDue(own: number, resting: readonly StopRest[], szDecimals: number): StopsDue {
  const half = 10 ** -szDecimals / 2;
  const held = Number(wireSize(Math.abs(own), szDecimals));
  if (held < half) return { cancel: resting.map((s) => s.key), place: null };
  const sum = (set: readonly StopRest[]) => set.reduce((total, s) => total + s.size, 0);
  const total = sum(resting);
  if (Math.abs(total - held) < half) return { cancel: [], place: null };
  if (total < held) {
    const coins = Number(wireSize(held - total, szDecimals));
    return { cancel: [], place: coins >= half ? { coins, price: null } : null };
  }
  /* More than held: a choice of stops that comes to exactly what is held stays — the fewest; among the many, one alone. */
  let keep: readonly StopRest[] | null = null;
  if (resting.length <= 12) {
    for (let mask = 1; mask < 1 << resting.length; mask += 1) {
      const set = resting.filter((_, i) => (mask & (1 << i)) !== 0);
      if (Math.abs(sum(set) - held) < half && (keep === null || set.length < keep.length)) keep = set;
    }
  } else {
    const one = resting.find((s) => Math.abs(s.size - held) < half);
    keep = one ? [one] : null;
  }
  if (keep) {
    const stays = new Set(keep.map((s) => s.key));
    return { cancel: resting.filter((s) => !stays.has(s.key)).map((s) => s.key), place: null };
  }
  const prices = resting.map((s) => s.price).filter((p): p is number => positive(p));
  const nearest = prices.length === 0 ? null : own > 0 ? Math.max(...prices) : Math.min(...prices);
  return { cancel: [], place: { coins: held, price: nearest } };
}

/**
 * What the copy holds on a market, apart from the person (Hyperliquid has one position a market): its own count, never
 * more than the account holds the same way — a stop or a liquidation took the rest. `mixed` — the account holds more
 * than the copy, or the other way: a trade by hand; the copy then opens nothing more there. The account not read — its own.
 */
export function copyHeld(own: number, venue: number | null, lot: number): Readonly<{ coins: number; mixed: boolean }> {
  const half = lot / 2;
  if (venue === null || !finite(venue)) return { coins: own, mixed: false };
  const ownSign = Math.abs(own) < half ? 0 : Math.sign(own);
  const venueSign = Math.abs(venue) < half ? 0 : Math.sign(venue);
  if (venueSign === 0) return { coins: 0, mixed: false };
  if (ownSign === 0) return { coins: 0, mixed: true };
  if (ownSign !== venueSign) return { coins: 0, mixed: true };
  return { coins: ownSign * Math.min(Math.abs(own), Math.abs(venue)), mixed: Math.abs(venue) > Math.abs(own) + half };
}

/**
 * The coins a stop of the copy sells when it fires: its leg (`size`), never more than the copy holds **on the stop's side**
 * (`own`, signed; `long` — the stop of a long, which sells) — an opening filled in part leaves a leg larger than what it
 * bought, and Hyperliquid fills a reduce-only stop no larger than the position. The copy holding nothing on that side —
 * the leg.
 */
export function stopCoins(size: number, own: number, lot: number, long: boolean): number {
  const held = finite(own) ? Math.max(0, long ? own : -own) : 0;
  return held >= lot / 2 ? Math.min(size, held) : size;
}

/**
 * Whether a stop of the copy sold — one that left Hyperliquid's list, or never showed on it, no fill read names, and
 * Hyperliquid did not say (`stopStatus`) — by the account's own word, **on the stop's side** (`long` — the stop of a
 * long: it sells, and can only reduce a long). `was` — the account's position on its market when the stop was last seen
 * resting (never seen: when it was placed; null — not known), moved since by the copy's own fills its answers told;
 * `venue` — the account's position now; `own` — the copy's count there; `traded` — a fill there since then that is none
 * of the copy's own orders: a trade by hand, or a fill of the stop the copy could not name (two sales of its coins, one
 * of another size than its leg).
 *
 * - **The account fell by the stop's coins on its side** (`stopCoins`) — it sold. Nothing on its side when it was last
 *   seen (the copy's own close took it there, or turned it to the other side) — Hyperliquid had taken it off: no fall.
 * - **Nothing moved there since** — no fall, no trade: it did not. Taken off by hand, or dropped by Hyperliquid: the copy's
 *   coins stand, and its stop goes back.
 * - **The market mixed meanwhile** — a trade there, or the account moved and holds more than the copy (or the other side):
 *   what the stop sold is not known, and it sold. Coins the stop may have sold are never left in the copy's count, where
 *   a close after the leader would sell the person's own: at worst the copy's coins stay with the person.
 */
export function stopSold(input: Readonly<{ size: number; long: boolean; own: number; was: number | null; venue: number; lot: number; traded: boolean }>): boolean {
  const { size, long, own, was, venue, lot, traded } = input;
  const half = lot / 2;
  if (traded) return true;
  if (!finite(venue)) return false;
  const mixed = copyHeld(own, venue, lot).mixed;
  if (was === null || !finite(was)) return mixed;
  /* The account on the stop's side: a long's stop sells what is long there, a short's buys back what is short. */
  const side = (x: number) => Math.max(0, long ? x : -x);
  const fell = side(was) - side(venue);
  if (side(was) >= half && fell >= stopCoins(size, own, lot, long) - half) return true;
  return Math.abs(venue - was) >= half && mixed;
}

/** What Hyperliquid's word on a stop of the copy says of it (`stopStatus`): it sold `coins`; it sold nothing; it still rests. */
export type StopSaid = Readonly<{ fired: number } | { off: true } | { rests: true }>;

/**
 * Hyperliquid's word on one of the copy's stops by its id (`orderStatus`: `status`, `origSz`, `sz` — what is left of it):
 *
 * - `filled` — it sold `origSz − sz`;
 * - cancelled — `canceled` (by hand, or by the copy), `reduceOnlyCanceled` (another order closed or turned the position it
 *   reduced: Hyperliquid takes it off by itself), `marginCanceled` and the other `…Canceled`, `scheduledCancel` — or
 *   rejected (`rejected`, `…Rejected`): it sold nothing. A part of it that filled before is a fill that names it;
 * - `open` — it rests (a read of the list may run behind);
 * - anything else — `triggered`, its fill still on its way, a word not known here, a fill of nothing: null, not said.
 */
export function stopStatus(input: Readonly<{ status: string; origSize: number; size: number; lot: number }>): StopSaid | null {
  const { status, origSize, size, lot } = input;
  if (status === "filled") {
    const coins = finite(origSize) && finite(size) ? origSize - size : Number.NaN;
    return finite(coins) && coins >= lot / 2 ? { fired: Number(coins.toFixed(12)) } : null;
  }
  if (status === "canceled" || status === "scheduledCancel" || status === "rejected" || /^[a-z][A-Za-z]*(Canceled|Rejected)$/.test(status)) return { off: true };
  if (status === "open") return { rests: true };
  return null;
}

/* ------------------------------------------------------------ what the mandate counts -- */

/** The copy's books carried from look to look, in micro-USDC: `followBook`'s end, the day's best and fall, RXN's fees and the author's share. */
export type CopyBooks = BookStart &
  Readonly<{
    /** The UTC day the day's figures are of. */
    dayStart: number;
    dayHighMicro: number;
    dayDeepestMicro: number;
    rxnFeeMicro: number;
    authorMicro: number;
    /** The last step's time. */
    at: number;
  }>;

export function copyBooksStart(now: number): CopyBooks {
  return { realizedMicro: 0, netMicro: 0, highMicro: 0, deepestMicro: 0, authorHighMicro: 0, dayStart: utcDay(now), dayHighMicro: 0, dayDeepestMicro: 0, rxnFeeMicro: 0, authorMicro: 0, at: now };
}

/**
 * One more step of the books: a fill, a funding payment — or a look at the price alone (`openMicro` only), so the deepest
 * fall counts what is open at the mark now, not at the last fill. A new UTC day starts its own best at the value before it.
 */
export function copyBooksStep(b: CopyBooks, step: BookStep, authorBps: number): CopyBooks {
  const book = followBook([step], { authorBps, start: b });
  const day = utcDay(step.time);
  const fresh = day > b.dayStart;
  let dayHigh = fresh ? b.netMicro : b.dayHighMicro;
  dayHigh = Math.max(dayHigh, book.netMicro);
  const dayDeepest = Math.max(fresh ? 0 : b.dayDeepestMicro, dayHigh - book.netMicro);
  return {
    ...book.end,
    dayStart: Math.max(day, b.dayStart),
    dayHighMicro: dayHigh,
    dayDeepestMicro: dayDeepest,
    rxnFeeMicro: b.rxnFeeMicro + book.rxnFeeMicro,
    authorMicro: b.authorMicro + book.authorMicro,
    at: Math.max(b.at, step.time),
  };
}

/** The books' day as of now: a day that ended carries nothing into the next. */
export function dayLostMicro(b: CopyBooks, now: number): number {
  return utcDay(now) > b.dayStart ? 0 : b.dayDeepestMicro;
}

/** The dollars of a result as whole micro-USDC, as the books take them. */
export const microOf = (usd: number): number => Math.round(usd * 1e6);

/** What every open position of the copy stands at, at the mark, in micro-USDC; null — a mark not read. */
export function openMicroOf(positions: readonly Readonly<{ coin: string; pos: CopyPosition }>[], mark: (coin: string) => number | null): number | null {
  let sum = 0;
  for (const { coin, pos } of positions) {
    if (pos.coins === 0) continue;
    const m = mark(coin);
    if (!positive(m)) return null;
    sum += (m - pos.entry) * pos.coins;
  }
  return Math.round(sum * 1e6);
}

/* ------------------------------------------------------------ the leader's capital -- */

/**
 * The leader's capital a copy's sizes are cut from (`copyRatio`): all the dollars their account holds. A standard account
 * keeps them apart — the perps' account value (`clearinghouseState`) and USDC in spot (`spotClearinghouseState`), summed;
 * a unified account or portfolio margin (`userAbstraction`) keeps its money in spot — its USDC there alone, which already
 * carries the perps' result (the perps' own figure is no money of its own there). The mode not read — both summed, the
 * larger capital: a copy cut smaller, never larger. Null — either not read, or nothing above zero: nothing opens.
 */
export function leaderCapital(input: Readonly<{ perpUsd: number | null; spotUsdc: number | null; mode: "standard" | "unified" | null }>): number | null {
  const { perpUsd, spotUsdc, mode } = input;
  if (!finite(perpUsd) || !finite(spotUsdc)) return null;
  const usd = mode === "unified" ? spotUsdc : Math.max(0, perpUsd) + Math.max(0, spotUsdc);
  return usd > 0 ? usd : null;
}

/* ------------------------------------------------------------ before the signature -- */

/** The leader's month from their own fills: notional, of it what took, the days it spans, the fills — and the turns over their capital. */
export type LeaderMonth = Readonly<{ volumeUsd: number; takerUsd: number; fills: number; days: number; turns: number | null }>;

/** The leader's last 30 days from their fills (`px`, `sz`, `crossed`): the days from the first fill seen, at least one, at most 30. */
export function leaderMonth(fills: readonly Readonly<{ time: number; price: number; size: number; crossed: boolean }>[], capitalUsd: number | null, now: number): LeaderMonth {
  const from = now - 30 * DAY_MS;
  let volumeUsd = 0;
  let takerUsd = 0;
  let count = 0;
  let first = now;
  for (const f of fills) {
    if (!(f.time >= from && f.time <= now) || !positive(f.price) || !positive(f.size)) continue;
    const usd = f.price * f.size;
    volumeUsd += usd;
    if (f.crossed) takerUsd += usd;
    count += 1;
    first = Math.min(first, f.time);
  }
  const days = Math.min(30, Math.max(1, (now - first) / DAY_MS));
  return { volumeUsd, takerUsd, fills: count, days, turns: capitalUsd === null ? null : turnsOf(volumeUsd, capitalUsd, days) };
}

/** A month's fees of a copy before it is signed: every order of a copy takes (IOC), at the leader's turns. */
export function followDrag(input: Readonly<{ budgetUsd: number; turnsPerMonth: number; takerRate: number; makerRate: number; rateTenths: number }>): FeeDrag | null {
  return feeDrag({ budgetUsd: input.budgetUsd, turnsPerMonth: input.turnsPerMonth, takerShare: 1, takerRate: input.takerRate, makerRate: Math.min(input.makerRate, input.takerRate), rxnBps: input.rateTenths / 10 });
}

/* ------------------------------------------------------------ why a fill was not copied -- */

/**
 * Every reason a copy did not copy a fill, as codes — the arithmetic's own (`COPY_SKIPS`) and the run's: the market mixed
 * with a trade by hand (`MIXED`), the leader no longer copyable (`NOT_COPYABLE`), no stop could stand on the losing side
 * (`NO_STOP`), the market or its price not read (`UNREAD`), nothing opens here now — the switch off, «Panic», another
 * executor (`OFF`) — and the signer's word (`SIGNER` — its own code in the journal); and of a close after the leader,
 * a part under $10 beside the person's own coins, which Hyperliquid takes no order for (`DUST`, `copy.ts` `exitOrder`);
 * an opening on the side opposite a close the copy still owed there, which did not fill in time (`CLOSE_FIRST`): an
 * opening never trades into the copy's own coins.
 */
export const FOLLOW_SKIPS = [...COPY_SKIPS, "MIXED", "NOT_COPYABLE", "NO_STOP", "UNREAD", "OFF", "SIGNER", "DUST", "CLOSE_FIRST"] as const;
export type FollowSkip = (typeof FOLLOW_SKIPS)[number];

/** Whether the mandate's gates of a copied fill can be read at all: a mandate and parameters the engine takes. */
export function copyMandateReady(m: MandateV2, p: FollowParams): boolean {
  return followProblem(p, m) === null && copyMandateProblem(copyMandateOf(m, p)) === null;
}
