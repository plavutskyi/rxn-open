/**
 * The money of a person’s AGG account in RXN’s Predictions, in the engine’s own figures:
 *
 * - **RXN’s fee on a buy** — a rate in basis points over what the shares cost, to the micro-dollar; and the rate a fee
 *   AGG charged stands for when AGG names none (its own figure over the shares, to the whole basis point).
 * - **A withdrawal** before the person confirms it — what leaves the balance, what reaches the wallet, the fee between
 *   them (all of it: never less than what leaves minus what arrives), the most that can go now, and about how long it
 *   takes: from the chain the money already sits on, or bridged; the least it may deliver and still go as confirmed;
 *   and, when a send's answer was lost, whether the balance shows nothing left.
 *
 * Pure, no imports: `node --test` imports this module directly.
 */

export const BIPS = 10_000;

const micro = (n: number) => Math.round(n * 1e6) / 1e6;
const DIGITS = /^\d{1,40}$/;

/** RXN’s fee on a buy: `bips` of what the shares cost, to the micro-dollar; nothing on nothing. */
export function rxnFeeUsd(contractsUsd: number, bips: number): number {
  if (!Number.isFinite(contractsUsd) || contractsUsd <= 0 || !Number.isFinite(bips) || bips <= 0) return 0;
  return micro((contractsUsd * bips) / BIPS);
}

/** The rate a fee stands for over what the shares cost, to the whole basis point; null with nothing to divide by. */
export function rateOfFee(feeUsd: number, contractsUsd: number): number | null {
  if (!Number.isFinite(feeUsd) || feeUsd < 0 || !Number.isFinite(contractsUsd) || contractsUsd <= 0) return null;
  return Math.round((feeUsd / contractsUsd) * BIPS);
}

/** A rate in percent: 50 → 0.5, 100 → 1, 125 → 1.25. */
export const percentOfBips = (bips: number): number => (Number.isFinite(bips) ? Math.round(bips) / 100 : 0);

/* ------------------------------------------------------------- withdrawals */

/** The dollars a raw amount of a dollar token stands for; null for anything that is not one. */
export function usdOfRawText(raw: string | null | undefined, decimals = 6): number | null {
  if (typeof raw !== "string" || !DIGITS.test(raw) || !Number.isInteger(decimals) || decimals < 0 || decimals > 36) return null;
  return micro(Number(BigInt(raw)) / 10 ** decimals);
}

export type WithdrawFigures = Readonly<{
  /** What leaves the balance: the amount asked. */
  sendUsd: number;
  /** What reaches the wallet, as AGG estimates it. */
  receiveUsd: number;
  /** Between the two: all of it — AGG’s fee and every relay and network cost — never a part. */
  feeUsd: number;
}>;

/**
 * A withdrawal’s figures from AGG’s preview. The fee is what leaves less what arrives: AGG’s own fee figure can name one
 * part of it (its relay fee, say, without the network’s), and a fee shown smaller than what the person loses is not the
 * fee. Null when AGG named nothing to deliver, or would deliver more than leaves the balance — no figure is shown that
 * does not add up.
 */
export function withdrawFigures(input: Readonly<{ amountRaw: string; receiveRaw: string | null; feeRaw: string | null; decimals?: number }>): WithdrawFigures | null {
  const d = input.decimals ?? 6;
  const send = usdOfRawText(input.amountRaw, d);
  const receive = usdOfRawText(input.receiveRaw, d);
  if (send === null || receive === null || receive <= 0 || receive > send) return null;
  return { sendUsd: send, receiveUsd: receive, feeUsd: micro(send - receive) };
}

/**
 * The most a withdrawal can ask now: what is free to spend, to the cent below — AGG’s own most when it names a smaller
 * one. Zero when nothing is free.
 */
export function withdrawMostUsd(availableUsd: number | null, maxDeliverableUsd: number | null = null): number {
  const free = typeof availableUsd === "number" && Number.isFinite(availableUsd) && availableUsd > 0 ? availableUsd : 0;
  const most = typeof maxDeliverableUsd === "number" && Number.isFinite(maxDeliverableUsd) && maxDeliverableUsd >= 0 ? Math.min(free, maxDeliverableUsd) : free;
  return Math.floor(most * 100 + 1e-9) / 100;
}

/** A withdrawal paid from money already on the chain it goes to: about a minute. */
export const WITHDRAW_SAME_CHAIN_S = 60;
/** One bridged from another chain first: about two (AGG’s own example names 90 s with a bridge leg). */
export const WITHDRAW_BRIDGED_S = 120;

/**
 * About how long a withdrawal takes before it lands, as a rule — said before the person confirms: the money on the
 * destination chain covers it, or it is bridged there first. AGG names its own time once it takes the withdrawal.
 */
export function withdrawEtaSeconds(onChainUsd: number | null, amountUsd: number): number {
  return typeof onChainUsd === "number" && Number.isFinite(onChainUsd) && onChainUsd + 1e-9 >= amountUsd ? WITHDRAW_SAME_CHAIN_S : WITHDRAW_BRIDGED_S;
}

/** How far what arrives may fall between the figure the person confirmed and the send before nothing goes: 1 %. */
export const WITHDRAW_FLOOR_BPS = 100;

/**
 * The least a send may deliver and still go as confirmed: the figure less `WITHDRAW_FLOOR_BPS`, to the whole cent below,
 * so the floor is never above what the person saw. Null for a figure that is not a raw amount.
 */
export function withdrawFloorRaw(confirmedRaw: string | null | undefined, toleranceBps = WITHDRAW_FLOOR_BPS, decimals = 6): string | null {
  if (typeof confirmedRaw !== "string" || !DIGITS.test(confirmedRaw) || decimals < 2) return null;
  const scaled = BigInt(confirmedRaw) * BigInt(BIPS - toleranceBps);
  const floor = (scaled + BigInt(BIPS - 1)) / BigInt(BIPS);
  const cent = 10n ** BigInt(decimals - 2);
  return ((floor / cent) * cent).toString();
}

/** Whether what would arrive now is below the floor of what the person confirmed: then nothing goes, they confirm again. */
export function belowFloor(confirmedRaw: string, nowRaw: string | null | undefined): boolean {
  const floor = withdrawFloorRaw(confirmedRaw);
  if (floor === null || typeof nowRaw !== "string" || !DIGITS.test(nowRaw)) return true;
  return BigInt(nowRaw) < BigInt(floor);
}

/**
 * Whether the balance shows a withdrawal took nothing: what is free now is at least what was free when it was asked
 * for, less a cent. Null when either was not read — then nothing is said of the balance.
 */
export function balanceAsItWas(beforeUsd: number | null, nowUsd: number | null): boolean | null {
  if (typeof beforeUsd !== "number" || !Number.isFinite(beforeUsd) || typeof nowUsd !== "number" || !Number.isFinite(nowUsd)) return null;
  return nowUsd + 0.01 + 1e-9 >= beforeUsd;
}
