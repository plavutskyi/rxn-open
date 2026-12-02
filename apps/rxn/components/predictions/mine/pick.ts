/**
 * The part of a cash out the person picked, and only that part: nothing is picked at first, and a part that
 * stops selling — the bid fell, half is now under the venue's least order — is never swapped for another. The sheet says
 * the price moved, keeps the pick on screen and offers no sale until the person picks again.
 *
 * Before anything is signed, what goes is checked against what was on screen: the same part, the same shares, the same
 * sum to the cent. Anything else is a price that moved — the person sees the new figures and presses again.
 *
 * Pure, no imports: `node --test` imports this module directly.
 */

/** A part of a position: a quarter, a half, three quarters, or all of it (1). */
type Part = 0.25 | 0.5 | 0.75 | 1;

export type PartPick<P> =
  /** Nothing picked yet: no figures, no sale. */
  | Readonly<{ state: 'none' }>
  /** The part picked sells now: these are its figures. */
  | Readonly<{ state: 'ready'; plan: P }>
  /** The part picked no longer sells: no sale, and no other part in its place. */
  | Readonly<{ state: 'moved'; part: Part }>;

/** The plan of the part picked among those that sell now — never another's. */
export function pickPart<P extends Readonly<{ part: Part }>>(selling: readonly P[], picked: Part | null): PartPick<P> {
  if (picked === null) return { state: 'none' };
  const plan = selling.find((p) => p.part === picked);
  return plan ? { state: 'ready', plan } : { state: 'moved', part: picked };
}

/** The chips a sheet shows: every part that sells, and the part picked where it no longer does — in their order. */
export function partChips(selling: readonly Part[], picked: Part | null): readonly Readonly<{ part: Part; gone: boolean }>[] {
  const chips = selling.map((part) => ({ part, gone: false }));
  if (picked !== null && !selling.includes(picked)) chips.push({ part: picked, gone: true });
  return chips.sort((a, b) => a.part - b.part);
}

/** What a sale was shown as: its part, its shares and the sum the person gets. */
export type Shown = Readonly<{ part: Part; shares: number; get: number }>;

/** Whether what is about to go is what was on screen: the same part, the same shares, the same sum to the cent. */
export function sameAsShown(shown: Shown, now: Shown | null): boolean {
  if (!now) return false;
  return now.part === shown.part && Math.abs(now.shares - shown.shares) < 1e-9 && Math.abs(now.get - shown.get) < 0.005;
}
