/**
 * An agent's memory (`recall_trades`): its own past trades on one account in conditions like the ones it
 * names — the market, the side, the hour, the market's volatility, the size against its budget — losses first, each with
 * how it ended (a stop, a liquidation, by hand, by its own order), its fees and its funding, and the ids of every fill it
 * counted, so anyone finds them on Hyperliquid. Facts from its own fills only: no conclusion, no advice.
 *
 * - **Its trades** are the passport's (`skill-trades.ts`): fills whose `cloid` names the agent, and the closes of what
 *   they opened.
 * - **The hour** is the UTC hour it opened; like within 2 hours either way, round the clock.
 * - **Volatility** is the market's own: the mean range of the 24 hourly candles before it opened (high − low over open),
 *   in basis points, from Hyperliquid's `candleSnapshot` (the markets of the like trades, `RECALL.maxCoins` of them at
 *   most); like within half again either way. A trade with no candles read has none, and does not match a volatility
 *   asked for.
 * - **Size against the budget**: the most the trade held, in dollars at its entry, over the budget the agent names;
 *   like within twice either way.
 * - **Part of history is said**: Hyperliquid answers only an account's last 10 000 fills. When the read comes near that
 *   many and its oldest fill is later than the days asked for, the memory says «Part of history» and from when it sees
 *   the account (`historyOf`, the passport's own rule) — never as if it saw them all.
 *
 * Pure but for `readRecall`, which takes the way to Hyperliquid as a function. Relative imports only: `node --test`, `apps/rxn-mcp` import this module directly.
 */

import { answerHashOf, historyOf, INFO, partOfHistory, readAccount, type CandleBody, type PassportBody } from './skill-passport.ts';
import { agentTrades, type ExitReason, type FillRef, type Network, type Trade } from './skill-trades.ts';

export const RECALL = {
  /** Hours either way an hour is like another. */
  hours: 2,
  /** A volatility within this many times another, either way, is like it; a size within this. */
  volatility: 1.5,
  size: 2,
  /** Hourly candles a trade's volatility is the mean of. */
  candles: 24,
  /** Trades one answer gives, by default and at most. */
  limit: 20,
  maxLimit: 50,
  /** Days back the memory reads, by default and at most: hourly candles reach about 200 days back on Hyperliquid. */
  days: 90,
  maxDays: 180,
  /** Markets whose candles one answer reads: an hourly candle a day costs Hyperliquid's weight. */
  maxCoins: 4,
} as const;

export type Conditions = Readonly<{
  coin?: string;
  side?: 'long' | 'short';
  hourUtc?: number;
  volatilityBps?: number;
  sizeUsd?: number;
  budgetUsd?: number;
}>;

/** A candle as `candleSnapshot` answers it: `t` its open time, `o`, `h`, `l` its prices (strings). */
export type Candle = Readonly<{ t: number; o: string | number; h: string | number; l: string | number }>;

export type Recalled = Readonly<{
  coin: string;
  side: 'long' | 'short';
  /** The skill's mark of the order that opened it; null — none. */
  mark: string | null;
  openedAt: string;
  closedAt: string | null;
  hourUtc: number;
  holdMinutes: number | null;
  sizeUsd: number;
  sizeOfBudget: number | null;
  volatilityBps: number | null;
  entryPx: number;
  exitPx: number | null;
  pnlUsd: number;
  feesUsd: number;
  fundingUsd: number;
  netUsd: number;
  exit: ExitReason;
  fills: readonly FillRef[];
}>;

const HOUR = 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString();

/** The mean hourly range before `at`, in basis points: the `RECALL.candles` candles that closed before it; null with none. */
export function volatilityAt(candles: readonly Candle[] | undefined, at: number): number | null {
  if (!candles || candles.length === 0) return null;
  const before = candles.filter((c) => Number(c.t) + HOUR <= at).sort((a, b) => Number(a.t) - Number(b.t)).slice(-RECALL.candles);
  const ranges = before.map((c) => (Number(c.h) - Number(c.l)) / Number(c.o)).filter((r) => Number.isFinite(r) && r >= 0);
  if (ranges.length === 0) return null;
  return Math.round((ranges.reduce((a, r) => a + r, 0) / ranges.length) * 100_000) / 10;
}

const hourGap = (a: number, b: number) => {
  const d = Math.abs(a - b) % 24;
  return Math.min(d, 24 - d);
};
const within = (a: number, b: number, times: number) => a > 0 && b > 0 && a <= b * times && b <= a * times;

/** Whether a trade is like the conditions, each one given; the trade's own volatility as `vol`. */
export function isLike(t: Trade, vol: number | null, c: Conditions): boolean {
  if (c.coin !== undefined && t.coin.toLowerCase() !== c.coin.toLowerCase()) return false;
  if (c.side !== undefined && t.side !== c.side) return false;
  if (c.hourUtc !== undefined && hourGap(new Date(t.openedAt).getUTCHours(), c.hourUtc) > RECALL.hours) return false;
  if (c.volatilityBps !== undefined && (vol === null || !within(vol, c.volatilityBps, RECALL.volatility))) return false;
  if (c.sizeUsd !== undefined && !within(t.notionalMaxUsd, c.sizeUsd, RECALL.size)) return false;
  return true;
}

/**
 * The trades like the conditions, losses first — the deepest loss first — then the rest, the latest first; at most
 * `limit`. With them, how many matched in all and how many of those lost.
 */
