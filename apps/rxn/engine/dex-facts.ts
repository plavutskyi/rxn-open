/**
 * The facts of a HIP-3 dex the bots' list checks (`allow.ts` `dexRefusal`): who deployed it, what it
 * staked, how old it is and how far its oracle stands from the outside price — each from Hyperliquid's own answers, read
 * now, never typed in.
 *
 * - **Deployer** — `perpDexs` names it (`dexes.ts`, `parsePerpDexs`).
 * - **Stake** — `delegatorSummary` of the deployer: the HYPE it has delegated (`stakedHypeOf`). Not read — not a zero:
 *   the facts are not whole and the market is refused (`dexFactsOf` answers null).
 * - **Age** — from the first daily candle of the dex's oldest market (`candleSnapshot`, «1d»): a dex lives at least as long
 *   as its first market traded (`dexAgeDays`).
 * - **Oracle** — the dex's oracle price of a stock against the outside price: the median of the same symbol's oracle on
 *   other deployers' dexes (`oracleGapBps`). RXN reads no stock exchange of its own, and two deployers rarely share a
 *   broken feed; with no other dex listing the symbol the gap is not known (null), and the list says so.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import type { MarketFacts } from "./allow.ts";

const DAY = 86_400_000;

/** The HYPE an address has delegated, from `delegatorSummary` — null when the answer is not one. */
export function stakedHypeOf(body: unknown): number | null {
  const b = body && typeof body === "object" ? (body as Record<string, unknown>) : null;
  const delegated = Number(b?.delegated);
  return b && Number.isFinite(delegated) && delegated >= 0 ? delegated : null;
}

/** Whole days since a dex's first daily candle; null without one, or one from the future. */
export function dexAgeDays(firstCandleAt: number | null, now: number): number | null {
  if (firstCandleAt === null || !Number.isFinite(firstCandleAt) || firstCandleAt > now) return null;
  return Math.floor((now - firstCandleAt) / DAY);
}

/** The first candle's time of `candleSnapshot` rows, the oldest — null with none. */
export function firstCandleAt(body: unknown): number | null {
  if (!Array.isArray(body)) return null;
  let first: number | null = null;
  for (const raw of body) {
    const t = Number((raw as { t?: unknown } | null)?.t);
    if (Number.isFinite(t) && (first === null || t < first)) first = t;
  }
  return first;
}

/** The median of prices above zero; null with none. */
function median(values: readonly number[]): number | null {
  const v = values.filter((x) => Number.isFinite(x) && x > 0).sort((a, b) => a - b);
  if (v.length === 0) return null;
  const mid = Math.floor(v.length / 2);
  return v.length % 2 ? v[mid]! : (v[mid - 1]! + v[mid]!) / 2;
}

/** How far an oracle stands from the median of the others', in bps; null without its own price or any other. */
export function oracleGapBps(oracle: number | null, others: readonly (number | null)[]): number | null {
  if (oracle === null || !(oracle > 0)) return null;
  const outside = median(others.filter((x): x is number => x !== null));
  return outside === null ? null : (Math.abs(oracle - outside) / outside) * 10_000;
}

export type DexFactsInput = Readonly<{
  /** The dex's short name and its deployer as `perpDexs` says. */
  name: string;
  deployer: string | null;
  /** `delegatorSummary` of the deployer, as it came. */
  delegatorSummary: unknown;
  /** The first daily candle's time of its oldest market. */
  firstCandleAt: number | null;
  /** This market's oracle, and the same symbol's oracle on other dexes. */
  oracle: number | null;
  others: readonly (number | null)[];
  now: number;
}>;

/**
 * A dex's facts for the bots' list, or null when one of them was not read: an unknown is never a pass. The market's own
 * oracle and every twin's oracle must be read; only a symbol with no twin on another dex has no gap to check.
 */
export function dexFactsOf(input: DexFactsInput): NonNullable<MarketFacts["dex"]> | null {
  const stakedHype = stakedHypeOf(input.delegatorSummary);
  const ageDays = dexAgeDays(input.firstCandleAt, input.now);
  if (!input.deployer || stakedHype === null || ageDays === null) return null;
  if (!(input.oracle !== null && input.oracle > 0)) return null;
  if (input.others.some((x) => x === null || !(x > 0))) return null;
  return { name: input.name, deployer: input.deployer.toLowerCase(), stakedHype, ageDays, oracleGapBps: oracleGapBps(input.oracle, input.others) };
}
