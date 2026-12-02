/**
 * The mandate — what the person allowed their agent, signed in their own wallet (EIP-712), checked before every action
 * the agent's key signs: the most it may lose, the highest leverage, the markets, until when. The key itself is an
 * agent key the person approved on Hyperliquid: it signs trading actions only — a withdrawal or a transfer needs the
 * account's own wallet (Hyperliquid's rule; `signer.ts` refuses them as well).
 *
 * - **Signed, not configured:** the server takes a mandate only with a signature that recovers to the account. An agent
 *   that edits the file breaks the signature; a new mandate needs the person's wallet again.
 * - **Loss** counts what the account lost on the mandate's markets since it was signed — realized PnL, fees and funding:
 *   the deepest fall from its high-water mark (what was lost stays counted, whatever is won after it; a gain on a position
 *   older than the mandate counts for nothing) — and what stands at risk now: each position to its stops,
 *   each covering its own size (the person's stop-losses and RXN's Guard), its isolated margin where none covers it, and
 *   every resting order that may open, to its bracket's stop or all it is worth; a cross position without a stop puts
 *   the whole account at risk and is refused. A new order's own risk must fit in what is left. A market that gaps past a
 *   stop can lose more: the Guard stands ahead of the liquidation as the last line.
 * - **Notional:** what the agent may hold on the mandate's markets — positions at their value now, and every order that
 *   may open — is at most 20 × the loss budget (`NOTIONAL_PER_LOSS`). The loss to a stop says what a position loses when
 *   the stop fills; this says what a gap past it, or a book gone thin, can reach: a tight stop never makes a position look
 *   small.
 * - **A way out is never stopped** by the budget: a close, a cancel, a stop that only reduces go on the mandate's
 *   markets whatever is left of it — and while it is in time.
 *
 * Pure — no fetch, no key. Relative imports only: `node --test` imports this module directly.
 */

import type { Network } from '../hl.ts';

export type Mandate = Readonly<{
  /** The person's Hyperliquid account. */
  account: string;
  /** The agent key's address the person approved on Hyperliquid. */
  agent: string;
  network: Network;
  /** The most the agent may lose, in dollars — as a decimal string in what was signed. */
  maxLossUsd: number;
  /** The highest leverage of any order it opens. */
  maxLeverage: number;
  /** The markets it may trade, as Hyperliquid names them; «*» — any. */
  markets: readonly string[] | '*';
  /** Until when, ms. */
  validUntil: number;
  /** When the person signed it, ms — losses count from here. */
  issuedAt: number;
  /** The chain the wallet signed on (EIP-712 domain). */
  chainId: number;
  signature: string;
}>;

/** The longest mandate the server takes: 30 days. */
export const MAX_MANDATE_MS = 30 * 86_400_000;
/** The highest leverage a mandate may name; the market's own maximum on Hyperliquid holds it too. */
export const MAX_MANDATE_LEVERAGE = 50;

/**
 * Before the market maximum applied, RXN held every market to 20× (BTC, ETH, SOL) or 10× (the rest), whatever a mandate named. A mandate
 * signed before 3 Nov 2026 keeps that ceiling until it ends (30 days at most): the person agreed to it under that rule.
 */
export const MARKET_MAX_LEVERAGE_FROM = Date.UTC(2026, 10, 3);
const OLD_CEILING = (coin: string) => (['BTC', 'ETH', 'SOL'].includes(coin) ? 20 : 10);

/** The most the agent may hold on the mandate's markets, in dollars of notional, per dollar of its loss budget. */
export const NOTIONAL_PER_LOSS = 20;

/** The notional ceiling of a mandate: $50 of loss — $1 000 held at most. */
export const notionalCap = (m: Pick<Mandate, 'maxLossUsd'>): number => m.maxLossUsd * NOTIONAL_PER_LOSS;

/** The most leverage a mandate lets an order open with on a market. */
export function mandateLeverage(m: Pick<Mandate, 'maxLeverage' | 'issuedAt'>, coin: string): number {
  return m.issuedAt < MARKET_MAX_LEVERAGE_FROM ? Math.min(m.maxLeverage, OLD_CEILING(coin)) : m.maxLeverage;
}

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const COIN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,23}(:[A-Za-z0-9][A-Za-z0-9._-]{0,23})?$/;
const MONEY = /^\d{1,9}(\.\d{1,2})?$/;

