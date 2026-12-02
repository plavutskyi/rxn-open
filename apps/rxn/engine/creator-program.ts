/**
 * The creator programme's arithmetic: an author is paid for traders, never for posts. A trader counts once
 * they joined by the author's link while the author was in the programme and traded through RXN on at least two
 * different UTC days; how much one such trader is worth is the author's agreement, set by RXN — this module only counts
 * them and multiplies.
 *
 * The days come from the partner programme's own record of each referral (the first and the last day with a counted
 * fill, whole UTC days): two different days with a fill is exactly a last day after the first. A join RXN's rules took
 * back (one person's wallets, a ring, a trade before the join) never counts.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

const DAY_MS = 86_400_000;

export const CREATOR = {
  /** Different UTC days with a fill through RXN a trader needs to count. */
  days: 2,
  /** The most one trader may be worth by an agreement, micro-USDC: a typo in a setting never pays a fortune. */
  bountyMaxMicro: 500_000_000,
} as const;

/** One referral as the partner's record keeps it: the day of the join, the first and last day with a fill (ms at 00:00 UTC). */
export type Referral = Readonly<{ at: number; firstAt: number | null; lastAt: number | null; out?: true }>;

/** Whether a referral counts for an author in the programme since `since`: joined since, traded on two different days. */
export function qualifies(r: Referral, since: number): boolean {
  if (r.out || r.firstAt === null || r.lastAt === null) return false;
  if (r.at < Math.floor(since / DAY_MS) * DAY_MS) return false;
  return Math.floor(r.lastAt / DAY_MS) - Math.floor(r.firstAt / DAY_MS) >= CREATOR.days - 1;
}

/** How many of an author's referrals count. */
export const qualifiedOf = (referrals: readonly Referral[], since: number): number => referrals.filter((r) => qualifies(r, since)).length;

/** A bounty from a setting, micro-USDC: USDC to six places, above zero and at most the ceiling; null — not one. */
export function bountyMicroOf(raw: string | undefined): number | null {
  const m = /^(\d{1,6})(?:\.(\d{1,6}))?$/.exec((raw ?? '').trim());
  if (!m) return null;
  const micro = Number(m[1]) * 1_000_000 + Number((m[2] ?? '').padEnd(6, '0'));
  return micro > 0 && micro <= CREATOR.bountyMaxMicro ? micro : null;
}

/** What the counted traders come to, micro-USDC: their count times the agreement's bounty. */
export function earnedOf(qualified: number, bountyMicro: number): number {
  if (!Number.isInteger(qualified) || qualified <= 0 || !Number.isInteger(bountyMicro) || bountyMicro <= 0) return 0;
  return qualified * Math.min(bountyMicro, CREATOR.bountyMaxMicro);
}
