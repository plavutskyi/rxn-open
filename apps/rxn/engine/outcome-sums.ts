/**
 * The quick sums under a prediction ticket's amount: each one a sum the person can spend and the venue takes —
 * never $25 to someone holding $18, never $5 where the least order is $10.
 *
 * - **No balance known** (no wallet yet): the ladder's first four the venue takes — $5 · $10 · $25 · $50 where the least
 *   order is $1, $25 · $50 · $100 · $250 where whole shares make $10 never reach $10.
 * - **The venue's most for one order** (AGG's per-order ceiling), where it has one: no sum past it.
 * - **A balance known**: the ladder's sums the balance covers, each at least the least that goes; when fewer than two are
 *   left, the least that goes and parts of the balance with them — a quarter, a half and all of it, each still at least
 *   the least that goes. A balance under the least that goes offers none: the ticket says what is needed instead.
 *
 * Pure, no imports: `node --test` imports this module directly.
 */

/** The sums offered, smallest first. */
export const SUM_LADDER = [5, 10, 25, 50, 100, 250, 500] as const;
/** At most this many. */
export const SUMS_SHOWN = 4;

export type QuickSum = Readonly<{
  /** Dollars, whole or to the cent. */
  usd: number;
  /** A part of the balance (`all` — every dollar of it), the least that goes, or one of the ladder's sums (null). */
  part: 'quarter' | 'half' | 'all' | 'least' | null;
}>;

const cents = (v: number) => Math.floor(v * 100 + 1e-6) / 100;

/**
 * The sums to offer: `least` — the smallest sum the venue takes (the least order, or the least that buys enough whole
 * shares for it); `balance` — what may be spent now, or null before it is known.
 */
export function quickSums(input: Readonly<{ balance: number | null; least: number; most?: number | null; ladder?: readonly number[] }>): readonly QuickSum[] {
  const ladder = input.ladder ?? SUM_LADDER;
  const least = Number.isFinite(input.least) && input.least > 0 ? input.least : 0;
  /* The venue's own most for one order (AGG's per-order ceiling): no sum past it, and «all» of a balance is cut to it. */
  const most = typeof input.most === 'number' && Number.isFinite(input.most) && input.most > 0 ? input.most : null;
  const fits = ladder.filter((v) => v >= least - 1e-9 && (most === null || v <= most + 1e-9));
  const balance = input.balance !== null && most !== null ? Math.min(input.balance, most) : input.balance;
  if (balance === null || !Number.isFinite(balance)) return fits.slice(0, SUMS_SHOWN).map((usd) => ({ usd, part: null }));
  if (balance < least - 1e-9) return [];
  const within = fits.filter((v) => v <= balance + 1e-9);
  if (within.length >= 2) return within.slice(0, SUMS_SHOWN).map((usd) => ({ usd, part: null }));
  const pool: QuickSum[] = within.map((usd) => ({ usd, part: null }));
  if (least > 0) pool.push({ usd: Math.ceil(least * 100 - 1e-6) / 100, part: 'least' });
  for (const [part, share] of [['quarter', 0.25], ['half', 0.5], ['all', 1]] as const) pool.push({ usd: cents(balance * share), part });
  const kept: QuickSum[] = [];
  for (const sum of pool.sort((a, b) => a.usd - b.usd)) {
    if (sum.usd < least - 1e-9 || sum.usd > balance + 1e-9 || !(sum.usd > 0)) continue;
    const same = kept.findIndex((k) => Math.abs(k.usd - sum.usd) < 0.005);
    /* One sum said once: all of the balance is named as such, whatever else it also is. */
    if (same >= 0) {
      if (sum.part === 'all') kept[same] = sum;
      continue;
    }
    kept.push(sum);
  }
  return kept.slice(-SUMS_SHOWN);
}

/**
 * What a buy may spend now: spot, and on a standard account what one move brings from the perps — whole cents, as the
 * move takes them (the trading code's `spotShortfall`), so «all» of it is never a cent more than the move can
 * cover. Null before the balance is read.
 */
export function spendableUsd(spot: number | null, perpsFree: number | null, standard: boolean): number | null {
  if (spot === null || !Number.isFinite(spot)) return null;
  const movable = standard && perpsFree !== null && Number.isFinite(perpsFree) && perpsFree > 0 ? Math.floor(perpsFree * 100 + 1e-6) / 100 : 0;
  return spot + movable;
}