/** The EIP-712 typed data a wallet signs for a mandate — what `verifyMandate` recovers the account from. */
export function mandateTypedData(m: Omit<Mandate, 'signature'>) {
  return {
    domain: { name: 'RXN Mandate', version: '1', chainId: m.chainId },
    types: {
      Mandate: [
        { name: 'account', type: 'address' },
        { name: 'agent', type: 'address' },
        { name: 'network', type: 'string' },
        { name: 'maxLossUsd', type: 'string' },
        { name: 'maxLeverage', type: 'uint8' },
        { name: 'markets', type: 'string' },
        { name: 'validUntil', type: 'uint64' },
        { name: 'issuedAt', type: 'uint64' },
      ],
    },
    primaryType: 'Mandate' as const,
    message: {
      account: m.account.toLowerCase(),
      agent: m.agent.toLowerCase(),
      network: m.network === 'mainnet' ? 'Mainnet' : 'Testnet',
      maxLossUsd: moneyText(m.maxLossUsd),
      maxLeverage: m.maxLeverage,
      markets: m.markets === '*' ? '*' : m.markets.join(','),
      validUntil: BigInt(m.validUntil),
      issuedAt: BigInt(m.issuedAt),
    },
  };
}

/** The typed data as `eth_signTypedData_v4` takes it — JSON, with its domain type — for a wallet or `cast wallet sign --data`. */
export function mandateTypedDataJson(m: Omit<Mandate, 'signature'>): string {
  const t = mandateTypedData(m);
  return JSON.stringify(
    {
      types: { EIP712Domain: [{ name: 'name', type: 'string' }, { name: 'version', type: 'string' }, { name: 'chainId', type: 'uint256' }], ...t.types },
      domain: t.domain,
      primaryType: t.primaryType,
      message: { ...t.message, validUntil: String(t.message.validUntil), issuedAt: String(t.message.issuedAt) },
    },
    null,
    2,
  );
}

const moneyText = (usd: number): string => (Number.isInteger(usd) ? String(usd) : usd.toFixed(2));

/** A mandate as written in a file (or `RXN_MANDATE`), checked for shape; a reason when it is not one. */
export function parseMandate(raw: unknown): Readonly<{ mandate: Mandate } | { problem: string }> {
  const m = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null;
  if (!m) return { problem: 'The mandate is not a JSON object.' };
  const account = typeof m.account === 'string' && ADDRESS.test(m.account) ? m.account.toLowerCase() : null;
  const agent = typeof m.agent === 'string' && ADDRESS.test(m.agent) ? m.agent.toLowerCase() : null;
  const network = m.network === 'mainnet' || m.network === 'testnet' ? m.network : null;
  const loss = typeof m.maxLossUsd === 'string' && MONEY.test(m.maxLossUsd) ? Number(m.maxLossUsd) : typeof m.maxLossUsd === 'number' && MONEY.test(String(m.maxLossUsd)) ? m.maxLossUsd : null;
  const leverage = typeof m.maxLeverage === 'number' && Number.isInteger(m.maxLeverage) && m.maxLeverage >= 1 && m.maxLeverage <= MAX_MANDATE_LEVERAGE ? m.maxLeverage : null;
  const markets = m.markets === '*' ? '*' : Array.isArray(m.markets) && m.markets.length > 0 && m.markets.length <= 50 && m.markets.every((c) => typeof c === 'string' && COIN.test(c)) ? (m.markets as string[]) : null;
  const validUntil = typeof m.validUntil === 'number' && Number.isSafeInteger(m.validUntil) ? m.validUntil : null;
  const issuedAt = typeof m.issuedAt === 'number' && Number.isSafeInteger(m.issuedAt) ? m.issuedAt : null;
  const chainId = typeof m.chainId === 'number' && Number.isSafeInteger(m.chainId) && m.chainId > 0 ? m.chainId : null;
  const signature = typeof m.signature === 'string' && /^0x[0-9a-fA-F]{130}$/.test(m.signature) ? m.signature : null;
  if (!account) return { problem: 'account must be the person’s address.' };
  if (!agent) return { problem: 'agent must be the approved key’s address.' };
  if (!network) return { problem: 'network must be "mainnet" or "testnet".' };
  if (loss === null || !(loss > 0)) return { problem: 'maxLossUsd must be dollars above zero, at most two decimals.' };
  if (leverage === null) return { problem: `maxLeverage must be a whole number from 1 to ${MAX_MANDATE_LEVERAGE}.` };
  if (!markets) return { problem: 'markets must be "*" or a list of Hyperliquid market names.' };
  if (validUntil === null || issuedAt === null || validUntil <= issuedAt) return { problem: 'validUntil must come after issuedAt (ms).' };
  if (validUntil - issuedAt > MAX_MANDATE_MS) return { problem: 'A mandate lasts at most 30 days.' };
  if (chainId === null) return { problem: 'chainId must be the chain the wallet signed on.' };
  if (!signature) return { problem: 'signature must be the wallet’s 65-byte signature.' };
  return { mandate: { account, agent, network, maxLossUsd: loss, maxLeverage: leverage, markets, validUntil, issuedAt, chainId, signature } };
}

