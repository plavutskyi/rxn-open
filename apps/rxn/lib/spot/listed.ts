/**
 * The spot pairs whose live middles the spot store keeps once a second (`setListed`), asked by more than one list at once
 * — two quotes windows on one desk page: each list holds its own pairs, the store keeps every list's together, and a list
 * that closes or stops showing spot takes only its own away — the other list's prices keep moving.
 */
export type ListedHolds = Readonly<{
  /** A list's pairs held until the returned release. */
  hold: (coins: ReadonlySet<string>) => () => void;
  /** Every list's pairs together now. */
  now: () => ReadonlySet<string>;
}>;

export function listedHolds(apply: (coins: ReadonlySet<string>) => void): ListedHolds {
  const holds = new Map<object, ReadonlySet<string>>();
  const all = (): Set<string> => {
    const out = new Set<string>();
    for (const coins of holds.values()) for (const coin of coins) out.add(coin);
    return out;
  };
  return {
    hold: (coins) => {
      const id = {};
      holds.set(id, coins);
      apply(all());
      let on = true;
      return () => {
        if (!on) return;
        on = false;
        holds.delete(id);
        apply(all());
      };
    },
    now: all,
  };
}