export function recallTrades(input: Readonly<{ trades: readonly Trade[]; conditions: Conditions; candles?: ReadonlyMap<string, readonly Candle[]>; limit?: number }>): Readonly<{ matched: number; losing: number; trades: readonly Recalled[] }> {
  const c = input.conditions;
  const limit = Math.max(1, Math.min(RECALL.maxLimit, Math.floor(input.limit ?? RECALL.limit)));
  const rows = input.trades.map((t) => ({ t, vol: volatilityAt(input.candles?.get(t.coin), t.openedAt) })).filter(({ t, vol }) => isLike(t, vol, c));
  const closed = rows.filter(({ t }) => t.closedAt !== null);
  const losing = closed.filter(({ t }) => t.netUsd < 0).sort((a, b) => a.t.netUsd - b.t.netUsd || b.t.openedAt - a.t.openedAt);
  const rest = rows.filter(({ t }) => !(t.closedAt !== null && t.netUsd < 0)).sort((a, b) => b.t.openedAt - a.t.openedAt);
  const budget = c.budgetUsd !== undefined && c.budgetUsd > 0 ? c.budgetUsd : null;
  return {
    matched: rows.length,
    losing: losing.length,
    trades: [...losing, ...rest].slice(0, limit).map(({ t, vol }) => ({
      coin: t.coin,
      side: t.side,
      mark: t.mark,
      openedAt: iso(t.openedAt),
      closedAt: t.closedAt === null ? null : iso(t.closedAt),
      hourUtc: new Date(t.openedAt).getUTCHours(),
      holdMinutes: t.closedAt === null ? null : Math.round((t.closedAt - t.openedAt) / 60_000),
      sizeUsd: t.notionalMaxUsd,
      sizeOfBudget: budget === null ? null : Math.round((t.notionalMaxUsd / budget) * 1_000) / 1_000,
      volatilityBps: vol,
      entryPx: t.entryPx,
      exitPx: t.exitPx,
      pnlUsd: t.pnlUsd,
      feesUsd: t.feesUsd,
      fundingUsd: t.fundingUsd,
      netUsd: t.netUsd,
      exit: t.exit,
      fills: t.fills,
    })),
  };
}

/** A request of the memory: the passport's reads, and a market's hourly candles. */
export type { CandleBody };
export type RecallBody = PassportBody;

/**
 * Agent `n`'s memory on `account`: its fills and funding over the last `days` (`readAccount`, the passport's own reads),
 * the hourly candles of the markets it traded there, and its trades like the conditions. With every request made, the
 * SHA-256 of each answer — anyone can ask the same and compare.
 */
export async function readRecall(
  post: (body: RecallBody) => Promise<unknown>,
  input: Readonly<{ network: Network; account: string; n: number; now: number; days?: number; conditions: Conditions; limit?: number }>,
): Promise<
  Readonly<{
    account: string;
    agent: number;
    window: Readonly<{ from: string; to: string }>;
    cut: boolean;
    /** Whether it saw the whole window; if not, from when it sees the account, and the words. */
    history: Readonly<{ whole: boolean; seenFrom: string | null; fills: number; says: string | null }>;
    matched: number;
    losing: number;
    trades: readonly Recalled[];
    requests: readonly Readonly<{ url: string; body: RecallBody; answerSha256: string }>[];
  }>
> {
  const account = input.account.toLowerCase();
  if (!/^0x[0-9a-f]{40}$/.test(account)) throw new Error('account is an address: 0x and 40 hex digits.');
  const days = Math.max(1, Math.min(RECALL.maxDays, Math.floor(input.days ?? RECALL.days)));
  const to = input.now;
  const from = to - days * 86_400_000;
  const read = await readAccount(post, input.network, account, from, to);
  const fills = new Map<string, Record<string, unknown>[]>();
  const funding = new Map<string, Record<string, unknown>[]>();
  for (const r of read.requests) {
    const into = r.body.type === 'userFillsByTime' ? fills : funding;
    into.set(account, [...(into.get(account) ?? []), ...((r.answer as Record<string, unknown>[]) ?? [])]);
  }
  const { trades } = agentTrades({ n: input.n, network: input.network, fills, funding });
  const mine = trades.filter((t) => t.openedAt >= from);
  const seen = historyOf(fills.get(account) ?? [], from);
  const seenFrom = seen.seenFrom === null ? null : iso(seen.seenFrom);
  const says = partOfHistory({ seenFrom: seenFrom === null ? [] : [{ account, from: seenFrom }], cut: read.cut ? [account] : [] });
  // The candles of the markets of its trades like the rest of the conditions — the most traded first, a few at most.
  const { volatilityBps: _vol, ...rest } = input.conditions;
  const counts = new Map<string, number>();
  for (const t of mine) if (isLike(t, null, rest)) counts.set(t.coin, (counts.get(t.coin) ?? 0) + 1);
  const coins = [...counts].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, RECALL.maxCoins).map(([coin]) => coin);
  const requests: { url: string; body: RecallBody; answer: unknown }[] = [...read.requests];
  const candles = new Map<string, Candle[]>();
  for (const coin of coins) {
    const body: CandleBody = { type: 'candleSnapshot', req: { coin, interval: '1h', startTime: from - (RECALL.candles + 1) * HOUR, endTime: to } };
    const answer = await post(body);
    requests.push({ url: INFO[input.network], body, answer });
    if (Array.isArray(answer)) candles.set(coin, answer as Candle[]);
  }
  const found = recallTrades({ trades: mine, conditions: input.conditions, candles, limit: input.limit });
  return {
    account,
    agent: input.n,
    window: { from: iso(from), to: iso(to) },
    cut: read.cut,
    history: { whole: says === null, seenFrom, fills: seen.fills, says },
    ...found,
    requests: requests.map((r) => ({ url: r.url, body: r.body, answerSha256: answerHashOf(r.answer) })),
  };
}