/** Recovers who signed a mandate — the account, or someone else. viem is loaded only here, on the trading stage. */
export async function mandateSigner(m: Mandate): Promise<string> {
  const { recoverTypedDataAddress } = await import('./crypto.ts');
  const typed = mandateTypedData(m);
  return (await recoverTypedDataAddress({ ...typed, signature: m.signature as `0x${string}` })).toLowerCase();
}

/** Why a mandate does not stand for this key, network and moment — or null when it does. */
export function mandateProblem(m: Mandate, input: Readonly<{ signer: string; agent: string; network: Network; now: number }>): string | null {
  if (input.signer !== m.account) return 'The mandate is not signed by its account: sign it again in the account’s wallet.';
  if (input.agent.toLowerCase() !== m.agent) return 'The mandate names another key than the one this server holds.';
  if (input.network !== m.network) return `The mandate is for ${m.network}; this server trades on ${input.network}.`;
  if (m.issuedAt > input.now + 300_000) return 'The mandate is dated in the future.';
  if (input.now >= m.validUntil) return 'The mandate has ended: the person signs a new one to go on.';
  return null;
}

/** Whether a market is in the mandate's list («*» — any; the server narrows «*» to the markets it reads on USDC dexes). */
export function inMandate(m: Pick<Mandate, 'markets'>, coin: string): boolean {
  return m.markets === '*' || m.markets.includes(coin);
}

/**
 * What has been spent of the loss budget: lost since the mandate and at risk now; `unpriced` — positions whose way out the
 * book could not price; `heldNotionalUsd` — the notional held on the mandate's markets now (positions and what may open).
 */
export type MandateUsage = Readonly<{ realizedLossUsd: number; openRiskUsd: number; unbounded: readonly string[]; unpriced?: readonly string[]; heldNotionalUsd: number }>;

/** One realized change of the account's dollars on a market: a fill's PnL less its fees, or a funding payment. */
export type PnlRow = Readonly<{ coin: string; time: number; pnl: number; key: string }>;

const rec = (value: unknown): Record<string, unknown> | null => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null);
const fin = (value: unknown): number | null => {
  const n = typeof value === 'string' ? Number(value) : typeof value === 'number' ? value : Number.NaN;
  return Number.isFinite(n) ? n : null;
};

/**
 * Hyperliquid's `userFillsByTime` as the mandate counts it — every fill, spot and perps alike, read whole (the engine's
 * own reading leaves out fills paid in another token; a loss there must still count). A fill on a covered market whose
 * fee is not in USDC is named in `foreign`: its dollars are not known, and the server refuses rather than guess. While a
 * market's fills are still closing a position held when the mandate was signed, a gain on them is not the mandate's:
 * the person earned it before, and it never pays for the agent's losses. Read in time; rows read twice count once.
 */
