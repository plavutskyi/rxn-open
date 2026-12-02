/**
 * The prize fund of RXN's Hyperliquid referral code: what the code brought in, what was paid out of it, what
 * is left — in whole micro-USDC, never through a float sum.
 *
 * - **In.** Hyperliquid's public `referral` answer for the code owner's address lists every trader who set the code
 *   (`referrerState.data.referralStates`) with `cumFeesRewardedToReferrer` — 10 % of what Hyperliquid kept of that
 *   trader's fees after the discount (checked against whole fill histories on mainnet: equal to rounding). Their sum is
 *   the fund's income to date. The answer's `claimedRewards` / `unclaimedRewards` are not used: an address that is also a
 *   builder holds its builder fees there too (`builderRewards`), and those are not the fund's.
 * - **Out.** A payout is a transfer from the code owner's wallet, signed in that wallet and written down after it went
 *   (`FundPayout`) — a list kept in code, never a request: nothing here moves money.
 * - **Partial.** When Hyperliquid lists fewer traders than it counts (`nReferrals`), the sum is a floor, and the fund says
 *   so (`partial`).
 * - **Shown.** The public counter shows nothing until the income reaches a whole dollar (`COUNTER_MIN_MICRO`): an empty
 *   fund is not shown at all (`publicFundOf`).
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

const MICRO = 1_000_000;

/** The counter shows nothing below this income, micro-USDC: one whole dollar. */
export const COUNTER_MIN_MICRO = 1 * MICRO;

/** A transfer out of the fund from the code owner's wallet, written down after it went. */
export type FundPayout = Readonly<{ at: number; micro: number; tx: string; why: string }>;

/** What the code brought in to date, from its owner's `referral` answer. */
export type FundIncome = Readonly<{
  /** The code Hyperliquid names, or null while the address has none (`referrerState.stage` is not `ready`). */
  code: string | null;
  /** Traders listed under the code. */
  referred: number;
  /** Traders Hyperliquid counts under the code (`nReferrals`), or the listed count when it does not say. */
  counted: number;
  /** Their volume since they set the code, micro-USD. */
  volumeMicro: number;
  /** The code owner's part of their Hyperliquid fees, micro-USDC. */
  incomeMicro: number;
  /** Fewer listed than counted: the sums are a floor. */
  partial: boolean;
}>;

/**
 * A dollar figure as Hyperliquid writes it — «86.057159», «0.0», «30345285.2808267698» — in whole micro-USDC, the digits
 * past the sixth dropped. Null when it is not one.
 */
export function microOfDecimal(raw: unknown): number | null {
  const text = typeof raw === "number" && Number.isFinite(raw) && raw >= 0 ? raw.toFixed(6) : typeof raw === "string" ? raw.trim() : "";
  const m = /^(\d{1,15})(?:\.(\d+))?$/.exec(text);
  if (!m) return null;
  const micro = Number(m[1]) * MICRO + Number((m[2] ?? "").slice(0, 6).padEnd(6, "0"));
  return Number.isSafeInteger(micro) ? micro : null;
}

const record = (value: unknown): Record<string, unknown> | null => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null);

/**
 * The fund's income from the code owner's `referral` answer; null when the answer is not one. An address with no code yet is a
 * fund with nothing in it (`code: null`). A listed trader whose figures are not read makes the whole read null: a sum
 * with a hole in it is never shown as the fund.
 */
export function incomeOf(answer: unknown): FundIncome | null {
  const body = record(answer);
  const state = record(body?.referrerState);
  if (!body || !state || typeof state.stage !== "string") return null;
  if (state.stage !== "ready") return { code: null, referred: 0, counted: 0, volumeMicro: 0, incomeMicro: 0, partial: false };
  const data = record(state.data);
  const code = typeof data?.code === "string" && data.code.length > 0 ? data.code : null;
  const list = data?.referralStates;
  if (!data || code === null || !Array.isArray(list)) return null;
  let volume = 0;
  let income = 0;
  for (const raw of list) {
    const row = record(raw);
    const vlm = microOfDecimal(row?.cumVlm);
    const fee = microOfDecimal(row?.cumFeesRewardedToReferrer);
    if (vlm === null || fee === null) return null;
    volume += vlm;
    income += fee;
  }
  if (!Number.isSafeInteger(volume) || !Number.isSafeInteger(income)) return null;
  const n = data.nReferrals;
  const counted = typeof n === "number" && Number.isSafeInteger(n) && n >= list.length ? n : list.length;
  return { code, referred: list.length, counted, volumeMicro: volume, incomeMicro: income, partial: counted > list.length };
}

/** The fund as of a moment: in, out to date, left. */
export type Fund = FundIncome &
  Readonly<{
    paidMicro: number;
    /** In less out; never below 0. */
    balanceMicro: number;
    /** Paid above what came in: the payouts record disagrees with Hyperliquid's answer — said, never netted silently. */
    overpaidMicro: number;
    /** Payouts left out: not a whole positive amount, or after `asOf`. */
    strayed: number;
    asOf: number;
  }>;

/** The fund at `asOf`: the income read, less every payout recorded up to then. */
export function fundOf(income: FundIncome, payouts: readonly FundPayout[], asOf: number): Fund {
  let paid = 0;
  let strayed = 0;
  for (const p of payouts) {
    if (!Number.isSafeInteger(p.micro) || p.micro <= 0 || !Number.isFinite(p.at) || p.at > asOf) {
      strayed += 1;
      continue;
    }
    paid += p.micro;
  }
  return { ...income, paidMicro: paid, balanceMicro: Math.max(0, income.incomeMicro - paid), overpaidMicro: Math.max(0, paid - income.incomeMicro), strayed, asOf };
}

/** What anyone may see of the fund: whole dollars, counts — no address, no trader's figure. */
export type PublicFund = Readonly<{
  v: 1;
  code: string;
  /** In to date, whole dollars, rounded down. */
  inUsd: number;
  /** Paid out to date, whole dollars, rounded down. */
  paidUsd: number;
  /** Left, whole dollars, rounded down. */
  leftUsd: number;
  /** Traders who set the code. */
  traders: number;
  /** The sums are a floor (`FundIncome.partial`). */
  atLeast: boolean;
  asOf: number;
}>;

const usd = (micro: number) => Math.floor(micro / MICRO);

/** The public counter, or null while there is nothing to count: no code yet, or less than a whole dollar in. */
export function publicFundOf(fund: Fund): PublicFund | null {
  if (fund.code === null || fund.incomeMicro < COUNTER_MIN_MICRO) return null;
  return { v: 1, code: fund.code, inUsd: usd(fund.incomeMicro), paidUsd: usd(fund.paidMicro), leftUsd: usd(fund.balanceMicro), traders: fund.counted, atLeast: fund.partial, asOf: fund.asOf };
}