export function pnlOfFills(body: unknown, covers: (coin: string) => boolean): Readonly<{ rows: readonly PnlRow[]; foreign: readonly string[] }> | null {
  if (!Array.isArray(body)) return null;
  const rows: PnlRow[] = [];
  const foreign = new Set<string>();
  const seen = new Set<string>();
  const older = new Map<string, boolean>();
  for (const raw of [...body].sort((a, b) => (fin(rec(a)?.time) ?? 0) - (fin(rec(b)?.time) ?? 0))) {
    const f = rec(raw);
    const coin = typeof f?.coin === 'string' ? f.coin : null;
    const time = fin(f?.time);
    if (!f || !coin || time === null || !covers(coin)) continue;
    const key = `f:${String(f.tid ?? '')}:${String(f.oid ?? '')}:${time}:${String(f.sz ?? '')}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (typeof f.feeToken === 'string' && f.feeToken !== 'USDC') {
      foreign.add(coin);
      continue;
    }
    const start = fin(f.startPosition);
    if (!older.has(coin)) older.set(coin, start !== null && Math.abs(start) > 1e-12);
    let closed = fin(f.closedPnl) ?? 0;
    if (older.get(coin)) {
      closed = Math.min(0, closed);
      const after = (start ?? 0) + (f.side === 'B' ? 1 : -1) * (fin(f.sz) ?? 0);
      if (Math.abs(after) <= 1e-12 || Math.sign(after) !== Math.sign(start ?? 0)) older.set(coin, false);
    }
    /* Hyperliquid's `fee` holds the builder's fee already. */
    rows.push({ coin, time, pnl: closed - (fin(f.fee) ?? 0), key });
  }
  return { rows, foreign: [...foreign] };
}

/** Hyperliquid's `userFunding` as the mandate counts it: each payment, by its hour and market. */
export function pnlOfFunding(body: unknown, covers: (coin: string) => boolean): readonly PnlRow[] | null {
  if (!Array.isArray(body)) return null;
  const rows: PnlRow[] = [];
  for (const raw of body) {
    const row = rec(raw);
    const delta = rec(row?.delta);
    const time = fin(row?.time);
    const usdc = fin(delta?.usdc);
    if (!delta || delta.type !== 'funding' || typeof delta.coin !== 'string' || time === null || usdc === null || !covers(delta.coin)) continue;
    rows.push({ coin: delta.coin, time, pnl: usdc, key: `u:${delta.coin}:${time}` });
  }
  return rows;
}

/**
 * What the account lost on the mandate's markets since it was signed: the realized dollars (fills less fees, funding)
 * run in time, and the deepest fall from their high-water mark. What was lost stays counted: a gain after it refills
 * nothing, a gain before it is the mark it falls from. The budget is spent once; the person signs a new mandate to go on.
 */
export function realizedLoss(m: Pick<Mandate, 'issuedAt'>, rows: readonly PnlRow[]): number {
  const seen = new Set<string>();
  let cum = 0;
  let peak = 0;
  let deepest = 0;
  for (const row of [...rows].sort((a, b) => a.time - b.time)) {
    if (row.time < m.issuedAt || seen.has(row.key)) continue;
    seen.add(row.key);
    cum += row.pnl;
    peak = Math.max(peak, cum);
    deepest = Math.max(deepest, peak - cum);
  }
  return deepest;
}

/** A stop that only reduces a position: its trigger, and its size — null for one on the whole position. */
export type StopLeg = Readonly<{ trigger: number; size: number | null }>;

export type PositionRisk = Readonly<{
  coin: string;
  /** Signed: above zero long. */
  size: number;
  entry: number | null;
  margin: number | null;
  leverage: number | null;
  marginMode: 'isolated' | 'cross' | null;
  /** The price Hyperliquid values it at now, when it says. */
  mark?: number | null;
  /** Every stop that only reduces it — the person's stop-losses and the Guard. */
  stops: readonly StopLeg[];
  /** What closing all of it through the book costs past the middle, read now; null — the book could not price it. */
  sweep?: number | null;
}>;

/**
 * What one position may still lose: from its entry, or from the price now when it stands in gain — a gain the agent can
 * give back is not a cushion for its next order, and an older position's never was. Its stops, nearest first, each cover only their own size (a stop on
 * the whole position covers what is left): the loss to each with its exit fee, and its share of what the book will cost
 * the stop's market order. What no stop covers loses its share of the isolated margin — the larger of what Hyperliquid
 * holds and what the entry put up, with the gain — or, on cross, is unbounded (null). Isolated, it can never lose more than that.
 */
export function positionRisk(p: PositionRisk, exitRate: number): number | null {
  const size = Math.abs(p.size);
  if (!(size > 0)) return 0;
  const long = p.size > 0;
  let left = size;
  let risk = 0;
  const mark = typeof p.mark === 'number' && p.mark > 0 ? p.mark : null;
  const from = p.entry !== null && p.entry > 0 ? (mark === null ? p.entry : long ? Math.max(p.entry, mark) : Math.min(p.entry, mark)) : null;
  if (from !== null) {
    const nearest = [...p.stops].filter((s) => s.trigger > 0).sort((a, b) => (long ? b.trigger - a.trigger : a.trigger - b.trigger));
    for (const stop of nearest) {
      if (left <= 1e-12) break;
      const take = stop.size === null || !(stop.size > 0) ? left : Math.min(left, stop.size);
      const move = long ? from - stop.trigger : stop.trigger - from;
      risk += Math.max(0, move) * take + stop.trigger * take * exitRate;
      left -= take;
    }
  }
  risk += (p.sweep ?? 0) * ((size - Math.max(0, left)) / size);
  const putUp = p.entry !== null && p.leverage !== null && p.leverage > 0 ? (size * p.entry) / p.leverage : 0;
  const gain = from !== null && p.entry !== null ? Math.abs(from - p.entry) * size : 0;
  const margin = p.marginMode === 'isolated' ? Math.max(p.margin ?? 0, putUp) + gain : 0;
  if (left <= 1e-12) return margin > 0 ? Math.min(risk, margin) : risk;
  if (!(margin > 0)) return null;
  return Math.min(risk + (margin * left) / size, margin);
}

/** A resting order that may open (not reduce-only): its size, price, and the stop-loss of its bracket when it has one. */
export type RestingRisk = Readonly<{ coin: string; size: number; price: number; isBuy: boolean; stop: number | null }>;

/** What a resting order may lose once it fills: to its bracket's stop-loss with the exit fee; without one, all it is worth. */
export function restingRisk(o: RestingRisk, exitRate: number): number {
  if (o.stop !== null && o.stop > 0) return Math.max(0, o.isBuy ? o.price - o.stop : o.stop - o.price) * o.size + o.stop * o.size * exitRate;
  return o.price * o.size;
}

/** What stands at risk now on the covered markets; `exitRate` — a stop's exit fee, a market's own (a HIP-3 dex's is not Hyperliquid's). */
export function openRisk(covers: (coin: string) => boolean, positions: readonly PositionRisk[], resting: readonly RestingRisk[], exitRate: number | ((coin: string) => number)): Readonly<{ usd: number; unbounded: readonly string[]; unpriced: readonly string[]; notional: number }> {
  const rateOf = (coin: string) => (typeof exitRate === 'function' ? exitRate(coin) : exitRate);
  let usd = 0;
  let notional = 0;
  const unbounded: string[] = [];
  const unpriced: string[] = [];
  for (const p of positions) {
    if (p.size === 0 || !covers(p.coin)) continue;
    if (p.sweep === null) unpriced.push(p.coin);
    notional += positionNotional(p);
    const risk = positionRisk(p, rateOf(p.coin));
    if (risk === null) unbounded.push(p.coin);
    else usd += risk;
  }
  for (const o of resting) {
    if (!covers(o.coin)) continue;
    usd += restingRisk(o, rateOf(o.coin));
    notional += Math.abs(o.size) * o.price;
  }
  return { usd, unbounded, unpriced, notional };
}

/** A position's notional: its size at the price Hyperliquid values it at now — at its entry when it does not say. */
export function positionNotional(p: Pick<PositionRisk, 'size' | 'entry' | 'mark'>): number {
  const price = typeof p.mark === 'number' && p.mark > 0 ? p.mark : (p.entry ?? 0);
  return Math.abs(p.size) * price;
}

export type OpenCheck = Readonly<{
  coin: string;
  leverage: number;
  /** The new order's own risk, as its quote says it. */
  atRisk: Readonly<{ usd: number | null; kind: 'stop' | 'margin' | 'account' }>;
  /** Whether the order only reduces a position (a way out). */
  reduces: boolean;
  /** What the order opens, in dollars of notional: its size that opens at its entry. */
  notionalUsd: number;
}>;

/** Why the mandate does not let this order go — words a model can act on — or null when it fits. */
export function openProblem(m: Mandate, order: OpenCheck, usage: MandateUsage, now: number): string | null {
  if (now >= m.validUntil) return 'The mandate has ended: the person signs a new one to go on.';
  if (!inMandate(m, order.coin)) return `${order.coin} is not among the mandate’s markets (${m.markets === '*' ? 'any' : m.markets.join(', ')}).`;
  if (order.reduces) return null;
  const cap = mandateLeverage(m, order.coin);
  if (order.leverage > cap)
    return cap < m.maxLeverage
      ? `Leverage ${order.leverage}× is above the ${cap}× this mandate keeps on ${order.coin}: it was signed before 3 Nov 2026, under RXN's old ceiling. A mandate signed now goes up to its own ${m.maxLeverage}×.`
      : `Leverage ${order.leverage}× is above the mandate’s ${m.maxLeverage}×.`;
  if (usage.unpriced && usage.unpriced.length > 0) return `The book cannot price closing ${usage.unpriced.join(', ')} now, so what stands at risk cannot be counted: nothing new opens. Try again in a moment.`;
  if (usage.unbounded.length > 0) return `A cross position without a stop-loss (${usage.unbounded.join(', ')}) puts the whole account at risk: add a stop-loss or turn the Guard on before opening more.`;
  if (order.atRisk.kind === 'account' || order.atRisk.usd === null) return 'Cross margin without a stop-loss puts the whole account at risk: add sl, or use isolated margin.';
  const left = m.maxLossUsd - usage.realizedLossUsd - usage.openRiskUsd;
  if (order.atRisk.usd > left + 1e-9) return `This order risks $${order.atRisk.usd.toFixed(2)}; the mandate has $${Math.max(0, left).toFixed(2)} of its $${m.maxLossUsd} loss budget left. Size down, tighten the stop, or ask the person for a new mandate.`;
  /* After the loss: a position the stop bounds can still be one a gap or a thin book turns into many times that. */
  const ceiling = notionalCap(m);
  if (usage.heldNotionalUsd + order.notionalUsd > ceiling + 1e-9) {
    const room = Math.max(0, ceiling - usage.heldNotionalUsd);
    return `This order opens $${order.notionalUsd.toFixed(2)} of notional; with $${usage.heldNotionalUsd.toFixed(2)} already held on the mandate’s markets that is above the $${ceiling.toFixed(2)} the mandate allows (${NOTIONAL_PER_LOSS} × its $${m.maxLossUsd} loss budget) — a gap past the stop could lose more than was signed. ${room >= 10 ? `Open at most $${room.toFixed(2)} of notional, ` : 'Close something first, '}or ask the person for a larger loss budget.`;
  }
  return null;
}

/** The budget as an agent reads it. */
export function budgetView(m: Mandate, usage: MandateUsage | null, now: number) {
  const left = usage ? Math.max(0, m.maxLossUsd - usage.realizedLossUsd - usage.openRiskUsd) : null;
  return {
    account: m.account,
    agent: m.agent,
    network: m.network,
    maxLossUsd: m.maxLossUsd,
    lostSinceSignedUsd: usage ? Math.round(usage.realizedLossUsd * 100) / 100 : null,
    atRiskNowUsd: usage ? Math.round(usage.openRiskUsd * 100) / 100 : null,
    lossBudgetLeftUsd: left === null ? null : Math.round(left * 100) / 100,
    /* The notional ceiling: 20 × the loss budget, positions at their value now and every order that may open. */
    maxNotionalUsd: notionalCap(m),
    heldNotionalUsd: usage ? Math.round(usage.heldNotionalUsd * 100) / 100 : null,
    notionalLeftUsd: usage ? Math.round(Math.max(0, notionalCap(m) - usage.heldNotionalUsd) * 100) / 100 : null,
    /* Cross positions with more size than their stops cover: the whole account stands behind them. */
    positionsUnbounded: usage?.unbounded ?? [],
    /* Positions whose way out the book could not price: what is at risk reads low, and nothing new opens. */
    positionsUnpriced: usage?.unpriced ?? [],
    maxLeverage: m.maxLeverage,
    /* Signed before the market maximum applied: RXN's old ceiling holds until it ends. */
    ...(m.issuedAt < MARKET_MAX_LEVERAGE_FROM ? { leverageCap: 'Signed before 3 Nov 2026: at most 20× on BTC, ETH and SOL and 10× on other markets, until it ends.' } : {}),
    markets: m.markets,
    signedAt: new Date(m.issuedAt).toISOString(),
    endsAt: new Date(m.validUntil).toISOString(),
    endsInHours: Math.max(0, Math.round(((m.validUntil - now) / 3_600_000) * 10) / 10),
  };
}
